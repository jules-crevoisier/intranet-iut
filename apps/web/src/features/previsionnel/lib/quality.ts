import { totalHours, type Hours } from "./hetd";
import { courseLabel, fmtHours, TEACHING_TYPES } from "./labels";
import { durationGap, fmtDuration } from "./progression";

export type Tab = "informations" | "equipe" | "progression" | "evaluations" | "besoins";

export interface QualityCourse {
  id: string;
  code: string;
  title: string;
  inactive: boolean;
  hours: Required<Hours>;
  sessionMinutes: number;
  groupsTd: number;
  groupsTp: number;
  staff: { teacherId: string; lead: boolean; hours: Required<Hours> }[];
  progression: { count: number; minutes: number };
  coefficientCount: number;
}

export type IssueCode =
  | "NO_LEAD"
  | "NO_PROGRESSION"
  | "PROGRESSION_VOLUME"
  | "STAFF_VOLUME"
  | "NO_VOLUME"
  | "NO_COEFFICIENT"
  | "GROUPS"
  | "SESSION_STEP";

export const ISSUE_TITLE: Record<IssueCode, string> = {
  NO_LEAD: "Matières sans responsable",
  NO_PROGRESSION: "Progression non définie",
  PROGRESSION_VOLUME: "Progression et volume différents",
  STAFF_VOLUME: "Répartition des heures incohérente",
  NO_VOLUME: "Aucun volume saisi",
  NO_COEFFICIENT: "Matières sans coefficient d’UE",
  GROUPS: "Nombre de groupes manquant",
  SESSION_STEP: "Volume qui n’est pas un multiple de la durée de séance",
};

export interface Issue {
  code: IssueCode;
  severity: "error" | "warning";
  courseId: string;
  courseCode: string;
  message: string;
  tab: Tab;
}

const TAB_OF: Record<IssueCode, Tab> = {
  NO_LEAD: "equipe",
  NO_PROGRESSION: "progression",
  PROGRESSION_VOLUME: "progression",
  STAFF_VOLUME: "equipe",
  NO_VOLUME: "informations",
  NO_COEFFICIENT: "informations",
  GROUPS: "informations",
  SESSION_STEP: "informations",
};

export function issueHref(i: { courseId: string; tab: Tab }): string {
  return `/previsionnel/matieres/${i.courseId}?onglet=${i.tab}`;
}

/** Contrôle qualité d'une matière (écran 12). Les matières hors service ne sont pas contrôlées. */
export function checkCourse(c: QualityCourse): Issue[] {
  if (c.inactive) return [];
  const label = courseLabel(c.code, c.title);
  const out: Issue[] = [];
  const push = (code: IssueCode, severity: Issue["severity"], message: string) =>
    out.push({ code, severity, courseId: c.id, courseCode: c.code, message, tab: TAB_OF[code] });

  const volume = totalHours(c.hours);
  if (!c.staff.some((s) => s.lead)) push("NO_LEAD", "error", `${label} n’a pas de responsable.`);
  if (volume === 0) push("NO_VOLUME", "error", `${label} n’a aucun volume horaire.`);
  if (c.progression.count === 0) push("NO_PROGRESSION", "warning", `La progression de ${label} n’est pas définie.`);
  else if (volume > 0) {
    const gap = durationGap([{ durationMinutes: c.progression.minutes }], volume);
    if (gap !== 0) {
      push(
        "PROGRESSION_VOLUME",
        "warning",
        `La progression de ${label} totalise ${fmtDuration(c.progression.minutes)} pour un volume de ${fmtHours(volume)} (écart de ${fmtDuration(Math.abs(gap))} ${gap > 0 ? "en trop" : "manquantes"}).`,
      );
    }
  }
  if (c.staff.length > 0) {
    const gaps: string[] = [];
    for (const t of TEACHING_TYPES) {
      const sum = c.staff.reduce((s, x) => s + x.hours[t], 0);
      const diff = Math.round((sum - c.hours[t]) * 100) / 100;
      if (diff !== 0) gaps.push(`${t} : ${diff > 0 ? "+" : "−"}${fmtHours(Math.abs(diff))}`);
    }
    if (gaps.length) push("STAFF_VOLUME", "warning", `Dans ${label}, les heures réparties ne correspondent pas au volume (${gaps.join(", ")}).`);
  } else if (volume > 0) {
    push("STAFF_VOLUME", "warning", `Aucune heure de ${label} n’est répartie entre des intervenants.`);
  }
  if (c.coefficientCount === 0) push("NO_COEFFICIENT", "warning", `${label} n’est rattachée à aucune UE avec un coefficient.`);
  if ((c.hours.TD > 0 && c.groupsTd < 1) || (c.hours.TP > 0 && c.groupsTp < 1)) push("GROUPS", "error", `${label} a des heures de TD ou de TP mais pas de groupe.`);
  const step = c.sessionMinutes / 60;
  if (step > 0 && TEACHING_TYPES.some((t) => c.hours[t] > 0 && Math.abs(c.hours[t] / step - Math.round(c.hours[t] / step)) > 1e-6)) {
    push("SESSION_STEP", "warning", `Un volume de ${label} n’est pas un multiple de la séance de ${fmtDuration(c.sessionMinutes)}.`);
  }
  return out;
}

/** Une matière est « prête » à verrouiller quand elle n'a aucune anomalie bloquante (erreur). */
export function lockBlockers(issues: Issue[]): Issue[] {
  return issues.filter((i) => i.severity === "error" || i.code === "NO_PROGRESSION" || i.code === "NO_COEFFICIENT");
}
