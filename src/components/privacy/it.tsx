import { B, List, Mail, PrivacyLayout, Section } from "@/components/privacy/parts";

/** Informativa in italiano: è il testo che fa fede. Se cambia, aggiornare anche en, es e de (e la data). */
export function PrivacyIt() {
  return (
    <PrivacyLayout title="Privacy" updated="Ultimo aggiornamento: 2 dicembre 2026">
      <Section title="Chi gestisce l’app">
        <p>
          Clean Fit è un’app gratuita gestita da Andrea Santonocito. Per qualsiasi domanda sui tuoi dati scrivi a{" "}
          <Mail />.
        </p>
      </Section>

      <Section title="Quali dati raccogliamo">
        <List>
          <li>
            <B>Email e password</B>, per il tuo account. La password è salvata in forma cifrata: nessuno può leggerla,
            nemmeno chi gestisce l’app.
          </li>
          <li>
            <B>La lingua dell’app</B>, salvata nell’account per mandarti le email nella tua lingua.
          </li>
          <li>
            <B>Le foto dei tuoi capi</B> e i loro dati: categoria, gruppi, colore, note, preferiti, capi da lavare.
          </li>
          <li>
            <B>Gli outfit e lo storico</B>: quali capi hai indossato e in che giorno.
          </li>
          <li>
            <B>Le ricerche “Trova online”</B>: per ogni ricerca il giorno e l’ora, legati al tuo account, per far
            rispettare i limiti di ricerche. Se usi un risultato, il capo può avere anche marca, nome del prodotto e link
            della pagina.
          </li>
        </List>
        <p>
          Ci si registra solo su invito: chi gestisce l’app vede l’indirizzo email di chi si è registrato con un suo
          invito e la data della registrazione.
        </p>
        <p>
          Non raccogliamo la posizione, i contatti né altri dati del telefono. L’app non usa cookie pubblicitari né
          strumenti di statistica. Sul telefono restano solo le impostazioni dell’app (per esempio il tema e la lingua) e
          quanto serve per restare collegati.
        </p>
      </Section>

      <Section title="Perché li trattiamo">
        <p>
          Trattiamo i tuoi dati perché servono a fornirti il servizio che hai chiesto registrandoti (art. 6, paragrafo
          1, lettera b del GDPR).
        </p>
      </Section>

      <Section title="Dove sono conservati e chi li tratta">
        <List>
          <li>
            <B>Supabase</B> conserva account, dati dei capi, outfit e foto su server a Francoforte, in Germania (Unione
            Europea). Ogni persona può vedere solo i propri dati, e le foto non hanno indirizzi pubblici.
          </li>
          <li>
            <B>Vercel</B> ospita l’app e la consegna al tuo telefono; registra dati tecnici delle visite, come
            l’indirizzo IP. Vercel è un’azienda statunitense e può trattare questi dati tecnici anche negli Stati Uniti,
            con le garanzie previste dall’EU-U.S. Data Privacy Framework.
          </li>
          <li>
            <B>Brevo</B> spedisce le email con i codici (verifica dell’account e recupero della password); per farlo
            riceve il tuo indirizzo email.
          </li>
          <li>
            <B>img.ly</B> fornisce il programma che toglie lo sfondo alle foto. Il telefono lo scarica dai loro server,
            che vedono quindi l’indirizzo IP; le tue foto invece non lasciano il telefono durante lo scontorno: vengono
            elaborate sul dispositivo e caricate solo su Supabase.
          </li>
          <li>
            <B>SerpApi</B> fa le ricerche “Trova online” con Google Lens, solo quando premi il pulsante. Riceve un
            link alla foto del fronte valido 5 minuti (la copia temporanea viene cancellata subito dopo la ricerca) e il
            testo “Marca / codice articolo”, se lo scrivi; li passa a Google per la ricerca. SerpApi e Google sono
            aziende statunitensi e trattano questi dati negli Stati Uniti. Le miniature dei risultati arrivano dai
            server di Google, che vedono quindi l’indirizzo IP. La foto ufficiale che scegli viene scaricata dal nostro
            server su Vercel, non dal tuo telefono, e non viene conservata: si salva solo la foto ritoccata, come le
            altre.
          </li>
        </List>
        <p>Questi servizi trattano i dati solo per far funzionare l’app.</p>
      </Section>

      <Section title="Cosa non facciamo">
        <p>
          I tuoi dati non vengono venduti, ceduti ad altri né usati per pubblicità o profilazione. Le foto servono solo a
          mostrarti il tuo armadio.
        </p>
      </Section>

      <Section title="Per quanto tempo">
        <p>
          Conserviamo i dati finché hai l’account. Quando lo elimini, spariscono con lui. Il registro delle ricerche
          “Trova online” si cancella da solo dopo 13 mesi; se elimini l’account resta solo il numero delle ricerche,
          senza legame con te.
        </p>
      </Section>

      <Section title="Come eliminare l’account e tutti i dati">
        <p>
          Nell’app apri <B>Profilo → Elimina account</B> e conferma con “Elimina tutto”. Vengono cancellati subito
          l’account, tutti i capi, le foto, gli outfit e lo storico. Non si può annullare. Se l’eliminazione si
          interrompe (per esempio perché manca la connessione), riprende da sola alla prossima apertura dell’app e
          l’account viene eliminato solo quando non resta nessuna foto.
        </p>
        <p>
          Se non riesci più ad accedere, scrivi a <Mail /> dall’indirizzo del tuo account e lo eliminiamo noi.
        </p>
      </Section>

      <Section title="I tuoi diritti">
        <p>
          Puoi chiedere in ogni momento di vedere, correggere, scaricare o cancellare i tuoi dati, di limitarne il
          trattamento o di opporti al trattamento, scrivendo a <Mail />.
          Se pensi che i tuoi dati non siano trattati correttamente, puoi rivolgerti al Garante per la protezione dei
          dati personali.
        </p>
      </Section>
    </PrivacyLayout>
  );
}
