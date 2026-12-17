/** Libellés français des énumérations et glossaire des abréviations. */
export const LIBELLE_EVALUATION: Record<string, string> = {
  DS: "Devoir surveillé",
  CONTROLE_CONTINU: "Contrôle continu",
  TP_NOTE: "TP noté",
  ORAL: "Oral",
  PROJET: "Projet",
  SAE: "SAÉ",
  AUTRE: "Autre",
};

export const LIBELLE_NOTE: Record<string, string> = {
  NOTE: "Noté",
  ABSENT: "Absent",
  ABSENT_JUSTIFIE: "Absence justifiée",
  DISPENSE: "Dispensé",
  DEFAILLANT: "Défaillant",
  ATTENTE: "En attente",
};

export const LIBELLE_ABSENCE: Record<string, string> = {
  NON_JUSTIFIEE: "Non justifiée",
  EN_ATTENTE: "Justificatif déposé",
  JUSTIFIEE: "Justifiée",
};

export const LIBELLE_CATEGORIE_JUSTIFICATIF: Record<string, string> = {
  SANTE: "Santé",
  FAMILIAL: "Familial",
  TRANSPORT: "Transport",
  CONVOCATION: "Convocation officielle",
  PROFESSIONNEL: "Professionnel",
  AUTRE: "Autre",
};

/** Seul le type d'aménagement est affiché, jamais le motif. */
export const LIBELLE_AMENAGEMENT: Record<string, string> = {
  TIERS_TEMPS: "Tiers-temps",
  PRENEUR_NOTES: "Preneur de notes",
  SALLE_ISOLEE: "Salle isolée",
  AMENAGEMENT_HORAIRE: "Aménagement horaire",
  AUTRE: "Autre aménagement",
};

export const LIBELLE_UE: Record<string, string> = {
  VALIDEE: "Validée",
  COMPENSEE: "Compensée",
  NON_VALIDEE: "Non validée",
  EN_ATTENTE: "En attente de jury",
};

export const LIBELLE_SEMESTRE: Record<string, string> = {
  VALIDE: "Semestre validé",
  NON_VALIDE: "Semestre non validé",
  EN_ATTENTE: "En attente de résultats",
};

/** Glossaire affiché depuis chaque écran. */
export const GLOSSAIRE: { terme: string; sens: string }[] = [
  { terme: "UE", sens: "Unité d’enseignement : regroupe des matières et porte une compétence du BUT." },
  { terme: "Compétence", sens: "Capacité visée par le diplôme ; ses UE de deux semestres se combinent pour la valider." },
  { terme: "SAÉ", sens: "Situation d’apprentissage et d’évaluation : projet évalué comme une matière." },
  { terme: "Coefficient", sens: "Poids d’une matière dans la moyenne d’une UE." },
  { terme: "MCC", sens: "Modalités de contrôle des connaissances : règles de calcul et de validation de l’établissement." },
  { terme: "Bonification", sens: "Points ajoutés à la moyenne d’une UE (engagement, sport…), dans la limite d’un plafond." },
  { terme: "Compensation", sens: "Une UE un peu en dessous du seuil est validée grâce à la moyenne du semestre." },
  { terme: "Tiers-temps", sens: "Aménagement d’examen : durée majorée (un tiers en plus par défaut). Seul le type d’aménagement est connu des enseignants." },
  { terme: "ADM", sens: "Décision de jury : admis." },
  { terme: "CMP", sens: "Décision de jury : validé par compensation." },
  { terme: "ADJ", sens: "Décision de jury : admis par décision de jury (hors règle, motif obligatoire)." },
  { terme: "AJ", sens: "Décision de jury : ajourné." },
  { terme: "DEF", sens: "Décision de jury : défaillant." },
];

const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const dateHeureFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });
const heureFr = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
export const formaterDate = (d: Date) => dateFr.format(d);
export const formaterDateHeure = (d: Date) => dateHeureFr.format(d);
export const formaterHeure = (d: Date) => heureFr.format(d);
/** Note ou moyenne avec virgule décimale. */
export const formaterNombre = (n: number | null | undefined, dec = 2) =>
  n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
