// Download sicuro di una foto da un indirizzo esterno (foto ufficiale di "Trova online"). Solo per il server.
// - solo https, porta standard, niente utente/password nell'indirizzo;
// - l'indirizzo viene risolto qui e ci si collega all'IP controllato: niente indirizzi privati o interni,
//   nemmeno con un DNS che cambia risposta tra il controllo e il collegamento;
// - al massimo 3 redirect, ognuno ricontrollato; timeout complessivo; dimensione massima;
// - il tipo si verifica dai primi byte (JPEG, PNG, WebP, GIF, AVIF), non dal Content-Type.

import { lookup } from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import type { IncomingMessage } from "node:http";

export type DownloadedImage = { bytes: Buffer; type: string };

export class DownloadError extends Error {}

const MAX_REDIRECTS = 3;

/**
 * Reti che non si raggiungono mai: private, locali, riservate, e le forme IPv6 che contengono un IPv4.
 * Due liste separate: in una lista sola Node confronta gli IPv4 anche con ::ffff:0:0/96 e li bloccherebbe tutti.
 */
const BLOCKED_V4 = new net.BlockList();
const BLOCKED_V6 = new net.BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  BLOCKED_V4.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["::ffff:0:0", 96], // IPv4 dentro IPv6
  ["64:ff9b::", 96], // NAT64
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 23], // reti speciali IETF (Teredo compreso)
  ["2001:db8::", 32],
  ["2002::", 16], // 6to4
  ["fc00::", 7], // indirizzi locali unici
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  BLOCKED_V6.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string) {
  const family = net.isIP(address);
  if (family === 4) return !BLOCKED_V4.check(address, "ipv4");
  if (family === 6) return !BLOCKED_V6.check(address, "ipv6");
  return false;
}

/** Indirizzo accettabile come punto di partenza: https, porta standard, senza credenziali. */
export function parseSafeUrl(raw: string, base?: URL): URL | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  return url;
}

/** Scarica un'immagine rispettando le regole sopra; lancia DownloadError se qualcosa non va. */
export async function safeDownload(
  raw: string,
  { maxBytes, timeoutMs }: { maxBytes: number; timeoutMs: number },
): Promise<DownloadedImage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let url = parseSafeUrl(raw);
    for (let hop = 0; ; hop++) {
      if (!url) throw new DownloadError("indirizzo non valido");
      const response = await request(url, controller.signal);
      const status = response.statusCode ?? 0;

      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        if (hop >= MAX_REDIRECTS) throw new DownloadError("troppi redirect");
        const location = response.headers.location;
        url = location ? parseSafeUrl(location, url) : null;
        continue;
      }
      if (status !== 200) {
        response.destroy();
        throw new DownloadError(`risposta ${status}`);
      }

      const declared = Number(response.headers["content-length"]);
      if (Number.isFinite(declared) && declared > maxBytes) {
        response.destroy();
        throw new DownloadError("immagine troppo grande");
      }
      const bytes = await readAll(response, maxBytes);
      const type = imageType(bytes);
      if (!type) throw new DownloadError("non è un'immagine");
      return { bytes, type };
    }
  } catch (error) {
    if (controller.signal.aborted) throw new DownloadError("tempo scaduto");
    throw error instanceof DownloadError ? error : new DownloadError(String(error));
  } finally {
    clearTimeout(timer);
  }
}

/** Risolve il nome, controlla tutti gli indirizzi e si collega al primo, verificando il certificato del nome. */
async function request(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(hostname)
    ? [{ address: hostname, family: net.isIP(hostname) }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
    throw new DownloadError("indirizzo non pubblico");
  }
  const { address, family } = addresses[0];

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: "https:",
        hostname,
        servername: net.isIP(hostname) ? undefined : hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        signal,
        // Collegamento all'indirizzo già controllato (niente seconda risoluzione del nome)
        lookup: (_host, options, callback) => {
          if ((options as { all?: boolean }).all) {
            (callback as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [
              { address, family },
            ]);
          } else {
            callback(null, address, family);
          }
        },
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; CleanFit/1.0)",
          Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        },
      },
      resolve,
    );
    req.on("error", reject);
    req.end();
  });
}

function readAll(response: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    response.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        response.destroy();
        reject(new DownloadError("immagine troppo grande"));
        return;
      }
      chunks.push(chunk);
    });
    response.on("end", () => resolve(Buffer.concat(chunks)));
    response.on("error", reject);
    // Collegamento chiuso prima della fine (timeout, rete): dopo "end" o un rifiuto non cambia niente
    response.on("close", () => reject(new DownloadError("download interrotto")));
  });
}

/** Tipo dell'immagine dai primi byte; undefined se non è un formato ammesso (SVG e HTML mai). */
export function imageType(bytes: Buffer): string | undefined {
  if (bytes.length < 12) return undefined;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (bytes.toString("latin1", 0, 4) === "GIF8") return "image/gif";
  if (bytes.toString("latin1", 4, 8) === "ftyp" && /^avi[fs]$/.test(bytes.toString("latin1", 8, 12))) return "image/avif";
  return undefined;
}
