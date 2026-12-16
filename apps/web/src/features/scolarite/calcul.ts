/**
 * Calculs de moyennes et de validation : fonctions pures, sans accès à la base.
 * Toutes les moyennes sont ramenées sur 20. Règles officielles du BUT [à confirmer] : voir regles.ts.
 */
import type { ReglesScolarite } from "./regles";

export type StatutNote = "NOTE" | "ABSENT" | "ABSENT_JUSTIFIE" | "DISPENSE" | "DEFAILLANT";
export interface Note {
  statut: StatutNote;
  valeur: number | null;
}

export interface EvaluationCalcul {
  id: string;
  matiereId: string;
  /** Poids dans la matière. */
  poids: number;
  bareme: number;
  /** null = aucune note saisie (en attente). */
  note: Note | null;
}

export interface MatiereCalcul {
  matiereId: string;
  moyenne: number | null;
  /** Des évaluations n'ont pas encore de note exploitable. */
  provisoire: boolean;
  evaluationsManquantes: number;
  defaillant: boolean;
}

export function arrondir(n: number, decimales = 2): number {
  const f = 10 ** decimales;
  return Math.round((n + Number.EPSILON) * f) / f;
}

/** Note ramenée sur 20, ou null si la note n'entre pas dans la moyenne. */
function noteSur20(e: EvaluationCalcul, absenceEvaluation: "zero" | "ignorer"): { valeur: number | null; manquante: boolean; defaillant: boolean } {
  const n = e.note;
  if (!n) return { valeur: null, manquante: true, defaillant: false };
  switch (n.statut) {
    case "NOTE":
      if (n.valeur === null || !Number.isFinite(n.valeur) || e.bareme <= 0) return { valeur: null, manquante: true, defaillant: false };
      return { valeur: (n.valeur / e.bareme) * 20, manquante: false, defaillant: false };
    case "ABSENT":
      return absenceEvaluation === "zero"
        ? { valeur: 0, manquante: false, defaillant: false }
        : { valeur: null, manquante: true, defaillant: false };
    case "ABSENT_JUSTIFIE":
      // Absence justifiée : la note n'entre pas dans la moyenne, qui reste provisoire jusqu'au rattrapage.
      return { valeur: null, manquante: true, defaillant: false };
    case "DISPENSE":
      return { valeur: null, manquante: false, defaillant: false };
    case "DEFAILLANT":
      return { valeur: null, manquante: false, defaillant: true };
  }
}

/** Moyenne d'une matière : moyenne pondérée par les poids des évaluations qui ont une note. */
export function moyenneMatiere(
  matiereId: string,
  evaluations: EvaluationCalcul[],
  absenceEvaluation: "zero" | "ignorer" = "zero",
): MatiereCalcul {
  let somme = 0;
  let poids = 0;
  let manquantes = 0;
  let defaillant = false;
  for (const e of evaluations) {
    if (e.matiereId !== matiereId || !(e.poids > 0)) continue;
    const r = noteSur20(e, absenceEvaluation);
    if (r.defaillant) defaillant = true;
    if (r.manquante) manquantes++;
    if (r.valeur !== null) {
      somme += r.valeur * e.poids;
      poids += e.poids;
    }
  }
  return {
    matiereId,
    moyenne: poids > 0 ? arrondir(somme / poids) : null,
    provisoire: manquantes > 0,
    evaluationsManquantes: manquantes,
    defaillant,
  };
}

export interface UECalcul {
  id: string;
  code: string;
  nom: string;
  ects: number;
  competenceId: string | null;
  /** Coefficient de chaque matière dans l'UE. */
  matieres: { matiereId: string; coefficient: number }[];
}

export interface MoyenneUE {
  moyenne: number | null;
  provisoire: boolean;
  /** Matières de l'UE sans aucune note exploitable. */
  matieresSansNote: string[];
  defaillant: boolean;
}

/** Moyenne d'UE : moyenne des matières pondérée par leurs coefficients, sur les matières qui ont une moyenne. */
export function moyenneUE(ue: UECalcul, matieres: Map<string, MatiereCalcul>): MoyenneUE {
  let somme = 0;
  let coef = 0;
  let provisoire = false;
  let defaillant = false;
  const sansNote: string[] = [];
  for (const m of ue.matieres) {
    if (!(m.coefficient > 0)) continue;
    const r = matieres.get(m.matiereId);
    if (r?.defaillant) defaillant = true;
    if (!r || r.moyenne === null) {
      sansNote.push(m.matiereId);
      provisoire = true;
      continue;
    }
    if (r.provisoire) provisoire = true;
    somme += r.moyenne * m.coefficient;
    coef += m.coefficient;
  }
  return { moyenne: coef > 0 ? arrondir(somme / coef) : null, provisoire, matieresSansNote: sansNote, defaillant };
}

