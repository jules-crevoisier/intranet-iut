/** Besoin de cours (modèle CourseEquipmentNeed) : un enseignant déclare le matériel à emprunter pour une séance. */

export interface Need {
  id: string;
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

/** Convertit une ligne CourseEquipmentNeed en besoin sérialisable. */
export function toNeed(row: {
  id: string;
  sessionId: string;
  categoryId: string;
  quantityPerStudent: number;
  deadline: Date;
  instruction: string | null;
  declaredById: string;
  createdAt: Date;
}): Need {
  return {
    id: row.id,
    sessionId: row.sessionId,
    categoryId: row.categoryId,
    quantity: row.quantityPerStudent,
    deadline: row.deadline.toISOString(),
    instruction: row.instruction ?? "",
    declaredById: row.declaredById,
    declaredAt: row.createdAt.toISOString(),
  };
}

/** Lien d'emprunt pour un besoin de cours (lu par l'assistant d'emprunt). */
export function needLink(needId: string): string {
  return `/materiel/emprunter?besoin=${needId}`;
}

/** Faisabilité : stock en service comparé à la quantité totale demandée (non bloquant). */
export function feasibility(operableCount: number, students: number, perStudent: number) {
  const required = students * perStudent;
  return { required, available: operableCount, enough: operableCount >= required, shortage: Math.max(0, required - operableCount) };
}
