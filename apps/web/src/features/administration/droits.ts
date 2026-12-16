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

/** Sections du référentiel ouvertes, pour leur département, au responsable de l'emploi du temps et au chef de département. */
const sectionsReferentielDepartement: readonly SectionAdmin[] = ["calendrier", "groupes", "salles"];

/** Rôles limités au référentiel de leur propre département. */
const rolesDepartement: readonly string[] = ["responsable-edt", "chef-departement"];

export function estAdministrateur(role: string): boolean {
  return role === "administrateur";
}

export function estRoleDepartement(role: string): boolean {
  return rolesDepartement.includes(role);
}

export function peutAcceder(role: string, section: SectionAdmin): boolean {
  if (estAdministrateur(role)) return true;
  if (estRoleDepartement(role)) return sectionsReferentielDepartement.includes(section);
  return false;
}

/** Le responsable EDT et le chef de département n'agissent que sur leur département ; l'administrateur sur tout l'établissement. */
export function departementImpose(role: string, scopeId: string): string | null {
  return estRoleDepartement(role) ? scopeId : null;
}
