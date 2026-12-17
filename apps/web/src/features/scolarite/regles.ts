/**
 * Règles de calcul et paramètres de la scolarité. Tout ce qui varie d'un établissement ou d'un
 * département est ici : seuils, compensation, bonification, codes de décision de jury, délais.
 * Les valeurs par défaut sont indicatives ; chaque point marqué [à confirmer] doit l'être sur les textes en vigueur.
 */

export type JuryOutcomeKey =
  | "VALIDE"
  | "VALIDE_PAR_COMPENSATION"
  | "AJOURNE"
  | "AJOURNE_DEFAILLANT"
  | "RATTRAPAGE"
  | "AUTORISE_A_REDOUBLER"
  | "EXCLU";

export interface CodeJury {
  /** Code court affiché avec son libellé (ex. ADM). */
  code: string;
  label: string;
  /** Décision enregistrée en base. */
  outcome: JuryOutcomeKey;
  /** Un motif est obligatoire (décision hors règle). */
  motifRequis: boolean;
}

export type ModeSource = "autonome" | "connecte";

/** Catégories de motif de justificatif (enum JustificationCategory de la base). */
export const CATEGORIES_JUSTIFICATIF = ["SANTE", "FAMILIAL", "TRANSPORT", "CONVOCATION", "PROFESSIONNEL", "AUTRE"] as const;
export type CategorieJustificatif = (typeof CATEGORIES_JUSTIFICATIF)[number];

export interface MotifJustificatif {
  /** Code stocké dans Justification.reasonCode. */
  id: string;
  label: string;
  category: CategorieJustificatif;
  pieceRequise: boolean;
}

export interface ReglesScolarite {
  /** Version courante : OrganizationSetting.version (chaque changement ajoute une SettingRevision). */
  version: number;
  /** Moyenne minimale pour qu'une UE soit validée (0 à 20). */
  seuilUE: number;
  /** Moyenne minimale du semestre pour compenser. */
  seuilSemestre: number;
  compensation: { active: boolean; /** Moyenne plancher d'une UE compensable. */ planchUE: number };
  /** Une absence à une évaluation compte zéro, ou est ignorée (la note manque). */
  absenceEvaluation: "zero" | "ignorer";
  /** Points de bonification maximum ajoutés à la moyenne d'une UE (0 = pas de bonification). */
  bonificationPlafond: number;
  /** Nombre minimal de membres présents (président compris) pour verrouiller le procès-verbal du jury. */
  quorumJury: number;
  absences: {
    /** Seuil d'alerte d'heures non justifiées par semestre. */
    seuilHeures: number;
    /** Délai de dépôt d'un justificatif, en jours après l'absence. */
    delaiDepotJours: number;
    /** Un retard d'au moins cette durée (minutes) compte comme une absence ; 0 = jamais. */
    retardEquivalentAbsenceMin: number;
    /** Durée de conservation d'une pièce après la décision, en jours. */
    conservationPieceJours: number;
    /** Un dépôt tardif est accepté avec motif. */
    depotTardifAccepte: boolean;
  };
  motifsJustificatif: MotifJustificatif[];
  codesJury: CodeJury[];
  modes: { absences: ModeSource; notes: ModeSource; validation: ModeSource };
}

export const CODES_JURY_DEFAUT: CodeJury[] = [
  { code: "ADM", label: "Admis", outcome: "VALIDE", motifRequis: false },
  { code: "CMP", label: "Validé par compensation", outcome: "VALIDE_PAR_COMPENSATION", motifRequis: false },
  { code: "ADJ", label: "Admis par décision de jury", outcome: "VALIDE", motifRequis: true },
  { code: "AJ", label: "Ajourné", outcome: "AJOURNE", motifRequis: false },
  { code: "DEF", label: "Défaillant", outcome: "AJOURNE_DEFAILLANT", motifRequis: false },
  { code: "RAT", label: "Rattrapage autorisé", outcome: "RATTRAPAGE", motifRequis: true },
  { code: "RED", label: "Autorisé à redoubler", outcome: "AUTORISE_A_REDOUBLER", motifRequis: true },
  { code: "EXC", label: "Exclu", outcome: "EXCLU", motifRequis: true },
];