/** Bonification : points ajoutés dans la limite du plafond, la moyenne ne dépassant pas 20. */
export function appliquerBonification(moyenne: number | null, points: number, plafond: number): number | null {
  if (moyenne === null) return null;
  const p = Math.min(Math.max(0, Number.isFinite(points) ? points : 0), Math.max(0, plafond));
  return arrondir(Math.min(20, moyenne + p));
}

export type StatutUE = "VALIDEE" | "COMPENSEE" | "NON_VALIDEE" | "EN_ATTENTE";

export interface ResultatUE {
  ueId: string;
  code: string;
  nom: string;
  ects: number;
  competenceId: string | null;
  moyenne: number | null;
  bonification: number;
  provisoire: boolean;
  statut: StatutUE;
  bloquants: string[];
}

export type StatutSemestre = "VALIDE" | "NON_VALIDE" | "EN_ATTENTE";

export interface ResultatSemestre {
  ues: ResultatUE[];
  moyenne: number | null;
  statut: StatutSemestre;
  defaillant: boolean;
  /** Notes manquantes ou autres raisons qui empêchent de conclure. */
  bloquants: string[];
  ectsAcquis: number;
}

/**
 * Calcule les UE et le semestre d'un étudiant.
 * - UE validée si moyenne >= seuilUE.
 * - UE compensée si la compensation est active, si sa moyenne >= planchUE et si la moyenne du semestre >= seuilSemestre.
 * - Semestre validé si toutes les UE sont validées ou compensées. En attente tant qu'une UE n'a pas de moyenne.
 */
export function calculerSemestre(args: {
  ues: UECalcul[];
  evaluations: EvaluationCalcul[];
  regles: Pick<ReglesScolarite, "seuilUE" | "seuilSemestre" | "compensation" | "absenceEvaluation" | "bonificationPlafond">;
  /** Points de bonification par UE (id d'UE), sinon 0. */
  bonifications?: Record<string, number>;
  /** Noms lisibles des matières, pour expliquer les bloquants. */
  nomsMatieres?: Record<string, string>;
}): ResultatSemestre {
  const { ues, evaluations, regles, bonifications = {}, nomsMatieres = {} } = args;
  const idsMatieres = new Set(ues.flatMap((u) => u.matieres.map((m) => m.matiereId)));
  const matieres = new Map<string, MatiereCalcul>();
  for (const id of idsMatieres) matieres.set(id, moyenneMatiere(id, evaluations, regles.absenceEvaluation));

  const bruts = ues.map((ue) => {
    const m = moyenneUE(ue, matieres);
    const moyenne = appliquerBonification(m.moyenne, bonifications[ue.id] ?? 0, regles.bonificationPlafond);
    return { ue, m, moyenne };
  });

  // Moyenne du semestre : moyenne des UE pondérée par les crédits (ECTS) ; à égalité de crédits nuls, moyenne simple.
  const avecMoyenne = bruts.filter((b) => b.moyenne !== null);
  const totalEcts = avecMoyenne.reduce((s, b) => s + (b.ue.ects > 0 ? b.ue.ects : 0), 0);
  const moyenneSemestre =
    avecMoyenne.length === 0
      ? null
      : arrondir(
          totalEcts > 0
            ? avecMoyenne.reduce((s, b) => s + (b.moyenne as number) * Math.max(0, b.ue.ects), 0) / totalEcts
            : avecMoyenne.reduce((s, b) => s + (b.moyenne as number), 0) / avecMoyenne.length,
        );

  const semestreAtteint = moyenneSemestre !== null && moyenneSemestre >= regles.seuilSemestre;
  // Tant qu'une UE n'a pas sa moyenne définitive, la compensation ne peut pas être décidée.
  const semestreComplet = bruts.length > 0 && bruts.every((b) => b.moyenne !== null && !b.m.provisoire);
  const resultats: ResultatUE[] = bruts.map(({ ue, m, moyenne }) => {
    const bloquants: string[] = [];
    for (const id of m.matieresSansNote) bloquants.push(`Aucune note pour ${nomsMatieres[id] ?? "une matière"} (${ue.code}).`);
    if (m.defaillant) bloquants.push(`Défaillance signalée dans ${ue.code}.`);
    let statut: StatutUE;
    if (moyenne === null) statut = "EN_ATTENTE";
    else if (moyenne >= regles.seuilUE) statut = "VALIDEE";
    else if (!semestreComplet) statut = "EN_ATTENTE";
    else if (regles.compensation.active && moyenne >= regles.compensation.planchUE && semestreAtteint) statut = "COMPENSEE";
    else statut = "NON_VALIDEE";
    return {
      ueId: ue.id,
      code: ue.code,
      nom: ue.nom,
      ects: ue.ects,
      competenceId: ue.competenceId,
      moyenne,
      bonification: Math.min(Math.max(0, bonifications[ue.id] ?? 0), Math.max(0, regles.bonificationPlafond)),
      provisoire: m.provisoire,
      statut,
      bloquants,
    };
  });

  const defaillant = bruts.some((b) => b.m.defaillant);
  const bloquants = resultats.flatMap((r) => r.bloquants);
  let statut: StatutSemestre;
  if (resultats.length === 0 || resultats.some((r) => r.statut === "EN_ATTENTE")) statut = "EN_ATTENTE";
  else if (resultats.every((r) => r.statut === "VALIDEE" || r.statut === "COMPENSEE")) statut = "VALIDE";
  else statut = "NON_VALIDE";
  // Une moyenne provisoire (note manquante) ne permet pas de conclure à la validation.
  if (statut === "VALIDE" && resultats.some((r) => r.provisoire)) statut = "EN_ATTENTE";

  const ectsAcquis = resultats.filter((r) => r.statut === "VALIDEE" || r.statut === "COMPENSEE").reduce((s, r) => s + Math.max(0, r.ects), 0);
  return { ues: resultats, moyenne: moyenneSemestre, statut, defaillant, bloquants, ectsAcquis };
}

