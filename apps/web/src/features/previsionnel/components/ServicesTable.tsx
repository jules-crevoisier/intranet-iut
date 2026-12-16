"use client";

import NextLink from "next/link";
import { useMemo, useState } from "react";
import { DataTable, Select, type DataColumn } from "@/ui";
import { fmtNumber } from "../lib/labels";
import type { BalanceState } from "../lib/hetd";
import type { TeacherService } from "../server/courses";
import { BalanceBadge } from "./ServiceView";

export interface ServiceRow {
  id: string;
  name: string;
  code: string;
  statusLabel: string;
  due: number | null;
  total: number;
  balance: number | null;
  label: string;
  state: BalanceState | null;
  provisional: number;
}

export function toRows(services: TeacherService[]): ServiceRow[] {
  return services.map((s) => ({ id: s.teacherId, name: s.name, code: s.code, statusLabel: s.statusLabel, due: s.due, total: s.summary.totalHetd, balance: s.summary.balance, label: s.summary.label, state: s.summary.state, provisional: s.provisionalLines }));
}

const ALL = "all";

export function ServicesTable({ rows }: { rows: ServiceRow[] }) {
  const [state, setState] = useState(ALL);
  const filtered = useMemo(() => rows.filter((r) => state === ALL || (state === "none" ? !r.state : r.state === state)), [rows, state]);
  const columns: DataColumn<ServiceRow>[] = [
    { id: "name", header: "Enseignant", isRowHeader: true, sortValue: (r) => r.name, cell: (r) => <NextLink href={`/previsionnel/services/${r.id}`} className="font-medium text-accent underline underline-offset-[3px]">{r.name} ({r.code})</NextLink> },
    { id: "status", header: "Statut", sortValue: (r) => r.statusLabel, cell: (r) => r.statusLabel },
    { id: "due", header: "Service dû (HETD)", align: "end", sortValue: (r) => r.due ?? -1, cell: (r) => (r.due == null ? "—" : fmtNumber(r.due)) },
    { id: "total", header: "Réparties (HETD)", align: "end", sortValue: (r) => r.total, cell: (r) => fmtNumber(r.total) },
    { id: "balance", header: "Solde", sortValue: (r) => r.balance ?? 0, cell: (r) => <span className="flex flex-col gap-1"><BalanceBadge state={r.state} /><span className="text-sm text-fg-muted">{r.label}{r.provisional ? ` (provisoire : ${r.provisional} fiche${r.provisional > 1 ? "s" : ""} non validée${r.provisional > 1 ? "s" : ""})` : ""}</span></span> },
  ];
  return (
    <div className="flex flex-col gap-3">
      <Select
        label="Filtrer par solde"
        className="md:w-64"
        selectedKey={state}
        onSelectionChange={(k) => setState(String(k))}
        options={[
          { id: ALL, label: "Tous les enseignants" },
          { id: "sur-service", label: "Au-dessus du service" },
          { id: "sous-service", label: "En dessous du service" },
          { id: "equilibre", label: "Service atteint" },
          { id: "dans-la-tolerance", label: "Dans la tolérance" },
          { id: "none", label: "Sans service dû" },
        ]}
      />
      <p role="status" aria-live="polite" className="text-fg-muted">{filtered.length} enseignant{filtered.length > 1 ? "s" : ""} affiché{filtered.length > 1 ? "s" : ""}.</p>
      <DataTable label="Services des enseignants du département" columns={columns} rows={filtered} defaultSort={{ column: "name", direction: "ascending" }} emptyState={<p className="p-6 text-center text-fg-subtle">Aucun enseignant ne correspond à ce filtre.</p>} />
    </div>
  );
}
