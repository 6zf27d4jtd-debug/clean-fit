// Pezzi comuni alle funzioni del server di "Trova online" (/api/trova-online/*). Solo per il server: usa
// SERPAPI_KEY e LENS_SERVER_SECRET, variabili segrete di Vercel che non arrivano mai al telefono.

import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

/** Durata dei permessi di download dei risultati. */
const RESULT_TTL_MS = 15 * 60 * 1000;

export type LensConfig = { serpApiKey: string; secret: string };

/** Variabili del server; undefined se mancano (funzione non configurata). */
export function lensConfig(): LensConfig | undefined {
  const serpApiKey = process.env.SERPAPI_KEY;
  const secret = process.env.LENS_SERVER_SECRET;
  if (!serpApiKey || !secret || secret.length < 32) return undefined;
  return { serpApiKey, secret };
}

/**
 * Client Supabase con il token dell'utente (intestazione Authorization della richiesta): valgono le sue RLS e
 * auth.uid() nel database. Restituisce anche l'utente, verificato dal server di autenticazione di Supabase.
 */
export async function userClient(request: Request): Promise<{ supabase: SupabaseClient; user: User } | undefined> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token = request.headers.get("authorization")?.match(/^Bearer (\S{20,4096})$/)?.[1];
  if (!url || !key || !token) return undefined;
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return undefined;
  return { supabase, user: data.user };
}

/** Firma che lega un risultato (foto grande e miniatura) all'utente, con scadenza. */
export function signResult(secret: string, userId: string, image: string | null, thumbnail: string) {
  const exp = Date.now() + RESULT_TTL_MS;
  return { exp, sig: hmac(secret, userId, exp, image, thumbnail) };
}

export function verifyResult(
  secret: string,
  userId: string,
  { exp, sig, image, thumbnail }: { exp: number; sig: string; image: string | null; thumbnail: string },
) {
  if (!Number.isSafeInteger(exp) || exp < Date.now()) return false;
  const expected = Buffer.from(hmac(secret, userId, exp, image, thumbnail));
  const received = Buffer.from(sig);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

function hmac(secret: string, userId: string, exp: number, image: string | null, thumbnail: string) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["trova-online", userId, exp, image ?? "", thumbnail]))
    .digest("base64url");
}

/** Risposta JSON che non resta in nessuna cache. */
export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
