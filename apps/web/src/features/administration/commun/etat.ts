/** Résultat commun d'une Server Action de formulaire. */
export interface EtatAction {
  ok: boolean;
  message?: string;
  /** Erreurs de validation, une phrase par champ ou par règle. */
  erreurs?: string[];
  /** Demande de confirmation explicite (ex. série partiellement en conflit). */
  confirmation?: boolean;
}

export const etatInitial: EtatAction = { ok: false };

export function refus(message: string, erreurs?: string[]): EtatAction {
  return { ok: false, message, erreurs };
}

export function succes(message: string): EtatAction {
  return { ok: true, message };
}