/** Moyenne d'une compétence : moyenne des UE qui lui sont rattachées (pondérée par les crédits). */
export function moyenneCompetence(ues: { moyenne: number | null; ects: number }[]): { moyenne: number | null; complete: boolean } {
  const avec = ues.filter((u) => u.moyenne !== null);
  if (avec.length === 0) return { moyenne: null, complete: false };
  const total = avec.reduce((s, u) => s + Math.max(0, u.ects), 0);
  const moyenne =
    total > 0
      ? avec.reduce((s, u) => s + (u.moyenne as number) * Math.max(0, u.ects), 0) / total
      : avec.reduce((s, u) => s + (u.moyenne as number), 0) / avec.length;
  return { moyenne: arrondir(moyenne), complete: avec.length === ues.length };
}

/** Une compétence est validée quand toutes ses UE ont une moyenne et que la moyenne de la compétence atteint le seuil. */
export function competenceValidee(ues: { moyenne: number | null; ects: number }[], seuil: number): boolean {
  const c = moyenneCompetence(ues);
  return c.complete && c.moyenne !== null && c.moyenne >= seuil;
}

export type PropositionJury = { code: "ADM" | "CMP" | "AJ" | "DEF" | null; explication: string };

/** Décision proposée au jury à partir du calcul : toujours une proposition, jamais une décision. */
export function proposerDecision(r: ResultatSemestre): PropositionJury {
  if (r.defaillant) return { code: "DEF", explication: "Une défaillance est signalée : à examiner par le jury." };
  if (r.statut === "EN_ATTENTE")
    return { code: null, explication: r.bloquants.length ? "Calcul incomplet : notes manquantes." : "Aucune moyenne calculable." };
  if (r.statut === "NON_VALIDE") return { code: "AJ", explication: "Au moins une UE n’est ni validée ni compensée." };
  return r.ues.some((u) => u.statut === "COMPENSEE")
    ? { code: "CMP", explication: "Toutes les UE sont validées, certaines par compensation." }
    : { code: "ADM", explication: "Toutes les UE sont validées." };
}

/** Statistiques d'une série de notes (pour la saisie en direct). */
export function statistiques(valeurs: number[]): { n: number; moyenne: number; mediane: number; ecartType: number; min: number; max: number } | null {
  const v = valeurs.filter((x) => Number.isFinite(x));
  if (v.length === 0) return null;
  const tri = [...v].sort((a, b) => a - b);
  const n = tri.length;
  const moyenne = tri.reduce((s, x) => s + x, 0) / n;
  const mediane = n % 2 ? tri[(n - 1) / 2]! : (tri[n / 2 - 1]! + tri[n / 2]!) / 2;
  const variance = tri.reduce((s, x) => s + (x - moyenne) ** 2, 0) / n;
  return { n, moyenne: arrondir(moyenne), mediane: arrondir(mediane), ecartType: arrondir(Math.sqrt(variance)), min: tri[0]!, max: tri[n - 1]! };
}