export const MOTIFS_JUSTIFICATIF_DEFAUT: MotifJustificatif[] = [
  { id: "sante", label: "Raison de santé", category: "SANTE", pieceRequise: true },
  { id: "famille", label: "Raison familiale grave", category: "FAMILIAL", pieceRequise: true },
  { id: "convocation", label: "Convocation officielle", category: "CONVOCATION", pieceRequise: true },
  { id: "transport", label: "Panne de transport", category: "TRANSPORT", pieceRequise: false },
  { id: "entreprise", label: "Obligation en entreprise", category: "PROFESSIONNEL", pieceRequise: false },
  { id: "autre", label: "Autre motif", category: "AUTRE", pieceRequise: false },
];

export const REGLES_DEFAUT: ReglesScolarite = {
  version: 1,
  seuilUE: 10,
  seuilSemestre: 10,
  compensation: { active: true, planchUE: 8 },
  absenceEvaluation: "zero",
  bonificationPlafond: 0.5,
  quorumJury: 3,
  absences: {
    seuilHeures: 12,
    delaiDepotJours: 5,
    retardEquivalentAbsenceMin: 0,
    conservationPieceJours: 90,
    depotTardifAccepte: true,
  },
  motifsJustificatif: MOTIFS_JUSTIFICATIF_DEFAUT,
  codesJury: CODES_JURY_DEFAUT,
  modes: { absences: "autonome", notes: "autonome", validation: "autonome" },
};

const OUTCOMES: JuryOutcomeKey[] = [
  "VALIDE",
  "VALIDE_PAR_COMPENSATION",
  "AJOURNE",
  "AJOURNE_DEFAILLANT",
  "RATTRAPAGE",
  "AUTORISE_A_REDOUBLER",
  "EXCLU",
];

