import type { CleModule } from "@/features/administration/modules-etat";
import {
  CalendarClock,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  DoorOpen,
  GraduationCap,
  Newspaper,
  Package,
  Palette,
  Settings,
  type LucideIcon,
} from "lucide-react";

export const roles = [
  "etudiant",
  "enseignant",
  "responsable-edt",
  "responsable-formation",
  "chef-departement",
  "gestionnaire",
  "secretariat",
  "direction",
  "administrateur",
] as const;
export type Role = (typeof roles)[number];

export const roleLabels: Record<Role, string> = {
  etudiant: "Étudiant",
  enseignant: "Enseignant",
  "responsable-edt": "Responsable de l’emploi du temps",
  "responsable-formation": "Responsable de formation",
  "chef-departement": "Chef de département",
  gestionnaire: "Gestionnaire",
  secretariat: "Secrétariat",
  direction: "Direction de l’IUT",
  administrateur: "Administrateur",
};

export type ModuleId =
  | "actualites"
  | "agenda"
  | "materiel"
  | "cours"
  | "previsionnel"
  | "emploi-du-temps"
  | "salles"
  | "scolarite"
  | "administration"
  | "design";

export interface ModuleDefinition {
  id: ModuleId;
  label: string;
  /** Absent de la navigation principale (page atteinte depuis un autre module). */
  inNav?: boolean;
  /** Route de la page d'accueil du module. */
  route: string;
  icon: LucideIcon;
  /** Phrase d'introduction affichée dans l'en-tête de la page du module. */
  description: string;
  /** Rôles qui voient le module dans la navigation et peuvent l'ouvrir. */
  roles: readonly Role[];
  /**
   * Modules de base de données qui portent ce module (OrganizationModule). Le module est actif dès qu'un
   * d'eux l'est pour le nœud courant. Vide : toujours actif (administration, design system).
   */
  dbKeys: readonly CleModule[];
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
    id: "actualites",
    label: "Actualités",
    route: "/actualites",
    icon: Newspaper,
    description: "Les annonces de l’établissement : calendrier, consignes, évènements et informations des services.",
    roles: ["etudiant", "enseignant", "responsable-edt", "responsable-formation", "chef-departement", "gestionnaire", "secretariat", "direction", "administrateur"],
    dbKeys: [],
    enabled: true,
    empty: { title: "Aucune annonce", description: "Les annonces de l’établissement apparaîtront ici." },
  },
  {
    id: "emploi-du-temps",
    label: "Emploi du temps",
    route: "/emploi-du-temps",
    icon: CalendarDays,
    description: "Consultez vos séances, les changements de salle et les contraintes de la semaine.",
    roles: ["etudiant", "enseignant", "responsable-edt", "responsable-formation", "chef-departement", "secretariat", "direction", "administrateur"],
    dbKeys: ["EMPLOI_DU_TEMPS"],
    enabled: true,
    empty: { title: "Aucune séance planifiée", description: "L’emploi du temps de la période n’a pas encore été publié. Vous serez averti dès sa mise en ligne." },
  },
  {
    id: "agenda",
    label: "Agenda",
    route: "/emploi-du-temps/agenda",
    icon: CalendarClock,
    description: "Vos dates de rendu, oraux et évaluations, avec les vacances et les périodes d’examens de l’établissement.",
    roles: ["etudiant", "enseignant", "responsable-edt", "responsable-formation", "chef-departement", "secretariat", "direction", "administrateur"],
    dbKeys: [],
    enabled: true,
    inNav: false,
    empty: { title: "Aucun rendu prévu", description: "Les dates de rendu et d’évaluation apparaîtront ici." },
  },
  {
    id: "cours",
    label: "Cours",
    route: "/cours",
    icon: BookOpen,
    description: "Supports, ressources et informations de chaque enseignement.",
    roles: ["etudiant", "enseignant", "responsable-edt", "responsable-formation", "chef-departement", "administrateur"],
    dbKeys: ["COURS"],
    enabled: true,
    empty: { title: "Aucun cours à afficher", description: "Les enseignements de votre semestre apparaîtront ici dès leur ouverture." },
  },
  {
    id: "scolarite",
    label: "Scolarité",
    route: "/scolarite",
    icon: GraduationCap,
    description: "Absences, justificatifs, notes et démarches administratives.",
    roles: ["etudiant", "enseignant", "responsable-edt", "responsable-formation", "chef-departement", "gestionnaire", "secretariat", "direction", "administrateur"],
    dbKeys: ["SCOLARITE"],
    enabled: true,
    empty: { title: "Aucune démarche en cours", description: "Vos absences, justificatifs et résultats apparaîtront ici." },
  },
  {
    id: "materiel",
    label: "Matériel",
    route: "/materiel",
    icon: Package,
    description: "Réservez du matériel, suivez les prêts en cours et les retours attendus.",
    roles: ["etudiant", "enseignant", "responsable-formation", "chef-departement", "gestionnaire", "administrateur"],
    dbKeys: ["MATERIEL"],
    enabled: true,
    empty: { title: "Aucune réservation en cours", description: "Les réservations et les prêts de matériel apparaîtront ici." },
  },
  {
    id: "salles",
    label: "Salles",
    route: "/salles",
    icon: DoorOpen,
    description: "Occupation, capacités et équipements des salles du département.",
    roles: ["enseignant", "responsable-edt", "responsable-formation", "chef-departement", "gestionnaire", "secretariat", "administrateur"],
    dbKeys: ["SALLES"],
    enabled: true,
    empty: { title: "Aucune salle déclarée", description: "Les salles du département et leur occupation apparaîtront ici." },
  },
  {
    id: "previsionnel",
    label: "Prévisionnel",
    route: "/previsionnel",
    icon: ChartNoAxesColumn,
    description: "Répartition des heures d’enseignement par enseignant, groupe et ressource, et contraintes des enseignants.",
    roles: ["enseignant", "responsable-edt", "responsable-formation", "chef-departement", "direction", "administrateur"],
    dbKeys: ["PREVISIONNEL", "CONTRAINTES"],
    enabled: true,
    empty: { title: "Aucun prévisionnel ouvert", description: "La campagne de saisie de l’année en cours n’a pas encore commencé." },
  },
  {
    id: "administration",
    label: "Administration",
    route: "/administration",
    icon: Settings,
    description: "Modules activés, comptes, rôles, paramètres, annonces et accès rapides de l’établissement.",
    roles: ["administrateur", "responsable-edt", "chef-departement", "direction", "secretariat"],
    dbKeys: [],
    enabled: true,
    empty: { title: "Rien à configurer pour l’instant", description: "Les paramètres de l’établissement apparaîtront ici." },
  },
  {
    id: "design",
    label: "Design system",
    route: "/design",
    icon: Palette,
    description: "Composants et principes visuels de l’application.",
    roles: ["administrateur"],
    dbKeys: [],
    enabled: true,
    empty: { title: "Rien à afficher", description: "Le catalogue des composants apparaîtra ici." },
  },
];

export function getModule(id: ModuleId): ModuleDefinition {
  const found = modules.find((m) => m.id === id);
  if (!found) throw new Error(`Module inconnu : ${id}`);
  return found;
}

/**
 * Modules visibles dans la navigation pour un rôle (actifs uniquement).
 * `enabledIds` : modules activés en base pour le contexte courant (voir src/server/modules.ts) ;
 * absent, seul le registre statique décide.
 */
export function getNavigationModules(role: Role, enabledIds?: readonly ModuleId[] | null): ModuleDefinition[] {
  return modules.filter((m) => m.enabled && m.inNav !== false && m.roles.includes(role) && (!enabledIds || enabledIds.includes(m.id)));
}

/** Module du registre qui porte une route (préfixe le plus long). */
export function findModuleByPath(pathname: string): ModuleDefinition | undefined {
  return modules.find((m) => pathname === m.route || pathname.startsWith(`${m.route}/`));
}
