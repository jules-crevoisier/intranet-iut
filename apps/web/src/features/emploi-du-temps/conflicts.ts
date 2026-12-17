/**
 * Détection de conflits d'une séance (fonctions pures, testées).
 * Règles essentielles (non désactivables) : un enseignant, un groupe (et ses parents ou enfants) et une salle
 * ne peuvent être qu'à un seul endroit à la fois. S'y ajoutent la capacité de la salle, les réservations
 * confirmées et les périodes bloquantes du calendrier.
 */
import { formatRange, parisParts } from "./dates";

export interface GroupRef {
  id: string;
  name: string;
  parentId: string | null;
  /** Effectif (étudiants inscrits dans ce groupe) ; 0 si inconnu. */
  headcount: number;
}

export interface RoomRef {
  id: string;
  name: string;
  capacity: number;
}

/** Séance à contrôler ou séance déjà placée. Les instants sont en millisecondes (epoch). */
export interface Slot {
  id: string;
  label: string;
  start: number;
  end: number;
  roomId: string | null;
  teacherIds: string[];
  groupIds: string[];
}

/** Période pendant laquelle une salle ou des groupes ne sont pas disponibles. */
export interface Blocked {
  kind: "reservation" | "calendrier";
  label: string;
  start: number;
  end: number;
  roomId?: string;
  /** Absent : vaut pour tous les groupes. */
  groupIds?: string[];
}

export interface ConflictContext {
  groups: Record<string, GroupRef>;
  rooms: Record<string, RoomRef>;
  teachers: Record<string, string>;
  blocked?: Blocked[];
}

export type ConflictRule = "enseignant" | "groupe" | "salle" | "capacite" | "reservation" | "calendrier";

export interface Conflict {
  rule: ConflictRule;
  /** Phrase en français, avec la règle citée. */
  message: string;
  withId?: string;
  /** Seule la capacité peut faire l'objet d'une dérogation motivée. */
  derogable: boolean;
}

export const ruleLabels: Record<ConflictRule, string> = {
  enseignant: "Enseignant à un seul endroit à la fois",
  groupe: "Groupe à un seul endroit à la fois",
  salle: "Salle occupée par une seule séance à la fois",
  capacite: "Capacité de la salle suffisante",
  reservation: "Salle non réservée par ailleurs",
  calendrier: "Pas de séance pendant une période bloquée",
};

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function ancestors(id: string, groups: Record<string, GroupRef>): Set<string> {
  const out = new Set<string>();
  let cur = groups[id]?.parentId ?? null;
  while (cur && !out.has(cur)) {
    out.add(cur);
    cur = groups[cur]?.parentId ?? null;
  }
  return out;
}

/** Deux groupes sont en conflit s'ils sont identiques ou si l'un englobe l'autre (promotion > TD > TP). */
export function groupsRelated(a: string, b: string, groups: Record<string, GroupRef>): boolean {
  if (a === b) return true;
  return ancestors(a, groups).has(b) || ancestors(b, groups).has(a);
}

/** Effectif présent : somme des groupes qui n'ont pas de parent dans la séance (pas de double compte). */
export function attendance(groupIds: string[], groups: Record<string, GroupRef>): number {
  const set = new Set(groupIds);
  let total = 0;
  for (const id of set) {
    const anc = ancestors(id, groups);
    if ([...anc].some((a) => set.has(a))) continue;
    total += groups[id]?.headcount ?? 0;
  }
  return total;
}

function when(start: number, end: number): string {
  const a = parisParts(new Date(start));
  const b = parisParts(new Date(end));
  return formatRange(a.minute, b.minute);
}

export function detectConflicts(candidate: Slot, others: Slot[], ctx: ConflictContext): Conflict[] {
  const conflicts: Conflict[] = [];
  const seen = new Set<string>();
  const push = (c: Conflict) => {
    const key = `${c.rule}|${c.withId ?? ""}|${c.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      conflicts.push(c);
    }
  };

  for (const o of others) {
    if (o.id === candidate.id || !overlaps(candidate.start, candidate.end, o.start, o.end)) continue;

    for (const t of candidate.teacherIds) {
      if (o.teacherIds.includes(t)) {
        push({
          rule: "enseignant",
          withId: o.id,
          derogable: false,
          message: `Enseignant occupé : ${ctx.teachers[t] ?? "enseignant"} est déjà en « ${o.label} », de ${when(o.start, o.end)}. Règle : ${ruleLabels.enseignant.toLowerCase()}.`,
        });
      }
    }

    for (const g of candidate.groupIds) {
      for (const og of o.groupIds) {
        if (!groupsRelated(g, og, ctx.groups)) continue;
        const gn = ctx.groups[g]?.name ?? "groupe";
        const ogn = ctx.groups[og]?.name ?? "groupe";
        const relation = g === og ? "" : ` (${gn} et ${ogn} sont emboîtés : parent et enfant)`;
        push({
          rule: "groupe",
          withId: o.id,
          derogable: false,
          message: `Groupe occupé : ${ogn} est déjà en « ${o.label} », de ${when(o.start, o.end)}${relation}. Règle : ${ruleLabels.groupe.toLowerCase()}.`,
        });
      }
    }

    if (candidate.roomId && o.roomId === candidate.roomId) {
      push({
        rule: "salle",
        withId: o.id,
        derogable: false,
        message: `Salle occupée : ${ctx.rooms[candidate.roomId]?.name ?? "salle"} accueille déjà « ${o.label} », de ${when(o.start, o.end)}. Règle : ${ruleLabels.salle.toLowerCase()}.`,
      });
    }
  }

  if (candidate.roomId) {
    const room = ctx.rooms[candidate.roomId];
    const present = attendance(candidate.groupIds, ctx.groups);
    if (room && present > room.capacity) {
      push({
        rule: "capacite",
        derogable: true,
        message: `Capacité insuffisante : ${room.name} compte ${room.capacity} places pour ${present} étudiants. Règle : ${ruleLabels.capacite.toLowerCase()}.`,
      });
    }
  }

  for (const b of ctx.blocked ?? []) {
    if (!overlaps(candidate.start, candidate.end, b.start, b.end)) continue;
    if (b.kind === "reservation") {
      if (candidate.roomId && b.roomId === candidate.roomId) {
        push({
          rule: "reservation",
          derogable: false,
          message: `Salle réservée : ${ctx.rooms[candidate.roomId]?.name ?? "salle"} est réservée pour « ${b.label} », de ${when(b.start, b.end)}. Règle : ${ruleLabels.reservation.toLowerCase()}.`,
        });
      }
    } else if (!b.groupIds || candidate.groupIds.some((g) => b.groupIds!.some((bg) => groupsRelated(g, bg, ctx.groups)))) {
      push({
        rule: "calendrier",
        derogable: false,
        message: `Période bloquée : « ${b.label} ». Règle : ${ruleLabels.calendrier.toLowerCase()}.`,
      });
    }
  }

  return conflicts;
}
