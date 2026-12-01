import type { AuthError } from "@supabase/supabase-js";
import type { Messages } from "@/i18n/it";

/**
 * Lunghezza minima delle password nuove: deve coincidere con l'impostazione di Supabase
 * (Authentication → Sign In / Providers → Email → Minimum password length).
 */
export const MIN_PASSWORD_LENGTH = 8;

/** Codici di Supabase con un messaggio proprio, uguale al nome della voce nel dizionario (accesso.errori). */
const SIMPLE_CODES = [
  "invalid_credentials",
  "user_already_exists",
  "email_address_invalid",
  "validation_failed",
  "email_not_confirmed",
  "signup_disabled",
  "otp_expired",
  "same_password",
  // "Secure password change" di Supabase: sessione di recupero più vecchia di 24 ore (schermata lasciata aperta)
  "reauthentication_needed",
] as const;

/** Messaggio per un errore di Supabase Auth, nella lingua dell'app (`t` da useT). */
export function authErrorMessage(error: AuthError | Error, t: Messages): string {
  const messages = t.accesso.errori;
  const code = "code" in error ? error.code : undefined;
  if ((SIMPLE_CODES as readonly (string | undefined)[]).includes(code)) {
    return messages[code as (typeof SIMPLE_CODES)[number]];
  }
  if (code === "email_exists") return messages.user_already_exists;
  if (code === "weak_password") return messages.weak_password(MIN_PASSWORD_LENGTH);
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return messages.troppiTentativi;
  if (error.message.toLowerCase().includes("fetch")) return messages.connessione;
  return messages.generico;
}
