export type SectionAdmin =
  | "tableau"
  | "organisation"
  | "parametres"
  | "annees"
  | "calendrier"
  | "groupes"
  | "salles"
  | "personnes"
  | "audit"
  | "integrations";

/** Sections du référentiel ouvertes au responsable de l'emploi du temps, pour son département. */
const sectionsReferentielEdt: readonly SectionAdmin[] = ["calendrier", "groupes", "salles"];

export function estAdministrateur(role: string): boolean {
  return role === "administrateur";
}

export function peutAcceder(role: string, section: SectionAdmin): boolean {
  if (estAdministrateur(role)) return true;
  if (role === "responsable-edt") return sectionsReferentielEdt.includes(section);
  return false;
}

/** Le responsable EDT n'agit que sur son département ; l'administrateur sur tout l'établissement. */
export function departementImpose(role: string, scopeId: string): string | null {
  return role === "responsable-edt" ? scopeId : null;
}
