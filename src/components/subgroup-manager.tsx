"use client";

import { useState, type ReactNode } from "react";
import { BottomSheet, SheetButton } from "@/components/bottom-sheet";
import { ChevronLeftIcon } from "@/components/icons";
import { useT } from "@/i18n/language";
import {
  cleanSubgroupName,
  createSubgroup,
  deleteSubgroup,
  MAX_SUBGROUPS,
  renameSubgroup,
  reorderSubgroups,
  SUBGROUP_NAME_MAX,
  subgroupError,
  type SubgroupError,
} from "@/lib/subgroups";
import type { Subgroup } from "@/lib/types";

const INPUT =
  "h-11 min-w-0 flex-1 rounded-full bg-surface px-4 text-[16px] ring-1 ring-line outline-none focus:ring-2 focus:ring-foreground";

/**
 * Pannello dal basso con i sottogruppi di una categoria: crea (in fondo), rinomina, riordina con ↑ ↓, elimina.
 * L'elenco lo tiene chi apre il pannello: ogni modifica riuscita gli arriva con `onChange`.
 */
export function SubgroupManager({
  categoryId,
  categoryName,
  subgroups,
  onChange,
  onClose,
}: {
  categoryId: string;
  categoryName: string;
  subgroups: Subgroup[];
  onChange: (subgroups: Subgroup[]) => void;
  onClose: () => void;
}) {
  const t = useT();
  const s = t.sottogruppi;
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const full = subgroups.length >= MAX_SUBGROUPS;

  function errorText(error: SubgroupError, fallback: string) {
    if (error === "nome_esistente") return s.nomeEsistente;
    if (error === "limite") return s.limite(MAX_SUBGROUPS);
    return fallback;
  }

  async function create() {
    const name = cleanSubgroupName(newName);
    if (!name || pending || full) return;
    setPending(true);
    setMessage(null);
    const { data, error } = await createSubgroup(categoryId, name, subgroups);
    setPending(false);
    if (error || !data) return setMessage(errorText(subgroupError(error), s.nonSalvato));
    onChange([...subgroups, data]);
    setNewName("");
  }

  async function rename() {
    if (!renaming || pending) return;
    const name = cleanSubgroupName(renaming.name);
    const current = subgroups.find((subgroup) => subgroup.id === renaming.id);
    if (!name || !current) return;
    if (name === current.name) return setRenaming(null);
    setPending(true);
    setMessage(null);
    const { error } = await renameSubgroup(current.id, name);
    setPending(false);
    if (error) return setMessage(errorText(subgroupError(error), s.nonSalvato));
    onChange(subgroups.map((subgroup) => (subgroup.id === current.id ? { ...subgroup, name } : subgroup)));
    setRenaming(null);
  }

  async function remove(subgroup: Subgroup) {
    if (pending || !window.confirm(s.eliminaConferma(subgroup.name, categoryName))) return;
    setPending(true);
    setMessage(null);
    const { error } = await deleteSubgroup(subgroup.id);
    setPending(false);
    if (error) return setMessage(s.nonEliminato);
    onChange(subgroups.filter((other) => other.id !== subgroup.id));
  }

  /** Scambia un sottogruppo con quello sopra o sotto; si vede subito e torna com'era se il salvataggio fallisce. */
  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (pending || target < 0 || target >= subgroups.length) return;
    const previous = subgroups;
    const next = [...subgroups];
    [next[index], next[target]] = [next[target], next[index]];
    const renumbered = next.map((subgroup, position) => ({ ...subgroup, position }));
    onChange(renumbered);
    setPending(true);
    setMessage(null);
    const { error } = await reorderSubgroups(
      categoryId,
      renumbered.map((subgroup) => subgroup.id),
    );
    setPending(false);
    if (error) {
      onChange(previous);
      setMessage(s.ordineNonSalvato);
    }
  }

  return (
    <BottomSheet label={s.titoloCategoria(categoryName)} onClose={onClose}>
      <div className="space-y-5">
        <div>
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[20px] font-semibold">{s.titoloCategoria(categoryName)}</span>
            <span className="shrink-0 text-[13px] text-muted">{s.conteggio(subgroups.length, MAX_SUBGROUPS)}</span>
          </p>
          <p className="mt-1 text-[14px] text-muted">{s.nota}</p>
        </div>

        {subgroups.length === 0 ? (
          <p className="text-[15px] text-muted">{s.nessuno}</p>
        ) : (
          <ul className="divide-y divide-line">
            {subgroups.map((subgroup, index) => (
              <li key={subgroup.id} className="flex min-h-13 items-center gap-1 py-1">
                {renaming?.id === subgroup.id ? (
                  <div className="flex w-full gap-2 py-1">
                    <input
                      type="text"
                      autoFocus
                      maxLength={SUBGROUP_NAME_MAX}
                      value={renaming.name}
                      onChange={(event) => setRenaming({ id: subgroup.id, name: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") rename();
                        if (event.key === "Escape") setRenaming(null);
                      }}
                      enterKeyHint="done"
                      aria-label={s.rinomina(subgroup.name)}
                      className={INPUT}
                    />
                    <button
                      type="button"
                      onClick={rename}
                      disabled={pending || !cleanSubgroupName(renaming.name)}
                      className="h-11 rounded-full bg-foreground px-4 text-[15px] font-medium text-background disabled:opacity-40"
                    >
                      {t.comune.salva}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenaming(null)}
                      className="h-11 px-2 text-[15px] text-muted"
                    >
                      {t.comune.annulla}
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMessage(null);
                        setRenaming({ id: subgroup.id, name: subgroup.name });
                      }}
                      disabled={pending}
                      aria-label={s.rinomina(subgroup.name)}
                      className="h-11 min-w-0 flex-1 truncate text-left text-[16px] font-medium"
                    >
                      {subgroup.name}
                    </button>
                    <IconButton
                      label={s.su(subgroup.name)}
                      onClick={() => move(index, -1)}
                      disabled={pending || index === 0}
                    >
                      <ChevronLeftIcon width={20} height={20} className="rotate-90" />
                    </IconButton>
                    <IconButton
                      label={s.giu(subgroup.name)}
                      onClick={() => move(index, 1)}
                      disabled={pending || index === subgroups.length - 1}
                    >
                      <ChevronLeftIcon width={20} height={20} className="-rotate-90" />
                    </IconButton>
                    <button
                      type="button"
                      onClick={() => remove(subgroup)}
                      disabled={pending}
                      aria-label={s.elimina(subgroup.name)}
                      className="h-11 px-2 text-[14px] text-muted disabled:opacity-40"
                    >
                      {t.comune.elimina}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {full ? (
          <p className="text-[14px] text-muted">{s.limite(MAX_SUBGROUPS)}</p>
        ) : (
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={SUBGROUP_NAME_MAX}
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") create();
              }}
              enterKeyHint="done"
              placeholder={s.esempio}
              aria-label={s.nuovo}
              className={INPUT}
            />
            <button
              type="button"
              onClick={create}
              disabled={pending || !cleanSubgroupName(newName)}
              className="h-11 rounded-full bg-foreground px-4 text-[15px] font-medium text-background disabled:opacity-40"
            >
              {t.comune.crea}
            </button>
          </div>
        )}

        {message && (
          <p role="alert" className="text-center text-[14px] text-muted">
            {message}
          </p>
        )}

        <SheetButton onClick={onClose} primary>
          {t.comune.fatto}
        </SheetButton>
      </div>
    </BottomSheet>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground disabled:opacity-25"
    >
      {children}
    </button>
  );
}
