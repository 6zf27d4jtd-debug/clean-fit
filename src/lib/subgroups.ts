import { QUERIES } from "@/lib/queries";
import { getSupabase } from "@/lib/supabase/client";
import type { Subgroup } from "@/lib/types";

/** Uguali ai controlli della migrazione 0015 (trigger check_subgroup_limit e vincolo sul nome). */
export const MAX_SUBGROUPS = 20;
export const SUBGROUP_NAME_MAX = 30;

export type SubgroupError = "nome_esistente" | "limite" | "rete";

/** Traduce l'errore del database in un codice: il testo lo sceglie chi mostra il messaggio. */
export function subgroupError(error: { code?: string; hint?: string } | null): SubgroupError {
  if (error?.code === "23505") return "nome_esistente";
  if (error?.hint === "limite_sottogruppi") return "limite";
  return "rete";
}

/** Sottogruppi di una categoria, nell'ordine scelto dall'utente. */
export async function loadSubgroups(categoryId: string) {
  return getSupabase()
    .from(QUERIES.subgroup.table)
    .select(QUERIES.subgroup.select)
    .eq("category_id", categoryId)
    .order("position")
    .order("name")
    .overrideTypes<Subgroup[], { merge: false }>();
}

/** Il nome si salva senza spazi all'inizio e alla fine. */
export function cleanSubgroupName(name: string) {
  return name.trim();
}

/**
 * Crea un sottogruppo in fondo all'elenco: posizione = ultima + 1 (non il numero di sottogruppi, che dopo
 * un'eliminazione può coincidere con una posizione esistente).
 */
export async function createSubgroup(categoryId: string, name: string, existing: Subgroup[]) {
  const position = Math.max(-1, ...existing.map((subgroup) => subgroup.position)) + 1;
  return getSupabase()
    .from(QUERIES.subgroup.table)
    .insert({ category_id: categoryId, name: cleanSubgroupName(name), position })
    .select(QUERIES.subgroup.select)
    .single<Subgroup>();
}

export async function renameSubgroup(id: string, name: string) {
  return getSupabase().from("subgroups").update({ name: cleanSubgroupName(name) }).eq("id", id);
}

/** I capi del sottogruppo restano nella categoria, senza sottogruppo (lo fa il database). */
export async function deleteSubgroup(id: string) {
  return getSupabase().from("subgroups").delete().eq("id", id);
}

/** Salva il nuovo ordine tutto insieme (funzione reorder_subgroups). */
export async function reorderSubgroups(categoryId: string, ids: string[]) {
  return getSupabase().rpc("reorder_subgroups", { category: categoryId, ids });
}

/**
 * Sposta più capi della categoria in un sottogruppo (o fuori, con null) con una sola modifica: se anche un solo
 * capo non può andarci, il database rifiuta tutto e non cambia niente. Restituisce quanti capi sono stati spostati.
 */
export async function moveItemsToSubgroup(categoryId: string, itemIds: string[], subgroupId: string | null) {
  return getSupabase()
    .from("items")
    .update({ subgroup_id: subgroupId }, { count: "exact" })
    .in("id", itemIds)
    .eq("category_id", categoryId);
}