function rec(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function num(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
}
function bool(v: unknown, def: boolean): boolean {
  return typeof v === "boolean" ? v : def;
}
function mode(v: unknown, def: ModeSource): ModeSource {
  return v === "connecte" || v === "autonome" ? v : def;
}

/** Complète et assainit un JSON lu en base : une valeur invalide retombe sur le défaut. */
export function normaliserRegles(raw: unknown, version: number = REGLES_DEFAUT.version): ReglesScolarite {
  const r = rec(raw);
  const d = REGLES_DEFAUT;
  const comp = rec(r.compensation);
  const abs = rec(r.absences);
  const modes = rec(r.modes);
  const codes = Array.isArray(r.codesJury)
    ? r.codesJury.flatMap((c): CodeJury[] => {
        const o = rec(c);
        const code = typeof o.code === "string" ? o.code.trim().toUpperCase() : "";
        const label = typeof o.label === "string" ? o.label.trim() : "";
        if (!/^[A-Z0-9]{1,6}$/.test(code) || !label || !OUTCOMES.includes(o.outcome as JuryOutcomeKey)) return [];
        return [{ code, label, outcome: o.outcome as JuryOutcomeKey, motifRequis: bool(o.motifRequis, false) }];
      })
    : [];
  const motifs = Array.isArray(r.motifsJustificatif)
    ? r.motifsJustificatif.flatMap((m) => {
        const o = rec(m);
        const id = typeof o.id === "string" ? o.id.trim() : "";
        const label = typeof o.label === "string" ? o.label.trim() : "";
        const category = CATEGORIES_JUSTIFICATIF.includes(o.category as CategorieJustificatif) ? (o.category as CategorieJustificatif) : "AUTRE";
        return id && label ? [{ id, label, category, pieceRequise: bool(o.pieceRequise, true) }] : [];
      })
    : [];
  return {
    version: Math.max(1, Math.trunc(version)),
    seuilUE: num(r.seuilUE, d.seuilUE, 0, 20),
    seuilSemestre: num(r.seuilSemestre, d.seuilSemestre, 0, 20),
    compensation: { active: bool(comp.active, d.compensation.active), planchUE: num(comp.planchUE, d.compensation.planchUE, 0, 20) },
    absenceEvaluation: r.absenceEvaluation === "ignorer" ? "ignorer" : "zero",
    bonificationPlafond: num(r.bonificationPlafond, d.bonificationPlafond, 0, 20),
    quorumJury: Math.trunc(num(r.quorumJury, d.quorumJury, 1, 30)),
    absences: {
      seuilHeures: num(abs.seuilHeures, d.absences.seuilHeures, 0, 1000),
      delaiDepotJours: Math.trunc(num(abs.delaiDepotJours, d.absences.delaiDepotJours, 0, 365)),
      retardEquivalentAbsenceMin: Math.trunc(num(abs.retardEquivalentAbsenceMin, d.absences.retardEquivalentAbsenceMin, 0, 600)),
      conservationPieceJours: Math.trunc(num(abs.conservationPieceJours, d.absences.conservationPieceJours, 0, 3650)),
      depotTardifAccepte: bool(abs.depotTardifAccepte, d.absences.depotTardifAccepte),
    },
    motifsJustificatif: motifs.length ? motifs : d.motifsJustificatif,
    codesJury: codes.length ? codes : d.codesJury,
    modes: {
      absences: mode(modes.absences, d.modes.absences),
      notes: mode(modes.notes, d.modes.notes),
      validation: mode(modes.validation, d.modes.validation),
    },
  };
}

/** Texte « CODE | Libellé | décision | motif (oui/non) », une ligne par code, pour le formulaire de paramétrage. */
export function codesJuryVersTexte(codes: CodeJury[]): string {
  return codes.map((c) => `${c.code} | ${c.label} | ${c.outcome} | ${c.motifRequis ? "motif" : "-"}`).join("\n");
}

export function texteVersCodesJury(texte: string): { codes: CodeJury[]; erreurs: string[] } {
  const codes: CodeJury[] = [];
  const erreurs: string[] = [];
  const vus = new Set<string>();
  texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((ligne, i) => {
      const [code = "", label = "", outcome = "", motif = ""] = ligne.split("|").map((p) => p.trim());
      const c = code.toUpperCase();
      if (!/^[A-Z0-9]{1,6}$/.test(c)) return void erreurs.push(`Ligne ${i + 1} : code invalide (1 à 6 lettres ou chiffres).`);
      if (!label) return void erreurs.push(`Ligne ${i + 1} : libellé manquant.`);
      if (!OUTCOMES.includes(outcome as JuryOutcomeKey))
        return void erreurs.push(`Ligne ${i + 1} : décision inconnue « ${outcome} » (valeurs : ${OUTCOMES.join(", ")}).`);
      if (vus.has(c)) return void erreurs.push(`Ligne ${i + 1} : code ${c} en double.`);
      vus.add(c);
      codes.push({ code: c, label, outcome: outcome as JuryOutcomeKey, motifRequis: motif.toLowerCase().startsWith("motif") });
    });
  if (!codes.length && !erreurs.length) erreurs.push("Au moins un code de décision est nécessaire.");
  return { codes, erreurs };
}

/** Texte « id | libellé | CATÉGORIE | pièce ou sans pièce », une ligne par motif, pour le formulaire de paramétrage. */
export function motifsVersTexte(motifs: MotifJustificatif[]): string {
  return motifs.map((m) => `${m.id} | ${m.label} | ${m.category} | ${m.pieceRequise ? "pièce" : "sans pièce"}`).join("\n");
}

export function texteVersMotifs(texte: string): { motifs: MotifJustificatif[]; erreurs: string[] } {
  const motifs: MotifJustificatif[] = [];
  const erreurs: string[] = [];
  const vus = new Set<string>();
  texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((ligne, i) => {
      const [id = "", label = "", categorie = "", piece = ""] = ligne.split("|").map((p) => p.trim());
      const cat = categorie.toUpperCase();
      if (!/^[a-z0-9-]{1,30}$/.test(id)) return void erreurs.push(`Ligne ${i + 1} : identifiant invalide (minuscules, chiffres, tirets).`);
      if (!label) return void erreurs.push(`Ligne ${i + 1} : libellé manquant.`);
      if (!CATEGORIES_JUSTIFICATIF.includes(cat as CategorieJustificatif))
        return void erreurs.push(`Ligne ${i + 1} : catégorie inconnue « ${categorie} » (valeurs : ${CATEGORIES_JUSTIFICATIF.join(", ")}).`);
      if (vus.has(id)) return void erreurs.push(`Ligne ${i + 1} : identifiant ${id} en double.`);
      vus.add(id);
      motifs.push({ id, label, category: cat as CategorieJustificatif, pieceRequise: !piece.toLowerCase().startsWith("sans") });
    });
  if (!motifs.length && !erreurs.length) erreurs.push("Au moins un motif est nécessaire.");
  return { motifs, erreurs };
}
