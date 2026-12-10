"use client";

import Link from "next/link";
import { use, useEffect, useState, type ReactNode } from "react";
import { useUser } from "@/components/auth-provider";
import { BottomSheet } from "@/components/bottom-sheet";
import { CheckIcon } from "@/components/icons";
import { ItemCard } from "@/components/item-card";
import { BackLink, ItemGridSkeleton, PageHeader } from "@/components/page-header";
import { SubgroupManager } from "@/components/subgroup-manager";
import { useFavoriteToggle, useLaundryToggle } from "@/lib/item-toggles";
import { usePhotoUrls } from "@/lib/photo-urls";
import { QUERIES } from "@/lib/queries";
import { loadSubgroups, moveItemsToSubgroup } from "@/lib/subgroups";
import { getSupabase } from "@/lib/supabase/client";
import type { Category, Item, Subgroup } from "@/lib/types";
import { useT } from "@/i18n/language";
import { categoryName } from "@/lib/categories";

type ListItem = Pick<Item, "id" | "front_path" | "favorite" | "in_laundry_since"> & { subgroup_id: string | null };

export function CategoryView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const userId = useUser()?.id;
  const t = useT();
  const [category, setCategory] = useState<Category | null>(null);
  const [items, setItems] = useState<ListItem[] | null>(null);
  const [subgroups, setSubgroups] = useState<Subgroup[]>([]);
  /** Sottogruppo scelto nella fila in alto; null = "Tutte". Non si ricorda: ogni volta si riparte da Tutte. */
  const [filter, setFilter] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  /** Capi selezionati per spostarli insieme; null = selezione non attiva (i capi si aprono come sempre). */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [moving, setMoving] = useState(false);
  const [movePending, setMovePending] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [error, setError] = useState<"rete" | "assente" | null>(null);

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabase();
    Promise.all([
      supabase.from(QUERIES.category.table).select(QUERIES.category.select).eq("id", id).maybeSingle(),
      supabase.from(QUERIES.categoryItemCard.table).select(QUERIES.categoryItemCard.select)
        .eq("category_id", id)
        .order("created_at", { ascending: false }),
      loadSubgroups(id),
    ]).then(([categoryResult, itemsResult, subgroupsResult]) => {
      // Un id non valido (non è un uuid) dà errore 22P02: per l'utente è una categoria che non esiste
      if (categoryResult.error?.code === "22P02" || (!categoryResult.error && !categoryResult.data)) {
        return setError("assente");
      }
      if (categoryResult.error || itemsResult.error || subgroupsResult.error) return setError("rete");
      setCategory(categoryResult.data as Category);
      setItems(itemsResult.data as ListItem[]);
      setSubgroups(subgroupsResult.data);
    });
  }, [id, userId]);

  const urls = usePhotoUrls(items?.map((item) => item.front_path) ?? []);

  const toggleFavorite = useFavoriteToggle(setItems);
  const toggleLaundry = useLaundryToggle(setItems);

  // Un sottogruppo appena eliminato non filtra più: si torna a "Tutte"
  const active = subgroups.find((subgroup) => subgroup.id === filter) ?? null;
  const shown = active ? items?.filter((item) => item.subgroup_id === active.id) : items;
  const name = category ? categoryName(category, t) : "";

  /** Cambiando filtro la selezione riparte vuota: si spostano solo capi che si vedono. */
  function changeFilter(subgroupId: string | null) {
    setFilter(subgroupId);
    setPicked((prev) => (prev ? new Set() : null));
  }

  function togglePicked(itemId: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  /** Sposta i capi selezionati: tutti insieme o nessuno (una sola modifica nel database). */
  async function moveTo(subgroupId: string | null) {
    if (!category || !picked?.size || movePending) return;
    setMovePending(true);
    setMoveError(null);
    const ids = [...picked];
    const { error } = await moveItemsToSubgroup(category.id, ids, subgroupId);
    setMovePending(false);
    if (error) return setMoveError(t.sottogruppi.nonSpostati);
    setItems((prev) => prev?.map((item) => (picked.has(item.id) ? { ...item, subgroup_id: subgroupId } : item)) ?? null);
    setMoving(false);
    setPicked(null);
  }

  function changeSubgroups(next: Subgroup[]) {
    setSubgroups(next);
    // I capi di un sottogruppo eliminato restano nella categoria senza sottogruppo (come nel database)
    const ids = new Set(next.map((subgroup) => subgroup.id));
    setItems((prev) =>
      prev?.map((item) => (item.subgroup_id && !ids.has(item.subgroup_id) ? { ...item, subgroup_id: null } : item)) ??
      null,
    );
  }

  return (
    <>
      <BackLink href="/" label={t.nav.armadio} />
      <PageHeader
        title={category ? name : " "}
        subtitle={shown ? t.comune.capi(shown.length) : " "}
        action={
          category &&
          !error && (
            <button
              type="button"
              onClick={() => setManaging(true)}
              className="h-11 shrink-0 rounded-full bg-surface px-4 text-[15px] font-medium ring-1 ring-line"
            >
              {t.sottogruppi.titolo}
            </button>
          )
        }
      />

      {error === "assente" && <p className="text-[15px] text-muted">{t.categoria.nonEsiste}</p>}
      {error === "rete" && <p className="text-[15px] text-muted">{t.categoria.erroreCapi}</p>}

      {!error && subgroups.length > 0 && (
        <div role="group" aria-label={t.sottogruppi.filtro} className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 py-1">
          <FilterChip selected={!active} onClick={() => changeFilter(null)}>
            {t.sottogruppi.tutte}
          </FilterChip>
          {subgroups.map((subgroup) => (
            <FilterChip key={subgroup.id} selected={active?.id === subgroup.id} onClick={() => changeFilter(subgroup.id)}>
              {subgroup.name}
            </FilterChip>
          ))}
        </div>
      )}

      {items?.length === 0 && (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="text-[15px] text-muted">{t.categoria.vuota}</p>
          <Link href="/aggiungi" className="mt-3 inline-flex h-11 items-center text-[15px] font-medium underline underline-offset-4">
            {t.categoria.aggiungiCapo}
          </Link>
        </div>
      )}

      {!error && subgroups.length > 0 && !!shown?.length && (
        <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
          <span className="text-[15px] text-muted">{picked && t.sottogruppi.selezionati(picked.size)}</span>
          <button
            type="button"
            onClick={() => {
              setPicked(picked ? null : new Set());
              setMoveError(null);
            }}
            className="h-11 px-1 text-[15px] font-medium"
          >
            {picked ? t.comune.annulla : t.sottogruppi.seleziona}
          </button>
        </div>
      )}

      {active && items && items.length > 0 && shown?.length === 0 && (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="text-[15px] text-muted">{t.sottogruppi.vuoto(active.name)}</p>
        </div>
      )}

      {!error && shown && shown.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 pb-6">
          {shown.map((item) => (
            <li key={item.id}>
              {picked ? (
                <SelectableCard
                  label={t.sottogruppi.selezionaCapo}
                  photoUrl={urls[item.front_path]}
                  selected={picked.has(item.id)}
                  onToggle={() => togglePicked(item.id)}
                />
              ) : (
                <ItemCard
                  href={`/capo/${item.id}`}
                  label={category ? name : t.categoria.capo}
                  photoUrl={urls[item.front_path]}
                  favorite={item.favorite}
                  onToggleFavorite={() => toggleFavorite(item)}
                  inLaundry={!!item.in_laundry_since}
                  onToggleLaundry={() => toggleLaundry(item)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {picked && (
        // Resta in vista sopra la barra di navigazione mentre si scorre la griglia
        <div className="sticky z-30 pb-3" style={{ bottom: "calc(4.75rem + env(safe-area-inset-bottom))" }}>
          <button
            type="button"
            onClick={() => {
              setMoveError(null);
              setMoving(true);
            }}
            disabled={picked.size === 0}
            className="h-13 w-full rounded-2xl bg-foreground text-[16px] font-semibold text-background shadow-lg disabled:opacity-40"
          >
            {t.sottogruppi.spostaIn}
          </button>
        </div>
      )}

      {moving && picked && (
        <BottomSheet label={t.sottogruppi.spostaTitolo(t.comune.capi(picked.size))} onClose={() => setMoving(false)}>
          <h2 className="text-[20px] font-semibold">{t.sottogruppi.spostaTitolo(t.comune.capi(picked.size))}</h2>
          <ul className="mt-4 divide-y divide-line">
            {[...subgroups.map((subgroup) => ({ id: subgroup.id as string | null, name: subgroup.name })),
              { id: null, name: t.sottogruppi.senzaSottogruppo }].map((option) => (
              <li key={option.id ?? "nessuno"}>
                <button
                  type="button"
                  onClick={() => moveTo(option.id)}
                  disabled={movePending}
                  className={`h-13 w-full text-left text-[16px] font-medium disabled:opacity-40 ${option.id ? "" : "text-muted"}`}
                >
                  {option.name}
                </button>
              </li>
            ))}
          </ul>
          {moveError && (
            <p role="alert" className="mt-3 text-center text-[14px] text-muted">
              {moveError}
            </p>
          )}
        </BottomSheet>
      )}

      {!error && items === null && <ItemGridSkeleton />}

      {managing && category && (
        <SubgroupManager
          categoryId={category.id}
          categoryName={name}
          subgroups={subgroups}
          onChange={changeSubgroups}
          onClose={() => setManaging(false)}
        />
      )}
    </>
  );
}

/** Capo nella selezione: toccandolo si sceglie o si toglie, senza aprirlo. */
function SelectableCard({
  label,
  photoUrl,
  selected,
  onToggle,
}: {
  label: string;
  photoUrl: string | undefined;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onToggle}
      className={`relative block aspect-[3/4] w-full overflow-hidden rounded-2xl bg-surface-muted ${
        selected ? "ring-3 ring-foreground" : ""
      }`}
    >
      {photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- link firmato di Supabase, già compresso
        <img src={photoUrl} alt="" className={`h-full w-full object-cover ${selected ? "" : "opacity-80"}`} />
      )}
      {/* Le foto hanno sempre il fondo avorio: il segno resta scuro anche nel tema scuro */}
      <span
        className={`absolute top-2 right-2 flex size-7 items-center justify-center rounded-full ${
          selected ? "bg-neutral-900 text-white" : "bg-white/70 text-transparent ring-1 ring-neutral-900/30 backdrop-blur-sm"
        }`}
      >
        <CheckIcon width={16} height={16} strokeWidth={2.4} />
      </span>
    </button>
  );
}

function FilterChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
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

export function CategoryViewSkeleton() {
  const t = useT();
  return (
    <>
      <BackLink href="/" label={t.nav.armadio} />
      <PageHeader title=" " subtitle=" " />
      <ItemGridSkeleton />
    </>
  );
}
