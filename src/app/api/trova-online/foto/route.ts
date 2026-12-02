import { json, lensConfig, userClient, verifyResult } from "@/lib/server/lens";
import { DownloadError, parseSafeUrl, safeDownload } from "@/lib/server/safe-download";

export const maxDuration = 30;

/** Sotto il limite di 4,5 MB delle risposte delle funzioni di Vercel. */
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

/**
 * Scarica la foto ufficiale di un risultato di "Trova online" e la passa al telefono, senza salvarla da nessuna parte.
 * Accetta solo risultati firmati dalla ricerca per lo stesso utente (15 minuti): il server non scarica indirizzi
 * qualsiasi. Prova la foto grande, poi la miniatura (intestazione X-Foto-Ridotta: 1).
 */
export async function POST(request: Request) {
  const config = lensConfig();
  if (!config) return json({ status: "non_disponibile" }, 503);

  const auth = await userClient(request);
  if (!auth) return json({ status: "errore" }, 401);

  const body = (await request.json().catch(() => null)) as {
    image?: unknown;
    thumbnail?: unknown;
    exp?: unknown;
    sig?: unknown;
  } | null;
  const image = typeof body?.image === "string" ? body.image : null;
  const thumbnail = typeof body?.thumbnail === "string" ? body.thumbnail : null;
  const exp = typeof body?.exp === "number" ? body.exp : NaN;
  const sig = typeof body?.sig === "string" ? body.sig : "";
  if (!thumbnail || !verifyResult(config.secret, auth.user.id, { exp, sig, image, thumbnail })) {
    return json({ status: "errore" }, 403);
  }

  const candidates = [image, thumbnail].filter((url): url is string => !!url && !!parseSafeUrl(url));
  for (const url of candidates) {
    try {
      const { bytes, type } = await safeDownload(url, { maxBytes: MAX_BYTES, timeoutMs: TIMEOUT_MS });
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": type,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Foto-Ridotta": url === image ? "0" : "1",
        },
      });
    } catch (error) {
      console.warn("trova-online: foto non scaricata", error instanceof DownloadError ? error.message : error);
    }
  }
  return json({ status: "errore" }, 502);
}
