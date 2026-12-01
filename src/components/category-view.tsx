"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useUser } from "@/components/auth-provider";
import { ItemCard } from "@/components/item-card";
import { BackLink, ItemGridSkeleton, PageHeader } from "@/components/page-header";
import { useFavoriteToggle, useLaundryToggle } from "@/lib/item-toggles";
import { usePhotoUrls } from "@/lib/photo-urls";
import { QUERIES } from "@/lib/queries";
import { getSupabase } from "@/lib/supabase/client";
import type { Category, Item } from "@/lib/types";
import { useT } from "@/i18n/language";
import { categoryName } from "@/lib/categories";

type ListItem = Pick<Item, "id" | "front_path" | "favorite" | "in_laundry_since">;

export function CategoryView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const userId = useUser()?.id;
  const t = useT();
  const [category, setCategory] = useState<Category | null>(null);
  const [items, setItems] = useState<ListItem[] | null>(null);
  const [error, setError] = useState<"rete" | "assente" | null>(null);

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabase();
    Promise.all([
      supabase.from(QUERIES.category.table).select(QUERIES.category.select).eq("id", id).maybeSingle(),
      supabase.from(QUERIES.itemCard.table).select(QUERIES.itemCard.select)
        .eq("category_id", id)
        .order("created_at", { ascending: false }),
    ]).then(([categoryResult, itemsResult]) => {
      // Un id non valido (non è un uuid) dà errore 22P02: per l'utente è una categoria che non esiste
      if (categoryResult.error?.code === "22P02" || (!categoryResult.error && !categoryResult.data)) {
        return setError("assente");
      }
      if (categoryResult.error || itemsResult.error) return setError("rete");
      setCategory(categoryResult.data as Category);
      setItems(itemsResult.data as ListItem[]);
    });
  }, [id, userId]);

  const urls = usePhotoUrls(items?.map((item) => item.front_path) ?? []);

  const toggleFavorite = useFavoriteToggle(setItems);
  const toggleLaundry = useLaundryToggle(setItems);

  return (
    <>
      <BackLink href="/" label={t.nav.armadio} />
      <PageHeader title={category ? categoryName(category, t) : " "} subtitle={items ? t.comune.capi(items.length) : " "} />

      {error === "assente" && <p className="text-[15px] text-muted">{t.categoria.nonEsiste}</p>}
      {error === "rete" && <p className="text-[15px] text-muted">{t.categoria.erroreCapi}</p>}

      {items?.length === 0 && (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="text-[15px] text-muted">{t.categoria.vuota}</p>
          <Link href="/aggiungi" className="mt-3 inline-flex h-11 items-center text-[15px] font-medium underline underline-offset-4">
            {t.categoria.aggiungiCapo}
          </Link>
        </div>
      )}

      {!error && items !== null && items.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 pb-6">
          {items.map((item) => (
            <li key={item.id}>
              <ItemCard
                href={`/capo/${item.id}`}
                label={category ? categoryName(category, t) : t.categoria.capo}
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
    </>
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
