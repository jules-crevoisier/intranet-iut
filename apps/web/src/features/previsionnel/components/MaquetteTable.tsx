"use client";

import { Search } from "lucide-react";
import NextLink from "next/link";
import { useMemo, useState } from "react";
import { Checkbox, DataTable, EmptyState, Select, StatusBadge, TextField, type DataColumn } from "@/ui";
import { COURSE_LEVEL_LABEL, COURSE_LEVEL_TONE, fmtHours, type CourseLevel } from "../lib/labels";
import { toHetd, totalHours, type HetdCoefficients } from "../lib/hetd";
import type { MaquetteRow } from "../server/courses";

const ALL = "all";

interface Props {
  rows: MaquetteRow[];
  periods: { id: string; code: string }[];
  programs: { id: string; code: string; name: string }[];
  coefficients: HetdCoefficients;
}

export function MaquetteTable({ rows, periods, programs, coefficients }: Props) {
  const firstWithRows = periods.find((p) => rows.some((r) => r.periodId === p.id))?.id ?? ALL;
  const [period, setPeriod] = useState<string>(firstWithRows);
  const [program, setProgram] = useState<string>(ALL);
  const [level, setLevel] = useState<string>(ALL);
  const [q, setQ] = useState("");
  const [onlyIssues, setOnlyIssues] = useState(false);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (period === ALL || r.periodId === period) &&
        (program === ALL || r.programId === program) &&
        (level === ALL || r.level === level) &&
        (!onlyIssues || r.issues.length > 0) &&
        (!needle || `${r.code} ${r.title} ${r.leadName ?? ""}`.toLowerCase().includes(needle)),
    );
  }, [rows, period, program, level, q, onlyIssues]);

  const totals = useMemo(() => {
    const t = { CM: 0, TD: 0, TP: 0, PTUT: 0 };
    for (const r of filtered) if (r.level !== "HORS_SERVICE") for (const k of ["CM", "TD", "TP", "PTUT"] as const) t[k] += r.hours[k];
    return t;
  }, [filtered]);

  const scopeLabel = period === ALL ? "des semestres affichés" : `du semestre ${periods.find((p) => p.id === period)?.code ?? ""}`;

  const columns: DataColumn<MaquetteRow>[] = [
    {
      id: "course",
      header: "Matière",
      isRowHeader: true,
      sortValue: (r) => r.code,
      cell: (r) => (
        <NextLink href={`/previsionnel/matieres/${r.id}`} className="font-medium text-accent underline underline-offset-[3px]">
          {r.code} – {r.title}
        </NextLink>
      ),
    },
    {
      id: "ue",
      header: "UE (coefficient)",
      cell: (r) => (r.ue.length ? <ul className="flex flex-col gap-0.5 text-sm">{r.ue.map((u) => <li key={u.code}>{u.code} – {u.name} ({u.coefficient.toLocaleString("fr-FR")})</li>)}</ul> : <span className="text-fg-subtle">Aucune UE</span>),
    },
    { id: "cm", header: "CM (h)", align: "end", sortValue: (r) => r.hours.CM, cell: (r) => fmt(r.hours.CM) },
    { id: "td", header: "TD (h)", align: "end", sortValue: (r) => r.hours.TD, cell: (r) => fmt(r.hours.TD) },
    { id: "tp", header: "TP (h)", align: "end", sortValue: (r) => r.hours.TP, cell: (r) => fmt(r.hours.TP) },
    { id: "ptut", header: "PTUT (h)", align: "end", sortValue: (r) => r.hours.PTUT, cell: (r) => fmt(r.hours.PTUT) },
    { id: "groups", header: "Groupes TD / TP", align: "end", cell: (r) => `${r.groupsTd} / ${r.groupsTp}` },
    { id: "lead", header: "Responsable", sortValue: (r) => r.leadName ?? "~", cell: (r) => r.leadName ?? <span className="font-medium text-danger-fg">Aucun responsable</span> },
    { id: "level", header: "Statut", sortValue: (r) => COURSE_LEVEL_LABEL[r.level], cell: (r) => <StatusBadge tone={COURSE_LEVEL_TONE[r.level]}>{COURSE_LEVEL_LABEL[r.level]}</StatusBadge> },
    {
      id: "issues",
      header: "Contrôle qualité",
      sortValue: (r) => r.issues.length,
      cell: (r) => <IssueLinks row={r} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <form role="search" aria-label="Filtrer la maquette" className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end" onSubmit={(e) => e.preventDefault()}>
        <Select
          label="Semestre"
          className="md:w-44"
          selectedKey={period}
          onSelectionChange={(k) => setPeriod(String(k))}
          options={[{ id: ALL, label: "Tous les semestres" }, ...periods.map((p) => ({ id: p.id, label: p.code }))]}
        />
        <Select
          label="Parcours"
          className="md:w-64"
          selectedKey={program}
          onSelectionChange={(k) => setProgram(String(k))}
          options={[{ id: ALL, label: "Tous les parcours" }, ...programs.map((p) => ({ id: p.id, label: `${p.code} – ${p.name}` }))]}
        />
        <Select
          label="Statut"
          className="md:w-48"
          selectedKey={level}
          onSelectionChange={(k) => setLevel(String(k))}
          options={[{ id: ALL, label: "Tous les statuts" }, ...(Object.keys(COURSE_LEVEL_LABEL) as CourseLevel[]).map((l) => ({ id: l, label: COURSE_LEVEL_LABEL[l] }))]}
        />
        <TextField label="Rechercher une matière ou un responsable" className="md:w-72" value={q} onChange={setQ} placeholder="Code, intitulé, nom" />
        <Checkbox isSelected={onlyIssues} onChange={setOnlyIssues} className="md:pb-2.5">Seulement les matières avec anomalies</Checkbox>
      </form>

      <p role="status" aria-live="polite" className="text-fg-muted">
        {filtered.length} matière{filtered.length > 1 ? "s" : ""} affichée{filtered.length > 1 ? "s" : ""} sur {rows.length}.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState
            icon={Search}
            title="Aucune matière ne correspond"
            description="Modifiez les filtres pour élargir la recherche."
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable label="Maquette : une ligne par matière" columns={columns} rows={filtered} defaultSort={{ column: "course", direction: "ascending" }} />
          </div>
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Maquette : une fiche par matière">
            {filtered.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <NextLink href={`/previsionnel/matieres/${r.id}`} className="font-medium text-accent underline underline-offset-[3px]">
                  {r.code} – {r.title}
                </NextLink>
                <div><StatusBadge tone={COURSE_LEVEL_TONE[r.level]}>{COURSE_LEVEL_LABEL[r.level]}</StatusBadge></div>
                <p className="text-sm">
                  CM {fmtHours(r.hours.CM)}, TD {fmtHours(r.hours.TD)}, TP {fmtHours(r.hours.TP)}, PTUT {fmtHours(r.hours.PTUT)}.
                  Groupes : {r.groupsTd} de TD, {r.groupsTp} de TP.
                </p>
                <p className="text-sm">{r.leadName ? `Responsable : ${r.leadName}.` : <span className="font-medium text-danger-fg">Aucun responsable.</span>}</p>
                <IssueLinks row={r} />
              </li>
            ))}
          </ul>
        </>
      )}

      <section aria-labelledby="totaux" className="flex flex-col gap-1">
        <h2 id="totaux" className="text-lg font-semibold">Totaux {scopeLabel}</h2>
        <ul className="flex flex-col gap-0.5 text-fg-muted">
          <li>Total CM : {fmtHours(totals.CM)}. Total TD : {fmtHours(totals.TD)}. Total TP : {fmtHours(totals.TP)}. Total PTUT : {fmtHours(totals.PTUT)}.</li>
          <li>Volume total : {fmtHours(totalHours(totals))}, soit {fmtHours(toHetd(totals, coefficients))} en équivalent TD avec les coefficients en vigueur (CM {coefficients.CM.toLocaleString("fr-FR")}, TD {coefficients.TD.toLocaleString("fr-FR")}, TP {coefficients.TP.toLocaleString("fr-FR")}).</li>
          <li>Le volume réglementaire du diplôme n’est pas encore renseigné : aucune comparaison n’est possible pour l’instant.</li>
        </ul>
      </section>
    </div>
  );
}

const fmt = (n: number) => (n ? n.toLocaleString("fr-FR") : "—");

function IssueLinks({ row }: { row: MaquetteRow }) {
  if (row.level === "HORS_SERVICE") return <span className="text-fg-subtle">Non contrôlée</span>;
  if (!row.issues.length) return <span className="text-success-fg">Aucune anomalie</span>;
  const errors = row.issues.filter((i) => i.severity === "error").length;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-warning-fg">
        {row.issues.length} anomalie{row.issues.length > 1 ? "s" : ""}{errors ? `, dont ${errors} bloquante${errors > 1 ? "s" : ""}` : ""}
      </summary>
      <ul className="mt-1 flex flex-col gap-1">
        {row.issues.map((i) => (
          <li key={i.code}>
            {i.message}{" "}
            <NextLink href={i.href} className="font-medium text-accent underline underline-offset-[3px]">Corriger</NextLink>
          </li>
        ))}
      </ul>
    </details>
  );
}
