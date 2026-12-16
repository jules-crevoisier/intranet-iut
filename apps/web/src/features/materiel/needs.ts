/**
 * Besoin de cours : le schéma n'a pas de modèle dédié. Il est stocké dans OrganizationSetting
 * (une ligne par séance et par famille, clé « materiel.besoin.<séance>.<famille> », portée = établissement).
 * Voir le rapport : un modèle CourseMaterialNeed serait préférable.
 */

export const NEED_PREFIX = "materiel.besoin.";

export interface Need {
  sessionId: string;
  categoryId: string;
  /** Quantité à emprunter par étudiant. */
  quantity: number;
  /** Date limite d'emprunt (ISO). */
  deadline: string;
  instruction: string;
  declaredById: string;
  declaredAt: string;
}

export function needKey(sessionId: string, categoryId: string): string {
  return `${NEED_PREFIX}${sessionId}.${categoryId}`;
}

export function needIdOf(n: Pick<Need, "sessionId" | "categoryId">): string {
  return `${n.sessionId}.${n.categoryId}`;
}

export function parseNeedId(id: string): { sessionId: string; categoryId: string } | null {
  const i = id.indexOf(".");
  if (i <= 0 || i === id.length - 1) return null;
  return { sessionId: id.slice(0, i), categoryId: id.slice(i + 1) };
}

export function parseNeed(value: unknown): Need | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.sessionId !== "string" ||
    typeof v.categoryId !== "string" ||
    typeof v.quantity !== "number" ||
    typeof v.deadline !== "string" ||
    typeof v.declaredById !== "string"
  ) {
    return null;
  }
  if (!Number.isInteger(v.quantity) || v.quantity < 1 || Number.isNaN(Date.parse(v.deadline))) return null;
  return {
    sessionId: v.sessionId,
    categoryId: v.categoryId,
    quantity: v.quantity,
    deadline: v.deadline,
    instruction: typeof v.instruction === "string" ? v.instruction : "",
    declaredById: v.declaredById,
    declaredAt: typeof v.declaredAt === "string" ? v.declaredAt : v.deadline,
  };
}

/** Faisabilité : stock en service comparé à la quantité totale demandée (non bloquant). */
export function feasibility(operableCount: number, students: number, perStudent: number) {
  const required = students * perStudent;
  return { required, available: operableCount, enough: operableCount >= required, shortage: Math.max(0, required - operableCount) };
}
