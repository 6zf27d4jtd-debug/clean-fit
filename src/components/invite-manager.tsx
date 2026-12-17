"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useUser } from "@/components/auth-provider";
import { BottomSheet, SheetButton } from "@/components/bottom-sheet";
import { PlusIcon } from "@/components/icons";
import { approveAccessRequest } from "@/lib/access-requests";
import { getSupabase } from "@/lib/supabase/client";
import type { Messages } from "@/i18n/it";
import { useLanguage, useT } from "@/i18n/language";
import { INTL_LOCALES, type Locale } from "@/i18n/locales";

type InviteKind = "personale" | "passaparola";
type UserStatus = "non_verificato" | "in_attesa" | "approvato";

/** Una riga di list_invites (migrazioni 0008 e 0016). */
type Invite = {
  code: string;
  kind: InviteKind;
  max_uses: number | null;
  uses: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  used_by: { email: string; at: string; confirmed: boolean; status: UserStatus }[];
};

/** Una riga di list_access_requests (migrazione 0016): account in attesa con l'email verificata. */
type AccessRequest = { user_id: string; email: string; invite_code: string; requested_at: string };

/** Limiti del Passaparola, uguali a quelli di create_invite e della tabella invite_codes (migrazione 0016). */
const USES = { min: 1, max: 50, default: 20 };
const DAYS = { min: 1, max: 90, default: 30 };

type Status = "attivo" | "usato" | "scaduto" | "disattivato";

