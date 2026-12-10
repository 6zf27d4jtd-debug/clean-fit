import { timingSafeEqual } from "node:crypto";

/**
 * Chiamata una volta al giorno dal cron di Vercel (vercel.json) per tenere attivo il progetto gratuito di Supabase,
 * che va in pausa dopo 7 giorni senza attività. Legge una riga fissa con la funzione keepalive() (migrazione 0011).
 * Vercel firma la chiamata con `Authorization: Bearer <CRON_SECRET>`: senza la firma giusta non si tocca il database.
 * Nella stessa chiamata tiene attiva anche la chiave API di Brevo (touchBrevoKey).
 */
export async function GET(request: Request) {
  if (!isFromCron(request.headers.get("authorization"))) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ ok: false, error: "Supabase non configurato" }, { status: 500 });

  try {
    const response = await fetch(`${url}/rest/v1/rpc/keepalive`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      console.error("keepalive: risposta di Supabase", response.status);
      return Response.json({ ok: false, status: response.status }, { status: 502 });
    }
    const at: unknown = await response.json();
    console.log("keepalive: ok", at);
    const brevo = await touchBrevoKey();
    return Response.json({ ok: true, at, brevo });
  } catch (error) {
    console.error("keepalive: Supabase non raggiungibile", error);
    return Response.json({ ok: false }, { status: 502 });
  }
}

/**
 * Brevo disattiva le chiavi API dopo 90 giorni senza utilizzo, e le email delle richieste di accesso possono restare
 * ferme a lungo. Una lettura al giorno la tiene attiva: il riepilogo delle email transazionali dell'ultimo giorno
 * (non manda niente, non conta nelle 300 email al giorno; permesso "Email transazionali" della chiave).
 * Se non riesce il keepalive di Supabase resta valido: l'errore va solo nei log.
 */
async function touchBrevoKey(): Promise<"ok" | "assente" | number | "errore"> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!apiKey) return "assente";
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1", {
      headers: { "api-key": apiKey, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      console.log("keepalive brevo: ok");
      return "ok";
    }
    console.error("keepalive brevo: risposta", response.status);
    return response.status;
  } catch (error) {
    console.error("keepalive brevo: non raggiungibile", error);
    return "errore";
  }
}

/** Confronta la firma a tempo costante; senza CRON_SECRET configurato rifiuta sempre. */
function isFromCron(authorization: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorization);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
