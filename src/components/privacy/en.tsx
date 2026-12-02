import { B, List, Mail, PrivacyLayout, Section } from "@/components/privacy/parts";

/** Traduzione dell'informativa italiana (it.tsx), che fa fede. */
export function PrivacyEn() {
  return (
    <PrivacyLayout
      title="Privacy"
      updated="Last updated: 2 December 2026"
      note="This is a translation of the Italian privacy notice. If anything differs, the Italian version applies."
    >
      <Section title="Who runs the app">
        <p>
          Clean Fit is a free app run by Andrea Santonocito. For any question about your data, write to <Mail />.
        </p>
      </Section>

      <Section title="What data we collect">
        <List>
          <li>
            <B>Email and password</B>, for your account. The password is stored encrypted: nobody can read it, not even
            the person who runs the app.
          </li>
          <li>
            <B>The app language</B>, saved in your account so that emails reach you in your language.
          </li>
          <li>
            <B>The photos of your clothes</B> and their details: category, groups, colour, notes, favourites, items to
            wash.
          </li>
          <li>
            <B>Outfits and history</B>: which clothes you wore and on which day.
          </li>
          <li>
            <B>“Find online” searches</B>: the date and time of each search, linked to your account, to enforce the
            search limits. If you use a result, the item can also have a brand, product name and page link.
          </li>
        </List>
        <p>
          Sign-up is by invitation only: the person who runs the app can see the email address of whoever signed up
          with one of their invitations, and the sign-up date.
        </p>
        <p>
          We don’t collect your location, your contacts or any other data from your phone. The app uses no advertising
          cookies and no analytics tools. Your phone only keeps the app settings (for example the theme and the
          language) and what is needed to keep you signed in.
        </p>
      </Section>

      <Section title="Why we process it">
        <p>
          We process your data because it is needed to provide the service you asked for by signing up (Article 6(1)(b)
          GDPR).
        </p>
      </Section>

      <Section title="Where your data is stored and who processes it">
        <List>
          <li>
            <B>Supabase</B> stores accounts, clothing details, outfits and photos on servers in Frankfurt, Germany
            (European Union). Each person can only see their own data, and photos have no public addresses.
          </li>
          <li>
            <B>Vercel</B> hosts the app and delivers it to your phone; it records technical data about visits, such as
            the IP address. Vercel is a US company and may also process this technical data in the United States, with
            the safeguards provided by the EU-U.S. Data Privacy Framework.
          </li>
          <li>
            <B>Brevo</B> sends the emails with the codes (account verification and password recovery); to do this it
            receives your email address.
          </li>
          <li>
            <B>img.ly</B> provides the program that removes the background from photos. Your phone downloads it from
            their servers, which therefore see the IP address; your photos, however, never leave your phone during
            background removal: they are processed on the device and uploaded only to Supabase.
          </li>
          <li>
            <B>SerpApi</B> runs the “Find online” searches with Google Lens, only when you press the button. It receives
            a link to the front photo that is valid for 5 minutes (the temporary copy is deleted right after the search)
            and the “Brand / item code” text, if you enter it; it passes them to Google for the search. SerpApi and
            Google are US companies and process this data in the United States. The result thumbnails come from
            Google’s servers, which therefore see the IP address. The official photo you choose is downloaded by our
            server on Vercel, not by your phone, and is not kept: only the retouched photo is saved, like the others.
          </li>
        </List>
        <p>These services process data only to make the app work.</p>
      </Section>

      <Section title="What we don’t do">
        <p>
          Your data is never sold, passed on to others or used for advertising or profiling. The photos are only used to
          show you your wardrobe.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your data for as long as you have the account. When you delete it, the data goes with it. The log
          of “Find online” searches is deleted automatically after 13 months; if you delete your account, only the
          number of searches remains, with no link to you.
        </p>
      </Section>

      <Section title="How to delete your account and all your data">
        <p>
          In the app, open <B>Profile → Delete account</B> and confirm with “Delete everything”. Your account, all your
          clothes, photos, outfits and history are deleted straight away. This can’t be undone. If the deletion is
          interrupted (for example because there is no connection), it resumes by itself the next time you open the app,
          and the account is deleted only once no photos are left.
        </p>
        <p>
          If you can no longer sign in, write to <Mail /> from your account’s email address and we will delete it for
          you.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can ask at any time to see, correct, download or delete your data, to restrict its processing or to object
          to its processing, by writing to <Mail />. If you think
          your data is not being handled correctly, you can contact the Italian data protection authority (Garante per
          la protezione dei dati personali).
        </p>
      </Section>
    </PrivacyLayout>
  );
}
