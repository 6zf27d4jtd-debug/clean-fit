/** Lingue dell'app. L'italiano è il modello: le altre traduzioni hanno le stesse chiavi (vedi it.ts). */
export const LOCALES = ["it", "en", "es", "de"] as const;
export type Locale = (typeof LOCALES)[number];

/** Scelta del Profilo: "auto" segue la lingua del telefono. */
export type LanguagePreference = "auto" | Locale;

export const LANGUAGE_STORAGE_KEY = "cleanfit:lingua";

/** Lingua del telefono non prevista dall'app: inglese (scelta approvata). */
export const FALLBACK_LOCALE: Locale = "en";

/** Nome di ogni lingua nella lingua stessa: nella scelta non si traduce. */
export const LANGUAGE_NAMES: Record<Locale, string> = { it: "Italiano", en: "English", es: "Español", de: "Deutsch" };

/** Formato di date e numeri per Intl (inglese britannico: "3 March", come "favourites"). */
export const INTL_LOCALES: Record<Locale, string> = { it: "it-IT", en: "en-GB", es: "es-ES", de: "de-DE" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Prima lingua del telefono che l'app conosce ("es-MX" → "es"), altrimenti inglese. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const base = tag.toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return FALLBACK_LOCALE;
}

export function phoneLanguages(): readonly string[] {
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

export function readLanguagePreference(): LanguagePreference {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {}
  return "auto";
}

export function saveLanguagePreference(preference: LanguagePreference) {
  try {
    if (preference === "auto") localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    else localStorage.setItem(LANGUAGE_STORAGE_KEY, preference);
  } catch {}
}
