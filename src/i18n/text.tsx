"use client";

import type { Messages } from "./it";
import { useT } from "./language";

/** Chiavi "sezione.voce" dei testi semplici (non funzioni), per le pagine del server che non possono usare useT. */
export type TextKey = {
  [S in keyof Messages]: {
    [K in keyof Messages[S]]: Messages[S][K] extends string ? `${S & string}.${K & string}` : never;
  }[keyof Messages[S]];
}[keyof Messages];

/** Un testo del dizionario nella lingua dell'app: `<Text id="nav.profilo" />`. */
export function Text({ id }: { id: TextKey }) {
  const t = useT();
  const [section, key] = id.split(".") as [keyof Messages, string];
  return <>{(t[section] as Record<string, unknown>)[key] as string}</>;
}
