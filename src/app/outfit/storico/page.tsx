import { OutfitHistory } from "@/components/outfit-history";
import { BackLink, PageHeader } from "@/components/page-header";
import { Text } from "@/i18n/text";

export default function StoricoPage() {
  return (
    <>
      <BackLink href="/outfit" label={<Text id="nav.outfit" />} />
      <PageHeader title={<Text id="outfit.storico" />} subtitle={<Text id="storico.sottotitolo" />} />
      <OutfitHistory />
    </>
  );
}
