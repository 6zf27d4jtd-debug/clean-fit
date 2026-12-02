"use client";

import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useUser } from "@/components/auth-provider";
import { BasketIcon } from "@/components/icons";
import { FavoriteButton, LaundryLabel } from "@/components/item-card";
import { isValidProductUrl, ItemDetails, type ItemDetailsValue } from "@/components/item-details";
import { BackLink } from "@/components/page-header";
import { Pop } from "@/components/pop";
import { requestFavorite, requestLaundry } from "@/lib/item-toggles";
import { deleteItem, updateItem } from "@/lib/items";
import { dayLabel, OUTFIT_ROLES } from "@/lib/outfit";
import { forgetPhotoUrls, usePhotoUrls } from "@/lib/photo-urls";
import { QUERIES } from "@/lib/queries";
import { getSupabase } from "@/lib/supabase/client";
import type { Category, Grouping, Item } from "@/lib/types";
import { useLanguage, useT } from "@/i18n/language";
import { INTL_LOCALES } from "@/i18n/locales";
import { categoryName } from "@/lib/categories";

/** worn: quante volte il capo è stato indossato (outfit nello Storico) e l'ultimo giorno. */
type Loaded = {
  item: Item;
  category: Category | null;
  groupings: Grouping[];
  groupingIds: string[];
  worn: { count: number; last: string | null };
};

type ItemRow = Item & { category: Category | null; item_groupings: { grouping_id: string }[] };

/** Capo con categoria e gruppi in una sola richiesta, più l'elenco dei gruppi per i nomi e l'ultimo outfit col capo. */
async function fetchItem(id: string): Promise<Loaded | "assente" | "rete"> {
  const supabase = getSupabase();
  const [itemResult, groupingsResult, wornResult] = await Promise.all([
    supabase.from(QUERIES.itemDetail.table).select(QUERIES.itemDetail.select).eq("id", id)
      .maybeSingle(),
    supabase.from(QUERIES.grouping.table).select(QUERIES.grouping.select).order("position").order("name"),
    // Outfit che contengono il capo: il più recente, e quanti sono in tutto
    supabase.from(QUERIES.itemWorn.table).select(QUERIES.itemWorn.select, { count: "exact" })
      .eq("outfit_items.item_id", id)
      .order("worn_on", { ascending: false })
      .limit(1),
  ]);
  // Un id non valido (non è un uuid) dà errore 22P02: per l'utente è un capo che non esiste
  if (itemResult.error?.code === "22P02" || (!itemResult.error && !itemResult.data)) return "assente";
  if (itemResult.error || groupingsResult.error || wornResult.error) return "rete";
  const { category, item_groupings, ...item } = itemResult.data as unknown as ItemRow;
  return {
    item,
    category,
    groupings: groupingsResult.data as Grouping[],
    groupingIds: item_groupings.map((link) => link.grouping_id),
    worn: { count: wornResult.count ?? 0, last: (wornResult.data[0]?.worn_on as string | undefined) ?? null },
  };
}

