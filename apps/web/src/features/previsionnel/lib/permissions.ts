import type { Role as DbRole } from "@nexus/db";

/**
 * Droits du module. Les rôles de démonstration (enseignant, responsable EDT, administrateur) se projettent
 * sur la spécification : l'administrateur tient lieu de chef de département et de responsable de formation.
 */
export type PrevRole = DbRole;

const EDT: PrevRole[] = ["RESPONSABLE_EDT", "ADMIN"];
const CHEF: PrevRole[] = ["CHEF_DEPARTEMENT", "ADMIN"];
const FORMATION: PrevRole[] = ["RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT", "ADMIN"];
const TEACHER: PrevRole[] = ["ENSEIGNANT", "VACATAIRE"];

export const can = {
  /** Lire tout le prévisionnel du département. */
  readAll: (r: PrevRole) => [...EDT, ...CHEF, ...FORMATION, "DIRECTION", "SECRETARIAT"].includes(r),
  /** Modifier les informations d'une matière dont on est responsable (enseignant) ou toute matière (valideurs). */
  editCourse: (r: PrevRole, isLead: boolean) => FORMATION.includes(r) || (TEACHER.includes(r) && isLead),
  /** Répartir les heures : responsable de matière et valideurs. */
  distribute: (r: PrevRole, isLead: boolean) => FORMATION.includes(r) || (TEACHER.includes(r) && isLead),
  submit: (r: PrevRole, isLead: boolean) => TEACHER.includes(r) && isLead,
  validate: (r: PrevRole) => FORMATION.includes(r),
  lock: (r: PrevRole) => EDT.includes(r),
  logistics: (r: PrevRole) => EDT.includes(r) || FORMATION.includes(r),
  instruct: (r: PrevRole) => EDT.includes(r),
  decideAsChef: (r: PrevRole) => CHEF.includes(r),
  settings: (r: PrevRole) => CHEF.includes(r),
  seeAllServices: (r: PrevRole) => [...EDT, ...CHEF, ...FORMATION, "DIRECTION", "SECRETARIAT"].includes(r),
  isTeacher: (r: PrevRole) => TEACHER.includes(r),
};
