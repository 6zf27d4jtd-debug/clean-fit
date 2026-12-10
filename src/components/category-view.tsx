"use client";

import Link from "next/link";
import { use, useEffect, useState, type ReactNode } from "react";
import { useUser } from "@/components/auth-provider";
import { ItemCard } from "@/components/item-card";
import { BackLink, ItemGridSkeleton, PageHeader } from "@/components/page-header";
import { SubgroupManager } from "@/components/subgroup-manager";
import { useFavoriteToggle, useLaundryToggle } from "@/lib/item-toggles";
import { usePhotoUrls } from "@/lib/photo-urls";
import { QUERIES } from "@/lib/queries";
import { loadSubgroups } from "@/lib/subgroups";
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
  const [selected, setSelected] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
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
  const active = subgroups.find((subgroup) => subgroup.id === selected) ?? null;
  const shown = active ? items?.filter((item) => item.subgroup_id === active.id) : items;
  const name = category ? categoryName(category, t) : "";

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
          <FilterChip selected={!active} onClick={() => setSelected(null)}>
            {t.sottogruppi.tutte}
          </FilterChip>
          {subgroups.map((subgroup) => (
            <FilterChip key={subgroup.id} selected={active?.id === subgroup.id} onClick={() => setSelected(subgroup.id)}>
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

      {active && items && items.length > 0 && shown?.length === 0 && (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="text-[15px] text-muted">{t.sottogruppi.vuoto(active.name)}</p>
        </div>
      )}

      {!error && shown && shown.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 pb-6">
          {shown.map((item) => (
            <li key={item.id}>
              <ItemCard
                href={`/capo/${item.id}`}
                label={category ? name : t.categoria.capo}
                photoUrl={urls[item.front_path]}
                favorite={item.favorite}
                onToggleFavorite={() => toggleFavorite(item)}
                inLaundry={!!item.in_laundry_since}
                onToggleLaundry={() => toggleLaundry(item)}
              />
            </li>
          ))}
        </ul>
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
