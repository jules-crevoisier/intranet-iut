import { demoUsers as baseUsers } from "@/mocks/data";
import type { Role } from "@/modules/registry";

/** Identités fictives du sélecteur de rôle de démonstration, pour tous les rôles du registre. Aucune personne réelle. */
export const demoUsers: Record<Role, { name: string; detail: string }> = {
  ...baseUsers,
  "responsable-formation": { name: "Hélène Roche", detail: "Responsable de formation, département Informatique" },
  "chef-departement": { name: "Paul Vidal", detail: "Chef du département Informatique" },
  secretariat: { name: "Camille Renard", detail: "Secrétariat pédagogique" },
  direction: { name: "Claire Dubois", detail: "Direction de l’IUT" },
};