export function ItemView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const userId = useUser()?.id;
  const router = useRouter();
  const t = useT();
  const c = t.capo;
  const { locale } = useLanguage();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<"rete" | "assente" | null>(null);
  const [editing, setEditing] = useState<ItemDetailsValue | null>(null);
  const [busy, setBusy] = useState<"salvataggio" | "eliminazione" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await fetchItem(id);
    if (typeof result === "string") return setError(result);
    setData(result);
  }, [id]);

  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- caricamento dati dal database al montaggio
    load();
  }, [userId, load]);

  const item = data?.item;
  const photoPaths = item ? [item.front_path, ...(item.back_path ? [item.back_path] : [])] : [];
  const urls = usePhotoUrls(photoPaths);

  function toggleFavorite() {
    if (!item) return;
    const apply = (value: boolean) =>
      setData((prev) => (prev ? { ...prev, item: { ...prev.item, favorite: value } } : prev));
    apply(!item.favorite);
    requestFavorite(item.id, !item.favorite, item.favorite, apply);
  }

  function toggleLaundry() {
    if (!item) return;
    const inLaundry = !!item.in_laundry_since;
    const apply = (value: boolean) =>
      setData((prev) =>
        prev
          ? {
              ...prev,
              item: {
                ...prev.item,
                in_laundry_since: value ? (prev.item.in_laundry_since ?? new Date().toISOString()) : null,
              },
            }
          : prev,
      );
    apply(!inLaundry);
    requestLaundry(item.id, !inLaundry, inLaundry, apply);
  }

  async function save() {
    if (!data || !editing?.categoryId || !isValidProductUrl(editing.productUrl)) return;
    setBusy("salvataggio");
    setActionError(null);
    try {
      await updateItem(data.item.id, {
        categoryId: editing.categoryId,
        groupingIds: editing.groupingIds,
        color: editing.color,
        notes: editing.notes,
        brand: editing.brand,
        productName: editing.productName,
        productUrl: editing.productUrl,
      });
    } catch (err) {
      // update_item è una transazione: se fallisce non è cambiato niente
      console.warn("Modifica non salvata", err);
      setActionError(t.categorie.nonSalvata);
      setBusy(null);
      return;
    }
    setEditing(null);
    // Salvate: se il ricaricamento fallisce si resta sulla pagina, con un avviso (non la schermata di errore)
    const result = await fetchItem(data.item.id);
    if (typeof result === "string") {
      setActionError(c.salvateNonAggiornata);
    } else {
      setData(result);
    }
    setBusy(null);
  }

  async function remove() {
    if (!item || !window.confirm(c.eliminaConferma)) return;
    setBusy("eliminazione");
    setActionError(null);
    try {
      forgetPhotoUrls(await deleteItem(item));
      router.replace(`/categoria/${item.category_id}`);
    } catch (err) {
      console.warn("Capo non eliminato", err);
      setActionError(c.nonEliminato);
      setBusy(null);
    }
  }

  if (error) {
    return (
      <>
        <BackLink href="/" label={t.nav.armadio} />
        <p className="pt-6 text-[15px] text-muted">
          {error === "assente" ? c.nonEsiste : c.errore}
        </p>
      </>
    );
  }

  if (!data || !item) return <ItemViewSkeleton />;

  const photos = [
    { label: c.fronte, url: urls[item.front_path] },
    ...(item.back_path ? [{ label: c.retro, url: urls[item.back_path] }] : []),
  ];
  const groupNames = data.groupings.filter((g) => data.groupingIds.includes(g.id)).map((g) => g.name);

  return (
    <div className="pb-6">
      <BackLink href={`/categoria/${item.category_id}`} label={data.category ? categoryName(data.category, t) : t.nav.armadio} />

      <div className="relative mt-2">
        <PhotoCarousel photos={photos} />
        <FavoriteButton favorite={item.favorite} onToggle={toggleFavorite} className="absolute top-1 right-1" />
        {item.in_laundry_since && <LaundryLabel className="absolute top-3.5 left-3" />}
      </div>

      {editing ? (
        <div className="mt-8 space-y-6">
          <ItemDetails value={editing} onChange={setEditing} disabled={!!busy} />
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setActionError(null);
              }}
              disabled={!!busy}
              className="h-13 rounded-2xl bg-surface-muted text-[16px] font-medium"
            >
              {t.comune.annulla}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!!busy || !editing.categoryId || !isValidProductUrl(editing.productUrl)}
              className="h-13 rounded-2xl bg-foreground text-[16px] font-semibold text-background disabled:opacity-40"
            >
              {busy === "salvataggio" ? t.comune.salvataggio : t.comune.salva}
            </button>
          </div>
        </div>
      ) : (
        <>
          <dl className="mt-6 divide-y divide-line rounded-3xl bg-surface px-5 ring-1 ring-line">
            <Row label={c.categoria}>{data.category ? categoryName(data.category, t) : t.comune.nessuno}</Row>
            <Row label={t.nav.gruppi}>{groupNames.length ? groupNames.join(", ") : t.comune.nessuno}</Row>
            <Row label={c.colore}>{item.color ?? t.comune.nessuno}</Row>
            {item.brand && <Row label={c.marca}>{item.brand}</Row>}
            {(item.product_name || item.product_url) && (
              <Row label={c.prodotto}>
                {item.product_url ? (
                  <a
                    href={item.product_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.product_name ? undefined : c.apriProdotto}
                    className="underline underline-offset-2"
                  >
                    {item.product_name || c.apriProdotto}
                  </a>
                ) : (
                  item.product_name
                )}
              </Row>
            )}
            {item.notes && <Row label={c.note}>{item.notes}</Row>}
            {data.category && OUTFIT_ROLES.includes(data.category.role) && (
              <Row label={c.indossato}>
                {data.worn.last
                  ? `${dayLabel(data.worn.last, t, locale, false)} · ${c.volte(data.worn.count)}`
                  : c.mai}
              </Row>
            )}
            <Row label={c.aggiunto}>
              {new Date(item.created_at).toLocaleDateString(INTL_LOCALES[locale], { day: "numeric", month: "long", year: "numeric" })}
            </Row>
          </dl>

          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={toggleLaundry}
              aria-pressed={!!item.in_laundry_since}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-surface text-[16px] font-medium ring-1 ring-line"
            >
              <Pop active={!!item.in_laundry_since}>
                <BasketIcon filled={!!item.in_laundry_since} width={20} height={20} />
              </Pop>
              {item.in_laundry_since ? c.lavato : c.mettiNelCesto}
            </button>
            <button
              type="button"
              onClick={() =>
                setEditing({
                  categoryId: item.category_id,
                  groupingIds: data.groupingIds,
                  color: item.color ?? "",
                  notes: item.notes ?? "",
                  brand: item.brand ?? "",
                  productName: item.product_name ?? "",
                  productUrl: item.product_url ?? "",
                })
              }
              disabled={!!busy}
              className="h-13 w-full rounded-2xl bg-foreground text-[16px] font-semibold text-background"
            >
              {t.comune.modifica}
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={!!busy}
              className="h-13 w-full rounded-2xl text-[16px] font-medium text-muted"
            >
              {busy === "eliminazione" ? c.eliminazione : c.elimina}
            </button>
          </div>
        </>
      )}

      {actionError && (
        <p role="alert" className="mt-3 text-center text-[14px] text-muted">
          {actionError}
        </p>
      )}
    </div>
  );
}

