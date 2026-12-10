import type { CategoryPreset, CategoryRole } from "@/lib/categories";

export type Category = {
  id: string;
  name: string;
  /** Categoria predefinita non rinominata: il nome si mostra tradotto (categoryName). */
  preset: CategoryPreset | null;
  role: CategoryRole;
  position: number;
};

export type Profile = {
  id: string;
  recent_days: number;
};

export type Grouping = {
  id: string;
  name: string;
  position: number;
};

export type Item = {
  id: string;
  category_id: string;
  /** Sottogruppo della categoria (migrazione 0015); vuoto = nessuno. */
  subgroup_id: string | null;
  front_path: string;
  back_path: string | null;
  color: string | null;
  notes: string | null;
  favorite: boolean;
  created_at: string;
  /** Vuota se il capo è pulito; altrimenti il momento in cui è finito nel cesto. */
  in_laundry_since: string | null;
};

/** Sottogruppo di una categoria (migrazione 0015): facoltativo, un capo ne ha al massimo uno. */
export type Subgroup = {
  id: string;
  category_id: string;
  name: string;
  position: number;
};
