import "server-only";

/**
 * Client du service de calcul (services/solver, FastAPI). Les types reprennent les modèles Pydantic
 * de services/solver/src/solveur_edt/modeles.py et api.py (lecture seule).
 * URL : SOLVER_URL (ex. http://localhost:8000). Clé optionnelle : SOLVER_API_KEY (en-tête X-Solveur-Cle).
 */

// ---------------------------------------------------------------- Entrée
export interface Creneau { id: string; debut: string; fin: string }
export interface Grille { jours: string[]; creneaux: Creneau[]; coupures: number[] }
export interface Semaine { numero: number; lundi: string; libelle?: string | null }
export interface Calendrier { semaines: Semaine[]; jours_fermes: { date: string; motif?: string | null }[] }
export interface Enseignant { id: string; libelle?: string | null }
export interface Groupe { id: string; libelle?: string | null; parent?: string | null; effectif: number; niveau?: string | null }
export interface Salle { id: string; libelle?: string | null; capacite: number; type: string; equipements: string[]; accessible: boolean }
export interface BesoinSalle { sans_salle: boolean; type?: string | null; capacite_min?: number | null; equipements: string[]; accessible: boolean; salles_autorisees?: string[] | null }
export interface Position { semaine: number; jour: number; creneau: number }
export interface Seance {
  id: string;
  matiere: string;
  type: string;
  duree: number;
  groupes: string[];
  enseignants: string[];
  progression?: { suite: string; rang: number } | null;
  numero?: number | null;
  apres?: string[];
  fenetre?: { du?: string | null; au?: string | null } | null;
  salle?: BesoinSalle;
  synchro?: string | null;
  fixe?: Position | null;
}
export interface Plage { semaines?: number[] | null; jours?: number[] | null; creneaux?: number[] | null; dates?: string[] | null }
export interface Cible { genre: "enseignant" | "groupe" | "salle"; ids?: string[] | null }

/** Sous-ensemble des contraintes du service que l'interface sait produire ; les autres types passent tels quels. */
export type Contrainte =
  | { type: "non_chevauchement"; id: string; libelle?: string; severite?: "dure" | "souple"; poids?: number; palier?: number; actif?: boolean; ressources?: ("enseignant" | "groupe" | "salle")[] }
  | { type: "indisponibilite"; id: string; libelle?: string; severite: "dure" | "souple"; poids?: number; palier?: number; actif?: boolean; cible: Cible; plages: Plage[] }
  | { type: "plafond_journalier"; id: string; libelle?: string; severite: "dure" | "souple"; poids?: number; actif?: boolean; cible: Cible; max_creneaux: number }
  | { type: string; id: string; [cle: string]: unknown };

export interface Options {
  mode: "pondere" | "lexicographique";
  temps_max_s: number;
  graine: number;
  workers: number;
  decomposition?: "auto" | "aucune" | "par_promotion";
  seuil_decomposition?: number;
  salles?: "dans_le_modele" | "seconde_passe" | "auto";
  penaliser_surdimensionnement?: boolean;
}

export interface Instance {
  nom: string;
  grille: Grille;
  calendrier: Calendrier;
  enseignants: Enseignant[];
  groupes: Groupe[];
  salles: Salle[];
  seances: Seance[];
  contraintes: Contrainte[];
  options: Options;
}

// ---------------------------------------------------------------- Sortie
export interface Placement { seance: string; semaine: number; jour: number; creneau: number; salle?: string | null }
export interface Solution { placements: Placement[] }
export type StatutCalcul = "optimal" | "realisable" | "infaisable" | "inconnu" | "erreur";
export interface CritereSouple { contrainte: string; libelle: string; palier: number; poids: number; valeur: number; penalite: number }
export interface ElementConflit { regle: string; libelle: string }
export interface ExplicationInfaisabilite { methode: "domaines" | "assumptions" | "aucune"; minimal: boolean; conflit: ElementConflit[]; message: string }
export interface ResultatCalcul {
  statut: StatutCalcul;
  solution: Solution | null;
  criteres: CritereSouple[];
  stats: { statut: StatutCalcul; temps_s: number; objectif?: number | null; borne?: number | null; graine: number; workers: number; decomposition: string; salles: string };
  explication: ExplicationInfaisabilite | null;
  message: string | null;
}
export interface JobCree { id: string; statut: "en_attente" }
export interface JobEtat {
  id: string;
  statut: "en_attente" | "en_cours" | "termine" | "echec";
  cree_le: string;
  demarre_le?: string | null;
  termine_le?: string | null;
  resultat?: ResultatCalcul | null;
  erreur?: string | null;
}
export interface RegleVerifiee { regle: string; libelle: string; nature: "dure" | "souple"; verifiee: number; violations: number }
export interface Violation { regle: string; message: string; seances: string[] }
export interface RapportVerification {
  conforme: boolean;
  regles: RegleVerifiee[];
  violations: Violation[];
  criteres: CritereSouple[];
  indicateurs: Record<string, number>;
  seances_non_placees: string[];
}
export interface Changement { seance: string; nature: "deplacee" | "ajoutee" | "retiree" | "salle_changee" | "inchangee"; avant?: Placement | null; apres?: Placement | null }
export interface ModificationsReplanification {
  retirer_seances?: string[];
  ajouter_seances?: Seance[];
  ajouter_contraintes?: Contrainte[];
  desactiver_contraintes?: string[];
  imposer?: Placement[];
  figer_avant?: string | null;
}
export interface ResultatReplanification {
  statut: StatutCalcul;
  solution: Solution | null;
  nb_deplacees: number;
  nb_ajoutees: number;
  nb_retirees: number;
  changements: Changement[];
  criteres: CritereSouple[];
  explication: ExplicationInfaisabilite | null;
  temps_s: number;
}
export interface ResultatImpact {
  positions_retirees: number;
  positions_totales: number;
  part_retiree: number;
  creneaux_retires: number;
  seances_touchees: { seance: string; positions_avant: number; positions_apres: number; dans_solution_actuelle_violee: boolean }[];
  seances_sans_option: string[];
  seances_violees_dans_solution: string[];
  faisabilite: "realisable" | "infaisable" | "inconnue";
  explication: ExplicationInfaisabilite | null;
  temps_s: number;
}

