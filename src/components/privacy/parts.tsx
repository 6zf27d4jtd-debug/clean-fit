import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";

/** Pezzi comuni ai testi della privacy (uno per lingua, in questa cartella). */
export const CONTACT = "cleanfit.app01@gmail.com";

export function Mail() {
  return (
    <a href={`mailto:${CONTACT}`} className="font-medium underline underline-offset-2">
      {CONTACT}
    </a>
  );
}

export function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold">{children}</strong>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}

/** Intestazione e corpo; `note` è l'avviso delle traduzioni (fa fede la versione italiana). */
export function PrivacyLayout({
  title,
  updated,
  note,
  children,
}: {
  title: string;
  updated: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} subtitle={updated} />
      <div className="space-y-8 text-[15px] leading-relaxed">
        {note && <p className="rounded-2xl bg-surface-muted px-4 py-3 text-[14px] text-muted">{note}</p>}
        {children}
      </div>
    </>
  );
}
