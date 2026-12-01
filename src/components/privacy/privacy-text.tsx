"use client";

import { PrivacyDe } from "@/components/privacy/de";
import { PrivacyEn } from "@/components/privacy/en";
import { PrivacyEs } from "@/components/privacy/es";
import { PrivacyIt } from "@/components/privacy/it";
import { useLanguage } from "@/i18n/language";

/** Informativa nella lingua dell'app; durante l'idratazione l'italiano, come il resto (useLanguage). */
export function PrivacyText() {
  const { locale } = useLanguage();
  if (locale === "en") return <PrivacyEn />;
  if (locale === "es") return <PrivacyEs />;
  if (locale === "de") return <PrivacyDe />;
  return <PrivacyIt />;
}
