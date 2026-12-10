import { getSupabase } from "@/lib/supabase/client";

/** Risposta di /api/richieste/approva. welcome: benvenuto inviato, oltre il limite giornaliero (50) o non partito. */
export type ApproveResult = { approved: true; welcome: "inviata" | "limite" | "errore" } | { approved: false };

/** Token della sessione per le route del server, che lo verificano e agiscono come questo utente. */
async function authHeaders() {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessione assente");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

/**
 * Dalla schermata di attesa: chiede al server di avvisare l'amministratore. È il database a decidere se mandare
 * l'email (una volta sola per richiesta, al massimo 20 al giorno): chiamarla più volte non fa danni.
 */
export async function notifyAdmin() {
  const response = await fetch("/api/richieste/notifica", { method: "POST", headers: await authHeaders() });
  if (!response.ok) throw new Error(`Notifica non riuscita (${response.status})`);
}

/** Approva una richiesta (solo amministratori, controllato nel database) e manda il benvenuto. */
export async function approveAccessRequest(userId: string): Promise<ApproveResult> {
  const response = await fetch("/api/richieste/approva", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ userId }),
  });
  const result = (await response.json().catch(() => ({ approved: false }))) as ApproveResult;
  return response.ok ? result : { approved: false };
}
