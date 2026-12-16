import type { TeachingType } from "./labels";

/** Coefficients d'équivalence TD. Valeurs par défaut CM 1,5 / TD 1 / TP 1 : [à confirmer] avec l'établissement. */
export type HetdCoefficients = Record<TeachingType, number>;

export const DEFAULT_HETD_COEFFICIENTS: HetdCoefficients = { CM: 1.5, TD: 1, TP: 1, PTUT: 1 };

/** Volumes en heures par type d'enseignement. */
export type Hours = Partial<Record<TeachingType, number>>;

export function totalHours(h: Hours): number {
  return (h.CM ?? 0) + (h.TD ?? 0) + (h.TP ?? 0) + (h.PTUT ?? 0);
}

/** Heures équivalent TD d'un ensemble de volumes. */
export function toHetd(h: Hours, coeffs: HetdCoefficients = DEFAULT_HETD_COEFFICIENTS): number {
  return round2(
    (h.CM ?? 0) * coeffs.CM + (h.TD ?? 0) * coeffs.TD + (h.TP ?? 0) * coeffs.TP + (h.PTUT ?? 0) * coeffs.PTUT,
  );
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface ServiceLineInput {
  courseId: string;
  code: string;
  title: string;
  hours: Hours;
}

export interface ServiceLine extends ServiceLineInput {
  hetd: number;
}

export type BalanceState = "sur-service" | "sous-service" | "equilibre" | "dans-la-tolerance";

export interface ServiceSummary {
  lines: ServiceLine[];
  /** Volumes cumulés par type. */
  hoursByType: Required<Hours>;
  totalHetd: number;
  /** Service dû brut (null = non défini, par exemple un vacataire). */
  due: number | null;
  reductions: number;
  /** Service dû après décharges, jamais négatif. */
  effectiveDue: number | null;
  /** totalHetd - effectiveDue (positif = dépassement). Null si aucun service dû. */
  balance: number | null;
  state: BalanceState | null;
  /** Phrase lisible, ex. « 8 HETD au-dessus du service ». */
  label: string;
}

/**
 * Calcule le service d'un enseignant.
 * - le service dû ne descend jamais sous 0 après décharges ;
 * - la tolérance (HETD) évite l'alerte pour un petit dépassement.
 */
export function computeService(input: {
  lines: ServiceLineInput[];
  coefficients?: HetdCoefficients;
  due: number | null;
  reductions?: number;
  tolerance?: number;
}): ServiceSummary {
  const coeffs = input.coefficients ?? DEFAULT_HETD_COEFFICIENTS;
  const lines: ServiceLine[] = input.lines.map((l) => ({ ...l, hetd: toHetd(l.hours, coeffs) }));
  const hoursByType: Required<Hours> = { CM: 0, TD: 0, TP: 0, PTUT: 0 };
  for (const l of lines) {
    for (const t of ["CM", "TD", "TP", "PTUT"] as const) hoursByType[t] += l.hours[t] ?? 0;
  }
  const totalHetd = round2(lines.reduce((s, l) => s + l.hetd, 0));
  const reductions = Math.max(0, input.reductions ?? 0);
  const due = input.due;
  const effectiveDue = due == null ? null : Math.max(0, round2(due - reductions));
  const tolerance = Math.max(0, input.tolerance ?? 0);

  if (effectiveDue == null) {
    return {
      lines, hoursByType, totalHetd, due, reductions, effectiveDue, balance: null, state: null,
      label: `${fmtH(totalHetd)} HETD réparties, aucun service dû défini`,
    };
  }
  const balance = round2(totalHetd - effectiveDue);
  let state: BalanceState;
  let label: string;
  if (balance === 0) {
    state = "equilibre";
    label = "Service exactement atteint";
  } else if (balance > 0) {
    if (balance <= tolerance) {
      state = "dans-la-tolerance";
      label = `${fmtH(balance)} HETD au-dessus du service, dans la tolérance de ${fmtH(tolerance)} HETD`;
    } else {
      state = "sur-service";
      label = `${fmtH(balance)} HETD au-dessus du service`;
    }
  } else {
    state = "sous-service";
    label = `${fmtH(-balance)} HETD en dessous du service`;
  }
  return { lines, hoursByType, totalHetd, due, reductions, effectiveDue, balance, state, label };
}

function fmtH(n: number): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

/** Valide des coefficients saisis ; renvoie les erreurs par type. */
export function validateCoefficients(c: Partial<Record<TeachingType, unknown>>): { ok: true; value: HetdCoefficients } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const value = { ...DEFAULT_HETD_COEFFICIENTS };
  for (const t of ["CM", "TD", "TP", "PTUT"] as const) {
    const n = Number(c[t]);
    if (!Number.isFinite(n) || n <= 0 || n > 10) errors.push(`Le coefficient ${t} doit être un nombre strictement positif (au plus 10).`);
    else value[t] = n;
  }
  return errors.length ? { ok: false, errors } : { ok: true, value };
}
