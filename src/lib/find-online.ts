// "Trova online" dal telefono: ricerche rimaste, ricerca con Google Lens e download della foto ufficiale.
// La chiave di SerpApi resta sul server (/api/trova-online/*): qui si manda solo il token dell'utente.

import {
  LENS_HOURLY,
  LENS_MONTHLY_GLOBAL,
  LENS_MONTHLY_PER_USER,
  type LensLimit,
  type LensResult,
  type LensSearchResponse,
} from "@/lib/lens-limits";
import { getSupabase } from "@/lib/supabase/client";
import type { Locale } from "@/i18n/locales";

/** Ricerche rimaste all'utente in questo mese, e il limite già raggiunto (se c'è). */
export type LensQuota = { remaining: number; blocked: LensLimit | null };

export async function fetchLensQuota(): Promise<LensQuota> {
  const { data, error } = await getSupabase().rpc("lens_usage");
  if (error) throw error;
  const usage = (data as { user_month: number; global_month: number; last_hour: number }[])[0];
  const remaining = Math.max(
    0,
    Math.min(LENS_MONTHLY_PER_USER - usage.user_month, LENS_MONTHLY_GLOBAL - usage.global_month),
  );
  const blocked: LensLimit | null =
    usage.global_month >= LENS_MONTHLY_GLOBAL
      ? "mese"
      : usage.user_month >= LENS_MONTHLY_PER_USER
        ? "persona"
        : usage.last_hour >= LENS_HOURLY
          ? "ora"
          : null;
  return { remaining, blocked };
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessione assente");
  return { Authorization: `Bearer ${token}` };
}

/** Cerca il capo dalla foto (JPEG ritoccato) e dal testo facoltativo "Marca / codice articolo". */
export async function searchOnline(photo: Blob, query: string, locale: Locale, signal?: AbortSignal) {
  const form = new FormData();
  form.set("foto", photo, "capo.jpg");
  form.set("testo", query.trim());
  form.set("lingua", locale);
  const response = await fetch("/api/trova-online/cerca", {
    method: "POST",
    headers: await authHeader(),
    body: form,
    signal,
  });
  const body = (await response.json().catch(() => null)) as LensSearchResponse | null;
  return body ?? ({ status: "errore" } as const);
}

/** Foto ufficiale di un risultato, scaricata dal server. `reduced`: è la miniatura (la foto grande non c'era). */
export async function downloadOfficialPhoto(result: LensResult, signal?: AbortSignal) {
  const response = await fetch("/api/trova-online/foto", {
    method: "POST",
    headers: { ...(await authHeader()), "Content-Type": "application/json" },
    body: JSON.stringify({ image: result.image, thumbnail: result.thumbnail, exp: result.exp, sig: result.sig }),
    signal,
  });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
    throw new Error(`Foto non scaricata (${response.status})`);
  }
  const blob = await response.blob();
  const extension = blob.type.split("/")[1] ?? "jpg";
  return {
    file: new File([blob], `foto-ufficiale.${extension}`, { type: blob.type }),
    reduced: response.headers.get("X-Foto-Ridotta") === "1",
  };
}

/**
 * Marca proposta dal testo cercato: le parole prima del primo codice (una parola con cifre).
 * "GAP 123456" → "GAP". Resta modificabile nei dettagli.
 */
export function brandFromQuery(query: string) {
  const words = query.trim().split(/\s+/);
  const firstCode = words.findIndex((word) => /\d/.test(word));
  return (firstCode === -1 ? words : words.slice(0, firstCode)).join(" ").slice(0, 60);
}
