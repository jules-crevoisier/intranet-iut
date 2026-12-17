/** État des modules par nœud de l'arbre : un module activé vaut pour les descendants sauf entrée explicite `enabled = false`. */
export type CleModule =
  | "REFERENTIEL"
  | "PREVISIONNEL"
  | "CONTRAINTES"
  | "EMPLOI_DU_TEMPS"
  | "SALLES"
  | "MATERIEL"
  | "COURS"
  | "SCOLARITE"
  | "NOTIFICATIONS";

export const modulesOrdonnes: readonly CleModule[] = [
  "REFERENTIEL",
  "PREVISIONNEL",
  "CONTRAINTES",
  "EMPLOI_DU_TEMPS",
  "SALLES",
  "MATERIEL",
  "COURS",
  "SCOLARITE",
  "NOTIFICATIONS",
];

export const libellesModule: Record<CleModule, string> = {
  REFERENTIEL: "Référentiel",
  PREVISIONNEL: "Prévisionnel",
  CONTRAINTES: "Contraintes des enseignants",
  EMPLOI_DU_TEMPS: "Emploi du temps",
  SALLES: "Salles",
  MATERIEL: "Matériel",
  COURS: "Cours",
  SCOLARITE: "Scolarité",
  NOTIFICATIONS: "Notifications",
};

/** Dépendances (spécification 09) : le module emploi du temps nécessite le référentiel et le prévisionnel. */
export const dependancesModule: Record<CleModule, readonly CleModule[]> = {
  REFERENTIEL: [],
  PREVISIONNEL: ["REFERENTIEL"],
  CONTRAINTES: ["REFERENTIEL"],
  EMPLOI_DU_TEMPS: ["REFERENTIEL", "PREVISIONNEL"],
  SALLES: ["REFERENTIEL"],
  MATERIEL: ["REFERENTIEL"],
  COURS: ["REFERENTIEL"],
  SCOLARITE: ["REFERENTIEL"],
  NOTIFICATIONS: [],
};

export interface EntreeModule {
  scopeId: string;
  module: CleModule;
  enabled: boolean;
}

export interface EtatModule {
  actif: boolean;
  /** Nœud qui porte la décision (null : aucune entrée, module non activé). */
  definiPar: string | null;
  herite: boolean;
}

/** `chaine` : du nœud vers la racine (le nœud d'abord). */
export function etatModule(chaine: readonly string[], module: CleModule, entrees: readonly EntreeModule[]): EtatModule {
  for (const scopeId of chaine) {
    const e = entrees.find((x) => x.scopeId === scopeId && x.module === module);
    if (e) return { actif: e.enabled, definiPar: scopeId, herite: scopeId !== chaine[0] };
  }
  return { actif: false, definiPar: null, herite: false };
}

/** Dépendances non satisfaites pour activer `module` sur ce nœud. */
export function dependancesManquantes(chaine: readonly string[], module: CleModule, entrees: readonly EntreeModule[]): CleModule[] {
  return dependancesModule[module].filter((d) => !etatModule(chaine, d, entrees).actif);
}

/** Modules actifs sur ce nœud qui dépendent de `module` : ils deviendraient inutilisables à sa désactivation. */
export function dependantsActifs(chaine: readonly string[], module: CleModule, entrees: readonly EntreeModule[]): CleModule[] {
  return modulesOrdonnes.filter((m) => dependancesModule[m].includes(module) && etatModule(chaine, m, entrees).actif);
}

/** Chaîne nœud → racine à partir d'une table parent. */
export function chaineVersRacine(id: string, parents: ReadonlyMap<string, string | null>): string[] {
  const res: string[] = [];
  let courant: string | null | undefined = id;
  while (courant && !res.includes(courant)) {
    res.push(courant);
    courant = parents.get(courant);
  }
  return res;
}
