"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  Cell,
  Column,
  Row,
  Table as AriaTable,
  TableBody,
  TableHeader,
  type Selection,
  type SortDescriptor,
} from "react-aria-components";
import { Checkbox } from "./Checkbox";
import { cn } from "./cn";

export interface DataColumn<T> {
  id: string;
  header: string;
  /** Rendu de la cellule. */
  cell: (row: T) => ReactNode;
  /** Active le tri ; renvoie la valeur comparée. */
  sortValue?: (row: T) => string | number;
  /** Colonne qui nomme la ligne (une seule, pour les lecteurs d'écran). */
  isRowHeader?: boolean;
  align?: "start" | "end";
  /** Largeur Tailwind, ex. "w-40". */
  width?: string;
}

export interface DataTableProps<T extends { id: string }> {
  /** Nom accessible du tableau. */
  label: string;
  columns: DataColumn<T>[];
  rows: T[];
  selectionMode?: "none" | "multiple";
  selectedKeys?: Selection;
  onSelectionChange?: (keys: Selection) => void;
  defaultSort?: { column: string; direction: "ascending" | "descending" };
  emptyState?: ReactNode;
}

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

/** Tableau triable, à sélection multiple optionnelle, navigable au clavier. */
export function DataTable<T extends { id: string }>({
  label,
  columns,
  rows,
  selectionMode = "none",
  selectedKeys,
  onSelectionChange,
  defaultSort,
  emptyState,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortDescriptor | undefined>(defaultSort);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.id === sort?.column);
    if (!col?.sortValue || !sort) return rows;
    const get = col.sortValue;
    const dir = sort.direction === "descending" ? -1 : 1;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return collator.compare(String(x), String(y)) * dir;
    });
  }, [rows, columns, sort]);

  const selectable = selectionMode === "multiple";

  return (
    <div
      role="region"
      aria-label={`${label}, défilement horizontal possible`}
      {...defilementFocalisable}
      className="relative overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <AriaTable
        aria-label={label}
        selectionMode={selectionMode}
        selectedKeys={selectedKeys}
        onSelectionChange={onSelectionChange}
        sortDescriptor={sort}
        onSortChange={setSort}
        className="w-full min-w-[34rem] border-collapse text-left text-[0.875rem]"
      >
        <TableHeader className="border-b border-border bg-surface">
          {selectable ? (
            <Column width={48} className="h-11 pl-4 pr-0 align-middle">
              <Checkbox slot="selection" aria-label="Tout sélectionner" />
            </Column>
          ) : null}
          {columns.map((c) => (
            <Column
              key={c.id}
              id={c.id}
              isRowHeader={c.isRowHeader}
              allowsSorting={Boolean(c.sortValue)}
              className={cn(
                "h-12 px-4 text-[0.875rem] font-semibold text-fg outline-none",
                c.align === "end" ? "text-right" : "text-left",
                c.width,
              )}
            >
              {({ allowsSorting, sortDirection }) => (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5",
                    allowsSorting && "cursor-pointer hover:text-fg",
                  )}
                >
                  {c.header}
                  {allowsSorting ? (
                    sortDirection === "ascending" ? (
                      <ArrowUp aria-hidden className="size-3.5 text-fg" />
                    ) : sortDirection === "descending" ? (
                      <ArrowDown aria-hidden className="size-3.5 text-fg" />
                    ) : (
                      <ChevronsUpDown aria-hidden className="size-3.5 opacity-70" />
                    )
                  ) : null}
                </span>
              )}
            </Column>
          ))}
        </TableHeader>
        <TableBody items={sorted} renderEmptyState={() => emptyState ?? <p className="p-6 text-center text-fg-subtle">Aucune donnée à afficher.</p>}>
          {(row) => (
            <Row
              id={row.id}
              className="border-t border-border outline-none -outline-offset-2 data-[hovered]:bg-surface-muted data-[pressed]:bg-surface-hover data-[selected]:bg-accent-soft"
            >
              {selectable ? (
                <Cell className="w-12 pl-4 pr-0 align-middle">
                  <Checkbox slot="selection" aria-label={`Sélectionner la ligne ${row.id}`} />
                </Cell>
              ) : null}
              {columns.map((c) => (
                <Cell
                  key={c.id}
                  className={cn("px-4 py-3 align-middle outline-none -outline-offset-2", c.align === "end" ? "text-right tabular-nums" : "text-left")}
                >
                  {c.cell(row)}
                </Cell>
              ))}
            </Row>
          )}
        </TableBody>
      </AriaTable>
    </div>
  );
}

/** La zone qui défile doit rester atteignable au clavier. */
const defilementFocalisable = { tabIndex: 0 } as const;
