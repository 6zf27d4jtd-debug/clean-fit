import { requestNotification } from "@/lib/server/access-emails";
import { sendEmail } from "@/lib/server/brevo";
import { supabaseAsUser } from "@/lib/server/supabase-user";

/**
 * Notifica all'amministratore per una nuova richiesta di accesso (migrazione 0016). La chiama la schermata di attesa
 * con il token di chi aspetta. Decide il database (claim_request_notification, come quell'utente): una sola email
 * per richiesta, solo con l'email verificata, al massimo 20 al giorno. Destinatario e lingua solo su Vercel
 * (ADMIN_NOTIFY_EMAIL, ADMIN_NOTIFY_LOCALE): chi chiama non li vede mai.
 */
export async function POST(request: Request) {
  const caller = await supabaseAsUser(request);
  if (!caller) return Response.json({ sent: false }, { status: 401 });

  const adminEmail = process.env.ADMIN_NOTIFY_EMAIL;
  if (!adminEmail) {
    // Prima del controllo nel database: senza destinatario la richiesta non viene segnata come notificata
    console.error("richieste/notifica: manca ADMIN_NOTIFY_EMAIL");
    return Response.json({ sent: false }, { status: 500 });
  }

  const { data: allowed, error } = await caller.supabase.rpc("claim_request_notification");
  if (error) {
    console.error("richieste/notifica: claim_request_notification", error.code, error.message);
    return Response.json({ sent: false }, { status: 502 });
  }
  if (allowed !== true) return Response.json({ sent: false });

  const sent = await sendEmail(
    requestNotification(adminEmail, caller.user.email ?? "", new URL(request.url).origin, process.env.ADMIN_NOTIFY_LOCALE),
  );
  // Se Brevo non la accetta la notifica resta segnata (prudenza sul limite): la richiesta si vede comunque nell'app
  return Response.json({ sent });
}
