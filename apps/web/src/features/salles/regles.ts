import { jourSemaineParis, minutesParis, parisVersUtc } from "./temps";

/** Clé du paramètre d'établissement (versionné dans OrganizationSetting) qui porte les règles de réservation. */
export const CLE_REGLES_SALLES = "rooms.rules";

export interface ReglesSalles {
  ouvertureMinutes: number;
  fermetureMinutes: number;
  dureeMaxMinutes: number;
  occurrencesMax: number;
  objetMin: number;
  objetMax: number;
  /** Délai minimal entre la demande et le début du créneau. */
  preavisMinutes: number;
  /** Une demande d'un autre rôle que gestionnaire, responsable EDT, chef de département, direction ou administrateur sur un amphithéâtre est toujours validée à la main. */
  amphiValidationManuelle: boolean;
}

/** Valeurs appliquées tant que l'établissement n'a rien enregistré dans le paramètre « rooms.rules ». */
export const REGLES_PAR_DEFAUT: ReglesSalles = {
  ouvertureMinutes: 7 * 60,
  fermetureMinutes: 20 * 60,
  dureeMaxMinutes: 8 * 60,
  occurrencesMax: 20,
  objetMin: 5,
  objetMax: 200,
  preavisMinutes: 0,
  amphiValidationManuelle: true,
};

export interface ChampRegleSalles {
  cle: keyof ReglesSalles;
  libelle: string;
  type: "heure" | "entier" | "case";
  min?: number;
  max?: number;
  aide: string;
}

export const champsReglesSalles: ChampRegleSalles[] = [
  { cle: "ouvertureMinutes", libelle: "Ouverture des salles", type: "heure", aide: "Heure du premier créneau réservable." },
  { cle: "fermetureMinutes", libelle: "Fermeture des salles", type: "heure", aide: "Heure de fin du dernier créneau réservable." },
  { cle: "dureeMaxMinutes", libelle: "Durée maximale d’une réservation (minutes)", type: "entier", min: 15, max: 720, aide: "" },
  { cle: "preavisMinutes", libelle: "Préavis minimal (minutes)", type: "entier", min: 0, max: 43200, aide: "0 : aucune contrainte de préavis." },
  { cle: "occurrencesMax", libelle: "Occurrences maximales d’une série", type: "entier", min: 1, max: 60, aide: "Réservation hebdomadaire." },
  { cle: "objetMin", libelle: "Longueur minimale de l’objet", type: "entier", min: 1, max: 100, aide: "En caractères." },
  { cle: "objetMax", libelle: "Longueur maximale de l’objet", type: "entier", min: 20, max: 500, aide: "En caractères." },
  { cle: "amphiValidationManuelle", libelle: "Validation manuelle des demandes sur amphithéâtre", type: "case", aide: "" },
];

const entier = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** Valeur stockée (JSON libre) vers règles complètes : tout champ absent ou invalide retombe sur la valeur par défaut. */
export function normaliserRegles(brut: unknown): ReglesSalles {
  const r = { ...REGLES_PAR_DEFAUT };
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return r;
  const o = brut as Record<string, unknown>;
  for (const c of champsReglesSalles) {
    if (c.type === "case") {
      if (typeof o[c.cle] === "boolean") (r[c.cle] as boolean) = o[c.cle] as boolean;
    } else {
      const v = entier(o[c.cle], c.min ?? 0, c.max ?? 1440);
      if (v !== null) (r[c.cle] as number) = v;
    }
  }
  return r.ouvertureMinutes < r.fermetureMinutes ? r : { ...r, ouvertureMinutes: REGLES_PAR_DEFAUT.ouvertureMinutes, fermetureMinutes: REGLES_PAR_DEFAUT.fermetureMinutes };
}

