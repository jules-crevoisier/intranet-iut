"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, LinkButton, StatusBadge, type DataColumn } from "@/ui";
import type { Selection } from "react-aria-components";
import { formatInstant } from "./dates";
import { draftStatusLabels, draftStatusTones, formatIndicator, indicatorLabels } from "./labels";
import type { DraftSummary } from "./queries";
import { compter } from "@/lib/pluriel";

function quality(d: DraftSummary) {
  const r = d.report;
  const hard =
    r.conforme == null ? (
      <StatusBadge tone="neutral">Non vérifié</StatusBadge>
    ) : r.conforme ? (
      <StatusBadge tone="success">0 règle dure violée</StatusBadge>
    ) : (
      <StatusBadge tone="danger">{compter(r.hardViolations || r.violations.length, "règle dure violée", "règles dures violées")}</StatusBadge>
    );
  const keys = ["taux_placement", "placedRatio", "trous_total_groupes", "averageGapMinutes", "score"].filter((k) => d.indicators[k] != null).slice(0, 2);
  return (
    <div className="flex flex-col gap-1">
      {hard}
      {r.softViolations ? <span className="text-sm text-fg-muted">{compter(r.softViolations, "contrainte souple non tenue", "contraintes souples non tenues")}</span> : null}
      {keys.map((k) => (
        <span key={k} className="text-sm text-fg-muted">
          {indicatorLabels[k]?.label} : {formatIndicator(k, d.indicators[k]!)}
        </span>
      ))}
      {r.stale ? <span className="text-sm font-medium text-warning-fg">À revérifier après modification</span> : null}
    </div>
  );
}

export function DraftsTable({ drafts }: { drafts: DraftSummary[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Selection>(new Set());
  const ids = selected === "all" ? drafts.map((d) => d.id) : [...selected].map(String);

  const columns: DataColumn<DraftSummary>[] = [
    {
      id: "version",
      header: "Brouillon",
      isRowHeader: true,
      sortValue: (d) => d.createdAt,
      cell: (d) => (
        <span>
          <span className="font-medium">
            {d.departmentName}, {d.periodCode}, version {d.version}
          </span>
          <br />
          <span className="text-sm text-fg-muted">
            Créé le {formatInstant(new Date(d.createdAt))}
            {d.author ? ` par ${d.author}` : ""}
          </span>
        </span>
      ),
    },
    { id: "etat", header: "État", sortValue: (d) => d.status, cell: (d) => <StatusBadge tone={draftStatusTones[d.status] ?? "neutral"}>{draftStatusLabels[d.status] ?? d.status}</StatusBadge> },
    { id: "qualite", header: "Qualité", cell: quality },
    { id: "seances", header: "Séances", align: "end", sortValue: (d) => d.sessionCount, cell: (d) => d.sessionCount },
    { id: "trace", header: "Graine et moteur", cell: (d) => <span className="text-sm">Graine {d.seed}<br />{d.solverVersion}</span> },
    { id: "ouvrir", header: "Action", cell: (d) => <LinkButton variant="secondary" href={`/emploi-du-temps/brouillons/${d.id}`} aria-label={`Ouvrir le brouillon ${d.departmentName}, ${d.periodCode}, version ${d.version}`}>Ouvrir</LinkButton> },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" isDisabled={ids.length !== 2} onPress={() => router.push(`/emploi-du-temps/brouillons/comparer?a=${ids[0]}&b=${ids[1]}`)}>
          Comparer les deux brouillons cochés
        </Button>
        <span aria-live="polite" className="text-fg-muted">
          {ids.length === 0 ? "Cochez deux brouillons pour les comparer." : ids.length === 2 ? "Deux brouillons cochés." : `${compter(ids.length, "brouillon coché", "brouillons cochés")} : il en faut exactement deux.`}
        </span>
      </div>
      <DataTable label="Brouillons d’emploi du temps" columns={columns} rows={drafts} selectionMode="multiple" selectedKeys={selected} onSelectionChange={setSelected} defaultSort={{ column: "version", direction: "descending" }} />
    </div>
  );
}
