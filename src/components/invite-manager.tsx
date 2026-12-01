"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useUser } from "@/components/auth-provider";
import { BottomSheet, SheetButton } from "@/components/bottom-sheet";
import { PlusIcon } from "@/components/icons";
import { getSupabase } from "@/lib/supabase/client";
import type { Messages } from "@/i18n/it";
import { useLanguage, useT } from "@/i18n/language";
import { INTL_LOCALES, type Locale } from "@/i18n/locales";

/** Una riga di list_invites (migrazione 0008). */
type Invite = {
  code: string;
  max_uses: number | null;
  uses: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  used_by: { email: string; at: string; confirmed: boolean }[];
};

type Status = "attesa" | "usato" | "scaduto" | "disattivato";

function statusOf(invite: Invite): Status {
  if (invite.max_uses !== null && invite.uses >= invite.max_uses) return "usato";
  if (invite.revoked_at) return "disattivato";
  if (invite.expires_at && new Date(invite.expires_at) <= new Date()) return "scaduto";
  return "attesa";
}

const formatDay = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleDateString(INTL_LOCALES[locale], { day: "numeric", month: "long" });

/** Data in formato breve nella lingua dell'app. */
function useFormatDay() {
  const { locale } = useLanguage();
  return (iso: string) => formatDay(iso, locale);
}

function inviteUrl(code: string) {
  return `${window.location.origin}/i/${code}`;
}

/**
 * Apre il pannello Condividi del telefono; dove non c'è (es. sul Mac) copia il link.
 * Restituisce "copiato" se il link è stato copiato, così la pagina può dirlo.
 */
async function shareInvite(invite: Pick<Invite, "code" | "expires_at">, t: Messages, locale: Locale) {
  const url = inviteUrl(invite.code);
  const text = t.inviti.testo(invite.expires_at ? formatDay(invite.expires_at, locale) : null);
  if (navigator.share) {
    try {
      await navigator.share({ title: t.inviti.titoloCondivisione, text, url });
      return "condiviso";
    } catch (error) {
      // Chiuso senza condividere, oppure Safari non lo apre dopo un'attesa: resta il pulsante "Condividi"
      if ((error as Error).name === "AbortError" || (error as Error).name === "NotAllowedError") return "annullato";
    }
  }
  await navigator.clipboard.writeText(url);
  return "copiato";
}

export function InviteManager() {
  const userId = useUser()?.id;
  // Le pagine restano montate anche cambiando account: con un altro utente si riparte da zero
  return userId ? <Invites key={userId} userId={userId} /> : null;
}