function statusOf(invite: Invite): Status {
  if (invite.max_uses !== null && invite.uses >= invite.max_uses) return "usato";
  if (invite.revoked_at) return "disattivato";
  if (invite.expires_at && new Date(invite.expires_at) <= new Date()) return "scaduto";
  return "attivo";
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
 * Apre il pannello Condividi del telefono; dove non c'è (es. sul Mac) copia messaggio e link.
 * Restituisce "copiato" se il link è stato copiato, così la pagina può dirlo.
 */
async function shareInvite(invite: Pick<Invite, "code" | "kind" | "expires_at">, t: Messages, locale: Locale) {
  const url = inviteUrl(invite.code);
  const expiry = invite.expires_at ? formatDay(invite.expires_at, locale) : null;
  const intro = invite.kind === "passaparola" ? t.inviti.testoPassaparola(expiry) : t.inviti.testo(expiry);
  // Il link sta dentro il testo: così WhatsApp, "Copia" del pannello e la copia sul Mac hanno tutti messaggio e link
  const text = `${intro}\n\n${url}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: t.inviti.titoloCondivisione, text });
      return "condiviso";
    } catch (error) {
      // Chiuso senza condividere, oppure Safari non lo apre dopo un'attesa: resta il pulsante "Condividi"
      if ((error as Error).name === "AbortError" || (error as Error).name === "NotAllowedError") return "annullato";
    }
  }
  await navigator.clipboard.writeText(text);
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
  const [requests, setRequests] = useState<AccessRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<Invite | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const [invitesResult, requestsResult] = await Promise.all([
      supabase.rpc("list_invites"),
      supabase.rpc("list_access_requests"),
    ]);
    if (invitesResult.error || requestsResult.error) return setError(v.errore);
    setError(null);
    setInvites(invitesResult.data as Invite[]);
    setRequests(requestsResult.data as AccessRequest[]);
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

  async function share(invite: Pick<Invite, "code" | "kind" | "expires_at">) {
    try {
      if ((await shareInvite(invite, t, locale)) === "copiato") setCopied(invite.code);
    } catch {
      setError(v.nonCondiviso);
    }
  }

  if (admin === false) {
    return <p className="text-[15px] text-muted">{v.nonDisponibile}</p>;
  }

  const active = invites?.filter((invite) => statusOf(invite) === "attivo") ?? [];
  const others = invites?.filter((invite) => statusOf(invite) !== "attivo") ?? [];

  return (
    <div className="space-y-8 pb-6">
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            setCopied(null);
            setCreating(true);
          }}
          disabled={!invites}
          className="flex h-13 w-full items-center justify-center gap-1.5 rounded-2xl bg-foreground text-[16px] font-semibold text-background transition active:scale-[0.98] disabled:opacity-50"
        >
          <PlusIcon width={20} height={20} />
          {v.nuovo}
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
        invites &&
        requests && (
          <>
            <Requests requests={requests} onChanged={load} />

            <InviteList title={v.attivi} empty={v.nessunoAttivo}>
              {active.map((invite) => (
                <li key={invite.code} className="px-5 py-3">
                  <InviteHeader invite={invite} />
                  <p className="text-[13px] text-muted">
                    {v.creato(day(invite.created_at))}
                    {invite.expires_at && ` · ${v.scade(day(invite.expires_at))}`}
                  </p>
                  <Registered invite={invite} />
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
                  <InviteHeader invite={invite} muted />
                  <Registered invite={invite} />
                  <ClosedReason invite={invite} />
                </li>
              ))}
            </InviteList>
          </>
        )
      )}

      {creating && (
        <BottomSheet label={v.nuovo} onClose={() => setCreating(false)}>
          <NewInviteSheet
            onClose={() => setCreating(false)}
            onCreated={async (invite) => {
              setCreating(false);
              await load();
              await share(invite);
            }}
          />
        </BottomSheet>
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

/** Codice, tipo e usi (es. 3/20). */
function InviteHeader({ invite, muted }: { invite: Invite; muted?: boolean }) {
  const v = useT().inviti;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <p className={`font-mono text-[15px] tracking-wide ${muted ? "text-muted" : ""}`}>{invite.code}</p>
      <p className="shrink-0 text-[13px] text-muted">
        {v.tipi[invite.kind]}
        {invite.max_uses !== null && ` · ${v.usi(invite.uses, invite.max_uses)}`}
      </p>
    </div>
  );
}

/** Chi si è registrato con l'invito, con lo stato dell'account se non è già dentro. */
function Registered({ invite }: { invite: Invite }) {
  const v = useT().inviti;
  const day = useFormatDay();
  if (!invite.used_by.length) return null;
  return (
    <div className="mt-1 text-[13px] text-muted">
      {invite.used_by.map((user) => (
        <p key={user.email + user.at} className="break-all">
          {v.usatoDa}
          <span className="font-medium text-foreground">{user.email}</span>
          {v.usatoIl(day(user.at))}
          {user.status !== "approvato" && ` · ${v.stati[user.status]}`}
        </p>
      ))}
    </div>
  );
}

function ClosedReason({ invite }: { invite: Invite }) {
  const v = useT().inviti;
  const day = useFormatDay();
  const status = statusOf(invite);
  return (
    <div className="text-[13px] text-muted">
      {status === "scaduto" && invite.expires_at && <p>{v.scaduto(day(invite.expires_at))}</p>}
      {status === "disattivato" && invite.revoked_at && <p>{v.disattivato(day(invite.revoked_at))}</p>}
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

/**
 * Richieste di chi si è registrato con un Passaparola (email verificata): Approva o Rifiuta. Approvare fa entrare
 * l'account; rifiutare lo elimina (dopo una conferma). I controlli sono nel database (solo amministratori).
 */
function Requests({ requests, onChanged }: { requests: AccessRequest[]; onChanged: () => Promise<void> }) {
  const t = useT();
  const v = t.inviti;
  const day = useFormatDay();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Dal link della notifica (/invita#richieste): la sezione compare dopo il caricamento, il browser da solo non ci va
  useEffect(() => {
    if (window.location.hash === "#richieste") document.getElementById("richieste")?.scrollIntoView();
  }, []);

  async function approve(request: AccessRequest) {
    setBusy(request.user_id);
    setMessage(null);
    // Dal server: approva come questo amministratore (controllo nel database) e manda il benvenuto
    const result = await approveAccessRequest(request.user_id).catch(() => ({ approved: false }) as const);
    setBusy(null);
    if (!result.approved) return setMessage(v.nonApprovata);
    setMessage(v.approvata[result.welcome](request.email));
    await onChanged();
  }

  async function reject(request: AccessRequest) {
    if (!window.confirm(v.rifiutaConferma(request.email))) return;
    setBusy(request.user_id);
    setMessage(null);
    const { error } = await getSupabase().rpc("reject_request", { target: request.user_id });
    setBusy(null);
    if (error) return setMessage(v.nonRifiutata);
    setMessage(v.rifiutata(request.email));
    await onChanged();
  }

  return (
    // id: la notifica via email porta qui (/invita#richieste)
    <section id="richieste" className="scroll-mt-6 space-y-3">
      <h2 className="text-[13px] font-medium tracking-wide text-muted uppercase">{v.richieste}</h2>
      {requests.length ? (
        <ul className="divide-y divide-line rounded-3xl bg-surface ring-1 ring-line">
          {requests.map((request) => (
            <li key={request.user_id} className="px-5 py-3">
              <p className="text-[15px] font-medium break-all">{request.email}</p>
              <p className="text-[13px] text-muted">
                {v.richiestaDel(day(request.requested_at))} · <span className="font-mono">{request.invite_code}</span>
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => approve(request)}
                  disabled={!!busy}
                  className="h-11 flex-1 rounded-xl bg-foreground text-[15px] font-semibold text-background disabled:opacity-40"
                >
                  {busy === request.user_id ? t.comune.attendi : v.approva}
                </button>
                <button
                  type="button"
                  onClick={() => reject(request)}
                  disabled={!!busy}
                  className="h-11 flex-1 rounded-xl text-[15px] font-medium text-muted ring-1 ring-line disabled:opacity-40"
                >
                  {v.rifiuta}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-muted">{v.nessunaRichiesta}</p>
      )}
      {message && (
        <p role="status" className="text-[14px] text-muted">
          {message}
        </p>
      )}
    </section>
  );
}

/** Pannello "Nuovo invito": Personale (come prima) o Passaparola con usi e giorni. */
function NewInviteSheet({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (invite: Pick<Invite, "code" | "kind" | "expires_at">) => void;
}) {
  const t = useT();
  const v = t.inviti;
  const [kind, setKind] = useState<InviteKind>("personale");
  const [uses, setUses] = useState(String(USES.default));
  const [days, setDays] = useState(String(DAYS.default));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const usesValue = Number(uses);
  const daysValue = Number(days);
  const usesOk = Number.isInteger(usesValue) && usesValue >= USES.min && usesValue <= USES.max;
  const daysOk = Number.isInteger(daysValue) && daysValue >= DAYS.min && daysValue <= DAYS.max;
  const valid = kind === "personale" || (usesOk && daysOk);

  async function create() {
    if (!valid || pending) return;
    setPending(true);
    setMessage(null);
    const { data, error } = await getSupabase()
      .rpc(
        "create_invite",
        kind === "personale"
          ? { invite_kind: "personale" }
          : { invite_kind: "passaparola", use_limit: usesValue, valid_days: daysValue },
      )
      .single<Pick<Invite, "code" | "kind" | "expires_at">>();
    setPending(false);
    if (error || !data) {
      const hint = (error as { hint?: string } | null)?.hint;
      return setMessage(hint === "limite_usi" ? v.limiteUsi : hint === "limite_giorni" ? v.limiteGiorni : v.nonCreato);
    }
    onCreated(data);
  }

  return (
    <div className="space-y-5">
      <h2 className="text-[20px] font-semibold">{v.nuovo}</h2>

      <div role="radiogroup" aria-label={v.tipo} className="space-y-2">
        {(["personale", "passaparola"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={kind === option}
            onClick={() => setKind(option)}
            className={`w-full rounded-2xl px-4 py-3 text-left ${
              kind === option ? "bg-foreground text-background" : "bg-surface ring-1 ring-line"
            }`}
          >
            <span className="block text-[16px] font-semibold">{v.tipi[option]}</span>
            <span className={`block text-[13px] ${kind === option ? "opacity-80" : "text-muted"}`}>
              {v.tipiNota[option]}
            </span>
          </button>
        ))}
      </div>

      {kind === "passaparola" && (
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label={v.usiMassimi}
            hint={v.daA(USES.min, USES.max)}
            value={uses}
            onChange={setUses}
            invalid={!usesOk}
          />
          <NumberField
            label={v.giorni}
            hint={v.daA(DAYS.min, DAYS.max)}
            value={days}
            onChange={setDays}
            invalid={!daysOk}
          />
        </div>
      )}

      {message && (
        <p role="alert" className="text-[14px] text-muted">
          {message}
        </p>
      )}

      <div className="space-y-2">
        <SheetButton primary onClick={create} disabled={!valid || pending}>
          {pending ? t.comune.attendi : v.creaCondividi}
        </SheetButton>
        <SheetButton onClick={onClose} disabled={pending}>
          {t.comune.annulla}
        </SheetButton>
      </div>
    </div>
  );
}

function NumberField({
  label,
  hint,
  value,
  onChange,
  invalid,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
        className={`h-13 w-full rounded-2xl bg-surface px-4 text-[16px] outline-none focus:ring-2 focus:ring-foreground ${
          invalid ? "ring-2 ring-foreground" : "ring-1 ring-line"
        }`}
      />
      <span className={`mt-1 block text-[12px] ${invalid ? "font-medium text-foreground" : "text-muted"}`}>{hint}</span>
    </label>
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
