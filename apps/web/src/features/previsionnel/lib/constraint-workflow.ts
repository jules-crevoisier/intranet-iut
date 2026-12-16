import type { Role as DbRole } from "@nexus/db";
import { isObj } from "./settings";

export type CStatus = "BROUILLON" | "SOUMISE" | "ACCEPTEE_DURE" | "ACCEPTEE_PREFERENCE" | "REFUSEE" | "EXPIREE";
export type Stage = "RESPONSABLE" | "CHEF";

/** Plage demandée ou retenue. */
export interface Plage {
  weekdays: number[];
  startMinute: number | null;
  endMinute: number | null;
}

/** Données du circuit conservées dans TeacherConstraint.estimatedImpact.workflow (hors schéma, voir le rapport). */
export interface Workflow {
  stage: Stage;
  transmittedAt?: string;
  transmittedById?: string;
  /** Avis du responsable EDT à l'appui d'une transmission. */
  avis?: string;
  contestations: number;
  /** Présent quand la décision retient moins que la demande. */
  partial?: { initial: Plage; retained: Plage };
  /** Jeu de contraintes verrouillé : la demande entre « après verrouillage ». */
  afterLock?: boolean;
}

export const NEW_WORKFLOW: Workflow = { stage: "RESPONSABLE", contestations: 0 };

export function parseWorkflow(impact: unknown): Workflow {
  const w = isObj(impact) && isObj(impact.workflow) ? impact.workflow : {};
  const plage = (p: unknown): Plage | null =>
    isObj(p) ? { weekdays: Array.isArray(p.weekdays) ? p.weekdays.map(Number).filter(Number.isFinite) : [], startMinute: numOrNull(p.startMinute), endMinute: numOrNull(p.endMinute) } : null;
  const partial = isObj(w.partial) ? { initial: plage(w.partial.initial), retained: plage(w.partial.retained) } : null;
  return {
    stage: w.stage === "CHEF" ? "CHEF" : "RESPONSABLE",
    transmittedAt: typeof w.transmittedAt === "string" ? w.transmittedAt : undefined,
    transmittedById: typeof w.transmittedById === "string" ? w.transmittedById : undefined,
    avis: typeof w.avis === "string" ? w.avis : undefined,
    contestations: Number.isFinite(Number(w.contestations)) ? Number(w.contestations) : 0,
    partial: partial?.initial && partial.retained ? { initial: partial.initial, retained: partial.retained } : undefined,
    afterLock: w.afterLock === true ? true : undefined,
  };
}

function numOrNull(v: unknown): number | null {
  return v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
}

/** Libellé complet de l'état affiché à l'enseignant : jamais un code, jamais une couleur seule. */
export function statusLabel(status: CStatus, wf: Workflow): string {
  switch (status) {
    case "BROUILLON":
      return "Brouillon";
    case "SOUMISE":
      if (wf.contestations > 0 && wf.stage === "RESPONSABLE") return "Contestée, en attente d’instruction";
      return wf.stage === "CHEF" ? "Transmise au chef de département" : "Soumise, en attente d’instruction";
    case "ACCEPTEE_DURE":
      return wf.partial ? "Acceptée en partie, comme contrainte dure" : "Acceptée comme contrainte dure";
    case "ACCEPTEE_PREFERENCE":
      return wf.partial ? "Acceptée en partie, comme préférence pondérée" : "Acceptée comme préférence pondérée";
    case "REFUSEE":
      return "Refusée";
    case "EXPIREE":
      return "Expirée";
  }
}

export function statusTone(status: CStatus): "neutral" | "warning" | "info" | "success" | "danger" {
  switch (status) {
    case "BROUILLON":
    case "EXPIREE":
      return "neutral";
    case "SOUMISE":
      return "warning";
    case "ACCEPTEE_DURE":
    case "ACCEPTEE_PREFERENCE":
      return "success";
    case "REFUSEE":
      return "danger";
  }
}

export type CAction =
  | "SUBMIT"
  | "WITHDRAW"
  | "ACCEPT_DURE"
  | "ACCEPT_PREFERENCE"
  | "ACCEPT_PARTIAL"
  | "REFUSE"
  | "TRANSMIT"
  | "CONTEST";

export const ACTION_LABEL: Record<CAction, string> = {
  SUBMIT: "Soumettre",
  WITHDRAW: "Retirer la demande",
  ACCEPT_DURE: "Accepter comme contrainte dure",
  ACCEPT_PREFERENCE: "Accepter comme préférence pondérée",
  ACCEPT_PARTIAL: "Accepter en partie",
  REFUSE: "Refuser",
  TRANSMIT: "Transmettre au chef de département",
  CONTEST: "Contester la décision",
};

