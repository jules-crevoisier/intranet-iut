import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  DoorOpen,
  GraduationCap,
  Package,
  Settings,
  type LucideIcon,
} from "lucide-react";

export const roles = ["etudiant", "enseignant", "responsable-edt", "gestionnaire", "administrateur"] as const;
export type Role = (typeof roles)[number];

export const roleLabels: Record<Role, string> = {
  etudiant: "Étudiant",
  enseignant: "Enseignant",
  "responsable-edt": "Responsable de l’emploi du temps",
  gestionnaire: "Gestionnaire",
  administrateur: "Administrateur",
};

export type ModuleId =
  | "materiel"
  | "cours"
  | "previsionnel"
  | "emploi-du-temps"
  | "salles"
  | "scolarite"
  | "administration";

export interface ModuleDefinition {
  id: ModuleId;
  label: string;
  /** Route de la page d'accueil du module. */
  route: string;
  icon: LucideIcon;
  /** Phrase d'introduction affichée dans l'en-tête de la page du module. */
  description: string;
  /** Rôles qui voient le module dans la navigation et peuvent l'ouvrir. */
  roles: readonly Role[];
  /** Un module désactivé disparaît de la navigation et répond 404. */
  enabled: boolean;
  /** Texte de l'état vide tant que le module n'est pas rempli. */
  empty: { title: string; description: string };
}

/**
 * Registre des modules. Pour en ajouter un : une entrée ici, un dossier
 * `src/app/(app)/<route>/page.tsx`, c'est tout (voir README).
 */
export const modules: readonly ModuleDefinition[] = [
  {
    id: "emploi-du-temps",
    label: "Emploi du temps",
    route: "/emploi-du-temps",
    icon: CalendarDays,
    description: "Consultez vos séances, les changements de salle et les contraintes de la semaine.",
    roles: ["etudiant", "enseignant", "responsable-edt", "administrateur"],
    enabled: true,
    empty: { title: "Aucune séance planifiée", description: "L’emploi du temps de la période n’a pas encore été publié. Vous serez averti dès sa mise en ligne." },
  },
  {
    id: "cours",
    label: "Cours",
    route: "/cours",
    icon: BookOpen,
    description: "Supports, ressources et informations de chaque enseignement.",
    roles: ["etudiant", "enseignant", "responsable-edt", "administrateur"],
    enabled: true,
    empty: { title: "Aucun cours à afficher", description: "Les enseignements de votre semestre apparaîtront ici dès leur ouverture." },
  },
  {
    id: "materiel",
    label: "Matériel",
    route: "/materiel",
    icon: Package,
    description: "Réservez du matériel, suivez les prêts en cours et les retours attendus.",
    roles: ["etudiant", "enseignant", "gestionnaire", "administrateur"],
    enabled: true,
    empty: { title: "Aucune réservation en cours", description: "Les réservations et les prêts de matériel apparaîtront ici." },
  },
  {
    id: "salles",
    label: "Salles",
    route: "/salles",
    icon: DoorOpen,
    description: "Occupation, capacités et équipements des salles du département.",
    roles: ["enseignant", "responsable-edt", "gestionnaire", "administrateur"],
    enabled: true,
    empty: { title: "Aucune salle déclarée", description: "Les salles du département et leur occupation apparaîtront ici." },
  },
  {
    id: "previsionnel",
    label: "Prévisionnel",
    route: "/previsionnel",
    icon: ChartNoAxesColumn,
    description: "Répartition des heures d’enseignement par enseignant, groupe et ressource.",
    roles: ["enseignant", "responsable-edt", "administrateur"],
    enabled: true,
    empty: { title: "Aucun prévisionnel ouvert", description: "La campagne de saisie de l’année en cours n’a pas encore commencé." },
  },
  {
    id: "scolarite",
    label: "Scolarité",
    route: "/scolarite",
    icon: GraduationCap,
    description: "Absences, justificatifs, notes et démarches administratives.",
    roles: ["etudiant", "gestionnaire", "administrateur"],
    enabled: true,
    empty: { title: "Aucune démarche en cours", description: "Vos absences, justificatifs et résultats apparaîtront ici." },
  },
  {
    id: "administration",
    label: "Administration",
    route: "/administration",
    icon: Settings,
    description: "Modules activés, comptes, rôles et paramètres de l’établissement.",
    roles: ["administrateur"],
    enabled: true,
    empty: { title: "Rien à configurer pour l’instant", description: "Les paramètres de l’établissement apparaîtront ici." },
  },
];

export function getModule(id: ModuleId): ModuleDefinition {
  const found = modules.find((m) => m.id === id);
  if (!found) throw new Error(`Module inconnu : ${id}`);
  return found;
}

/** Modules visibles dans la navigation pour un rôle (actifs uniquement). */
export function getNavigationModules(role: Role): ModuleDefinition[] {
  return modules.filter((m) => m.enabled && m.roles.includes(role));
}
