import { DEFAULT_HETD_COEFFICIENTS, type HetdCoefficients } from "./hetd";

/** Clés de OrganizationSetting utilisées par le module. */
export const SETTING_HETD = "previsionnel.hetd";
export const SETTING_CIRCUIT = "contraintes.circuit";
export const SETTING_WORKFLOW = "previsionnel.workflow";

export interface HetdSettings {
  coefficients: HetdCoefficients;
  /** Tolérance de dépassement en HETD. [à confirmer] */
  tolerance: number;
}

export const DEFAULT_HETD_SETTINGS: HetdSettings = { coefficients: DEFAULT_HETD_COEFFICIENTS, tolerance: 0 };

export function parseHetdSettings(raw: unknown): HetdSettings {
  const o = isObj(raw) ? raw : {};
  const c = isObj(o.coefficients) ? o.coefficients : {};
  const coefficients = { ...DEFAULT_HETD_COEFFICIENTS };
  for (const t of ["CM", "TD", "TP", "PTUT"] as const) {
    const n = Number(c[t]);
    if (Number.isFinite(n) && n > 0) coefficients[t] = n;
  }
  const tol = Number(o.tolerance);
  return { coefficients, tolerance: Number.isFinite(tol) && tol >= 0 ? tol : 0 };
}

export type CircuitKind = "RESPONSABLE_SEUL" | "RESPONSABLE_PUIS_CHEF";

/** Paramètres du circuit d'instruction. Toutes les valeurs par défaut sont à confirmer (points ouverts de la spécification). */
export interface CircuitSettings {
  circuit: CircuitKind;
  /** Heures de créneaux retirées par semaine (ou équivalent hebdomadaire) au-delà desquelles le chef décide. */
  seuilHeures: number;
  /** Pourcentage des créneaux possibles de l'enseignant retirés (0 = désactivé). */
  seuilPourcent: number;
  /** Nombre de jours entiers sans cours (0 = désactivé). */
  seuilJoursEntiers: number;
  delaiResponsableJours: number;
  delaiChefJours: number;
}

export const DEFAULT_CIRCUIT_SETTINGS: CircuitSettings = {
  circuit: "RESPONSABLE_PUIS_CHEF",
  seuilHeures: 6,
  seuilPourcent: 25,
  seuilJoursEntiers: 1,
  delaiResponsableJours: 5,
  delaiChefJours: 5,
};

export function parseCircuitSettings(raw: unknown): CircuitSettings {
  const o = isObj(raw) ? raw : {};
  const d = DEFAULT_CIRCUIT_SETTINGS;
  const num = (v: unknown, def: number, min = 0) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= min ? n : def;
  };
  return {
    circuit: o.circuit === "RESPONSABLE_SEUL" ? "RESPONSABLE_SEUL" : d.circuit,
    seuilHeures: num(o.seuilHeures, d.seuilHeures),
    seuilPourcent: Math.min(100, num(o.seuilPourcent, d.seuilPourcent)),
    seuilJoursEntiers: Math.floor(num(o.seuilJoursEntiers, d.seuilJoursEntiers)),
    delaiResponsableJours: Math.max(1, Math.floor(num(o.delaiResponsableJours, d.delaiResponsableJours))),
    delaiChefJours: Math.max(1, Math.floor(num(o.delaiChefJours, d.delaiChefJours))),
  };
}

/** Erreurs de cohérence du paramétrage (écran 9 de la spécification). */
export function validateCircuitSettings(s: CircuitSettings): string[] {
  const errors: string[] = [];
  if (s.circuit === "RESPONSABLE_PUIS_CHEF" && s.seuilHeures <= 0) errors.push("Le seuil d’heures retirées doit être strictement positif dans un circuit à deux niveaux.");
  if (s.seuilPourcent < 0 || s.seuilPourcent > 100) errors.push("Le seuil de pourcentage doit être compris entre 0 et 100.");
  if (s.seuilJoursEntiers < 0) errors.push("Le seuil de jours entiers ne peut pas être négatif.");
  if (s.delaiResponsableJours < 1) errors.push("Le délai de réponse du responsable est d’au moins 1 jour ouvré.");
  if (s.circuit === "RESPONSABLE_PUIS_CHEF" && s.delaiChefJours < 1) errors.push("Le délai de réponse du chef est d’au moins 1 jour ouvré.");
  return errors;
}

/** Niveaux de validation d'une fiche stockés hors schéma : { [courseId]: entrée }. */
export type WorkflowLevel = "A_VALIDER" | "VALIDEE" | "VERROUILLEE";

export interface WorkflowEntry {
  level: WorkflowLevel;
  by?: string;
  at?: string;
  comment?: string;
}

export type WorkflowMap = Record<string, WorkflowEntry>;

export function parseWorkflowMap(raw: unknown): WorkflowMap {
  if (!isObj(raw)) return {};
  const out: WorkflowMap = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isObj(v) && (v.level === "A_VALIDER" || v.level === "VALIDEE" || v.level === "VERROUILLEE")) {
      out[k] = { level: v.level, by: typeof v.by === "string" ? v.by : undefined, at: typeof v.at === "string" ? v.at : undefined, comment: typeof v.comment === "string" ? v.comment : undefined };
    }
  }
  return out;
}

export function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