const EDT_ROLES: DbRole[] = ["RESPONSABLE_EDT", "ADMIN"];
const CHEF_ROLES: DbRole[] = ["CHEF_DEPARTEMENT", "ADMIN"];
export const MAX_CONTESTATIONS = 3;
/** Une contestation à partir de ce rang part directement chez le chef. */
export const CONTEST_ESCALATION_RANK = 2;

export interface TransitionContext {
  status: CStatus;
  workflow: Workflow;
  /** Calculé à l'estimation d'impact. */
  overThreshold: boolean;
  twoLevels: boolean;
  actorRole: DbRole;
  actorId: string;
  teacherId: string;
}

/** Actions possibles pour l'acteur dans l'état courant. Source unique pour l'interface et les Server Actions. */
export function availableActions(ctx: TransitionContext): CAction[] {
  const { status, workflow, overThreshold, twoLevels, actorRole, actorId, teacherId } = ctx;
  const isOwner = actorId === teacherId;
  const out: CAction[] = [];

  if (isOwner) {
    if (status === "BROUILLON") out.push("SUBMIT");
    if (status === "SOUMISE" && workflow.stage === "RESPONSABLE" && !workflow.transmittedAt) out.push("WITHDRAW");
    const contestable = status === "REFUSEE" || ((status === "ACCEPTEE_DURE" || status === "ACCEPTEE_PREFERENCE") && !!workflow.partial);
    if (contestable && workflow.contestations < MAX_CONTESTATIONS) out.push("CONTEST");
  }

  if (status === "SOUMISE") {
    const isChef = CHEF_ROLES.includes(actorRole);
    const isEdt = EDT_ROLES.includes(actorRole);
    // Personne ne décide sa propre demande : celle d'un responsable EDT est instruite par le chef.
    if (!isOwner) {
      const decisions: CAction[] = ["ACCEPT_DURE", "ACCEPT_PREFERENCE", "ACCEPT_PARTIAL", "REFUSE"];
      if (isChef) {
        out.push(...decisions);
      } else if (isEdt && workflow.stage === "RESPONSABLE") {
        // CON-CA-03 : au-delà du seuil, accepter et refuser sont remplacés par la transmission.
        if (!(twoLevels && overThreshold)) out.push(...decisions);
        if (twoLevels) out.push("TRANSMIT");
      }
    }
  }
  return out;
}

export const MIN_REASON = 10;
export const MAX_REASON = 1000;

export interface TransitionInput {
  reason?: string;
  /** Poids 1 à 10 pour une préférence. */
  weight?: number;
  /** Dureté retenue pour une acceptation en partie. */
  partialHardness?: "DURE" | "PREFERENCE";
  retained?: Plage;
  initial?: Plage;
  escalateToChef?: boolean;
}

export type TransitionResult =
  | {
      ok: true;
      status: CStatus;
      workflow: Workflow;
      /** Décision à écrire dans ConstraintDecision (aucune pour une soumission ou une transmission). */
      decision?: { outcome: "ACCEPTEE_DURE" | "ACCEPTEE_PREFERENCE" | "REFUSEE"; reason: string };
      hardness?: "DURE" | "PREFERENCE";
      weight?: number;
      retained?: Plage;
      auditAction: string;
    }
  | { ok: false; error: string; field?: "reason" | "weight" | "retained" };

/** Plage retenue : doit réduire la demande initiale. */
export function isReduction(initial: Plage, retained: Plage): boolean {
  const days = (p: Plage) => (p.weekdays.length ? p.weekdays : [1, 2, 3, 4, 5]);
  const iDays = days(initial);
  const rDays = days(retained);
  if (!rDays.every((d) => iDays.includes(d))) return false;
  const i0 = initial.startMinute ?? 0;
  const i1 = initial.endMinute ?? 24 * 60;
  const r0 = retained.startMinute ?? 0;
  const r1 = retained.endMinute ?? 24 * 60;
  if (r0 < i0 || r1 > i1 || r1 <= r0) return false;
  return rDays.length < iDays.length || r0 > i0 || r1 < i1;
}

