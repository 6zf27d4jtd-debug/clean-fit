"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useUser } from "@/components/auth-provider";
import { PlusIcon } from "@/components/icons";
import { QUERIES } from "@/lib/queries";
import { getSupabase } from "@/lib/supabase/client";
import type { Category, Grouping, Subgroup } from "@/lib/types";
import { useT } from "@/i18n/language";
import { categoryName } from "@/lib/categories";

export type ItemDetailsValue = {
  categoryId: string | null;
  /** Sottogruppo della categoria scelta; si azzera quando cambia la categoria. */
  subgroupId: string | null;
  groupingIds: string[];
  color: string;
  notes: string;
};

export const EMPTY_DETAILS: ItemDetailsValue = { categoryId: null, subgroupId: null, groupingIds: [], color: "", notes: "" };

/** Categoria scelta, con il sottogruppo azzerato se la categoria cambia (un sottogruppo vale solo nella sua). */
export function withCategory(value: ItemDetailsValue, categoryId: string | null): ItemDetailsValue {
  return categoryId === value.categoryId ? value : { ...value, categoryId, subgroupId: null };
}

/** Categorie, sottogruppi e gruppi dell'utente; `addGrouping` aggiunge all'elenco un gruppo appena creato. */
export type WardrobeLists = {
  categories: Category[] | null;
  /** Tutti i sottogruppi dell'utente, di ogni categoria, nell'ordine scelto. */
  subgroups: Subgroup[] | null;
  groupings: Grouping[] | null;
  loadError: boolean;
  addGrouping: (grouping: Grouping) => void;
};

/** Carica categorie e gruppi; con `enabled` falso non chiede nulla (le liste arrivano da fuori). */
export function useWardrobeLists(enabled = true): WardrobeLists {
  const userId = useUser()?.id;
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [subgroups, setSubgroups] = useState<Subgroup[] | null>(null);
  const [groupings, setGroupings] = useState<Grouping[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!userId || !enabled) return;
    const supabase = getSupabase();
    Promise.all([
      supabase.from(QUERIES.category.table).select(QUERIES.category.select).order("position"),
      supabase.from(QUERIES.grouping.table).select(QUERIES.grouping.select).order("position").order("name"),
      supabase.from(QUERIES.subgroup.table).select(QUERIES.subgroup.select).order("position").order("name"),
    ]).then(([categoriesResult, groupingsResult, subgroupsResult]) => {
      if (categoriesResult.error || groupingsResult.error || subgroupsResult.error) return setLoadError(true);
      setCategories(categoriesResult.data as Category[]);
      setSubgroups(subgroupsResult.data as Subgroup[]);
      setGroupings(groupingsResult.data as Grouping[]);
    });
  }, [userId, enabled]);

  return {
    categories,
    subgroups,
    groupings,
    loadError,
    addGrouping: (grouping) => setGroupings((prev) => [...(prev ?? []), grouping]),
  };
}

/**
 * Categoria (obbligatoria), raggruppamenti, colore e note di un capo.
 * Con `bulk` mostra solo categoria e gruppi, da assegnare a più capi insieme (import).
 */
