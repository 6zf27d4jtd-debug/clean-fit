/**
 * Testi in italiano: il modello. en.ts, es.ts e de.ts devono avere le stesse chiavi (tipo Messages), quindi una
 * traduzione mancante è un errore di TypeScript. I testi che dipendono da un valore sono funzioni.
 */
export const it = {
  lingua: {
    titolo: "Lingua",
    automatica: "Automatica",
    comeIlTelefono: (lingua: string) => `Come il telefono: ${lingua}`,
  },
};

export type Messages = typeof it;
