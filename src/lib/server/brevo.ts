/**
 * Email transazionali con l'API di Brevo (piano gratuito: 300 email al giorno in tutto, compresi i codici di
 * Supabase che passano dallo SMTP di Brevo). I limiti giornalieri delle nostre email li tiene il database
 * (migrazione 0016). Segreti solo su Vercel: BREVO_API_KEY e MAIL_FROM (mittente già verificato su Brevo).
 */
const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export type Email = { to: string; subject: string; html: string };

/** true se Brevo ha accettato l'email. Gli errori finiscono nei log di Vercel (mai la chiave né il testo). */
export async function sendEmail({ to, subject, html }: Email): Promise<boolean> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  // Un indirizzo semplice (es. nome@gmail.com): il nome "Clean Fit" si aggiunge qui
  const from = process.env.MAIL_FROM?.trim();
  if (!apiKey || !from) {
    console.error("brevo: mancano BREVO_API_KEY o MAIL_FROM");
    return false;
  }
  try {
    const response = await fetch(BREVO_URL, {
      method: "POST",
      headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: "Clean Fit", email: from }, to: [{ email: to }], subject, htmlContent: html }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    // 401 con "unrecognised IP address": Brevo blocca gli IP non autorizzati (Sicurezza → IP autorizzati)
    const detail = await response.text().catch(() => "");
    console.error("brevo: email non accettata", response.status, detail.slice(0, 300));
    return false;
  } catch (error) {
    console.error("brevo: non raggiungibile", error);
    return false;
  }
}

/** Testo sicuro dentro l'HTML (l'email di chi si registra la sceglie lui). */
export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
