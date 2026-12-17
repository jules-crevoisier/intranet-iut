/** Salles d'examen : placement des étudiants, surveillants requis, durées. Fonctions pures. */
import { amenagementsValides, dureeMajoree, majorationTemps, type Amenagement } from "./examens";

export interface EtudiantAPlacer {
  id: string;
  nom: string;
  amenagements: Amenagement[];
}

export interface SalleDePlan {
  planId: string;
  capacite: number;
  /** Une table sur deux : la salle accueille alors la moitié (arrondie au-dessus) de sa capacité. */
  alterne: boolean;
  /** Places à accessibilité réduite : les étudiants à place adaptée y sont placés en premier. */
  accessible: boolean;
}

export interface TablePlacee {
  planId: string;
  etudiantId: string;
  numero: number;
  adapte: boolean;
}

/** Un étudiant a besoin d'une place adaptée si un aménagement en vigueur le demande (hors simple décision administrative). */
export function placeAdaptee(a: Amenagement[], date: Date): boolean {
  return amenagementsValides(a, date).some((x) => x.kind === "TIERS_TEMPS" || x.kind === "PRENEUR_NOTES" || x.kind === "SALLE_ISOLEE");
}

/** Nombre d'étudiants que peut accueillir la salle, selon le placement alterné ou non. */
export function placesUtiles(s: Pick<SalleDePlan, "capacite" | "alterne">): number {
  return s.alterne ? Math.ceil(s.capacite / 2) : s.capacite;
}

/**
 * Répartit les étudiants dans les salles, dans l'ordre donné : ceux qui ont une place adaptée d'abord (dans les salles
 * accessibles en priorité), puis les autres par ordre alphabétique. Les numéros de table repartent de 1 dans chaque salle ;
 * en placement alterné ils avancent de deux en deux (1, 3, 5…).
 */
export function repartirSurSalles(etudiants: EtudiantAPlacer[], salles: SalleDePlan[], date: Date): { tables: TablePlacee[]; sansPlace: string[] } {
  const adaptes = etudiants.filter((e) => placeAdaptee(e.amenagements, date)).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const autres = etudiants.filter((e) => !placeAdaptee(e.amenagements, date)).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const file = [...adaptes, ...autres];
  const ordre = [...salles].sort((a, b) => Number(b.accessible) - Number(a.accessible));
  const tables: TablePlacee[] = [];
  let i = 0;
  for (const s of ordre) {
    const pas = s.alterne ? 2 : 1;
    for (let n = 0; n < placesUtiles(s) && i < file.length; n++, i++) {
      const e = file[i]!;
      tables.push({ planId: s.planId, etudiantId: e.id, numero: 1 + n * pas, adapte: placeAdaptee(e.amenagements, date) });
    }
  }
  return { tables, sansPlace: file.slice(i).map((e) => e.nom) };
}

/** Surveillants nécessaires : au moins deux par salle, un de plus par tranche de trente étudiants. */
export function surveillantsRequis(nbEtudiants: number): number {
  return Math.max(2, Math.ceil(nbEtudiants / 30));
}

/** Durée de l'épreuve pour un étudiant : majorée s'il bénéficie d'un tiers-temps en vigueur. */
export function dureePourEtudiant(minutes: number, a: Amenagement[], date: Date): number {
  const ratio = majorationTemps(a, date);
  return ratio === null ? minutes : dureeMajoree(minutes, ratio);
}

/** Deux plages horaires se chevauchent (bornes de fin exclues). */
export function seChevauchent(a: { debut: Date; fin: Date }, b: { debut: Date; fin: Date }): boolean {
  return a.debut < b.fin && b.debut < a.fin;
}

export const TYPES_INCIDENT = [
  { id: "RETARD", label: "Retard" },
  { id: "FRAUDE", label: "Suspicion de fraude" },
  { id: "MALAISE", label: "Malaise ou problème de santé" },
  { id: "MATERIEL", label: "Problème matériel ou de sujet" },
  { id: "SORTIE", label: "Sortie anticipée" },
  { id: "AUTRE", label: "Autre" },
] as const;

export const libelleIncident = (id: string) => TYPES_INCIDENT.find((t) => t.id === id)?.label ?? id;
export const estTypeIncident = (id: string) => TYPES_INCIDENT.some((t) => t.id === id);
