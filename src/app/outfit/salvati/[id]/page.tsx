import { Suspense } from "react";
import { OutfitBuilderSkeleton, SavedOutfitEditor } from "@/components/outfit-builder";
import { BackLink, PageHeader } from "@/components/page-header";
import { Text } from "@/i18n/text";

// L'id arriva dall'indirizzo, noto solo nel browser: con Cache Components va letto dentro un Suspense.
export default function ModificaOutfitPage({ params }: PageProps<"/outfit/salvati/[id]">) {
  return (
    <>
      <BackLink href="/outfit/salvati" label={<Text id="outfit.salvati" />} />
      <PageHeader title={<Text id="salvati.modificaTitolo" />} />
      <Suspense fallback={<OutfitBuilderSkeleton />}>
        <SavedOutfitEditor params={params} />
      </Suspense>
    </>
  );
}
