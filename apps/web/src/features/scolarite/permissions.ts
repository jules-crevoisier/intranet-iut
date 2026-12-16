/**
 * Droits de la scolarité à partir du rôle en base. Le registre de rôles de l'interface ne contient pas
 * encore « secrétariat » : les rôles de gestion (GESTIONNAIRE, SECRETARIAT, ADMIN...) sont reconnus ici.
 */
export type RoleDb =
  | "ETUDIANT"
  | "ENSEIGNANT"
  | "VACATAIRE"
  | "RESPONSABLE_EDT"
  | "RESPONSABLE_FORMATION"
  | "CHEF_DEPARTEMENT"
  | "GESTIONNAIRE"
  | "SECRETARIAT"
  | "DIRECTION"
  | "ADMIN";

const SECRETARIAT: RoleDb[] = ["SECRETARIAT", "GESTIONNAIRE", "ADMIN"];
const RESPONSABLES: RoleDb[] = ["RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"];
const ENSEIGNANTS: RoleDb[] = ["ENSEIGNANT", "VACATAIRE", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"];

export const estEtudiant = (r: RoleDb) => r === "ETUDIANT";
/** Secrétariat désigné : seul à voir les pièces de justificatif. */
export const estSecretariat = (r: RoleDb) => SECRETARIAT.includes(r);
export const estEnseignant = (r: RoleDb) => ENSEIGNANTS.includes(r) || r === "RESPONSABLE_EDT";
/** Secrétariat ou responsables de formation et de département. */
export const estGestion = (r: RoleDb) => SECRETARIAT.includes(r) || RESPONSABLES.includes(r) || r === "DIRECTION";

export const peutInstruireJustificatif = estSecretariat;
export const peutVoirPiece = estSecretariat;
export const peutFaireAppel = (r: RoleDb) => ENSEIGNANTS.includes(r) || SECRETARIAT.includes(r);
export const peutCorrigerAppelClos = estSecretariat;
export const peutSaisirNotes = (r: RoleDb) => ENSEIGNANTS.includes(r) || SECRETARIAT.includes(r);
export const peutPublierNotes = (r: RoleDb) => RESPONSABLES.includes(r) || SECRETARIAT.includes(r);
export const peutParametrer = (r: RoleDb) => r === "RESPONSABLE_FORMATION" || SECRETARIAT.includes(r);
export const peutVoirValidation = estGestion;
export const peutSaisirDecisionJury = (r: RoleDb) => r === "RESPONSABLE_FORMATION" || SECRETARIAT.includes(r) || r === "CHEF_DEPARTEMENT";
/** Président du jury : seul à corriger une décision après verrouillage. */
export const estPresidentJury = (r: RoleDb) => r === "CHEF_DEPARTEMENT" || r === "ADMIN";
export const peutVoirAbsencesGroupe = (r: RoleDb) => estGestion(r) || r === "ENSEIGNANT" || r === "VACATAIRE";
/** Peut agir sur toutes les matières de son périmètre (pas seulement les siennes). */
export const peutGererToutesMatieres = (r: RoleDb) => SECRETARIAT.includes(r) || RESPONSABLES.includes(r);
