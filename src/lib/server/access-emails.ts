import { isLocale, type Locale } from "@/i18n/locales";
import { escapeHtml, type Email } from "@/lib/server/brevo";

/**
 * Email delle richieste di accesso (migrazione 0016), nello stile dei modelli di Supabase (supabase/email-templates).
 * Senza lingua (o con una sconosciuta) → italiano, come quei modelli.
 */
const TEXTS = {
  it: {
    notificaOggetto: "Nuova richiesta di accesso · Clean Fit",
    notificaTitolo: "Nuova richiesta di accesso",
    notificaTesto: (email: string) =>
      `<strong>${email}</strong> si è registrato con un invito Passaparola e aspetta la tua approvazione.`,
    notificaLink: "Apri le richieste in Clean Fit",
    notificaNota: "Approva o rifiuta dall’app, in Profilo → Invita amici.",
    benvenutoOggetto: "Benvenuto su Clean Fit",
    benvenutoTitolo: "Il tuo account è stato approvato",
    benvenutoTesto: "Puoi iniziare a usare Clean Fit: apri l’app e accedi con la tua email e la tua password.",
    benvenutoLink: "Apri Clean Fit",
  },
  en: {
    notificaOggetto: "New access request · Clean Fit",
    notificaTitolo: "New access request",
    notificaTesto: (email: string) =>
      `<strong>${email}</strong> signed up with a word-of-mouth invite and is waiting for your approval.`,
    notificaLink: "Open the requests in Clean Fit",
    notificaNota: "Approve or reject in the app, under Profile → Invite friends.",
    benvenutoOggetto: "Welcome to Clean Fit",
    benvenutoTitolo: "Your account has been approved",
    benvenutoTesto: "You can start using Clean Fit: open the app and sign in with your email and password.",
    benvenutoLink: "Open Clean Fit",
  },
  es: {
    notificaOggetto: "Nueva solicitud de acceso · Clean Fit",
    notificaTitolo: "Nueva solicitud de acceso",
    notificaTesto: (email: string) =>
      `<strong>${email}</strong> se ha registrado con una invitación boca a boca y espera tu aprobación.`,
    notificaLink: "Abrir las solicitudes en Clean Fit",
    notificaNota: "Aprueba o rechaza desde la app, en Perfil → Invitar amigos.",
    benvenutoOggetto: "Bienvenido a Clean Fit",
    benvenutoTitolo: "Tu cuenta ha sido aprobada",
    benvenutoTesto: "Ya puedes usar Clean Fit: abre la app e inicia sesión con tu email y tu contraseña.",
    benvenutoLink: "Abrir Clean Fit",
  },
  de: {
    notificaOggetto: "Neue Zugangsanfrage · Clean Fit",
    notificaTitolo: "Neue Zugangsanfrage",
    notificaTesto: (email: string) =>
      `<strong>${email}</strong> hat sich mit einer Weitersagen-Einladung registriert und wartet auf deine Freigabe.`,
    notificaLink: "Anfragen in Clean Fit öffnen",
    notificaNota: "Freigeben oder ablehnen in der App, unter Profil → Freunde einladen.",
    benvenutoOggetto: "Willkommen bei Clean Fit",
    benvenutoTitolo: "Dein Konto wurde freigegeben",
    benvenutoTesto: "Du kannst Clean Fit jetzt nutzen: Öffne die App und melde dich mit deiner E-Mail und deinem Passwort an.",
    benvenutoLink: "Clean Fit öffnen",
  },
} satisfies Record<Locale, unknown>;

function localeOf(value: unknown): Locale {
  return isLocale(value) ? value : "it";
}

function layout(title: string, body: string, link: { href: string; label: string }, note?: string) {
  return `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif; color: #111; max-width: 480px; margin: 0 auto; padding: 24px;">
  <h1 style="font-size: 22px; margin: 0 0 16px;">${title}</h1>
  <p style="font-size: 16px; line-height: 1.5;">${body}</p>
  <p style="font-size: 16px; margin: 24px 0;"><a href="${escapeHtml(link.href)}" style="color: #111;">${link.label}</a></p>
  ${note ? `<p style="font-size: 14px; line-height: 1.5; color: #666;">${note}</p>` : ""}
</div>`;
}

/** All'amministratore: chi ha chiesto l'accesso e il link alla pagina Richieste. Nessun pulsante per approvare. */
export function requestNotification(to: string, requesterEmail: string, appOrigin: string, locale: unknown): Email {
  const t = TEXTS[localeOf(locale)];
  return {
    to,
    subject: t.notificaOggetto,
    html: layout(
      t.notificaTitolo,
      t.notificaTesto(escapeHtml(requesterEmail)),
      { href: `${appOrigin}/invita#richieste`, label: t.notificaLink },
      t.notificaNota,
    ),
  };
}

/** A chi viene approvato, nella sua lingua (user_metadata.locale). */
export function welcomeEmail(to: string, appOrigin: string, locale: unknown): Email {
  const t = TEXTS[localeOf(locale)];
  return {
    to,
    subject: t.benvenutoOggetto,
    html: layout(t.benvenutoTitolo, t.benvenutoTesto, { href: appOrigin, label: t.benvenutoLink }),
  };
}
