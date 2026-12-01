"use client";

import { useEffect, useSyncExternalStore } from "react";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { it, type Messages } from "./it";
import {
  detectLocale,
  isLocale,
  phoneLanguages,
  readLanguagePreference,
  saveLanguagePreference,
  type LanguagePreference,
  type Locale,
} from "./locales";

const MESSAGES: Record<Locale, Messages> = { it, en, es, de };

/** Avvisa i componenti che la scelta del Profilo è cambiata. */
const CHANGE_EVENT = "cleanfit:lingua-cambiata";

/*
 * Scelta e lingua del telefono si leggono con useSyncExternalStore: mentre React "idrata" una parte di pagina usa il
 * valore del server (italiano, come le pagine statiche), subito dopo quello del telefono. Così anche le parti idratate
 * più tardi (dentro un Suspense) non trovano testi diversi da quelli preparati dal server.
 */
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("languagechange", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("languagechange", onChange);
    window.removeEventListener("storage", onChange);
  };
}

const SERVER_SNAPSHOT = "auto:it";
const clientSnapshot = () => `${readLanguagePreference()}:${detectLocale(phoneLanguages())}`;
const noSubscription = () => () => {};

export type LanguageState = {
  /** Scelta del Profilo ("auto" = come il telefono). */
  preference: LanguagePreference;
  /** Lingua usata dall'app. */
  locale: Locale;
  /** Lingua che "Automatica" userebbe su questo telefono. */
  phoneLocale: Locale;
  /** Falso sul server e durante l'idratazione: scelta e telefono non sono ancora letti. */
  ready: boolean;
  setPreference: (preference: LanguagePreference) => void;
};

function setPreference(preference: LanguagePreference) {
  saveLanguagePreference(preference);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useLanguage(): LanguageState {
  const snapshot = useSyncExternalStore(subscribe, clientSnapshot, () => SERVER_SNAPSHOT);
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [stored, phone] = snapshot.split(":");
  const preference: LanguagePreference = isLocale(stored) ? stored : "auto";
  const phoneLocale: Locale = isLocale(phone) ? phone : "it";
  return { preference, locale: preference === "auto" ? phoneLocale : preference, phoneLocale, ready, setPreference };
}

/** Testi nella lingua dell'app: `const t = useT(); t.lingua.titolo`. */
export function useT(): Messages {
  return MESSAGES[useLanguage().locale];
}

/** Tiene `<html lang>` uguale alla lingua dell'app (lettori di schermo, sillabazione, correttore). */
export function HtmlLang() {
  const { locale, ready } = useLanguage();
  useEffect(() => {
    if (ready) document.documentElement.lang = locale;
  }, [locale, ready]);
  return null;
}