export function ItemDetails({
  value,
  onChange,
  disabled,
  lists,
  bulk,
}: {
  value: ItemDetailsValue;
  onChange: (value: ItemDetailsValue) => void;
  disabled?: boolean;
  /** Liste già caricate da chi usa il componente; altrimenti le carica da sé. */
  lists?: WardrobeLists;
  bulk?: boolean;
}) {
  const t = useT();
  const d = t.dettagli;
  const own = useWardrobeLists(!lists);
  const { categories, subgroups, groupings, loadError, addGrouping } = lists ?? own;
  // Il campo del sottogruppo compare solo se la categoria scelta ne ha (e mai per più capi insieme)
  const categorySubgroups = bulk ? [] : (subgroups?.filter((subgroup) => subgroup.category_id === value.categoryId) ?? []);

  function toggleGrouping(id: string) {
    const groupingIds = value.groupingIds.includes(id)
      ? value.groupingIds.filter((g) => g !== id)
      : [...value.groupingIds, id];
    onChange({ ...value, groupingIds });
  }

  if (loadError) {
    return <p className="text-[15px] text-muted">{d.errore}</p>;
  }

  return (
    // min-w-0: un <fieldset> per regola del browser non si stringe sotto la larghezza del contenuto; senza,
    // la fila dei colori (che scorre di lato) lo allarga e con lui tutta la pagina
    <fieldset disabled={disabled} className="min-w-0 space-y-6">
      <Field label={t.capo.categoria} hint={bulk ? d.facoltativa : d.obbligatoria}>
        <Chips loading={!categories}>
          {categories?.map((category) => (
            <Chip
              key={category.id}
              selected={value.categoryId === category.id}
              // Per più capi la categoria si può anche lasciare com'è: un secondo tocco la deseleziona
              onClick={() => onChange(withCategory(value, bulk && value.categoryId === category.id ? null : category.id))}
            >
              {categoryName(category, t)}
            </Chip>
          ))}
        </Chips>
      </Field>

      {categorySubgroups.length > 0 && (
        <Field label={t.sottogruppi.sottogruppo} hint={d.facoltativo}>
          <Chips loading={false}>
            <Chip selected={!value.subgroupId} onClick={() => onChange({ ...value, subgroupId: null })}>
              {t.sottogruppi.nessunoScelto}
            </Chip>
            {categorySubgroups.map((subgroup) => (
              <Chip
                key={subgroup.id}
                selected={value.subgroupId === subgroup.id}
                onClick={() => onChange({ ...value, subgroupId: subgroup.id })}
              >
                {subgroup.name}
              </Chip>
            ))}
          </Chips>
        </Field>
      )}

      <Field label={t.nav.gruppi} hint={bulk ? d.gruppiBulk : d.gruppiNota}>
        <Chips loading={!groupings}>
          {groupings?.map((grouping) => (
            <Chip
              key={grouping.id}
              selected={value.groupingIds.includes(grouping.id)}
              onClick={() => toggleGrouping(grouping.id)}
            >
              {grouping.name}
            </Chip>
          ))}
          {groupings && (
            <NewGrouping
              position={groupings.length}
              onCreated={(grouping) => {
                addGrouping(grouping);
                onChange({ ...value, groupingIds: [...value.groupingIds, grouping.id] });
              }}
            />
          )}
        </Chips>
      </Field>

      {!bulk && (
        <>
          <Field label={t.capo.colore} hint={d.facoltativo}>
            <input
              type="text"
              maxLength={40}
              value={value.color}
              onChange={(event) => onChange({ ...value, color: event.target.value })}
              placeholder={d.coloreEsempio}
              className="h-13 w-full rounded-2xl bg-surface px-4 text-[16px] ring-1 ring-line outline-none focus:ring-2 focus:ring-foreground"
            />
            <div className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1">
              {d.coloriSuggeriti.map((color) => (
                <Chip
                  key={color}
                  selected={value.color.toLowerCase() === color.toLowerCase()}
                  onClick={() => onChange({ ...value, color })}
                >
                  {color}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label={t.capo.note} hint={d.facoltative}>
            <textarea
              maxLength={500}
              rows={3}
              value={value.notes}
              onChange={(event) => onChange({ ...value, notes: event.target.value })}
              placeholder={d.noteEsempio}
              className="w-full resize-none rounded-2xl bg-surface px-4 py-3 text-[16px] ring-1 ring-line outline-none focus:ring-2 focus:ring-foreground"
            />
          </Field>
        </>
      )}
    </fieldset>
  );
}

/** Crea un gruppo nuovo senza lasciare la pagina; il gruppo viene subito selezionato. */
function NewGrouping({ position, onCreated }: { position: number; onCreated: (grouping: Grouping) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: { preventDefault(): void }) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setPending(true);
    setError(null);
    const { data, error } = await getSupabase()
      .from("groupings")
      .insert({ name: trimmed, position })
      .select(QUERIES.grouping.select)
      .single();
    setPending(false);
    if (error) {
      setError(error.code === "23505" ? t.gruppi.nomeEsistente : t.dettagli.gruppoNonCreato);
      return;
    }
    onCreated(data as Grouping);
    setName("");
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 items-center gap-1 rounded-full border border-dashed border-line px-4 text-[15px] text-muted"
      >
        <PlusIcon width={18} height={18} />
        {t.dettagli.nuovo}
      </button>
    );
  }

  // Non è un <form>: è già dentro il fieldset del modulo; Invio sulla tastiera crea il gruppo.
  return (
    <div className="w-full">
      <div className="flex gap-2">
        <input
          type="text"
          autoFocus
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") create(event);
          }}
          enterKeyHint="done"
          placeholder={t.gruppi.esempio}
          className="h-11 min-w-0 flex-1 rounded-full bg-surface px-4 text-[16px] ring-1 ring-line outline-none focus:ring-2 focus:ring-foreground"
        />
        <button
          type="button"
          onClick={create}
          disabled={pending || !name.trim()}
          className="h-11 rounded-full bg-foreground px-4 text-[15px] font-medium text-background disabled:opacity-40"
        >
          {t.comune.crea}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setName("");
            setError(null);
          }}
          className="h-11 px-2 text-[15px] text-muted"
        >
          {t.comune.annulla}
        </button>
      </div>
      {error && <p className="mt-1.5 px-1 text-[13px] text-muted">{error}</p>}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 flex items-baseline justify-between">
        <span className="text-[17px] font-semibold">{label}</span>
        <span className="text-[13px] text-muted">{hint}</span>
      </p>
      {children}
    </div>
  );
}

function Chips({ loading, children }: { loading: boolean; children: ReactNode }) {
  if (loading) {
    return (
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="h-11 w-24 animate-pulse rounded-full bg-surface-muted" />
        ))}
      </div>
    );
  }
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`h-11 shrink-0 rounded-full px-4 text-[15px] font-medium transition-colors ${
        selected ? "bg-foreground text-background" : "bg-surface text-foreground ring-1 ring-line"
      }`}
    >
      {children}
    </button>
  );
}
