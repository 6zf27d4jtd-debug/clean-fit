"use client";

import { CheckIcon } from "@/components/icons";
import { useLanguage, useT } from "@/i18n/language";
import { LANGUAGE_NAMES, LOCALES, type LanguagePreference } from "@/i18n/locales";

const OPTIONS: LanguagePreference[] = ["auto", ...LOCALES];

/** Voce "Lingua" del Profilo: Automatica (come il telefono) o una lingua fissa, salvata su questo telefono. */
export function LanguageSelector() {
  const t = useT();
  const { preference, phoneLocale, setPreference } = useLanguage();

  return (
    <section className="mt-10 space-y-3">
      <h2 className="text-[13px] font-medium tracking-wide text-muted uppercase">{t.lingua.titolo}</h2>
      <div
        role="radiogroup"
        aria-label={t.lingua.titolo}
        className="divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line"
      >
        {OPTIONS.map((value) => {
          const checked = preference === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => setPreference(value)}
              className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2.5 text-left active:bg-surface-muted"
            >
              {value === "auto" ? (
                <span>
                  <span className="block text-[15px] font-medium">{t.lingua.automatica}</span>
                  <span className="block text-[13px] text-muted">
                    {t.lingua.comeIlTelefono(LANGUAGE_NAMES[phoneLocale])}
                  </span>
                </span>
              ) : (
                <span lang={value} className="text-[15px] font-medium">
                  {LANGUAGE_NAMES[value]}
                </span>
              )}
              {checked && <CheckIcon className="size-5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
