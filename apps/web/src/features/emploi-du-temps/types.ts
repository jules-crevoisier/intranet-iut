import { formatDayLong, formatRange } from "./dates";
import { kindShort } from "./labels";

export interface ChangeView {
  id: string;
  kind: string;
  reason: string | null;
  author: string | null;
  /** Instant ISO. */
  createdAt: string;
  notified: boolean;
  before: string;
  after: string;
}

export interface SessionView {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  kind: string;
  status: "BROUILLON" | "PUBLIEE" | "ANNULEE";
  draftId: string | null;
  /** Jour à Paris (AAAA-MM-JJ) et minutes depuis minuit. */
  ymd: string;
  startMinute: number;
  endMinute: number;
  room: { id: string; code: string; name: string; building: string | null } | null;
  groups: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
  cancelled: boolean;
  moved: boolean;
  modified: boolean;
  note: string | null;
  /** Version de la séance (instant de dernière modification) : sert à détecter un conflit d'édition. */
  version: string;
  /** Page de cours liée à la séance (cours du jour), le cas échéant. */
  coursePageId: string | null;
  /** Matériel à emprunter pour cette séance (besoins déclarés par l'enseignant). */
  equipmentNeeds: { id: string; categoryName: string; quantityPerStudent: number; deadline: string; instruction: string | null }[];
  /** Déplacement demandé, en attente de validation du chef de département (séance publiée, au-delà du seuil). */
  pendingMove: { requestId: string; startsAt: string; endsAt: string; roomId: string | null; roomName: string | null; reason: string } | null;
  changes: ChangeView[];
}

export interface DayInfo {
  ymd: string;
  /** Événements du calendrier (férié, fermeture…) en texte. */
  notices: string[];
}

export interface WeekFilters {
  groupe?: string;
  enseignant?: string;
  salle?: string;
  type?: string;
}

/** État de la séance, en toutes lettres (jamais par la couleur seule). */
export function stateLabels(s: Pick<SessionView, "cancelled" | "moved" | "modified" | "status">): string[] {
  const out: string[] = [];
  if (s.cancelled) out.push("Annulée");
  else {
    if (s.moved) out.push("Déplacée");
    if (s.modified && !s.moved) out.push("Modifiée");
    if (s.status === "BROUILLON") out.push("Brouillon");
  }
  return out;
}

/** Nom accessible complet : « Réseaux, TP, mardi 12 janvier, 10 h à 12 h, salle 204 ». */
export function sessionAccessibleName(s: SessionView): string {
  const parts = [
    `${s.courseTitle}, ${kindShort[s.kind] ?? s.kind}`,
    formatDayLong(s.ymd),
    formatRange(s.startMinute, s.endMinute),
    s.room ? `salle ${s.room.name}` : "sans salle",
  ];
  if (s.groups.length) parts.push(s.groups.map((g) => g.name).join(", "));
  const states = stateLabels(s);
  if (states.length) parts.push(states.join(", "));
  return parts.join(", ");
}
