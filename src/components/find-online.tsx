"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useUser } from "@/components/auth-provider";
import { BottomSheet, SheetButton } from "@/components/bottom-sheet";
import { InfoIcon, SearchIcon } from "@/components/icons";
import { downloadOfficialPhoto, fetchLensQuota, searchOnline, type LensQuota } from "@/lib/find-online";
import {
  LENS_MAX_QUERY_LENGTH,
  LENS_MONTHLY_GLOBAL,
  LENS_MONTHLY_PER_USER,
  type LensLimit,
  type LensResult,
} from "@/lib/lens-limits";
import { useLanguage, useT } from "@/i18n/language";
import type { Messages } from "@/i18n/it";

/** L'avviso si mostra da solo solo la prima volta; poi con la ⓘ. */
const NOTICE_SEEN_KEY = "cleanfit:trova-online-visto";

/** Foto ufficiale scelta: il file passa per il percorso di Aggiungi (ritaglio, scontorno, ritocco). */
export type OfficialPhoto = { file: File; result: LensResult; query: string; reduced: boolean };

/**
 * "Trova online": cerca il capo con Google Lens partendo dalla foto ritoccata (`photo`), con il testo facoltativo
 * "Marca / codice articolo". Mostra i risultati in un pannello; il risultato scelto viene scaricato dal server e
 * passato a `onPick`. Se non trova niente resta la foto dell'utente.
 */
