"use client";

import { DataTable, StatusBadge, type DataColumn } from "@/ui";
import { formatDayLong, formatInstant } from "./dates";
import type { ChangeLogRow } from "./queries";

export function ChangeLogTable({ rows, showAuthor }: { rows: ChangeLogRow[]; showAuthor: boolean }) {
  const columns: DataColumn<ChangeLogRow>[] = [
    { id: "date", header: "Date du changement", sortValue: (r) => r.createdAt, cell: (r) => formatInstant(new Date(r.createdAt)) },
    {
      id: "seance",
      header: "Séance",
      isRowHeader: true,
      cell: (r) => (
        <span>
          {r.sessionLabel}
          <br />
          <span className="text-fg-muted">{formatDayLong(r.sessionDay)}</span>
        </span>
      ),
    },
    { id: "type", header: "Changement", cell: (r) => r.kindLabel },
    { id: "avant", header: "Avant", cell: (r) => r.before },
    { id: "apres", header: "Après", cell: (r) => r.after },
    { id: "motif", header: "Motif", cell: (r) => r.reason ?? "Non précisé" },
    ...(showAuthor ? [{ id: "auteur", header: "Auteur", cell: (r: ChangeLogRow) => r.author ?? "Inconnu" }] : []),
    { id: "notif", header: "Notification", cell: (r) => <StatusBadge tone={r.notified ? "success" : "neutral"}>{r.notified ? "Personnes notifiées" : "Non notifié"}</StatusBadge> },
  ];
  return <DataTable label="Changements apportés aux séances publiées" columns={columns} rows={rows} defaultSort={{ column: "date", direction: "descending" }} />;
}
