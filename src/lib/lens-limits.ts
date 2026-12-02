// Limiti di "Trova online" (ricerche Google Lens con SerpApi). Il piano gratuito di SerpApi dà 250 ricerche al mese
// e 50 all'ora, condivise da tutti gli utenti dell'app. Il server passa questi valori a lens_reserve (migrazione 0014),
// che li fa rispettare nel database; l'app li usa per mostrare quante ricerche restano.
// Nessuna importazione: il file serve sia al telefono sia alla funzione del server.

/** Ricerche al mese per tutta l'app (si azzera il 1° del mese, ora italiana). */
export const LENS_MONTHLY_GLOBAL = 250;
/** Ricerche al mese per persona. */
export const LENS_MONTHLY_PER_USER = 20;
/** Ricerche nell'ultima ora per tutta l'app. */
export const LENS_HOURLY = 50;

/** Foto mandata a Lens (JPEG ritoccato, di solito ~200 KB). */
export const LENS_MAX_PHOTO_BYTES = 2 * 1024 * 1024;
/** Testo "Marca / codice articolo". */
export const LENS_MAX_QUERY_LENGTH = 60;
/** Risultati mostrati. */
export const LENS_MAX_RESULTS = 20;

/** Quale limite è raggiunto: tutti nel mese, la persona nel mese, tutti nell'ultima ora. */
export type LensLimit = "mese" | "persona" | "ora";

/** Risultato di una ricerca, come arriva al telefono. `sig` autorizza il download della foto (15 minuti). */
export type LensResult = {
  title: string;
  source: string;
  link: string | null;
  thumbnail: string;
  image: string | null;
  exp: number;
  sig: string;
};

/** Risposta di /api/trova-online/cerca. */
export type LensSearchResponse =
  | { status: "ok"; results: LensResult[] }
  | { status: "limite"; limit: LensLimit }
  | { status: "cartella_piena" | "non_disponibile" | "errore" };
