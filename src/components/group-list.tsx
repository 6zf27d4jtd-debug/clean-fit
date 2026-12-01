"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@/components/auth-provider";
import { BottomSheet, SheetButton } from "@/components/bottom-sheet";
import { CoverEditor, coverLabel, CoverRow } from "@/components/cover-editor";
import { PlusIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { deleteCoverPhoto, type Cover } from "@/lib/covers";
import { usePhotoUrls } from "@/lib/photo-urls";
import { getSupabase } from "@/lib/supabase/client";
import type { Grouping } from "@/lib/types";
import { useT } from "@/i18n/language";

/** Riga di grouping_summaries(): numero di capi e copertina calcolati dal database. */
type GroupSummary = Grouping & { item_count: number; cover_path: string | null };

export function GroupList() {
  const userId = useUser()?.id;
  const t = useT();
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await getSupabase().rpc("grouping_summaries");
    if (error) return setError(true);
    setGroups(data as GroupSummary[]);
  }, []);

  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- caricamento dati dal database al montaggio
    load();
  }, [userId, load]);

  const urls = usePhotoUrls(groups?.flatMap((group) => (group.cover_path ? [group.cover_path] : [])) ?? []);

  return (
    <>
      <PageHeader title={t.nav.gruppi} subtitle={t.gruppi.sottotitolo} />

      {error ? (
        <p className="text-[15px] text-muted">{t.gruppi.errore}</p>
      ) : (
        <div className="space-y-4 pb-6">
          {groups?.length === 0 && (
            <p className="rounded-3xl border border-dashed border-line px-6 py-10 text-center text-[15px] leading-relaxed text-muted">
              {t.gruppi.nessuno}
            </p>
          )}

          <ul className="grid grid-cols-2 gap-3">
            {(groups ?? Array.from({ length: 4 }, () => null)).map((group, index) => (
              <li key={group?.id ?? index}>
                {group ? (
                  <Link
                    href={`/gruppi/${group.id}`}
                    className="flex aspect-[4/5] flex-col rounded-3xl bg-surface p-3 ring-1 ring-line transition-transform active:scale-[0.98]"
                  >
                    <div className="flex-1 overflow-hidden rounded-2xl bg-surface-muted">
                      {group.cover_path && urls[group.cover_path] && (
                        // eslint-disable-next-line @next/next/no-img-element -- link firmato di Supabase
                        <img
                          src={urls[group.cover_path]}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="px-1 pt-2.5">
                      <p className="truncate text-[15px] leading-tight font-semibold">{group.name}</p>
                      <p className="mt-0.5 text-[13px] text-muted">{t.comune.capi(group.item_count)}</p>
                    </div>
                  </Link>
                ) : (
                  <div className="aspect-[4/5] animate-pulse rounded-3xl bg-surface-muted" />
                )}
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => setCreating(true)}
            disabled={!groups}
            className="flex h-13 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line text-[16px] font-medium"
          >
            <PlusIcon width={20} height={20} />
            {t.gruppi.nuovo}
          </button>
        </div>
      )}

      {creating && groups && (
        <GroupSheet
          group={null}
          // In fondo all'elenco: dopo un'eliminazione il numero di gruppi può coincidere con una posizione esistente
          position={Math.max(-1, ...groups.map((group) => group.position)) + 1}
          onClose={() => setCreating(false)}
          onDone={async () => {
            setCreating(false);
            await load();
          }}
        />
      )}
    </>
  );
}

/** Crea un gruppo, oppure rinomina/elimina quello indicato. Eliminare un gruppo non tocca i capi. */
export function GroupSheet({
  group,
  position = 0,
  onClose,
  onDone,
  onCoverChanged,
}: {
  group: (Grouping & Cover) | null;
  position?: number;
  onClose: () => void;
  onDone: (result: "salvato" | "eliminato") => void;
  onCoverChanged?: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(group?.name ?? "");
  const [editingCover, setEditingCover] = useState(false);
  const [cover, setCoverState] = useState<Cover>({
    cover_item_id: group?.cover_item_id ?? null,
    cover_photo_path: group?.cover_photo_path ?? null,
  });
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPending(true);
    setMessage(null);
    const supabase = getSupabase();
    const { error } = group
      ? await supabase.from("groupings").update({ name: trimmed }).eq("id", group.id)
      : await supabase.from("groupings").insert({ name: trimmed, position });
    setPending(false);
    if (!error) return onDone("salvato");
    setMessage(
      error.code === "23505" ? t.gruppi.nomeEsistente : t.gruppi.nonSalvato,
    );
  }

  async function remove() {
    if (!group || !window.confirm(t.gruppi.eliminaConferma(group.name))) return;
    setPending(true);
    setMessage(null);
    // I collegamenti capo–gruppo spariscono a cascata; i capi no
    const { error } = await getSupabase().from("groupings").delete().eq("id", group.id);
    setPending(false);
    if (!error) {
      // La foto di copertina caricata non serve più
      await deleteCoverPhoto(cover.cover_photo_path);
      return onDone("eliminato");
    }
    setMessage(t.gruppi.nonEliminato);
  }

  return (
    <BottomSheet label={group ? t.comune.modificaNome(group.name) : t.gruppi.nuovo} onClose={onClose}>
      {editingCover && group ? (
        <CoverEditor
          table="groupings"
          ownerId={group.id}
          cover={cover}
          onBack={() => setEditingCover(false)}
          onChanged={(next) => {
            setCoverState(next);
            onCoverChanged?.();
          }}
        />
      ) : (
        <div className="space-y-6">
          <h2 className="text-[20px] font-semibold">{group ? t.gruppi.modifica : t.gruppi.nuovo}</h2>

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">{t.comune.nome}</span>
            <input
              type="text"
              maxLength={40}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t.gruppi.esempio}
              className="h-13 w-full rounded-2xl bg-surface px-4 text-[16px] ring-1 ring-line outline-none focus:ring-2 focus:ring-foreground"
            />
          </label>

          {group && <CoverRow label={coverLabel(cover, t)} onClick={() => setEditingCover(true)} disabled={pending} />}

          <div className="grid grid-cols-2 gap-3">
            <SheetButton onClick={onClose} disabled={pending}>
              {t.comune.annulla}
            </SheetButton>
            <SheetButton
              onClick={save}
              disabled={pending || !name.trim() || name.trim() === group?.name}
              primary
            >
              {pending ? t.comune.salvataggio : group ? t.comune.salva : t.comune.crea}
            </SheetButton>
          </div>

          {group && (
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              className="h-11 w-full text-[15px] font-medium text-muted disabled:opacity-40"
            >
              {t.gruppi.elimina}
            </button>
          )}
        </div>
      )}

      {message && (
        <p role="alert" className="mt-4 text-center text-[14px] text-muted">
          {message}
        </p>
      )}
    </BottomSheet>
  );
}
