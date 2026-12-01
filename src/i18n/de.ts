import { en } from "./en";
import type { Messages } from "./it";

/** Fase 2: il resto è ancora in inglese (ripiego per le lingue non tradotte), lo spagnolo e il tedesco arrivano dopo. */
export const de = {
  ...en,
  lingua: {
    titolo: "Sprache",
    automatica: "Automatisch",
    comeIlTelefono: (lingua: string) => `Wie auf dem Telefon: ${lingua}`,
  },
} satisfies Messages;
