import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

/**
 * Client Supabase che agisce come l'utente che chiama la route: il token arriva in `Authorization: Bearer …`, Supabase
 * lo verifica (getUser) e ogni funzione del database gira con i suoi permessi (RLS, auth.uid()). Nessuna chiave
 * service_role: il server non può fare niente che l'utente non possa fare.
 * Restituisce null se il token manca o non è valido.
 */
export async function supabaseAsUser(request: Request): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!url || !key || !token) return null;

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}
