/**
 * Droits de la scolarité à partir du rôle en base (spécification 08, tableau « Rôles et droits »).
 * Le secrétariat est le seul rôle à instruire les justificatifs et à voir les pièces ; le gestionnaire
 * (matériel, salles) n'a aucun droit particulier dans ce module.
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

const SECRETARIAT: RoleDb[] = ["SECRETARIAT"];
const RESPONSABLES: RoleDb[] = ["RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"];
const ENSEIGNANTS: RoleDb[] = ["ENSEIGNANT", "VACATAIRE", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"];
/** Saisie (appel, notes) : l'équipe pédagogique et le secrétariat. Le chef de département et la direction consultent et valident, sans saisir. */
const SAISIE: RoleDb[] = ["ENSEIGNANT", "VACATAIRE", "RESPONSABLE_FORMATION", "SECRETARIAT"];

export const estEtudiant = (r: RoleDb) => r === "ETUDIANT";
/** Secrétariat désigné : seul à voir les pièces de justificatif. */
export const estSecretariat = (r: RoleDb) => SECRETARIAT.includes(r);
export const estEnseignant = (r: RoleDb) => ENSEIGNANTS.includes(r) || r === "RESPONSABLE_EDT";
/** Secrétariat ou responsables de formation et de département. */
export const estGestion = (r: RoleDb) => SECRETARIAT.includes(r) || RESPONSABLES.includes(r) || r === "DIRECTION" || r === "ADMIN";

export const peutInstruireJustificatif = estSecretariat;
export const peutVoirPiece = estSecretariat;
export const peutFaireAppel = (r: RoleDb) => SAISIE.includes(r);
export const peutCorrigerAppelClos = estSecretariat;
export const peutSaisirNotes = (r: RoleDb) => SAISIE.includes(r);
/** Consultation des évaluations et des notes : en plus de la saisie, le chef de département, la direction et l'administrateur (lecture seule). */
export const peutConsulterNotes = (r: RoleDb) => SAISIE.includes(r) || r === "CHEF_DEPARTEMENT" || r === "DIRECTION" || r === "ADMIN";
/** Voit toutes les évaluations de son périmètre, pas seulement celles de ses matières. */
export const voitToutesEvaluations = (r: RoleDb) => peutGererToutesMatieres(r) || r === "DIRECTION" || r === "ADMIN";
/** Liste des étudiants et composition des groupes. */
export const peutVoirEffectifs = (r: RoleDb) => estGestion(r);
export const peutPublierNotes = (r: RoleDb) => RESPONSABLES.includes(r) || SECRETARIAT.includes(r);
export const peutParametrer = (r: RoleDb) => r === "RESPONSABLE_FORMATION" || SECRETARIAT.includes(r) || r === "ADMIN";
export const peutVoirValidation = estGestion;
export const peutSaisirDecisionJury = (r: RoleDb) => r === "RESPONSABLE_FORMATION" || SECRETARIAT.includes(r) || r === "CHEF_DEPARTEMENT";
/** Président du jury : seul à corriger une décision après verrouillage. */
export const estPresidentJury = (r: RoleDb) => r === "CHEF_DEPARTEMENT" || r === "ADMIN";
export const peutVoirAbsencesGroupe = (r: RoleDb) => estGestion(r) || r === "ENSEIGNANT" || r === "VACATAIRE";
/** Peut agir sur toutes les matières de son périmètre (pas seulement les siennes). */
export const peutGererToutesMatieres = (r: RoleDb) => SECRETARIAT.includes(r) || RESPONSABLES.includes(r);
/** Fixe la date de passation d'un rattrapage accepté (avec le secrétariat). */
export const peutPlanifierRattrapage = estSecretariat;
