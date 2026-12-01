"use client";

import { useEffect, useState } from "react";
import { useUser } from "@/components/auth-provider";
import { useT } from "@/i18n/language";
import { DELETION_EVENT, runAccountDeletion, type DeletionStep } from "@/lib/account-deletion";
import { QUERIES } from "@/lib/queries";
import { getSupabase } from "@/lib/supabase/client";

const sectionTitle = "text-[13px] font-medium tracking-wide text-muted uppercase";

export function RecentDaysSetting() {
  const userId = useUser()?.id;
  const t = useT();
  const [days, setDays] = useState<number | null>(null);

  useEffect(() => {
    if (!userId) return;
    getSupabase()
      .from(QUERIES.profileRecentDays.table)
      .select(QUERIES.profileRecentDays.select)
      .eq("id", userId)
      .single()
      .then(({ data }) => setDays(data?.recent_days ?? 7));
  }, [userId]);

  async function change(delta: number) {
    if (days === null || !userId) return;
    const next = Math.min(90, Math.max(0, days + delta));
    setDays(next);
    await getSupabase().from("profiles").update({ recent_days: next }).eq("id", userId);
  }

  return (
    <section className="mt-10 space-y-3">
      <h2 className={sectionTitle}>{t.nav.outfit}</h2>
      <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
        <p className="text-[15px] leading-snug">
          {t.profilo.nonRiproporre}
          <span className="font-semibold">{days === null ? "…" : t.profilo.giorni(days)}</span>
        </p>
        <div className="flex shrink-0 gap-1">
          {[-1, 1].map((delta) => (
            <button
              key={delta}
              type="button"
              aria-label={delta < 0 ? t.profilo.menoGiorni : t.profilo.piuGiorni}
              disabled={days === null}
              onClick={() => change(delta)}
              className="size-11 rounded-full bg-surface-muted text-[20px] font-medium active:scale-95 disabled:opacity-40"
            >
              {delta < 0 ? "−" : "+"}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AccountSection() {
  const user = useUser();
  const t = useT();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<DeletionStep | null>(null);

  async function signOut() {
    setPending(true);
    await getSupabase().auth.signOut();
  }

  async function deleteAccount() {
    if (!user) return;
    setPending(true);
    setError(null);
    try {
      // Foto, poi account (src/lib/account-deletion.ts). Alla fine l'uscita dall'account porta su Accedi.
      await runAccountDeletion(setStep);
    } catch (failure) {
      console.warn("Eliminazione dell'account non completata", failure);
      setPending(false);
      setStep(null);
      // Se l'eliminazione era già avviata, la schermata di ripresa la porta a termine (anche alla prossima apertura)
      window.dispatchEvent(new Event(DELETION_EVENT));
      setError(t.profilo.eliminazioneNonRiuscita);
    }
  }

  return (
    <section className="mt-10 space-y-3">
      <h2 className={sectionTitle}>{t.profilo.account}</h2>
      <div className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
        <p className="text-[13px] text-muted">{t.profilo.accessoCome}</p>
        <p className="truncate text-[15px] font-medium">{user?.email}</p>
      </div>

      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="h-13 w-full rounded-2xl bg-surface text-[17px] font-medium ring-1 ring-line active:scale-[0.98] disabled:opacity-50"
      >
        {t.profilo.esci}
      </button>

      {confirmingDelete ? (
        <div className="space-y-3 rounded-2xl bg-red-500/10 p-4">
          <p className="text-[15px] leading-snug">
            {t.profilo.eliminaAvviso}
          </p>
          {error && <p className="text-[15px] text-red-600 dark:text-red-400">{error}</p>}
          {pending && <p className="text-[14px] text-muted">{t.eliminazione.nonChiudere}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              disabled={pending}
              className="h-12 rounded-xl bg-surface text-[15px] font-medium ring-1 ring-line disabled:opacity-50"
            >
              {t.comune.annulla}
            </button>
            <button
              type="button"
              onClick={deleteAccount}
              disabled={pending}
              className="h-12 rounded-xl bg-red-600 text-[15px] font-semibold text-white disabled:opacity-50"
            >
              {pending ? t.eliminazione.passi[step ?? "foto"] : t.profilo.eliminaTutto}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          className="h-13 w-full rounded-2xl text-[17px] font-medium text-red-600 active:scale-[0.98] dark:text-red-400"
        >
          {t.profilo.eliminaAccount}
        </button>
      )}
    </section>
  );
}
