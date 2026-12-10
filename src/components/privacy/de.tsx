import { B, List, Mail, PrivacyLayout, Section } from "@/components/privacy/parts";

/** Traduzione dell'informativa italiana (it.tsx), che fa fede. */
export function PrivacyDe() {
  return (
    <PrivacyLayout
      title="Datenschutz"
      updated="Zuletzt aktualisiert: 10. Dezember 2026"
      note="Dies ist eine Übersetzung der italienischen Datenschutzerklärung. Bei Abweichungen gilt die italienische Fassung."
    >
      <Section title="Wer die App betreibt">
        <p>
          Clean Fit ist eine kostenlose App, die von Andrea Santonocito betrieben wird. Bei Fragen zu deinen Daten
          schreib an <Mail />.
        </p>
      </Section>

      <Section title="Welche Daten wir erheben">
        <List>
          <li>
            <B>E-Mail und Passwort</B> für dein Konto. Das Passwort wird verschlüsselt gespeichert: Niemand kann es
            lesen, auch nicht, wer die App betreibt.
          </li>
          <li>
            <B>Die Sprache der App</B>, im Konto gespeichert, damit du die E-Mails in deiner Sprache bekommst.
          </li>
          <li>
            <B>Die Fotos deiner Kleidung</B> und ihre Angaben: Kategorie, Gruppen, Farbe, Notizen, Favoriten, Teile in
            der Wäsche.
          </li>
          <li>
            <B>Outfits und Verlauf</B>: welche Teile du an welchem Tag getragen hast.
          </li>
        </List>
        <p>
          Die Registrierung ist nur mit Einladung möglich: Wer die App betreibt, sieht bei den eigenen Einladungen die
          E-Mail-Adresse der Person, die sich damit registriert hat, und das Datum der Registrierung.
        </p>
        <p>
          Mit einer <B>Weitersagen</B>-Einladung wartet das Konto, bis die Person, die die App betreibt, es freigibt:
          Für die Entscheidung sieht sie deine E-Mail-Adresse und das Datum der Anfrage und bekommt eine
          Benachrichtigung per E-Mail mit deiner Adresse. Solange das Konto wartet, kannst du keine Daten speichern. Wird
          die Anfrage abgelehnt, wird das Konto sofort gelöscht.
        </p>
        <p>
          Wir erheben weder deinen Standort noch deine Kontakte oder andere Daten deines Handys. Die App verwendet keine
          Werbe-Cookies und keine Statistik-Tools. Auf dem Handy bleiben nur die Einstellungen der App (zum Beispiel
          Design und Sprache) und das, was nötig ist, damit du angemeldet bleibst.
        </p>
      </Section>

      <Section title="Warum wir sie verarbeiten">
        <p>
          Wir verarbeiten deine Daten, weil sie nötig sind, um dir den Dienst bereitzustellen, den du mit deiner
          Registrierung angefordert hast (Art. 6 Abs. 1 lit. b DSGVO).
        </p>
      </Section>

      <Section title="Wo die Daten gespeichert werden und wer sie verarbeitet">
        <List>
          <li>
            <B>Supabase</B> speichert Konten, Angaben zur Kleidung, Outfits und Fotos auf Servern in Frankfurt,
            Deutschland (Europäische Union). Jede Person sieht nur ihre eigenen Daten, und die Fotos haben keine
            öffentlichen Adressen.
          </li>
          <li>
            <B>Vercel</B> hostet die App und liefert sie an dein Handy aus; dabei werden technische Daten der Besuche
            erfasst, zum Beispiel die IP-Adresse. Vercel ist ein US-Unternehmen und kann diese technischen Daten auch in
            den USA verarbeiten, mit den Garantien des EU-U.S. Data Privacy Framework.
          </li>
          <li>
            <B>Brevo</B> verschickt die E-Mails mit den Codes (Bestätigung des Kontos und Wiederherstellung des
            Passworts), die Willkommens-E-Mail, wenn ein wartendes Konto freigegeben wird, und an die Person, die die App
            betreibt, die Benachrichtigung über eine neue Zugangsanfrage; dafür erhält es deine E-Mail-Adresse.
          </li>
          <li>
            <B>img.ly</B> stellt das Programm bereit, das den Hintergrund der Fotos entfernt. Dein Handy lädt es von
            deren Servern herunter, die deshalb die IP-Adresse sehen; deine Fotos verlassen beim Freistellen dagegen
            nicht das Handy: Sie werden auf dem Gerät verarbeitet und nur zu Supabase hochgeladen.
          </li>
        </List>
        <p>Diese Dienste verarbeiten die Daten nur, damit die App funktioniert.</p>
      </Section>

      <Section title="Was wir nicht tun">
        <p>
          Deine Daten werden nicht verkauft, nicht an andere weitergegeben und nicht für Werbung oder Profilbildung
          verwendet. Die Fotos dienen nur dazu, dir deinen Schrank zu zeigen.
        </p>
      </Section>

      <Section title="Wie lange">
        <p>Wir speichern die Daten, solange du das Konto hast. Wenn du es löschst, verschwinden sie mit ihm.</p>
      </Section>

      <Section title="So löschst du dein Konto und alle Daten">
        <p>
          Öffne in der App <B>Profil → Konto löschen</B> und bestätige mit „Alles löschen“. Konto, alle Kleidungsstücke,
          Fotos, Outfits und Verlauf werden sofort gelöscht. Das lässt sich nicht rückgängig machen. Wird das Löschen
          unterbrochen (zum Beispiel weil keine Verbindung besteht), geht es beim nächsten Öffnen der App von selbst
          weiter, und das Konto wird erst gelöscht, wenn kein Foto mehr übrig ist.
        </p>
        <p>
          Wartet dein Konto auf Freigabe, kannst du es auf dem Warte-Bildschirm mit <B>Anfrage löschen</B> löschen.
        </p>
        <p>
          Wenn du dich nicht mehr anmelden kannst, schreib von der Adresse deines Kontos an <Mail />, dann löschen wir es
          für dich.
        </p>
      </Section>

      <Section title="Deine Rechte">
        <p>
          Du kannst jederzeit verlangen, deine Daten einzusehen, zu berichtigen, herunterzuladen oder zu löschen, ihre
          Verarbeitung einzuschränken oder ihr zu widersprechen: Schreib dazu an <Mail />. Wenn du meinst, dass deine Daten nicht korrekt behandelt werden, kannst du dich an die
          italienische Datenschutzbehörde wenden (Garante per la protezione dei dati personali).
        </p>
      </Section>
    </PrivacyLayout>
  );
}