const heureVersMinutes = (h: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export const minutesVersHeure = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const heureLisible = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;

/** Saisie du formulaire d'administration vers règles validées. */
export function analyserReglesSalles(brut: Record<string, string>): { valeur?: ReglesSalles; erreurs: string[] } {
  const erreurs: string[] = [];
  const v: Partial<Record<keyof ReglesSalles, number | boolean>> = {};
  for (const c of champsReglesSalles) {
    if (c.type === "case") v[c.cle] = brut[c.cle] === "on";
    else if (c.type === "heure") {
      const m = heureVersMinutes(brut[c.cle] ?? "");
      if (m === null) erreurs.push(`${c.libelle} : heure au format 07:00.`);
      else v[c.cle] = m;
    } else {
      const n = Number(brut[c.cle]);
      if (!Number.isInteger(n) || n < c.min! || n > c.max!) erreurs.push(`${c.libelle} : entier entre ${c.min} et ${c.max}.`);
      else v[c.cle] = n;
    }
  }
  if (erreurs.length) return { erreurs };
  const r = v as unknown as ReglesSalles;
  if (r.ouvertureMinutes >= r.fermetureMinutes) erreurs.push("La fermeture doit suivre l’ouverture.");
  if (r.objetMin > r.objetMax) erreurs.push("La longueur minimale de l’objet dépasse la longueur maximale.");
  if (r.dureeMaxMinutes > r.fermetureMinutes - r.ouvertureMinutes) erreurs.push("La durée maximale dépasse l’amplitude d’ouverture des salles.");
  return erreurs.length ? { erreurs } : { valeur: r, erreurs };
}

export interface DemandeBrute {
  date: string;
  debut: string;
  fin: string;
  objet: string;
  effectif: number;
  repeterJusquau?: string;
}

export interface DemandeValidee {
  debut: Date;
  fin: Date;
  objet: string;
  effectif: number;
}

export function validerDemande(
  d: DemandeBrute,
  salle: { capacite: number },
  maintenant: Date,
  r: ReglesSalles = REGLES_PAR_DEFAUT,
): { erreurs: string[]; demande?: DemandeValidee } {
  const erreurs: string[] = [];
  const debut = parisVersUtc(d.date, d.debut);
  const fin = parisVersUtc(d.date, d.fin);
  if (!debut) erreurs.push("La date ou l’heure de début n’est pas valide.");
  if (!fin) erreurs.push("L’heure de fin n’est pas valide.");
  const objet = d.objet.trim();
  if (objet.length < r.objetMin || objet.length > r.objetMax) erreurs.push(`L’objet doit comporter entre ${r.objetMin} et ${r.objetMax} caractères.`);
  if (!Number.isInteger(d.effectif) || d.effectif < 1) erreurs.push("L’effectif attendu doit être un nombre entier d’au moins 1.");
  else if (d.effectif > salle.capacite) erreurs.push(`L’effectif attendu (${d.effectif}) dépasse la capacité de la salle (${salle.capacite} places).`);
  if (debut && fin) {
    if (fin.getTime() <= debut.getTime()) erreurs.push("L’heure de fin doit être postérieure à l’heure de début.");
    else {
      const duree = (fin.getTime() - debut.getTime()) / 60000;
      if (duree > r.dureeMaxMinutes) erreurs.push(`La durée maximale d’une réservation est de ${heureLisible(r.dureeMaxMinutes)}.`);
      if (minutesParis(debut) < r.ouvertureMinutes || minutesParis(fin) > r.fermetureMinutes)
        erreurs.push(`La réservation doit rester dans les horaires d’ouverture (de ${heureLisible(r.ouvertureMinutes)} à ${heureLisible(r.fermetureMinutes)}).`);
    }
    if (jourSemaineParis(debut) === 7) erreurs.push("Les salles sont fermées le dimanche.");
    if (debut.getTime() <= maintenant.getTime()) erreurs.push("Le créneau demandé est déjà commencé ou passé.");
    else if (r.preavisMinutes > 0 && debut.getTime() < maintenant.getTime() + r.preavisMinutes * 60000)
      erreurs.push(`Le préavis minimal est de ${r.preavisMinutes} minutes avant le début du créneau.`);
  }
  if (d.repeterJusquau && d.repeterJusquau < d.date) erreurs.push("La date de fin de répétition doit suivre la date de la première séance.");
  if (erreurs.length > 0 || !debut || !fin) return { erreurs };
  return { erreurs, demande: { debut, fin, objet, effectif: d.effectif } };
}

export type ModeValidation = "automatique" | "manuelle" | "interdite";

export interface LienPartage {
  departmentId: string;
  /** Valeur de RoomDepartment.bookingMode. */
  bookingMode: string;
  priority: number;
}

export interface DecisionPartage {
  mode: ModeValidation;
  /** Priorité du demandeur sur cette salle (plus grand = prioritaire). */
  priorite: number;
  motif?: string;
}

const rolesToutPouvoir = ["gestionnaire", "administrateur", "direction"];
const rolesDepartement = ["responsable-edt", "chef-departement"];
const rang: Record<string, number> = { AUTOMATIQUE: 2, MANUELLE: 1, INTERDITE: 0 };

/**
 * Règle de partage : le mode de réservation (RoomDepartment.bookingMode) du département du demandeur sur la salle décide.
 * - Gestionnaire, administrateur, direction : toujours automatique (ils arbitrent).
 * - Aucune règle sur la salle (salle commune sans lien) : automatique.
 * - Département du demandeur sans règle sur une salle partagée : validation manuelle.
 * - Plusieurs départements du demandeur : la règle la plus favorable s'applique.
 * - Responsable EDT et chef de département valident seuls les salles de leur département, sauf interdiction.
 * - Amphithéâtre : validation manuelle pour les autres rôles si le paramètre l'impose.
 */
export function modeValidation(p: {
  role: string;
  typeSalle: string;
  liens: readonly LienPartage[];
  departementsDemandeur: readonly string[];
  amphiValidationManuelle?: boolean;
}): DecisionPartage {
  const prioMax = Math.max(0, ...p.liens.map((l) => l.priority));
  if (rolesToutPouvoir.includes(p.role)) return { mode: "automatique", priorite: prioMax };
  if (p.liens.length === 0) return { mode: p.typeSalle === "AMPHI" && p.amphiValidationManuelle ? "manuelle" : "automatique", priorite: 0 };
  const siens = p.liens.filter((l) => p.departementsDemandeur.includes(l.departmentId));
  if (siens.length === 0) return { mode: "manuelle", priorite: 0, motif: "Salle d’un autre département : le gestionnaire valide." };
  const meilleur = siens.reduce((a, b) => ((rang[b.bookingMode] ?? 0) > (rang[a.bookingMode] ?? 0) ? b : a));
  const priorite = Math.max(...siens.map((l) => l.priority));
  if (meilleur.bookingMode === "INTERDITE")
    return { mode: "interdite", priorite, motif: "Les réservations de votre département sont interdites sur cette salle." };
  if (rolesDepartement.includes(p.role)) return { mode: "automatique", priorite };
  if (p.typeSalle === "AMPHI" && p.amphiValidationManuelle) return { mode: "manuelle", priorite, motif: "Amphithéâtre : validation manuelle." };
  return { mode: meilleur.bookingMode === "AUTOMATIQUE" ? "automatique" : "manuelle", priorite };
}

export function peutReserver(role: string): boolean {
  return role !== "etudiant";
}

/** Rôles qui traitent la file de validation (responsable EDT et chef de département : salles de leur département seulement). */
export function peutValider(role: string): boolean {
  return [...rolesToutPouvoir, ...rolesDepartement].includes(role);
}

/** Validation d'une salle donnée : rôles à pouvoir complet, ou rôle de département dont le département est lié à la salle. */
export function peutValiderSalle(role: string, scopeId: string, departementsSalle: readonly string[]): boolean {
  if (rolesToutPouvoir.includes(role)) return true;
  return rolesDepartement.includes(role) && departementsSalle.includes(scopeId);
}

/** Rôles de département : limités aux salles de leur département (file de validation, blocages). */
export function estRoleDepartement(role: string): boolean {
  return rolesDepartement.includes(role);
}
