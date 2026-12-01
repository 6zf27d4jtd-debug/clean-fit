import { InviteManager } from "@/components/invite-manager";
import { BackLink, PageHeader } from "@/components/page-header";
import { Text } from "@/i18n/text";

export default function InvitaPage() {
  return (
    <>
      <BackLink href="/profilo" label={<Text id="nav.profilo" />} />
      <PageHeader title={<Text id="amministrazione.invitaAmici" />} subtitle={<Text id="inviti.sottotitolo" />} />
      <InviteManager />
    </>
  );
}
