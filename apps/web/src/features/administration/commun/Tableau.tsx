import type { ReactNode } from "react";
import { StaticTable } from "@/ui/StaticTable";

export interface Colonne<T> {
  id: string;
  titre: string;
  cellule: (ligne: T) => ReactNode;
  /** Première colonne : en-tête de ligne pour les lecteurs d'écran. */
  entete?: boolean;
  alignDroite?: boolean;
}

interface TableauProps<T extends { id: string }> {
  legende: string;
  colonnes: Colonne<T>[];
  lignes: T[];
  vide?: ReactNode;
}

/** Tableau sémantique rendu côté serveur : adaptateur francophone de StaticTable (src/ui). */
export function Tableau<T extends { id: string }>({ legende, colonnes, lignes, vide }: TableauProps<T>) {
  return (
    <StaticTable
      label={legende}
      rows={lignes}
      emptyState={vide}
      columns={colonnes.map((c) => ({ id: c.id, header: c.titre, cell: c.cellule, isRowHeader: c.entete, align: c.alignDroite ? ("end" as const) : ("start" as const) }))}
    />
  );
}
