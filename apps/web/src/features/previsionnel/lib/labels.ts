import type { CourseStatus } from "@nexus/db";

/** Libellés français et formats d'affichage du module Prévisionnel. Aucun code seul : toujours un intitulé. */

export type TeachingType = "CM" | "TD" | "TP" | "PTUT";
export const TEACHING_TYPES: TeachingType[] = ["CM", "TD", "TP", "PTUT"];

export const TEACHING_TYPE_LABEL: Record<TeachingType, string> = {
  CM: "Cours magistral (CM)",
  TD: "Travaux dirigés (TD)",
  TP: "Travaux pratiques (TP)",
  PTUT: "Projet tutoré (PTUT)",
};

export const SESSION_KIND_LABEL: Record<string, string> = {
  CM: "Cours magistral",
  TD: "Travaux dirigés",
  TP: "Travaux pratiques",
  PTUT: "Projet tutoré",
  EVALUATION: "Évaluation",
  SAE: "SAÉ",
  AUTRE: "Autre",
};

/** État de la fiche : Course.status tel qu'il est en base. */
export type CourseLevel = CourseStatus;

export const COURSE_LEVEL_LABEL: Record<CourseLevel, string> = {
  BROUILLON: "Brouillon",
  A_VALIDER: "À valider",
  VALIDEE: "Validée",
  VERROUILLEE: "Verrouillée",
  HORS_SERVICE: "Hors service",
};

export const COURSE_LEVEL_TONE: Record<CourseLevel, "neutral" | "warning" | "info" | "success" | "danger"> = {
  BROUILLON: "neutral",
  A_VALIDER: "warning",
  VALIDEE: "info",
  VERROUILLEE: "success",
  HORS_SERVICE: "neutral",
};

export const WEEKDAY_LABEL: Record<number, string> = {
  1: "lundi",
  2: "mardi",
  3: "mercredi",
  4: "jeudi",
  5: "vendredi",
  6: "samedi",
  7: "dimanche",
};

export const WEEKDAY_OPTIONS = [1, 2, 3, 4, 5].map((d) => ({ id: String(d), label: capitalize(WEEKDAY_LABEL[d]!) }));

export function capitalize(s: string): string {
  return s.length ? s[0]!.toUpperCase() + s.slice(1) : s;
}

export const CONSTRAINT_KIND_LABEL: Record<string, string> = {
  INDISPONIBILITE: "Indisponibilité",
  PLAGE_SOUHAITEE: "Plage souhaitée",
  MAX_HEURES_JOUR: "Plafond d’heures par jour",
  MAX_JOURS_SEMAINE: "Plafond de jours par semaine",
  PAS_DE_COURS_TARDIF: "Pas de cours en fin de journée",
  REGROUPEMENT_JOURS: "Regroupement des enseignements sur des jours",
  AUTRE: "Autre contrainte",
};

export const CONSTRAINT_RECURRENCE_LABEL: Record<string, string> = {
  PONCTUELLE: "Ponctuelle (dates précises)",
  HEBDOMADAIRE: "Chaque semaine",
  TOUTES_LES_SEMAINES_PAIRES: "Les semaines paires",
  TOUTES_LES_SEMAINES_IMPAIRES: "Les semaines impaires",
  PERIODE: "Sur toute la période",
};

/** Heure de journée en minutes depuis minuit -> « 14 h 30 ». */
export function fmtMinutes(m: number | null | undefined): string {
  if (m == null) return "—";
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm === 0 ? `${h} h` : `${h} h ${String(mm).padStart(2, "0")}`;
}

/** Heures décimales -> « 12 h », « 1,5 h ». */
export function fmtHours(h: number): string {
  return `${fmtNumber(h)} h`;
}

export function fmtNumber(n: number, digits = 2): string {
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return r.toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

export function courseLabel(code: string, title: string): string {
  return `${code} – ${title}`;
}

export function personName(u: { firstName: string; lastName: string }): string {
  return `${u.firstName} ${u.lastName}`;
}

/** Plage horaire lisible : « mercredi de 14 h à 17 h 15 », « lundi, mardi toute la journée ». */
export function describeRange(weekdays: number[], start: number | null, end: number | null): string {
  const days = weekdays.length ? weekdays.map((d) => WEEKDAY_LABEL[d] ?? String(d)).join(", ") : "tous les jours";
  if (start == null || end == null) return `${days}, toute la journée`;
  return `${days}, de ${fmtMinutes(start)} à ${fmtMinutes(end)}`;
}

export const EVALUATION_KIND_LABEL: Record<string, string> = {
  DS: "Devoir surveillé",
  CONTROLE_CONTINU: "Contrôle continu",
  TP_NOTE: "TP noté",
  ORAL: "Oral",
  PROJET: "Projet",
  SAE: "SAÉ",
  AUTRE: "Autre",
};

export const REDUCTION_KIND_LABEL: Record<string, string> = {
  RESPONSABILITE_PEDAGOGIQUE: "Responsabilité pédagogique",
  RECHERCHE: "Recherche",
  MANDAT: "Mandat",
  PROJET: "Projet",
  AUTRE: "Autre décharge",
};

export const CONSTRAINT_SCOPE_LABEL: Record<string, string> = {
  TOUTES_MATIERES: "Toutes mes matières",
  MATIERE: "Une matière précise",
  TYPE_SEANCE: "Un type de séance",
  GROUPE: "Un groupe",
};

export const HARDNESS_LABEL: Record<string, string> = { DURE: "Obligatoire", PREFERENCE: "Préférence" };

export const DECISION_OUTCOME_LABEL: Record<string, string> = {
  TRANSMISE: "Transmise au chef de département",
  ACCEPTEE_DURE: "Acceptée comme contrainte dure",
  ACCEPTEE_PREFERENCE: "Acceptée comme préférence pondérée",
  PARTIELLE: "Acceptée en partie",
  REFUSEE: "Refusée",
  EXPIREE: "Expirée",
};
