import { compter } from "@/lib/pluriel";
/**
 * Ouverture d'une année par duplication : fonctions pures qui calculent ce qui sera créé.
 * Jamais d'écrasement de l'année source ; ni étudiants, ni inscriptions, ni affectations d'intervenants, ni séances.
 */

export interface OptionsDuplication {
  periodes: boolean;
  calendrier: boolean;
  groupes: boolean;
  maquette: boolean;
}

export interface DonneesSource {
  annee: { id: string; label: string; startsOn: Date; endsOn: Date };
  periodes: { id: string; code: string; number: number; startsOn: Date; endsOn: Date }[];
  evenements: { id: string; kind: string; title: string; startsOn: Date; endsOn: Date; scopeId: string | null; groupId: string | null; blocksSessions: boolean }[];
  groupes: { id: string; departmentId: string; programId: string; parentId: string | null; kind: string; name: string; capacity: number | null }[];
  matieres: {
    id: string; departmentId: string; programId: string; periodId: string; code: string; title: string;
    hoursCm: number; hoursTd: number; hoursTp: number; hoursPtut: number; sessionMinutes: number; groupsTd: number; groupsTp: number;
  }[];
  ues: { id: string; programId: string; periodId: string; competencyId: string | null; code: string; name: string; ects: number | null }[];
  coefficients: { courseId: string; teachingUnitId: string; coefficient: number }[];
}

export interface CibleAnnee {
  label: string;
  startsOn: Date;
  endsOn: Date;
}

export interface PlanDuplication {
  annee: { id: string; label: string; startsOn: Date; endsOn: Date };
  periodes: { id: string; code: string; number: number; startsOn: Date; endsOn: Date }[];
  evenements: { id: string; kind: string; title: string; startsOn: Date; endsOn: Date; scopeId: string | null; groupId: string | null; blocksSessions: boolean }[];
  groupes: { id: string; departmentId: string; programId: string; parentId: string | null; kind: string; name: string; capacity: number | null }[];
  matieres: (DonneesSource["matieres"][number] & { status: "BROUILLON" })[];
  ues: DonneesSource["ues"];
  coefficients: { courseId: string; teachingUnitId: string; coefficient: number }[];
  decalageAnnees: number;
  rapport: { crees: Record<string, number>; ignores: { element: string; motif: string }[]; notes: string[] };
}

/** Décale une date de n années ; le 29 février devient le 28 février d'une année non bissextile. */
export function decalerDate(d: Date, annees: number): Date {
  const y = d.getUTCFullYear() + annees;
  const m = d.getUTCMonth();
  const j = d.getUTCDate();
  const dernier = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(j, dernier)));
}

const jour = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const fmt = (d: Date) => d.toISOString().slice(0, 10);

/** Contrôles avant ouverture. `existantes` : les autres années de l'établissement. */
export function validerOuverture(
  source: { id: string; startsOn: Date },
  cible: CibleAnnee,
  options: OptionsDuplication,
  existantes: readonly { label: string; startsOn: Date; endsOn: Date }[],
): string[] {
  const erreurs: string[] = [];
  const label = cible.label.trim();
  if (label.length < 4 || label.length > 20) erreurs.push("Le libellé de l’année doit comporter entre 4 et 20 caractères, par exemple « 2027-2028 ».");
  if (existantes.some((e) => e.label === label)) erreurs.push(`Une année « ${label} » existe déjà.`);
  if (Number.isNaN(cible.startsOn.getTime()) || Number.isNaN(cible.endsOn.getTime())) erreurs.push("Les dates de début et de fin sont obligatoires.");
  else {
    if (jour(cible.endsOn) <= jour(cible.startsOn)) erreurs.push("La fin de l’année doit suivre son début.");
    if (jour(cible.endsOn) - jour(cible.startsOn) > 400 * 86_400_000) erreurs.push("Une année universitaire ne dépasse pas 400 jours.");
    const chevauche = existantes.find((e) => jour(e.startsOn) <= jour(cible.endsOn) && jour(cible.startsOn) <= jour(e.endsOn));
    if (chevauche) erreurs.push(`Les dates chevauchent l’année « ${chevauche.label} ».`);
    if (jour(cible.startsOn) <= jour(source.startsOn)) erreurs.push("La nouvelle année doit commencer après l’année source.");
  }
  if (options.maquette && !options.periodes) erreurs.push("La maquette (matières et UE) se rattache à des périodes : cochez aussi les périodes.");
  if (!options.periodes && !options.calendrier && !options.groupes && !options.maquette) erreurs.push("Choisissez au moins un élément à dupliquer, ou créez l’année vide en cochant « Périodes ».");
  return erreurs;
}

const ordreGroupe: Record<string, number> = { PROMOTION: 0, TD: 1, TP: 2 };

