import type { ReactNode } from "react";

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

/** Tableau sémantique rendu côté serveur (en-têtes, légende), aux mêmes jetons que DataTable. */
export function Tableau<T extends { id: string }>({ legende, colonnes, lignes, vide }: TableauProps<T>) {
  if (lignes.length === 0) {
    return <div className="rounded-lg border border-border bg-surface">{vide ?? <p className="p-6 text-center text-fg-subtle">Aucune donnée à afficher.</p>}</div>;
  }
  return (
    <div role="region" aria-label={legende} {...defilementFocalisable} className="relative overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <table className="w-full min-w-max border-collapse text-left text-base">
        <caption className="sr-only">{legende}</caption>
        <thead className="bg-surface-muted">
          <tr>
            {colonnes.map((c) => (
              <th key={c.id} scope="col" className={`h-11 px-4 text-sm font-medium text-fg-muted ${c.alignDroite ? "text-right" : "text-left"}`}>
                {c.titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.id} className="border-t border-border">
              {colonnes.map((c) =>
                c.entete ? (
                  <th key={c.id} scope="row" className="px-4 py-3 text-left align-middle font-medium">
                    {c.cellule(l)}
                  </th>
                ) : (
                  <td key={c.id} className={`px-4 py-3 align-middle ${c.alignDroite ? "text-right tabular-nums" : ""}`}>
                    {c.cellule(l)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** La zone qui défile doit rester atteignable au clavier. */
const defilementFocalisable = { tabIndex: 0 } as const;
