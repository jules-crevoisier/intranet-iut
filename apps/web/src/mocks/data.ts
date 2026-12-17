/** Données fictives de la page de démonstration des composants (/design). Aucune personne réelle. */

export interface DemoRow {
  id: string;
  resource: string;
  teacher: string;
  group: string;
  hours: number;
  state: string;
}

export const designRows: DemoRow[] = [
  { id: "d1", resource: "Bases de données", teacher: "Équipe 1", group: "B2", hours: 24, state: "Validé" },
  { id: "d2", resource: "Développement web", teacher: "Équipe 2", group: "B1", hours: 30, state: "À valider" },
  { id: "d3", resource: "Algorithmique", teacher: "Équipe 1", group: "Promotion", hours: 18, state: "Validé" },
  { id: "d4", resource: "Réseaux", teacher: "Équipe 3", group: "A2", hours: 36, state: "En retard" },
];
