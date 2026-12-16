/** Règles de calcul des SAÉ : grille par critères, note d'équipe, modulation individuelle, rendu en retard. */

export interface Critere {
  id: string;
  label: string;
  max: number;
}

export const MODULATION_MAX = 5;
export const MAX_CRITERES = 20;

const arrondi = (n: number) => Math.round(n * 100) / 100;

/** « Libellé = points » une ligne par critère (« : » ou tabulation acceptés). Les erreurs citent le numéro de ligne. */
export function lireGrille(texte: string): { criteres: { label: string; max: number }[]; erreurs: string[] } {
  const criteres: { label: string; max: number }[] = [];
  const erreurs: string[] = [];
  texte.split(/\r?\n/).forEach((brut, i) => {
    const ligne = brut.trim();
    if (!ligne) return;
    const m = ligne.match(/^(.+?)\s*[=:\t]\s*(\d+(?:[.,]\d+)?)\s*(?:pts?|points?)?$/i);
    if (!m) {
      erreurs.push(`Ligne ${i + 1} : écrivez « Libellé = points », par exemple « Qualité du code = 6 ».`);
      return;
    }
    const max = Number(m[2]!.replace(",", "."));
    const label = m[1]!.trim();
    if (!(max > 0) || max > 100) erreurs.push(`Ligne ${i + 1} : les points doivent être entre 0,01 et 100.`);
    else if (label.length > 120) erreurs.push(`Ligne ${i + 1} : libellé trop long (120 caractères).`);
    else if (criteres.some((c) => c.label.toLowerCase() === label.toLowerCase())) erreurs.push(`Ligne ${i + 1} : le critère « ${label} » existe déjà.`);
    else criteres.push({ label, max });
  });
  if (criteres.length > MAX_CRITERES) erreurs.push(`Vingt critères au plus.`);
  return { criteres, erreurs };
}

/** Note de l'équipe ramenée au barème ; null tant qu'un critère n'est pas noté. */
export function noteEquipe(criteres: Critere[], points: Record<string, number | undefined>, bareme: number): number | null {
  if (criteres.length === 0) return null;
  let total = 0;
  let maxTotal = 0;
  for (const c of criteres) {
    const p = points[c.id];
    if (p === undefined) return null;
    total += Math.min(Math.max(p, 0), c.max);
    maxTotal += c.max;
  }
  return arrondi((total / maxTotal) * bareme);
}

/** Note de l'étudiant : note d'équipe plus modulation, bornée entre 0 et le barème. */
export function noteIndividuelle(equipe: number, modulation: number, bareme: number): number {
  return arrondi(Math.min(Math.max(equipe + modulation, 0), bareme));
}

export function lireModulation(brut: string): number | null {
  const v = brut.trim() === "" ? 0 : Number(brut.replace(",", "."));
  return Number.isFinite(v) && Math.abs(v) <= MODULATION_MAX ? arrondi(v) : null;
}

/** Fin de la journée de remise (date de l'évaluation, heure de Paris approchée à UTC+1 en hiver, UTC+2 en été). */
export function finDeRemise(date: Date): Date {
  const d = new Date(date.getTime() + 86_400_000);
  const mois = d.getUTCMonth() + 1;
  const decalage = mois >= 4 && mois <= 10 ? 2 : 1;
  return new Date(d.getTime() - decalage * 3_600_000);
}

export type EtatRendu = "A_RENDRE" | "RENDU" | "EN_RETARD" | "RENDU_EN_RETARD";

export function etatRendu(date: Date | null, rendu: Date | null, maintenant = new Date()): EtatRendu {
  const limite = date ? finDeRemise(date) : null;
  if (rendu) return limite && rendu > limite ? "RENDU_EN_RETARD" : "RENDU";
  return limite && maintenant > limite ? "EN_RETARD" : "A_RENDRE";
}
