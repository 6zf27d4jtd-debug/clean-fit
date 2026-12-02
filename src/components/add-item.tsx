"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useUser } from "@/components/auth-provider";
import { CropEditor } from "@/components/crop-editor";
import { EraserEditor } from "@/components/eraser-editor";
import { PlusIcon } from "@/components/icons";
import { FindOnline, type OfficialPhoto } from "@/components/find-online";
import { EMPTY_DETAILS, isValidProductUrl, ItemDetails, type ItemDetailsValue } from "@/components/item-details";
import { isItemLimitError, MAX_ITEMS, saveItem } from "@/lib/items";
import { brandFromQuery } from "@/lib/find-online";
import type { CropRect } from "@/lib/photo";
import { finishCutout, processPhoto, progressLabel, type PhotoProgress } from "@/lib/photo-pipeline";
import { useT } from "@/i18n/language";

type Side = "fronte" | "retro";

/** Foto scelta e riquadro attorno al capo: bastano per rifare lo scontorno (Riprova, Ritaglia). */
type Source = { file: File; originalUrl: string; crop: CropRect };

type Photo =
  | { status: "vuota" }
  | ({ status: "in coda" | "elaborazione"; progress?: PhotoProgress } & Source)
  // cutout: scontornato trasparente (PNG), base per la gomma; final: foto ritoccata e compressa (JPEG), da salvare
  | ({ status: "pronta"; cutout: Blob; final: Blob; finalUrl: string; erased?: boolean } & Source)
  | ({ status: "errore" } & Source);

/**
 * Foto aperta nell'editor di ritaglio; `crop` c'è quando si ritaglia di nuovo una foto già scontornata,
 * `official` quando è la foto ufficiale scelta con "Trova online".
 */
type Cropping = { side: Side; file: File; originalUrl: string; crop?: CropRect; official?: OfficialPhoto };

/** Di chi è la foto del fronte in uso: dell'utente o ufficiale (Trova online). */
type FrontSource = "mia" | "ufficiale";

const EMPTY: Photo = { status: "vuota" };

