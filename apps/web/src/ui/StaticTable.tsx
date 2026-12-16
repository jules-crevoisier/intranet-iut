import type { ReactNode } from "react";
import { cn } from "./cn";
import type { DataColumn } from "./Table";

export interface StaticTableProps<T extends { id: string }> {
  /** Nom accessible du tableau. */
  label: string;
  columns: DataColumn<T>[];
  rows: T[];
  /** Tri initial (fait au rendu, sans interaction). */
  defaultSort?: { column: string; direction: "ascending" | "descending" };
  emptyState?: ReactNode;
}

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

/**
 * Tableau de données sans état, utilisable depuis un composant serveur : les fonctions de rendu des
 * cellules ne peuvent pas traverser la frontière serveur/client que franchit DataTable. Mêmes jetons
 * et mêmes règles de défilement ; pas de tri interactif ni de sélection.
 */
export function StaticTable<T extends { id: string }>({ label, columns, rows, defaultSort, emptyState }: StaticTableProps<T>) {
  let lines = rows;
  const col = columns.find((c) => c.id === defaultSort?.column);
  if (col?.sortValue && defaultSort) {
    const get = col.sortValue;
    const dir = defaultSort.direction === "descending" ? -1 : 1;
    lines = [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      return typeof x === "number" && typeof y === "number" ? (x - y) * dir : collator.compare(String(x), String(y)) * dir;
    });
  }
  if (lines.length === 0) {
    return <div className="rounded-lg border border-border bg-surface">{emptyState ?? <p className="p-6 text-center text-fg-subtle">Aucune donnée à afficher.</p>}</div>;
  }
  return (
    <div
      role="region"
      aria-label={label}
      {...defilementFocalisable}
      className="relative overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <table className="w-full min-w-[34rem] border-collapse text-left text-[0.875rem]">
        <caption className="sr-only">{label}</caption>
        <thead className="border-b border-border bg-surface">
          <tr>
            {columns.map((c) => (
              <th key={c.id} scope="col" className={cn("h-12 px-4 text-[0.875rem] font-semibold text-fg", c.align === "end" ? "text-right" : "text-left", c.width)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((row) => (
            <tr key={row.id} className="border-t border-border align-top hover:bg-surface-muted">
              {columns.map((c) =>
                c.isRowHeader ? (
                  <th key={c.id} scope="row" className={cn("px-4 py-3 font-normal", c.align === "end" ? "text-right tabular-nums" : "text-left")}>
                    {c.cell(row)}
                  </th>
                ) : (
                  <td key={c.id} className={cn("px-4 py-3", c.align === "end" ? "text-right tabular-nums" : "text-left")}>
                    {c.cell(row)}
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