/** Applique une action : renvoie le nouvel état ou le motif du refus. Fonction pure. */
export function applyTransition(ctx: TransitionContext, action: CAction, input: TransitionInput = {}): TransitionResult {
  if (!availableActions(ctx).includes(action)) {
    return { ok: false, error: `L’action « ${ACTION_LABEL[action]} » n’est pas possible dans l’état actuel ou avec votre rôle.` };
  }
  const reason = (input.reason ?? "").trim();
  const needsReason = action !== "ACCEPT_DURE" && action !== "SUBMIT" && action !== "WITHDRAW";
  if (needsReason && reason.length < MIN_REASON) {
    return { ok: false, field: "reason", error: `Le motif est obligatoire (au moins ${MIN_REASON} caractères).` };
  }
  if (reason.length > MAX_REASON) return { ok: false, field: "reason", error: `Le motif ne peut pas dépasser ${MAX_REASON} caractères.` };
  const wf = ctx.workflow;

  switch (action) {
    case "SUBMIT":
      return { ok: true, status: "SOUMISE", workflow: { ...wf, stage: input.escalateToChef ? "CHEF" : "RESPONSABLE" }, auditAction: "constraint.submit" };
    case "WITHDRAW":
      return { ok: true, status: "BROUILLON", workflow: { ...wf, stage: "RESPONSABLE" }, auditAction: "constraint.withdraw" };
    case "TRANSMIT":
      return {
        ok: true,
        status: "SOUMISE",
        workflow: { ...wf, stage: "CHEF", avis: reason, transmittedAt: new Date().toISOString() },
        auditAction: "constraint.transmit",
      };
    case "CONTEST": {
      const rank = wf.contestations + 1;
      return {
        ok: true,
        status: "SOUMISE",
        workflow: { stage: rank >= CONTEST_ESCALATION_RANK ? "CHEF" : "RESPONSABLE", contestations: rank, afterLock: wf.afterLock },
        auditAction: "constraint.contest",
      };
    }
    case "ACCEPT_DURE":
      return {
        ok: true, status: "ACCEPTEE_DURE", hardness: "DURE", auditAction: "constraint.decide",
        workflow: { ...wf, stage: "RESPONSABLE", partial: undefined },
        decision: { outcome: "ACCEPTEE_DURE", reason: reason || "Acceptée sans modification." },
      };
    case "ACCEPT_PREFERENCE": {
      const w = Number(input.weight);
      if (!Number.isInteger(w) || w < 1 || w > 10) return { ok: false, field: "weight", error: "Choisissez un poids entre 1 (faible) et 10 (fort)." };
      return {
        ok: true, status: "ACCEPTEE_PREFERENCE", hardness: "PREFERENCE", weight: w, auditAction: "constraint.decide",
        workflow: { ...wf, partial: undefined },
        decision: { outcome: "ACCEPTEE_PREFERENCE", reason },
      };
    }
    case "ACCEPT_PARTIAL": {
      const { initial, retained } = input;
      if (!initial || !retained) return { ok: false, field: "retained", error: "Indiquez la plage retenue." };
      if (!isReduction(initial, retained)) {
        return { ok: false, field: "retained", error: "La plage retenue doit être strictement plus étroite que la demande, et contenue dans celle-ci." };
      }
      const hardness = input.partialHardness === "PREFERENCE" ? "PREFERENCE" : "DURE";
      const w = Number(input.weight);
      if (hardness === "PREFERENCE" && (!Number.isInteger(w) || w < 1 || w > 10)) {
        return { ok: false, field: "weight", error: "Choisissez un poids entre 1 (faible) et 10 (fort)." };
      }
      return {
        ok: true, status: hardness === "DURE" ? "ACCEPTEE_DURE" : "ACCEPTEE_PREFERENCE", hardness, weight: hardness === "PREFERENCE" ? w : undefined, retained,
        auditAction: "constraint.decide",
        workflow: { ...wf, partial: { initial, retained } },
        decision: { outcome: hardness === "DURE" ? "ACCEPTEE_DURE" : "ACCEPTEE_PREFERENCE", reason },
      };
    }
    case "REFUSE":
      return {
        ok: true, status: "REFUSEE", auditAction: "constraint.decide",
        workflow: { ...wf, partial: undefined },
        decision: { outcome: "REFUSEE", reason },
      };
  }
}

