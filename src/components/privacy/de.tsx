import { B, List, Mail, PrivacyLayout, Section } from "@/components/privacy/parts";

/** Traduzione dell'informativa italiana (it.tsx), che fa fede. */
export function PrivacyDe() {
  return (
    <PrivacyLayout
      title="Datenschutz"
      updated="Zuletzt aktualisiert: 2. Dezember 2026"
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
          <li>
            <B>Die Suchen mit „Online finden“</B>: Datum und Uhrzeit jeder Suche, mit deinem Konto verknüpft, damit die
            Suchlimits eingehalten werden. Wenn du ein Ergebnis verwendest, kann das Teil auch Marke, Produktname und
            Link der Seite haben.
          </li>
        </List>
        <p>
          Die Registrierung ist nur mit Einladung möglich: Wer die App betreibt, sieht bei den eigenen Einladungen die
          E-Mail-Adresse der Person, die sich damit registriert hat, und das Datum der Registrierung.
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
            Passworts); dafür erhält es deine E-Mail-Adresse.
          </li>
          <li>
            <B>img.ly</B> stellt das Programm bereit, das den Hintergrund der Fotos entfernt. Dein Handy lädt es von
            deren Servern herunter, die deshalb die IP-Adresse sehen; deine Fotos verlassen beim Freistellen dagegen
            nicht das Handy: Sie werden auf dem Gerät verarbeitet und nur zu Supabase hochgeladen.
          </li>
          <li>
            <B>SerpApi</B> führt die Suchen mit „Online finden“ über Google Lens aus, nur wenn du auf den Button tippst.
            SerpApi bekommt einen 5 Minuten gültigen Link zum Foto der Vorderseite (die vorübergehende Kopie wird direkt
            nach der Suche gelöscht) und den Text „Marke / Artikelnummer“, falls du ihn eingibst, und gibt beides für
            die Suche an Google weiter. SerpApi und Google sind US-Unternehmen und verarbeiten diese Daten in den USA.
            Die Vorschaubilder der Ergebnisse kommen von Servern von Google, die deshalb die IP-Adresse sehen. Das
            offizielle Foto, das du auswählst, lädt unser Server bei Vercel herunter, nicht dein Handy, und es wird
            nicht aufbewahrt: Gespeichert wird nur das bearbeitete Foto, wie die anderen.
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
        <p>
          Wir speichern die Daten, solange du das Konto hast. Wenn du es löschst, verschwinden sie mit ihm. Das
          Protokoll der Suchen mit „Online finden“ wird nach 13 Monaten automatisch gelöscht; wenn du dein Konto
          löschst, bleibt nur die Anzahl der Suchen, ohne Bezug zu dir.
        </p>
      </Section>

      <Section title="So löschst du dein Konto und alle Daten">
        <p>
          Öffne in der App <B>Profil → Konto löschen</B> und bestätige mit „Alles löschen“. Konto, alle Kleidungsstücke,
          Fotos, Outfits und Verlauf werden sofort gelöscht. Das lässt sich nicht rückgängig machen. Wird das Löschen
          unterbrochen (zum Beispiel weil keine Verbindung besteht), geht es beim nächsten Öffnen der App von selbst
          weiter, und das Konto wird erst gelöscht, wenn kein Foto mehr übrig ist.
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
