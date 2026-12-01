import { AddItem } from "@/components/add-item";
import { PageHeader } from "@/components/page-header";
import { Text } from "@/i18n/text";

export default function AggiungiPage() {
  return (
    <>
      <PageHeader title={<Text id="nav.aggiungi" />} subtitle={<Text id="aggiungi.sottotitolo" />} />
      <AddItem />
    </>
  );
}