// ---------------------------------------------------------------- Appels
export const SOLVER_UNAVAILABLE_MESSAGE =
  "Le service de calcul est indisponible. Les brouillons existants restent consultables ; réessayez dans quelques minutes ou prévenez l’administrateur.";

export type SolverResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "indisponible" | "refuse" | "erreur"; message: string };

async function call<T>(path: string, init: { method: "GET" | "POST"; body?: unknown; timeoutMs?: number }): Promise<SolverResult<T>> {
  const base = process.env.SOLVER_URL;
  if (!base) {
    return { ok: false, reason: "indisponible", message: "Le service de calcul n’est pas configuré (variable SOLVER_URL absente). Les brouillons existants restent consultables." };
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (process.env.SOLVER_API_KEY) headers["X-Solveur-Cle"] = process.env.SOLVER_API_KEY;
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
      cache: "no-store",
    });
    if (!res.ok) {
      let detail = "";
      try {
        const j = (await res.json()) as { detail?: unknown };
        detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? "");
      } catch {
        /* corps non JSON */
      }
      if (res.status === 401) return { ok: false, reason: "refuse", message: "Le service de calcul a refusé la clé d’accès (SOLVER_API_KEY)." };
      if (res.status >= 500) return { ok: false, reason: "indisponible", message: SOLVER_UNAVAILABLE_MESSAGE };
      return { ok: false, reason: "erreur", message: `Le service de calcul a refusé la demande${detail ? ` : ${detail}` : ""}.` };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, reason: "indisponible", message: SOLVER_UNAVAILABLE_MESSAGE };
  }
}

export const solver = {
  health: () => call<{ statut: "ok"; version: string; jobs_en_cours: number }>("/health", { method: "GET", timeoutMs: 4_000 }),
  /** POST /jobs : lance un calcul asynchrone. */
  createJob: (instance: Instance, indice?: Solution) => call<JobCree>("/jobs", { method: "POST", body: { instance, indice: indice ?? null } }),
  /** GET /jobs/{id} : état et résultat. */
  getJob: (id: string) => call<JobEtat>(`/jobs/${encodeURIComponent(id)}`, { method: "GET" }),
  /** POST /verify : second programme qui relit la solution et recompte chaque règle. */
  verify: (instance: Instance, solution: Solution) => call<RapportVerification>("/verify", { method: "POST", body: { instance, solution }, timeoutMs: 60_000 }),
  /** POST /explain : ensemble minimal de contraintes en conflit. */
  explain: (instance: Instance, tempsMaxS = 30) => call<ExplicationInfaisabilite>("/explain", { method: "POST", body: { instance, temps_max_s: tempsMaxS }, timeoutMs: (tempsMaxS + 30) * 1000 }),
  /** POST /replan : replanification à perturbation minimale. */
  replan: (instance: Instance, solution: Solution, modifications: ModificationsReplanification, tempsMaxS?: number) =>
    call<ResultatReplanification>("/replan", { method: "POST", body: { instance, solution, modifications, temps_max_s: tempsMaxS ?? null }, timeoutMs: ((tempsMaxS ?? 60) + 30) * 1000 }),
  /** POST /impact : impact estimé d'une contrainte candidate. */
  impact: (instance: Instance, contrainte: Contrainte, solution?: Solution) =>
    call<ResultatImpact>("/impact", { method: "POST", body: { instance, contrainte, solution: solution ?? null }, timeoutMs: 60_000 }),
};
