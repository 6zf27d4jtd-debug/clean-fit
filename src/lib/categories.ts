import type { Messages } from "@/i18n/it";

export type CategoryRole = "sopra" | "sotto" | "scarpe" | "capospalla" | "accessorio" | "escluso";

/** Ruoli nell'ordine in cui si scelgono; i nomi mostrati sono nel dizionario (t.ruoli). */
export const CATEGORY_ROLES: CategoryRole[] = ["sopra", "sotto", "scarpe", "capospalla", "accessorio", "escluso"];

/**
 * Categorie predefinite, create per ogni nuovo account dal database (handle_new_user, migrazione 0013).
 * Finché l'utente non la rinomina, una categoria predefinita si mostra nella lingua dell'app (t.categoriePredefinite);
 * rinominarla toglie il preset (trigger categories_preset_guard).
 */
export type CategoryPreset =
  | "giubbotti"
  | "felpe"
  | "tshirt"
  | "longsleeve"
  | "camicie"
  | "pantaloni_lunghi"
  | "pantaloncini"
  | "scarpe"
  | "accessori";

/** Nome da mostrare: quello tradotto per le predefinite non rinominate, altrimenti quello scritto dall'utente. */
export function categoryName(category: { name: string; preset?: CategoryPreset | null }, t: Messages) {
  return category.preset ? t.categoriePredefinite[category.preset] : category.name;
}