/** Jours ouvrés (lundi à vendredi) entre deux instants, a exclu, b inclus. */
export function businessDaysBetween(a: Date, b: Date): number {
  if (b <= a) return 0;
  let n = 0;
  const d = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()));
  const end = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  while (d.getTime() < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

/** Retard en jours ouvrés sur le délai de réponse ; 0 si dans les temps. */
export function latenessDays(since: Date, now: Date, delaiJours: number): number {
  return Math.max(0, businessDaysBetween(since, now) - delaiJours);
}

export function latenessLabel(days: number): string {
  return days === 0 ? "Dans les délais" : `En retard de ${days} jour${days > 1 ? "s" : ""}`;
}

export interface ConstraintDraftInput {
  kind: string;
  recurrence: string;
  weekdays: number[];
  startMinute: number | null;
  endMinute: number | null;
  value: number | null;
  startsOn: string | null;
  endsOn: string | null;
  reason: string;
}

const NEEDS_VALUE = ["MAX_HEURES_JOUR", "MAX_JOURS_SEMAINE", "REGROUPEMENT_JOURS"];
const NEEDS_WINDOW = ["PLAGE_SOUHAITEE", "PAS_DE_COURS_TARDIF"];

export interface FieldErrors {
  [field: string]: string;
}

/** Validation d'une contrainte en saisie (identique côté formulaire et côté serveur). */
export function validateConstraintDraft(i: ConstraintDraftInput, period?: { startsOn: string; endsOn: string }): FieldErrors {
  const e: FieldErrors = {};
  if (!i.kind) e.kind = "Choisissez le type de contrainte.";
  if (!i.recurrence) e.recurrence = "Indiquez la récurrence.";
  if (i.startMinute != null && i.endMinute != null && i.endMinute <= i.startMinute) e.endMinute = "L’heure de fin doit être postérieure à l’heure de début.";
  if ((i.startMinute == null) !== (i.endMinute == null) && !NEEDS_WINDOW.includes(i.kind) && i.kind !== "PAS_DE_COURS_TARDIF") {
    e.endMinute = "Renseignez l’heure de début et l’heure de fin, ou aucune des deux pour la journée entière.";
  }
  if (NEEDS_WINDOW.includes(i.kind) && i.kind === "PLAGE_SOUHAITEE" && (i.startMinute == null || i.endMinute == null)) e.startMinute = "Indiquez la plage horaire souhaitée.";
  if (i.kind === "PAS_DE_COURS_TARDIF" && i.startMinute == null) e.startMinute = "Indiquez l’heure à partir de laquelle vous ne souhaitez plus de cours.";
  if (NEEDS_VALUE.includes(i.kind) && (i.value == null || !(i.value > 0))) e.value = "Indiquez une valeur strictement positive.";
  if (i.kind === "MAX_JOURS_SEMAINE" || i.kind === "REGROUPEMENT_JOURS") {
    if (i.value != null && (!Number.isInteger(i.value) || i.value > 5)) e.value = "Indiquez un nombre entier de jours, de 1 à 5.";
  }
  if (i.kind === "MAX_HEURES_JOUR" && i.value != null && i.value > 12) e.value = "Un plafond de plus de 12 heures par jour n’a pas de sens.";
  if (i.kind === "INDISPONIBILITE" && i.recurrence !== "PONCTUELLE" && i.weekdays.length === 0) e.weekdays = "Choisissez au moins un jour.";
  if (i.recurrence === "PONCTUELLE") {
    if (!i.startsOn) e.startsOn = "Indiquez la date de début.";
    if (!i.endsOn) e.endsOn = "Indiquez la date de fin.";
  }
  if (i.startsOn && i.endsOn && i.endsOn < i.startsOn) e.endsOn = "La date de fin doit être postérieure à la date de début.";
  if (period) {
    if (i.startsOn && i.startsOn < period.startsOn) e.startsOn = "La date de début est antérieure à la période concernée.";
    if (i.endsOn && i.endsOn > period.endsOn) e.endsOn = "La date de fin est postérieure à la période concernée.";
  }
  const reason = i.reason.trim();
  if (reason.length < MIN_REASON) e.reason = `Le motif est obligatoire (au moins ${MIN_REASON} caractères).`;
  else if (reason.length > MAX_REASON) e.reason = `Le motif ne peut pas dépasser ${MAX_REASON} caractères.`;
  return e;
}

const GENERIC_REASONS = ["personnel", "perso", "raison personnelle", "raisons personnelles", "autre", "divers"];
/** Un motif générique est signalé mais accepté. */
export function isGenericReason(reason: string): boolean {
  return GENERIC_REASONS.includes(reason.trim().toLowerCase().replace(/[.!]+$/, ""));
}
