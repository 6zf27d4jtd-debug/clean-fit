import type { Messages } from "./it";

export const en = {
  lingua: {
    titolo: "Language",
    automatica: "Automatic",
    comeIlTelefono: (lingua: string) => `Same as the phone: ${lingua}`,
  },
} satisfies Messages;
