import { en } from "./en";
import type { Messages } from "./it";

/** Fase 2: il resto è ancora in inglese (ripiego per le lingue non tradotte), lo spagnolo e il tedesco arrivano dopo. */
export const es = {
  ...en,
  lingua: {
    titolo: "Idioma",
    automatica: "Automático",
    comeIlTelefono: (lingua: string) => `Igual que el teléfono: ${lingua}`,
  },
} satisfies Messages;