function Invites({ userId }: { userId: string }) {
  const t = useT();
  const v = t.inviti;
  const { locale } = useLanguage();
  const day = useFormatDay();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<Invite | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await getSupabase().rpc("list_invites");
    if (error) return setError(v.errore);
    setError(null);
    setInvites(data as Invite[]);
  }, [v]);

  useEffect(() => {
    getSupabase()
      .rpc("is_admin")
      .then(({ data, error }) => {
        if (error) return setError(v.errore);
        setAdmin(data === true);
        if (data === true) load();
      });
  }, [userId, load, v]);

  async function share(invite: Pick<Invite, "code" | "expires_at">) {
    try {
      if ((await shareInvite(invite, t, locale)) === "copiato") setCopied(invite.code);
    } catch {
      setError(v.nonCondiviso);
    }
  }

  async function create() {
    setCreating(true);
    setError(null);
    setCopied(null);
    const { data, error } = await getSupabase().rpc("create_invite").single<Pick<Invite, "code" | "expires_at">>();
    setCreating(false);
    if (error || !data) return setError(v.nonCreato);
    await load();
    await share(data);
  }

  if (admin === false) {
    return <p className="text-[15px] text-muted">{v.nonDisponibile}</p>;
  }

  const pending = invites?.filter((invite) => statusOf(invite) === "attesa") ?? [];
  const others = invites?.filter((invite) => statusOf(invite) !== "attesa") ?? [];

  return (
    <div className="space-y-8 pb-6">
      <div className="space-y-2">
        <button
          type="button"
          onClick={create}
          disabled={!invites || creating}
          className="flex h-13 w-full items-center justify-center gap-1.5 rounded-2xl bg-foreground text-[16px] font-semibold text-background transition active:scale-[0.98] disabled:opacity-50"
        >
          <PlusIcon width={20} height={20} />
          {creating ? t.comune.attendi : v.nuovo}
        </button>
        <p className="text-center text-[13px] text-muted">{v.nota}</p>
      </div>

      {error && (
        <p role="alert" className="text-center text-[14px] text-muted">
          {error}
        </p>
      )}

      {invites === null && !error ? (
        <div className="h-32 animate-pulse rounded-3xl bg-surface-muted" />
      ) : (
        invites && (
          <>
            <InviteList title={v.inAttesa} empty={v.nessunoInAttesa}>
              {pending.map((invite) => (
                <li key={invite.code} className="px-5 py-3">
                  <p className="font-mono text-[15px] tracking-wide">{invite.code}</p>
                  <p className="text-[13px] text-muted">
                    {v.creato(day(invite.created_at))}
                    {invite.expires_at && ` · ${v.scade(day(invite.expires_at))}`}
                  </p>
                  {copied === invite.code && <p className="mt-1 text-[13px] font-medium">{v.copiato}</p>}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => share(invite)}
                      className="h-11 flex-1 rounded-xl bg-surface-muted text-[15px] font-medium"
                    >
                      {v.condividi}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisabling(invite)}
                      className="h-11 flex-1 rounded-xl text-[15px] font-medium text-muted ring-1 ring-line"
                    >
                      {v.disattiva}
                    </button>
                  </div>
                </li>
              ))}
            </InviteList>

            <InviteList title={v.chiusi} empty={v.nessunoChiuso}>
              {others.map((invite) => (
                <li key={invite.code} className="px-5 py-3">
                  <p className="font-mono text-[15px] tracking-wide text-muted">{invite.code}</p>
                  <ClosedInvite invite={invite} />
                </li>
              ))}
            </InviteList>
          </>
        )
      )}

      {disabling && (
        <BottomSheet label={v.disattivaInvito} onClose={() => setDisabling(null)}>
          <DisableSheet
            invite={disabling}
            onClose={() => setDisabling(null)}
            onDone={async () => {
              setDisabling(null);
              await load();
            }}
          />
        </BottomSheet>
      )}
    </div>
  );
}

function InviteList({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-[13px] font-medium tracking-wide text-muted uppercase">{title}</h2>
      {children.length ? (
        <ul className="divide-y divide-line rounded-3xl bg-surface ring-1 ring-line">{children}</ul>
      ) : (
        <p className="text-[15px] text-muted">{empty}</p>
      )}
    </section>
  );
}

function ClosedInvite({ invite }: { invite: Invite }) {
  const t = useT();
  const v = t.inviti;
  const day = useFormatDay();
  const status = statusOf(invite);
  return (
    <div className="text-[13px] text-muted">
      {invite.used_by.map((user) => (
        <p key={user.email + user.at} className="break-all">
          {v.usatoDa}
          <span className="font-medium text-foreground">{user.email}</span>
          {v.usatoIl(day(user.at))}
          {!user.confirmed && v.nonConfermata}
        </p>
      ))}
      {status === "scaduto" && invite.expires_at && <p>{v.scaduto(day(invite.expires_at))}</p>}
      {status === "disattivato" && invite.revoked_at && <p>{v.disattivato(day(invite.revoked_at))}</p>}
    </div>
  );
}

function DisableSheet({ invite, onClose, onDone }: { invite: Invite; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const v = t.inviti;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function disable() {
    setPending(true);
    setMessage(null);
    const { error } = await getSupabase().rpc("disable_invite", { invite: invite.code });
    setPending(false);
    if (error) return setMessage(v.nonDisattivato);
    onDone();
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[20px] font-semibold">{v.disattivareDomanda}</h2>
        <p className="mt-1 text-[15px] text-muted">
          {v.disattivaPrima}
          <span className="font-mono">{invite.code}</span>
          {v.disattivaDopo}
        </p>
      </div>
      {message && (
        <p role="alert" className="text-[14px] text-muted">
          {message}
        </p>
      )}
      <div className="space-y-2">
        <SheetButton primary onClick={disable} disabled={pending}>
          {pending ? t.comune.attendi : v.disattiva}
        </SheetButton>
        <SheetButton onClick={onClose} disabled={pending}>
          {t.comune.annulla}
        </SheetButton>
      </div>
    </div>
  );
}
