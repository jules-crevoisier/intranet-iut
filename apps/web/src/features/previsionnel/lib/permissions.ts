import type { Role as DbRole } from "@nexus/db";

/**
 * Droits du module, par rôle de la base (matrices des spécifications 04 et 05). Chaque fonction de la
 * spécification a son rôle : l'administrateur n'est pas un chef de département déguisé, il ne fait que lire.
 */
export type PrevRole = DbRole;

const EDT: PrevRole[] = ["RESPONSABLE_EDT"];
const CHEF: PrevRole[] = ["CHEF_DEPARTEMENT"];
const FORMATION: PrevRole[] = ["RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"];
const TEACHER: PrevRole[] = ["ENSEIGNANT", "VACATAIRE"];
/** Lecture de tout le prévisionnel du périmètre. */
const OVERVIEW: PrevRole[] = ["RESPONSABLE_EDT", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT", "DIRECTION", "SECRETARIAT", "ADMIN"];

export const can = {
  /** Lire tout le prévisionnel du département. */
  readAll: (r: PrevRole) => OVERVIEW.includes(r),
  /** Modifier les informations d'une matière dont on est responsable (enseignant) ou toute matière (valideurs). */
  editCourse: (r: PrevRole, isLead: boolean) => FORMATION.includes(r) || (TEACHER.includes(r) && isLead),
  /** Répartir les heures : responsable de matière et valideurs. */
  distribute: (r: PrevRole, isLead: boolean) => FORMATION.includes(r) || (TEACHER.includes(r) && isLead),
  submit: (r: PrevRole, isLead: boolean) => TEACHER.includes(r) && isLead,
  /** Valider ou renvoyer une fiche soumise, la mettre hors service. */
  validate: (r: PrevRole) => FORMATION.includes(r),
  /** Verrouiller un périmètre avant la génération (responsable de l'emploi du temps seul). */
  lock: (r: PrevRole) => EDT.includes(r),
  /** Déverrouiller une matière : le responsable de l'emploi du temps, ou le chef qui décide de la rouvrir. */
  unlock: (r: PrevRole) => EDT.includes(r) || CHEF.includes(r),
  logistics: (r: PrevRole) => EDT.includes(r) || FORMATION.includes(r),
  /** Instruire les contraintes : accepter, refuser, accepter en partie, transmettre. */
  instruct: (r: PrevRole) => EDT.includes(r),
  decideAsChef: (r: PrevRole) => CHEF.includes(r),
  /** Seuils, circuit et coefficients : modifiés par le chef, consultés par le responsable de l'emploi du temps. */
  settings: (r: PrevRole) => CHEF.includes(r),
  /** Ouvrir, fermer, prolonger, verrouiller une fenêtre de saisie des contraintes. */
  manageWindows: (r: PrevRole) => EDT.includes(r) || CHEF.includes(r),
  /** Ajuster les décharges de service. */
  adjustReductions: (r: PrevRole) => CHEF.includes(r),
  /** Voir les contraintes des autres : instructeurs, direction (lecture), responsables de formation (matières). */
  seeConstraints: (r: PrevRole) => EDT.includes(r) || CHEF.includes(r) || r === "DIRECTION" || r === "RESPONSABLE_FORMATION",
  seeAllServices: (r: PrevRole) => OVERVIEW.includes(r),
  isTeacher: (r: PrevRole) => TEACHER.includes(r),
};

export type { DbRole };
