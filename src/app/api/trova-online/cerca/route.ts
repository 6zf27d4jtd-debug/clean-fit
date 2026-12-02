import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LENS_HOURLY,
  LENS_MAX_PHOTO_BYTES,
  LENS_MAX_QUERY_LENGTH,
  LENS_MAX_RESULTS,
  LENS_MONTHLY_GLOBAL,
  LENS_MONTHLY_PER_USER,
  type LensLimit,
  type LensResult,
  type LensSearchResponse,
} from "@/lib/lens-limits";
import { json, lensConfig, signResult, userClient } from "@/lib/server/lens";
import { parseSafeUrl } from "@/lib/server/safe-download";

export const maxDuration = 30;

const BUCKET = "capi";
/** Validità del link firmato con cui Google Lens scarica la foto. */
const SIGNED_URL_SECONDS = 300;
/** Lingua e paese della ricerca, dalla lingua dell'app. */
const MARKETS: Record<string, { hl: string; country: string }> = {
  it: { hl: "it", country: "it" },
  en: { hl: "en", country: "us" },
  es: { hl: "es", country: "es" },
  de: { hl: "de", country: "de" },
};

/**
 * Cerca un capo con Google Lens (SerpApi). Riceve dal telefono la foto ritoccata, il testo facoltativo
 * "Marca / codice articolo" e la lingua, con il token dell'utente.
 *
 * Ordine: utente → input → spazio nella cartella → limiti (riserva nel database) → foto temporanea nello Storage
 * con link firmato di 5 minuti → SerpApi → esito nel database. La foto temporanea si cancella sempre alla fine.
 */