export function planifierDuplication(
  src: DonneesSource,
  cible: CibleAnnee,
  options: OptionsDuplication,
  genId: () => string,
): PlanDuplication {
  const decalage = cible.startsOn.getUTCFullYear() - src.annee.startsOn.getUTCFullYear();
  const rapport: PlanDuplication["rapport"] = { crees: {}, ignores: [], notes: [] };
  const plan: PlanDuplication = {
    annee: { id: genId(), label: cible.label.trim(), startsOn: cible.startsOn, endsOn: cible.endsOn },
    periodes: [],
    evenements: [],
    groupes: [],
    matieres: [],
    ues: [],
    coefficients: [],
    decalageAnnees: decalage,
    rapport,
  };
  const dansAnnee = (d: Date) => jour(d) >= jour(cible.startsOn) && jour(d) <= jour(cible.endsOn);

  const idPeriode = new Map<string, string>();
  if (options.periodes) {
    for (const p of src.periodes) {
      const debut = decalerDate(p.startsOn, decalage);
      const fin = decalerDate(p.endsOn, decalage);
      if (!dansAnnee(debut) || !dansAnnee(fin)) {
        rapport.ignores.push({ element: `Période ${p.code}`, motif: `Une fois décalée, elle sort de l’année (${fmt(debut)} au ${fmt(fin)}).` });
        continue;
      }
      const id = genId();
      idPeriode.set(p.id, id);
      plan.periodes.push({ id, code: p.code, number: p.number, startsOn: debut, endsOn: fin });
    }
  }

  const idGroupe = new Map<string, string>();
  if (options.groupes) {
    const tries = [...src.groupes].sort((a, b) => (ordreGroupe[a.kind] ?? 9) - (ordreGroupe[b.kind] ?? 9));
    for (const g of tries) {
      if (g.parentId && !idGroupe.has(g.parentId)) {
        rapport.ignores.push({ element: `Groupe ${g.name}`, motif: "Son groupe parent n’a pas été dupliqué." });
        continue;
      }
      const id = genId();
      idGroupe.set(g.id, id);
      plan.groupes.push({ id, departmentId: g.departmentId, programId: g.programId, parentId: g.parentId ? idGroupe.get(g.parentId)! : null, kind: g.kind, name: g.name, capacity: g.capacity });
    }
  }

  if (options.calendrier) {
    for (const e of src.evenements) {
      if (e.groupId && !idGroupe.has(e.groupId)) {
        rapport.ignores.push({ element: `${e.title} (${fmt(e.startsOn)})`, motif: "Il concerne un groupe qui n’a pas été dupliqué : cochez aussi les groupes." });
        continue;
      }
      const debut = decalerDate(e.startsOn, decalage);
      const fin = decalerDate(e.endsOn, decalage);
      if (!dansAnnee(debut) || !dansAnnee(fin)) {
        rapport.ignores.push({ element: `${e.title} (${fmt(e.startsOn)})`, motif: `Une fois décalé de ${compter(decalage, "an")}, il sort de l’année (${fmt(debut)}).` });
        continue;
      }
      plan.evenements.push({ id: genId(), kind: e.kind, title: e.title, startsOn: debut, endsOn: fin, scopeId: e.scopeId, groupId: e.groupId ? idGroupe.get(e.groupId)! : null, blocksSessions: e.blocksSessions });
    }
    rapport.notes.push("Dates décalées à l’identique : vérifiez les jours fériés mobiles et les vacances officielles de la nouvelle année.");
  }

  if (options.maquette) {
    const idUe = new Map<string, string>();
    for (const u of src.ues) {
      const periodeId = idPeriode.get(u.periodId);
      if (!periodeId) {
        rapport.ignores.push({ element: `UE ${u.code}`, motif: "Sa période n’a pas été dupliquée." });
        continue;
      }
      const id = genId();
      idUe.set(u.id, id);
      plan.ues.push({ ...u, id, periodId: periodeId });
    }
    const idMatiere = new Map<string, string>();
    for (const m of src.matieres) {
      const periodeId = idPeriode.get(m.periodId);
      if (!periodeId) {
        rapport.ignores.push({ element: `Matière ${m.code}`, motif: "Sa période n’a pas été dupliquée." });
        continue;
      }
      const id = genId();
      idMatiere.set(m.id, id);
      plan.matieres.push({ ...m, id, periodId: periodeId, status: "BROUILLON" });
    }
    for (const c of src.coefficients) {
      const courseId = idMatiere.get(c.courseId);
      const teachingUnitId = idUe.get(c.teachingUnitId);
      if (courseId && teachingUnitId) plan.coefficients.push({ courseId, teachingUnitId, coefficient: c.coefficient });
    }
    rapport.notes.push("Les matières sont créées en brouillon, sans intervenants ni séances : à relire et à valider.");
  }

  rapport.notes.push("Non dupliqués par principe : étudiants, inscriptions, affectations d’intervenants, séances, notes et absences.");
  rapport.crees = {
    Périodes: plan.periodes.length,
    "Événements du calendrier": plan.evenements.length,
    Groupes: plan.groupes.length,
    Matières: plan.matieres.length,
    "Unités d’enseignement": plan.ues.length,
    Coefficients: plan.coefficients.length,
  };
  return plan;
}
