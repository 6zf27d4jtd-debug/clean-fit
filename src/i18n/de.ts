import type { Messages } from "./it";

export const de = {
  lingua: {
    titolo: "Sprache",
    automatica: "Automatisch",
    comeIlTelefono: (lingua: string) => `Wie auf dem Telefon: ${lingua}`,
  },
} satisfies Messages;