/** Fronte e retro affiancati: si scorre col dito, oppure si tocca l'etichetta. */
function PhotoCarousel({ photos }: { photos: { label: string; url: string | undefined }[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  function show(i: number) {
    const element = scroller.current;
    element?.scrollTo({ left: i * element.clientWidth, behavior: "smooth" });
  }

  return (
    <div>
      <div
        ref={scroller}
        onScroll={(event) => {
          const element = event.currentTarget;
          setIndex(Math.round(element.scrollLeft / element.clientWidth));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-3xl bg-surface-muted [scrollbar-width:none]"
      >
        {photos.map((photo) => (
          <div key={photo.label} className="aspect-[3/4] w-full shrink-0 snap-center">
            {photo.url && (
              // eslint-disable-next-line @next/next/no-img-element -- link firmato di Supabase
              <img src={photo.url} alt={photo.label} className="h-full w-full object-cover" />
            )}
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <div className="mt-2 flex justify-center gap-1">
          {photos.map((photo, i) => (
            <button
              key={photo.label}
              type="button"
              onClick={() => show(i)}
              aria-current={index === i}
              className={`h-11 rounded-full px-4 text-[14px] font-medium ${index === i ? "text-foreground" : "text-muted"}`}
            >
              {photo.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-3.5 text-[15px]">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

export function ItemViewSkeleton() {
  return (
    <div className="pb-6">
      <div className="h-11" />
      <div className="mt-2 aspect-[3/4] animate-pulse rounded-3xl bg-surface-muted" />
      <div className="mt-6 h-44 animate-pulse rounded-3xl bg-surface-muted" />
    </div>
  );
}
