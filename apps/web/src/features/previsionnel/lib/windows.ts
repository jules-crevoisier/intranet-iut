/** Fenêtres de saisie des contraintes (ConstraintWindow) : état calculé à partir des dates et du verrouillage. */

export type WindowState = "PLANIFIEE" | "OUVERTE" | "FERMEE" | "VERROUILLEE";

export const WINDOW_STATE_LABEL: Record<WindowState, string> = {
  PLANIFIEE: "Planifiée",
  OUVERTE: "Ouverte",
  FERMEE: "Fermée",
  VERROUILLEE: "Jeu de contraintes verrouillé",
};

export const WINDOW_STATE_TONE: Record<WindowState, "neutral" | "info" | "success" | "warning"> = {
  PLANIFIEE: "info",
  OUVERTE: "success",
  FERMEE: "neutral",
  VERROUILLEE: "warning",
};

/** Dates au format AAAA-MM-JJ (jour civil, sans fuseau). */
export function windowState(w: { opensOn: string; closesOn: string; lockedAt: string | null }, today: string): WindowState {
  if (w.lockedAt) return "VERROUILLEE";
  if (today < w.opensOn) return "PLANIFIEE";
  if (today > w.closesOn) return "FERMEE";
  return "OUVERTE";
}

export interface SubmitCheck {
  allowed: boolean;
  /** Une demande déposée après le verrouillage est acceptée mais marquée « après verrouillage ». */
  afterLock: boolean;
  message: string | null;
}

/** Peut-on soumettre une contrainte ? Sans fenêtre définie, la saisie reste libre (paramétrage non commencé). */
export function canSubmitIn(w: { opensOn: string; closesOn: string; lockedAt: string | null } | null, today: string): SubmitCheck {
  if (!w) return { allowed: true, afterLock: false, message: null };
  const state = windowState(w, today);
  if (state === "OUVERTE") return { allowed: true, afterLock: false, message: null };
  if (state === "VERROUILLEE") {
    return { allowed: true, afterLock: true, message: "Le jeu de contraintes de ce semestre est verrouillé : votre demande sera marquée « déposée après le verrouillage » et instruite à part." };
  }
  if (state === "PLANIFIEE") return { allowed: false, afterLock: false, message: `La fenêtre de saisie de ce semestre ouvre le ${fmtDay(w.opensOn)}. Vous pouvez préparer des brouillons en attendant.` };
  return { allowed: false, afterLock: false, message: `La fenêtre de saisie de ce semestre a fermé le ${fmtDay(w.closesOn)}. Demandez une dérogation au responsable de l’emploi du temps ou au chef de département.` };
}

const dayFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
export function fmtDay(iso: string): string {
  return dayFmt.format(new Date(`${iso}T00:00:00.000Z`));
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
