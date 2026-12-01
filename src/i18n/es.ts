import type { Messages } from "./it";

export const es = {
  lingua: {
    titolo: "Idioma",
    automatica: "Automático",
    comeIlTelefono: (lingua: string) => `Igual que el teléfono: ${lingua}`,
  },
} satisfies Messages;
