import type { Metadata } from "next";
import { PrivacyBackLink } from "@/components/privacy-back-link";
import { PrivacyText } from "@/components/privacy/privacy-text";

export const metadata: Metadata = { title: "Privacy · Clean Fit" };

/**
 * Informativa breve, in parole semplici, in src/components/privacy/ (una per lingua). Fa fede quella italiana:
 * se cambiano i servizi usati dall'app, aggiornare it.tsx e poi le traduzioni, con la data.
 */
export default function PrivacyPage() {
  return (
    <div className="pb-10">
      <PrivacyBackLink />
      <PrivacyText />
    </div>
  );
}
