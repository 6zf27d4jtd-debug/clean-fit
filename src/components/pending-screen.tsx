"use client";

import { useEffect, useState } from "react";
import { notifyAdmin } from "@/lib/access-requests";
import { getSupabase } from "@/lib/supabase/client";
import { useT } from "@/i18n/language";

/**
 * Account registrato con un invito Passaparola e non ancora approvato (migrazione 0016). Copre tutta l'app: il
 * database comunque non gli fa leggere né scrivere niente. Si può uscire, controllare di nuovo o eliminare la
 * richiesta (l'account viene cancellato).
 */
export function PendingScreen({ email, onRecheck }: { email: string | undefined; onRecheck: () => Promise<void> }) {
  const t = useT();
  const a = t.attesa;
  const [busy, setBusy] = useState<"controllo" | "eliminazione" | "uscita" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Avvisa l'amministratore: il database manda l'email una volta sola (e al massimo 20 al giorno per tutti)
  useEffect(() => {
    notifyAdmin().catch((error) => console.warn("Notifica all'amministratore non riuscita", error));
  }, []);

  async function recheck() {
    setBusy("controllo");
    setMessage(null);
    await onRecheck();
    // Se è approvato la schermata sparisce; altrimenti lo si dice
    setBusy(null);
    setMessage(a.ancoraInAttesa);
  }

  async function signOut() {
    setBusy("uscita");
    await getSupabase().auth.signOut();
  }

  async function withdraw() {
    if (!window.confirm(a.eliminaConferma)) return;
    setBusy("eliminazione");
    setMessage(null);
    const supabase = getSupabase();
    const { error } = await supabase.rpc("withdraw_access_request");
    if (error) {
      console.warn("Richiesta non eliminata", error);
      setBusy(null);
      setMessage(a.nonEliminata);
      return;
    }
    // L'account non esiste più: si esce solo da questo telefono (il server non ha più la sessione)
    await supabase.auth.signOut({ scope: "local" });
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby="attesa-titolo"
      aria-describedby="attesa-testo"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-background px-8 text-center"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <h1 id="attesa-titolo" className="text-[22px] font-semibold">
        {a.titolo}
      </h1>
      <p id="attesa-testo" className="max-w-xs text-[15px] leading-snug text-muted">
        {a.testo}
      </p>
      {email && <p className="max-w-xs truncate text-[14px] text-muted">{a.account(email)}</p>}

      <div className="mt-4 w-full max-w-xs space-y-3">
        <button
          type="button"
          onClick={recheck}
          disabled={!!busy}
          className="h-13 w-full rounded-2xl bg-foreground text-[17px] font-semibold text-background disabled:opacity-40"
        >
          {busy === "controllo" ? t.comune.attendi : a.controlla}
        </button>
        <button
          type="button"
          onClick={signOut}
          disabled={!!busy}
          className="h-13 w-full rounded-2xl bg-surface-muted text-[16px] font-medium disabled:opacity-40"
        >
          {a.esci}
        </button>
        <button
          type="button"
          onClick={withdraw}
          disabled={!!busy}
          className="h-11 w-full text-[15px] font-medium text-muted disabled:opacity-40"
        >
          {busy === "eliminazione" ? t.comune.attendi : a.elimina}
        </button>
      </div>

      {message && (
        <p role="status" className="max-w-xs text-[14px] text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
