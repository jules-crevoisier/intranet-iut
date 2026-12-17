/** Quorum d'un jury : fonctions pures. */
export interface MembreJury {
  present: boolean;
  president: boolean;
}

export interface EtatQuorum {
  convoques: number;
  presents: number;
  requis: number;
  presidentPresent: boolean;
  atteint: boolean;
  /** Phrase prête à afficher quand le quorum n'est pas atteint (vide sinon). */
  manque: string;
}

/** Le quorum est atteint si le nombre requis de membres est présent et si un président est présent. */
export function evaluerQuorum(membres: MembreJury[], requis: number): EtatQuorum {
  const presents = membres.filter((m) => m.present).length;
  const presidentPresent = membres.some((m) => m.president && m.present);
  const reste = Math.max(0, requis - presents);
  const raisons: string[] = [];
  if (reste > 0) raisons.push(`il manque ${reste} membre${reste > 1 ? "s" : ""} présent${reste > 1 ? "s" : ""}`);
  if (!presidentPresent) raisons.push(membres.some((m) => m.president) ? "le président n’est pas marqué présent" : "aucun président n’est désigné");
  return { convoques: membres.length, presents, requis, presidentPresent, atteint: raisons.length === 0, manque: raisons.length ? `Quorum non atteint : ${raisons.join(" ; ")}.` : "" };
}