export function FindOnline({
  photo,
  disabled,
  onPick,
}: {
  photo: Blob | null;
  disabled?: boolean;
  onPick: (official: OfficialPhoto) => void;
}) {
  const userId = useUser()?.id;
  const t = useT();
  const f = t.trovaOnline;
  const { locale } = useLanguage();
  const [query, setQuery] = useState("");
  const [quota, setQuota] = useState<LensQuota | null>(null);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [results, setResults] = useState<{ list: LensResult[]; query: string } | null>(null);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState(false);
  const [notice, setNotice] = useState<"info" | "prima volta" | null>(null);
  const abort = useRef<AbortController | null>(null);

  const loadQuota = useCallback(async () => {
    try {
      setQuota(await fetchLensQuota());
    } catch (error) {
      // Senza il conteggio il pulsante resta attivo: i limiti li controlla comunque il server
      console.warn("Ricerche rimaste non caricate", error);
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- conteggio dal database al montaggio
    loadQuota();
  }, [userId, loadQuota]);

  useEffect(() => () => abort.current?.abort(), []);

  function limitMessage(limit: LensLimit) {
    return limit === "mese" ? f.limiteMese : limit === "persona" ? f.limitePersona(LENS_MONTHLY_PER_USER) : f.limiteOra;
  }

  function start() {
    if (!localStorage.getItem(NOTICE_SEEN_KEY)) {
      setNotice("prima volta");
      return;
    }
    search();
  }

  async function search() {
    if (!photo || searching) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setSearching(true);
    setMessage(null);
    try {
      const response = await searchOnline(photo, query, locale, controller.signal);
      if (response.status === "ok") {
        if (response.results.length) setResults({ list: response.results, query });
        else setMessage(f.nessunRisultato);
      } else if (response.status === "limite") {
        setMessage(limitMessage(response.limit));
      } else {
        setMessage(statusMessage(response.status, f));
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Ricerca online non riuscita", error);
      setMessage(f.errore);
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
        loadQuota();
      }
    }
  }

  async function pick(index: number) {
    if (!results || downloading !== null) return;
    const result = results.list[index];
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setDownloading(index);
    setDownloadError(false);
    try {
      const { file, reduced } = await downloadOfficialPhoto(result, controller.signal);
      setResults(null);
      setMessage(reduced ? f.ridotta : null);
      onPick({ file, result, query: results.query, reduced });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Foto ufficiale non scaricata", error);
      setDownloadError(true);
    } finally {
      if (!controller.signal.aborted) setDownloading(null);
    }
  }

  function closeResults(chosen: boolean) {
    abort.current?.abort();
    setDownloading(null);
    setDownloadError(false);
    setResults(null);
    if (!chosen) setMessage(f.nessunoScelto);
  }

  function closeNotice(confirmed: boolean) {
    const firstTime = notice === "prima volta";
    localStorage.setItem(NOTICE_SEEN_KEY, "1");
    setNotice(null);
    if (firstTime && confirmed) search();
  }

  const blocked = quota?.blocked ?? null;
  const status = !photo
    ? f.serveFoto
    : blocked
      ? limitMessage(blocked)
      : quota
        ? f.restano(quota.remaining)
        : null;

  return (
    <section className="space-y-3 rounded-3xl bg-surface p-5 ring-1 ring-line">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={start}
          disabled={!photo || searching || !!blocked || disabled}
          className="flex h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-foreground text-[16px] font-semibold text-background disabled:opacity-40"
        >
          <SearchIcon width={20} height={20} />
          {searching ? f.cerco : f.pulsante}
        </button>
        <button
          type="button"
          onClick={() => setNotice("info")}
          aria-label={f.info}
          className="flex h-13 w-13 items-center justify-center rounded-2xl bg-surface-muted"
        >
          <InfoIcon width={22} height={22} />
        </button>
      </div>

      <label className="block">
        <span className="mb-1.5 flex items-baseline justify-between gap-3 px-1">
          <span className="text-[15px] font-medium">{f.campo}</span>
          <span className="text-right text-[12px] text-muted">{f.campoNota}</span>
        </span>
        <input
          type="text"
          maxLength={LENS_MAX_QUERY_LENGTH}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          disabled={searching || disabled}
          placeholder={f.campoEsempio}
          autoCorrect="off"
          enterKeyHint="search"
          onKeyDown={(event) => {
            if (event.key === "Enter" && photo && !blocked) start();
          }}
          className="h-13 w-full rounded-2xl bg-background px-4 text-[16px] ring-1 ring-line outline-none focus:ring-2 focus:ring-foreground"
        />
      </label>

      {status && <p className="px-1 text-[13px] text-muted">{status}</p>}
      {message && (
        <p role="status" className="rounded-2xl bg-surface-muted px-4 py-3 text-[14px] leading-snug">
          {message}
        </p>
      )}

      {results && (
        <BottomSheet label={f.risultati} onClose={() => closeResults(false)}>
          <h2 className="text-[20px] font-semibold">{f.risultati}</h2>
          <p className="mt-1 text-[14px] text-muted">{f.scegli}</p>
          {downloadError && (
            <p role="alert" className="mt-3 rounded-2xl bg-surface-muted px-4 py-3 text-[14px]">
              {f.nonScaricata}
            </p>
          )}
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {results.list.map((result, index) => (
              <li key={`${result.thumbnail}-${index}`}>
                <button
                  type="button"
                  onClick={() => pick(index)}
                  disabled={downloading !== null}
                  className="w-full text-left disabled:opacity-60"
                >
                  <span className="relative block aspect-square overflow-hidden rounded-2xl bg-white ring-1 ring-line">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniatura esterna dai risultati di Lens */}
                    <img
                      src={result.thumbnail}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                    {downloading === index && (
                      <span className="absolute inset-0 flex items-center justify-center bg-background/80 px-2 text-center text-[13px] font-medium">
                        {f.scarico}
                      </span>
                    )}
                  </span>
                  <span className="mt-1.5 line-clamp-2 block text-[14px] leading-snug font-medium">
                    {result.title || result.source}
                  </span>
                  {result.source && <span className="block truncate text-[12px] text-muted">{result.source}</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="sticky bottom-0 mt-4 bg-background pt-2">
            <SheetButton onClick={() => closeResults(false)}>{f.nessunoDiQuesti}</SheetButton>
          </div>
        </BottomSheet>
      )}

      {notice && (
        <BottomSheet label={f.avvisoTitolo} onClose={() => closeNotice(false)}>
          <h2 className="text-[20px] font-semibold">{f.avvisoTitolo}</h2>
          <div className="mt-3 space-y-3 text-[15px] leading-relaxed">
            <p>{f.avvisoIntro}</p>
            <p>{f.avvisoScorciatoia}</p>
            <ul className="list-disc space-y-1.5 pl-5">
              {f.avvisoPunti(LENS_MONTHLY_GLOBAL, LENS_MONTHLY_PER_USER).map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
          <div className="mt-5">
            <SheetButton primary onClick={() => closeNotice(true)}>
              {f.avvisoOk}
            </SheetButton>
          </div>
        </BottomSheet>
      )}
    </section>
  );
}

function statusMessage(status: "cartella_piena" | "non_disponibile" | "errore", f: Messages["trovaOnline"]) {
  if (status === "cartella_piena") return f.cartellaPiena;
  if (status === "non_disponibile") return f.nonDisponibile;
  return f.errore;
}