export function AddItem() {
  const userId = useUser()?.id;
  const t = useT();
  const a = t.aggiungi;
  const LABELS: Record<Side, string> = { fronte: t.capo.fronte, retro: t.capo.retro };
  const [photos, setPhotos] = useState<Record<Side, Photo>>({ fronte: EMPTY, retro: EMPTY });
  // Con "Trova online" il fronte ha due versioni: quella in uso (photos.fronte) e l'altra, tenuta qui in memoria
  // per tornare indietro senza rifare lo scontorno. Si salva solo quella in uso.
  const [otherFront, setOtherFront] = useState<Photo>(EMPTY);
  const [frontSource, setFrontSource] = useState<FrontSource>("mia");
  const [details, setDetails] = useState<ItemDetailsValue>(EMPTY_DETAILS);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [cropping, setCropping] = useState<Cropping | null>(null);
  const [erasing, setErasing] = useState<Side | null>(null);
  // Le foto vengono scontornate una alla volta, nell'ordine in cui sono state confermate.
  const queue = useRef<Promise<void>>(Promise.resolve());
  // Versione di ogni lato: se la foto viene cambiata o tolta, il risultato vecchio viene scartato.
  const versions = useRef<Record<Side, number>>({ fronte: 0, retro: 0 });
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function objectUrl(blob: Blob) {
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return url;
  }

  function revoke(url: string | undefined) {
    if (!url) return;
    URL.revokeObjectURL(url);
    urls.current.delete(url);
  }

  /** Libera gli URL di una foto, tranne `keep` (la foto originale riusata quando si ritaglia di nuovo). */
  function release(photo: Photo, keep?: string) {
    if (photo.status === "vuota") return;
    if (photo.originalUrl !== keep) revoke(photo.originalUrl);
    if (photo.status === "pronta") revoke(photo.finalUrl);
  }

  function update(side: Side, version: number, photo: Photo) {
    if (versions.current[side] !== version) return;
    setPhotos((prev) => ({ ...prev, [side]: photo }));
  }

  /** Ritocco automatico dopo la gomma, con l'URL per la miniatura. */
  async function finish(cutout: Blob) {
    const final = await finishCutout(cutout);
    return { final, finalUrl: objectUrl(final) };
  }

  function openCrop(side: Side, file: File) {
    setSaved(false);
    setCropping({ side, file, originalUrl: objectUrl(file) });
  }

  function recrop(side: Side) {
    const photo = photos[side];
    if (photo.status === "vuota") return;
    // Ritagliare rifà lo scontorno da capo: i ritocchi con la gomma andrebbero persi
    if (
      photo.status === "pronta" &&
      photo.erased &&
      !window.confirm(a.ritagliaDiNuovo)
    )
      return;
    setCropping({ side, file: photo.file, originalUrl: photo.originalUrl, crop: photo.crop });
  }

  function cancelCrop() {
    // Una foto nuova annullata non serve più; una già in uso resta com'era.
    if (cropping && !cropping.crop) revoke(cropping.originalUrl);
    // Foto ufficiale annullata: torna la foto dell'utente
    if (cropping?.official && !cropping.crop) {
      setPhotos((prev) => ({ ...prev, fronte: otherFront }));
      setOtherFront(EMPTY);
      setFrontSource("mia");
    }
    setCropping(null);
  }

  function confirmCrop(crop: CropRect) {
    if (!cropping) return;
    const { side, file, originalUrl, official } = cropping;
    release(photos[side], originalUrl);
    setCropping(null);
    if (official && !cropping.crop) {
      // Dati del prodotto dal risultato scelto; la marca dal testo cercato, se non c'era già (modificabili)
      setDetails((prev) => ({
        ...prev,
        brand: prev.brand || brandFromQuery(official.query),
        productName: official.result.title || prev.productName,
        productUrl: official.result.link ?? prev.productUrl,
      }));
    } else if (side === "fronte" && !cropping.crop) {
      // Foto nuova scelta dall'utente: sostituisce entrambe le versioni del fronte
      release(otherFront);
      setOtherFront(EMPTY);
      setFrontSource("mia");
    }
    process(side, { file, originalUrl, crop });
  }

  /** Foto ufficiale scelta con "Trova online": la foto dell'utente resta da parte, l'ufficiale va nel ritaglio. */
  function pickOfficial(official: OfficialPhoto) {
    const mine = frontSource === "mia" ? photos.fronte : otherFront;
    const previousOfficial = frontSource === "mia" ? otherFront : photos.fronte;
    if (mine.status !== "pronta") return;
    versions.current.fronte++;
    release(previousOfficial);
    setOtherFront(mine);
    setPhotos((prev) => ({ ...prev, fronte: EMPTY }));
    setFrontSource("ufficiale");
    setSaved(false);
    setCropping({ side: "fronte", file: official.file, originalUrl: objectUrl(official.file), official });
  }

  /** Passa dalla foto dell'utente a quella ufficiale e viceversa (entrambe già pronte o non riuscite). */
  function switchFront(source: FrontSource) {
    if (source === frontSource || otherFront.status === "vuota" || frontWorking) return;
    versions.current.fronte++;
    const current = photos.fronte;
    setPhotos((prev) => ({ ...prev, fronte: otherFront }));
    setOtherFront(current);
    setFrontSource(source);
  }

  function process(side: Side, source: Source) {
    const version = ++versions.current[side];
    setPhotos((prev) => ({ ...prev, [side]: { status: "in coda", ...source } }));

    queue.current = queue.current.then(async () => {
      if (versions.current[side] !== version) return;
      update(side, version, { status: "elaborazione", ...source });
      try {
        const { cutout, final } = await processPhoto(source.file, source.crop, (progress) =>
          update(side, version, { status: "elaborazione", progress, ...source }),
        );
        if (versions.current[side] !== version) return;
        const finalUrl = objectUrl(final);
        update(side, version, { status: "pronta", cutout, final, finalUrl, ...source });
      } catch (error) {
        console.warn("Scontorno non riuscito", error);
        update(side, version, { status: "errore", ...source });
      }
    });
  }

  /** Sostituisce lo scontornato con la versione ritoccata con la gomma e rifà il ritocco automatico. */
  async function confirmErase(side: Side, cutout: Blob) {
    setErasing(null);
    const photo = photos[side];
    if (photo.status !== "pronta") return;
    const version = versions.current[side];
    try {
      const { final, finalUrl } = await finish(cutout);
      if (versions.current[side] !== version) return revoke(finalUrl);
      revoke(photo.finalUrl);
      update(side, version, { ...photo, cutout, final, finalUrl, erased: true });
    } catch (error) {
      console.warn("Ritocco non riuscito", error);
    }
  }

  function retry(side: Side) {
    const photo = photos[side];
    if (photo.status !== "errore") return;
    const { file, originalUrl, crop } = photo;
    process(side, { file, originalUrl, crop });
  }

  function remove(side: Side) {
    versions.current[side]++;
    release(photos[side]);
    // Togliendo una delle due versioni del fronte resta l'altra
    if (side === "fronte" && otherFront.status !== "vuota") {
      setPhotos((prev) => ({ ...prev, fronte: otherFront }));
      setOtherFront(EMPTY);
      setFrontSource(frontSource === "mia" ? "ufficiale" : "mia");
      return;
    }
    setPhotos((prev) => ({ ...prev, [side]: EMPTY }));
  }

  /** Dopo il salvataggio: via tutte le foto, comprese le versioni messe da parte. */
  function clearAll() {
    versions.current.fronte++;
    versions.current.retro++;
    release(photos.fronte);
    release(photos.retro);
    release(otherFront);
    setPhotos({ fronte: EMPTY, retro: EMPTY });
    setOtherFront(EMPTY);
    setFrontSource("mia");
  }

  const front = photos.fronte;
  const back = photos.retro;
  const frontWorking = front.status === "in coda" || front.status === "elaborazione";
  // Foto dell'utente, la sola che si manda a "Trova online"
  const myFront = frontSource === "mia" ? front : otherFront;
  const missing =
    front.status === "vuota"
      ? a.mancaFronte
      : front.status === "errore" || back.status === "errore"
        ? a.mancaRiprova
        : front.status !== "pronta" || back.status === "in coda" || back.status === "elaborazione"
          ? a.mancaScontorno
          : !details.categoryId
            ? a.mancaCategoria
            : !isValidProductUrl(details.productUrl)
              ? t.dettagli.linkNonValido
              : null;

  async function save() {
    if (missing || saving || !userId || front.status !== "pronta" || !details.categoryId) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveItem(userId, {
        categoryId: details.categoryId,
        groupingIds: details.groupingIds,
        color: details.color,
        notes: details.notes,
        brand: details.brand,
        productName: details.productName,
        productUrl: details.productUrl,
        front: front.final,
        back: back.status === "pronta" ? back.final : undefined,
      });
      clearAll();
      setDetails(EMPTY_DETAILS);
      setSaved(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      console.warn("Salvataggio non riuscito", error);
      setSaveError(
        isItemLimitError(error) ? a.limite(MAX_ITEMS) : a.nonSalvato,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 pb-6">
      {saved && (
        <div role="status" className="rounded-3xl bg-foreground px-5 py-4 text-[15px] text-background">
          <p className="font-semibold">{a.salvato}</p>
          <p className="mt-0.5 opacity-80">
            {a.altroPrima}
            <Link href="/" className="underline underline-offset-2">
              {a.altroLink}
            </Link>
            {a.altroDopo}
          </p>
        </div>
      )}

      <Link
        href="/aggiungi/importa"
        className="flex h-13 items-center justify-center rounded-2xl border border-dashed border-line text-[16px] font-medium"
      >
        {a.importa}
      </Link>

      <p className="rounded-3xl bg-surface-muted px-5 py-4 text-[15px] leading-relaxed">
        <span className="font-medium">{a.consiglio}</span> {a.consiglioTesto}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {(["fronte", "retro"] as const).map((side) => (
          <PhotoSlot
            key={side}
            label={LABELS[side]}
            hint={side === "fronte" ? t.dettagli.obbligatoria : t.dettagli.facoltativa}
            photo={photos[side]}
            onChoose={(file) => openCrop(side, file)}
            onRecrop={() => recrop(side)}
            onErase={() => setErasing(side)}
            onRetry={() => retry(side)}
            onRemove={() => remove(side)}
          />
        ))}
      </div>

      {otherFront.status !== "vuota" && (
        <div>
          <p className="mb-2 px-1 text-[15px] font-medium">{t.trovaOnline.sceltaFoto}</p>
          <div role="radiogroup" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-muted p-1">
            {(["mia", "ufficiale"] as const).map((source) => (
              <button
                key={source}
                type="button"
                role="radio"
                aria-checked={frontSource === source}
                onClick={() => switchFront(source)}
                disabled={frontWorking || saving}
                className={`h-11 rounded-xl text-[15px] font-medium ${
                  frontSource === source ? "bg-background shadow-sm" : "text-muted"
                }`}
              >
                {source === "mia" ? t.trovaOnline.miaFoto : t.trovaOnline.fotoUfficiale}
              </button>
            ))}
          </div>
        </div>
      )}

      <FindOnline
        photo={myFront.status === "pronta" ? myFront.final : null}
        disabled={saving || frontWorking}
        onPick={pickOfficial}
      />

      {cropping && (
        <CropEditor
          key={cropping.originalUrl}
          imageUrl={cropping.originalUrl}
          label={LABELS[cropping.side]}
          initialCrop={cropping.crop}
          onCancel={cancelCrop}
          onConfirm={confirmCrop}
        />
      )}

      <ItemDetails value={details} onChange={setDetails} disabled={saving} />

      <div className="space-y-2">
        <button
          type="button"
          onClick={save}
          disabled={!!missing || saving}
          className="h-13 w-full rounded-2xl bg-foreground text-[16px] font-semibold text-background disabled:opacity-40"
        >
          {saving ? t.comune.salvataggio : a.salvaCapo}
        </button>
        {(saveError ?? missing) && (
          <p role={saveError ? "alert" : undefined} className="text-center text-[14px] text-muted">
            {saveError ?? missing}
          </p>
        )}
      </div>

      {erasing && photos[erasing].status === "pronta" && (
        <EraserEditor
          image={photos[erasing].cutout}
          label={LABELS[erasing]}
          onCancel={() => setErasing(null)}
          onConfirm={(cutout) => confirmErase(erasing, cutout)}
        />
      )}
    </div>
  );
}

function PhotoSlot({
  label,
  hint,
  photo,
  onChoose,
  onRecrop,
  onErase,
  onRetry,
  onRemove,
}: {
  label: string;
  hint: string;
  photo: Photo;
  onChoose: (file: File) => void;
  onRecrop: () => void;
  onErase: () => void;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const t = useT();
  const f = t.foto;
  const inputRef = useRef<HTMLInputElement>(null);
  const working = photo.status === "in coda" || photo.status === "elaborazione";

  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={working}
        aria-label={photo.status === "vuota" ? f.aggiungiFoto(label) : f.cambiaFoto(label)}
        className={`relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-3xl ${
          photo.status === "vuota" ? "border border-dashed border-line" : "bg-surface-muted"
        }`}
      >
        {photo.status === "vuota" && (
          <span className="flex flex-col items-center gap-2 text-muted">
            <PlusIcon width={28} height={28} />
            <span className="text-[13px] font-medium">{f.scattaOScegli}</span>
          </span>
        )}

        {photo.status === "pronta" && (
          // eslint-disable-next-line @next/next/no-img-element -- immagine locale (blob:), non ottimizzabile da next/image
          <img src={photo.finalUrl} alt={f.ritoccato(label)} className="h-full w-full object-cover" />
        )}

        {(working || photo.status === "errore") && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- immagine locale (blob:) */}
            <img src={photo.originalUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
            <span className="relative px-3 text-center text-[13px] leading-snug font-medium whitespace-pre-line">
              {photo.status === "errore"
                ? f.nonRiuscito
                : photo.status === "in coda"
                  ? f.inAttesa
                  : progressLabel(photo.progress, t)}
            </span>
          </>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onChoose(file);
        }}
      />

      <p className="mt-2 px-1">
        <span className="block text-[15px] font-medium">{label}</span>
        <span className="block text-[12px] text-muted">{hint}</span>
      </p>

      {photo.status === "errore" && <p className="mt-1 px-1 text-[13px] leading-snug text-muted">{f.scontornoNonRiuscito}</p>}

      {(photo.status === "pronta" || photo.status === "errore") && (
        <div className="mt-1 grid grid-cols-2">
          {photo.status === "pronta" ? (
            <>
              <SlotButton onClick={onRecrop}>{f.ritaglia}</SlotButton>
              <SlotButton onClick={onErase}>{f.gomma}</SlotButton>
            </>
          ) : (
            <SlotButton onClick={onRetry}>{t.comune.riprova}</SlotButton>
          )}
          <SlotButton onClick={onRemove} muted>
            {f.togli}
          </SlotButton>
        </div>
      )}
    </div>
  );
}

function SlotButton({ onClick, muted, children }: { onClick: () => void; muted?: boolean; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-11 text-[14px] font-medium ${muted ? "text-muted" : "text-foreground"}`}
    >
      {children}
    </button>
  );
}
