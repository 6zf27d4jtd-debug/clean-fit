import { B, List, Mail, PrivacyLayout, Section } from "@/components/privacy/parts";

/** Traduzione dell'informativa italiana (it.tsx), che fa fede. */
export function PrivacyEs() {
  return (
    <PrivacyLayout
      title="Privacidad"
      updated="Última actualización: 2 de diciembre de 2026"
      note="Esta es una traducción de la política de privacidad en italiano. Si hay diferencias, prevalece la versión italiana."
    >
      <Section title="Quién gestiona la app">
        <p>
          Clean Fit es una app gratuita gestionada por Andrea Santonocito. Para cualquier pregunta sobre tus datos,
          escribe a <Mail />.
        </p>
      </Section>

      <Section title="Qué datos recogemos">
        <List>
          <li>
            <B>Email y contraseña</B>, para tu cuenta. La contraseña se guarda cifrada: nadie puede leerla, ni siquiera
            quien gestiona la app.
          </li>
          <li>
            <B>El idioma de la app</B>, guardado en la cuenta para enviarte los emails en tu idioma.
          </li>
          <li>
            <B>Las fotos de tu ropa</B> y sus datos: categoría, grupos, color, notas, favoritos, prendas para lavar.
          </li>
          <li>
            <B>Los outfits y el historial</B>: qué prendas te has puesto y qué día.
          </li>
          <li>
            <B>Las búsquedas de “Buscar online”</B>: el día y la hora de cada búsqueda, vinculados a tu cuenta, para
            aplicar los límites de búsquedas. Si usas un resultado, la prenda puede tener también marca, nombre del
            producto y enlace de la página.
          </li>
        </List>
        <p>
          El registro es solo por invitación: quien gestiona la app ve la dirección de email de quien se ha registrado
          con una de sus invitaciones y la fecha del registro.
        </p>
        <p>
          No recogemos tu ubicación, tus contactos ni otros datos del teléfono. La app no usa cookies publicitarias ni
          herramientas de estadística. En el teléfono solo quedan los ajustes de la app (por ejemplo el tema y el
          idioma) y lo necesario para mantener la sesión iniciada.
        </p>
      </Section>

      <Section title="Por qué los tratamos">
        <p>
          Tratamos tus datos porque son necesarios para prestarte el servicio que pediste al registrarte (art. 6,
          apartado 1, letra b del RGPD).
        </p>
      </Section>

      <Section title="Dónde se guardan y quién los trata">
        <List>
          <li>
            <B>Supabase</B> guarda las cuentas, los datos de las prendas, los outfits y las fotos en servidores de
            Fráncfort, en Alemania (Unión Europea). Cada persona solo puede ver sus propios datos, y las fotos no tienen
            direcciones públicas.
          </li>
          <li>
            <B>Vercel</B> aloja la app y la entrega a tu teléfono; registra datos técnicos de las visitas, como la
            dirección IP. Vercel es una empresa estadounidense y puede tratar estos datos técnicos también en Estados
            Unidos, con las garantías previstas por el EU-U.S. Data Privacy Framework.
          </li>
          <li>
            <B>Brevo</B> envía los emails con los códigos (verificación de la cuenta y recuperación de la contraseña);
            para ello recibe tu dirección de email.
          </li>
          <li>
            <B>img.ly</B> proporciona el programa que quita el fondo de las fotos. El teléfono lo descarga de sus
            servidores, que por tanto ven la dirección IP; tus fotos, en cambio, no salen del teléfono durante el
            recorte: se procesan en el dispositivo y se suben solo a Supabase.
          </li>
          <li>
            <B>SerpApi</B> hace las búsquedas de “Buscar online” con Google Lens, solo cuando pulsas el botón. Recibe un
            enlace a la foto delantera válido 5 minutos (la copia temporal se borra justo después de la búsqueda) y el
            texto “Marca / código de artículo”, si lo escribes; los pasa a Google para la búsqueda. SerpApi y Google son
            empresas estadounidenses y tratan estos datos en Estados Unidos. Las miniaturas de los resultados llegan
            de los servidores de Google, que ven por tanto la dirección IP. La foto oficial que eliges la descarga
            nuestro servidor en Vercel, no tu teléfono, y no se conserva: solo se guarda la foto retocada, como las
            demás.
          </li>
        </List>
        <p>Estos servicios tratan los datos solo para que la app funcione.</p>
      </Section>

      <Section title="Lo que no hacemos">
        <p>
          Tus datos no se venden, no se ceden a otros ni se usan para publicidad o elaboración de perfiles. Las fotos
          solo sirven para mostrarte tu armario.
        </p>
      </Section>

      <Section title="Durante cuánto tiempo">
        <p>
          Conservamos los datos mientras tengas la cuenta. Cuando la eliminas, desaparecen con ella. El registro de
          las búsquedas de “Buscar online” se borra solo a los 13 meses; si eliminas la cuenta, queda solo el número
          de búsquedas, sin relación contigo.
        </p>
      </Section>

      <Section title="Cómo eliminar la cuenta y todos los datos">
        <p>
          En la app abre <B>Perfil → Eliminar cuenta</B> y confirma con «Eliminar todo». Se borran enseguida la cuenta,
          todas las prendas, las fotos, los outfits y el historial. No se puede deshacer. Si la eliminación se
          interrumpe (por ejemplo, porque no hay conexión), se reanuda sola la próxima vez que abras la app, y la cuenta
          se elimina solo cuando no queda ninguna foto.
        </p>
        <p>
          Si ya no puedes iniciar sesión, escribe a <Mail /> desde la dirección de tu cuenta y la eliminamos nosotros.
        </p>
      </Section>

      <Section title="Tus derechos">
        <p>
          Puedes pedir en cualquier momento ver, corregir, descargar o borrar tus datos, limitar su tratamiento u
          oponerte a él, escribiendo a <Mail />. Si crees
          que tus datos no se tratan correctamente, puedes dirigirte a la autoridad italiana de protección de datos
          (Garante per la protezione dei dati personali).
        </p>
      </Section>
    </PrivacyLayout>
  );
}