export async function POST(request: Request) {
  const config = lensConfig();
  if (!config) return json({ status: "non_disponibile" } satisfies LensSearchResponse);

  const auth = await userClient(request);
  if (!auth) return json({ status: "errore" }, 401);
  const { supabase, user } = auth;

  // Input
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ status: "errore" }, 400);
  }
  const photo = form.get("foto");
  const query = cleanQuery(form.get("testo"));
  const market = MARKETS[String(form.get("lingua"))] ?? MARKETS.it;
  if (!(photo instanceof Blob) || photo.size === 0 || photo.size > LENS_MAX_PHOTO_BYTES || query === null) {
    return json({ status: "errore" }, 400);
  }
  const bytes = Buffer.from(await photo.arrayBuffer());
  if (!isJpegOrPng(bytes)) return json({ status: "errore" }, 400);

  // Cartella piena (limite di 650 file): la foto temporanea non si potrebbe caricare
  const room = await supabase.rpc("photo_folder_has_room");
  if (room.error) return json({ status: "errore" }, 502);
  if (room.data === false) return json({ status: "cartella_piena" } satisfies LensSearchResponse);

  // Limiti dell'app, nel database
  const reserved = await supabase.rpc("lens_reserve", {
    secret: config.secret,
    monthly_global: LENS_MONTHLY_GLOBAL,
    monthly_user: LENS_MONTHLY_PER_USER,
    hourly: LENS_HOURLY,
  });
  const reservation = (reserved.data as { search_id: string | null; blocked: LensLimit | null }[] | null)?.[0];
  if (reserved.error || !reservation) {
    console.error("trova-online: riserva non riuscita", reserved.error);
    return json({ status: "errore" }, 502);
  }
  if (reservation.blocked) return json({ status: "limite", limit: reservation.blocked } satisfies LensSearchResponse);
  const searchId = reservation.search_id!;

  let counted = false;
  const folder = `${user.id}/trova-online`;
  const tempPath = `${folder}/${randomUUID()}.jpg`;
  let uploaded = false;
  try {
    // Limiti di SerpApi (ricerche fatte anche fuori dall'app, mese che si azzera in un altro giorno)
    const accountLimit = await serpApiAccountLimit(config.serpApiKey);
    if (accountLimit) return json({ status: "limite", limit: accountLimit } satisfies LensSearchResponse);

    await removeLeftovers(supabase, folder);
    const upload = await supabase.storage
      .from(BUCKET)
      .upload(tempPath, bytes, { contentType: isPng(bytes) ? "image/png" : "image/jpeg", upsert: false });
    if (upload.error) {
      console.warn("trova-online: foto temporanea non caricata", upload.error.message);
      return json({ status: "cartella_piena" } satisfies LensSearchResponse);
    }
    uploaded = true;

    const signed = await supabase.storage.from(BUCKET).createSignedUrl(tempPath, SIGNED_URL_SECONDS);
    if (signed.error) throw signed.error;

    const params = new URLSearchParams({
      engine: "google_lens",
      type: "visual_matches",
      url: signed.data.signedUrl,
      hl: market.hl,
      country: market.country,
      api_key: config.serpApiKey,
    });
    if (query) params.set("q", query);
    const response = await fetch(`https://serpapi.com/search.json?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const body = (await response.json().catch(() => null)) as SerpApiResponse | null;

    // "Nessun risultato" conta come ricerca usata (prudenza, finché non verifichiamo cosa conta SerpApi);
    // gli errori veri (chiave, limiti, rete, risposta illeggibile) no.
    if (body?.error && /hasn.t returned any results/i.test(body.error)) {
      counted = true;
      return json({ status: "ok", results: [] } satisfies LensSearchResponse);
    }
    if (!response.ok || !body || body.error || body.search_metadata?.status === "Error") {
      console.error("trova-online: SerpApi", response.status, body?.error);
      if (response.status === 429) return json({ status: "limite", limit: "ora" } satisfies LensSearchResponse);
      return json({ status: "errore" } satisfies LensSearchResponse, 502);
    }
    counted = true;
    return json({ status: "ok", results: toResults(body, config.secret, user.id) } satisfies LensSearchResponse);
  } catch (error) {
    console.error("trova-online: ricerca non riuscita", error);
    return json({ status: "errore" } satisfies LensSearchResponse, 502);
  } finally {
    if (uploaded) {
      const removed = await supabase.storage.from(BUCKET).remove([tempPath]);
      if (removed.error) console.warn("trova-online: foto temporanea non rimossa", removed.error.message);
    }
    const settled = await supabase.rpc("lens_settle", { secret: config.secret, search: searchId, counted });
    if (settled.error) console.error("trova-online: esito non registrato", settled.error);
  }
}

type SerpApiMatch = {
  title?: unknown;
  link?: unknown;
  source?: unknown;
  thumbnail?: unknown;
  image?: unknown;
};
type SerpApiResponse = {
  error?: string;
  search_metadata?: { status?: string };
  visual_matches?: SerpApiMatch[];
};

function toResults(body: SerpApiResponse, secret: string, userId: string): LensResult[] {
  const results: LensResult[] = [];
  for (const match of Array.isArray(body.visual_matches) ? body.visual_matches : []) {
    const thumbnail = safeUrl(match.thumbnail);
    if (!thumbnail) continue;
    const image = safeUrl(match.image);
    results.push({
      title: text(match.title, 200),
      source: text(match.source, 80),
      link: safeUrl(match.link),
      thumbnail,
      image,
      ...signResult(secret, userId, image, thumbnail),
    });
    if (results.length >= LENS_MAX_RESULTS) break;
  }
  return results;
}

function safeUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2000) return null;
  return parseSafeUrl(value)?.href ?? null;
}

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Testo "Marca / codice articolo": spazi compattati, niente caratteri di controllo; null se troppo lungo. */
function cleanQuery(value: FormDataEntryValue | null) {
  if (value === null) return "";
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.length > LENS_MAX_QUERY_LENGTH ? null : cleaned;
}

function isPng(bytes: Buffer) {
  return bytes.length > 8 && bytes.readUInt32BE(0) === 0x89504e47;
}

function isJpegOrPng(bytes: Buffer) {
  return (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) || isPng(bytes);
}

/** Toglie le foto temporanee rimaste da ricerche interrotte (più vecchie di 2 minuti). */
async function removeLeftovers(supabase: SupabaseClient, folder: string) {
  const { data } = await supabase.storage.from(BUCKET).list(folder, { limit: 100 });
  const old = (data ?? [])
    .filter((file) => file.created_at && Date.now() - Date.parse(file.created_at) > 2 * 60 * 1000)
    .map((file) => `${folder}/${file.name}`);
  if (old.length) await supabase.storage.from(BUCKET).remove(old);
}

/**
 * Ricerche rimaste su SerpApi (Account API, gratuita e fuori dal conteggio). Se non risponde si va avanti:
 * i limiti dell'app restano comunque.
 */
async function serpApiAccountLimit(apiKey: string): Promise<LensLimit | undefined> {
  try {
    const response = await fetch(`https://serpapi.com/account.json?api_key=${encodeURIComponent(apiKey)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return undefined;
    const account = (await response.json()) as {
      total_searches_left?: number;
      this_hour_searches?: number;
      account_rate_limit_per_hour?: number;
    };
    if (typeof account.total_searches_left === "number" && account.total_searches_left <= 0) return "mese";
    if (
      typeof account.this_hour_searches === "number" &&
      typeof account.account_rate_limit_per_hour === "number" &&
      account.this_hour_searches >= account.account_rate_limit_per_hour
    ) {
      return "ora";
    }
  } catch (error) {
    console.warn("trova-online: Account API di SerpApi non raggiungibile", error);
  }
  return undefined;
}
