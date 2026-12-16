"use client";

import { Inbox } from "lucide-react";
import NextLink from "next/link";
import { useMemo, useState } from "react";
import type { Selection } from "react-aria-components";
import { Button, ConfirmDialog, DataTable, EmptyState, Select, StatusBadge, TextField, type DataColumn } from "@/ui";
import { acceptLowImpactConstraints } from "../../actions-contraintes";
import { latenessLabel } from "../../lib/constraint-workflow";
import { CONSTRAINT_STATE_FILTERS } from "../../lib/queue";
import { RISK_LABEL } from "../../lib/impact";
import { CONSTRAINT_KIND_LABEL, fmtNumber } from "../../lib/labels";
import type { ConstraintView } from "../../server/constraints";
import { StateBadge } from "./ConstraintBits";
import { StatusMessage, useRunner } from "../useRunner";

const ALL = "all";

export function InstructionQueue({ views, initialState, courseFilter, readOnly = false }: { views: ConstraintView[]; initialState?: string; courseFilter?: { id: string; label: string } | null; readOnly?: boolean }) {
  const { pending, status, run } = useRunner();
  const [state, setState] = useState(CONSTRAINT_STATE_FILTERS.some((f) => f.id === initialState) ? initialState! : "todo");
  const [kind, setKind] = useState(ALL);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Selection>(new Set());
  const [open, setOpen] = useState(false);

  const filtered = useMemo(
    () =>
      views.filter((v) => {
        if (state === "todo" && v.status !== "SOUMISE") return false;
        if (state === "chef" && v.status !== "TRANSMISE") return false;
        if (state === "decided" && (v.status === "SOUMISE" || v.status === "TRANSMISE" || v.status === "BROUILLON")) return false;
        if (courseFilter && v.courseId !== courseFilter.id) return false;
        if (kind !== ALL && v.kind !== kind) return false;
        return !q.trim() || v.teacherName.toLowerCase().includes(q.trim().toLowerCase());
      }),
    [views, state, kind, q, courseFilter],
  );

  const ids = selected === "all" ? filtered.map((v) => v.id) : [...selected].map(String);
  const eligible = filtered.filter((v) => ids.includes(v.id) && v.actions.includes("ACCEPT_DURE") && !v.impact.overThreshold);

  const columns: DataColumn<ConstraintView>[] = [
    { id: "teacher", header: "Enseignant", isRowHeader: true, sortValue: (v) => v.teacherName, cell: (v) => v.teacherName },
    { id: "kind", header: "Contrainte", sortValue: (v) => v.kindLabel, cell: (v) => <span className="flex flex-col"><span className="font-medium">{v.kindLabel}</span><span className="text-sm text-fg-muted">{v.rangeLabel}</span><span className="text-sm text-fg-muted">{v.scopeLabel}</span>{v.afterLock ? <span className="text-sm font-medium text-warning-fg">Déposée après le verrouillage</span> : null}</span> },
    { id: "impact", header: "Impact", align: "end", sortValue: (v) => v.impact.hoursLostPerWeek, cell: (v) => <span className="flex flex-col items-end">{v.impact.computable ? <><span>{fmtNumber(v.impact.hoursLostPerWeek)} h par semaine</span><span className="text-sm text-fg-muted">{v.impact.courses.length} matière{v.impact.courses.length > 1 ? "s" : ""}</span></> : <span>Non calculable</span>}{v.impact.overThreshold ? <span className="text-sm font-medium text-warning-fg">Au-dessus du seuil</span> : null}</span> },
    { id: "risk", header: "Risque", sortValue: (v) => ["FAIBLE", "MOYEN", "ELEVE"].indexOf(v.impact.risk), cell: (v) => <StatusBadge tone={v.impact.risk === "ELEVE" ? "danger" : v.impact.risk === "MOYEN" ? "warning" : "success"}>{RISK_LABEL[v.impact.risk]}</StatusBadge> },
    { id: "age", header: "État et ancienneté", sortValue: (v) => v.waitingDays, cell: (v) => <span className="flex flex-col items-start gap-1"><StateBadge view={v} />{v.status === "SOUMISE" || v.status === "TRANSMISE" ? <span className="text-sm text-fg-muted">En attente depuis {v.waitingDays} jour{v.waitingDays > 1 ? "s" : ""}</span> : null}{(v.status === "SOUMISE" || v.status === "TRANSMISE") && v.lateDays ? <span className="text-sm font-medium text-danger-fg">{latenessLabel(v.lateDays)}</span> : null}</span> },
    { id: "open", header: "Détail", cell: (v) => <NextLink href={`/previsionnel/contraintes/${v.id}`} className="font-medium text-accent underline underline-offset-[3px]" aria-label={`${readOnly ? "Consulter" : "Instruire"} la contrainte de ${v.teacherName} : ${v.kindLabel}`}>{readOnly ? "Consulter" : "Instruire"}</NextLink> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <form role="search" aria-label="Filtrer la file d’instruction" className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end" onSubmit={(e) => e.preventDefault()}>
        <Select label="État" className="md:w-64" selectedKey={state} onSelectionChange={(k) => { setState(String(k)); setSelected(new Set()); }} options={[...CONSTRAINT_STATE_FILTERS]} />
        <Select label="Type de contrainte" className="md:w-72" selectedKey={kind} onSelectionChange={(k) => setKind(String(k))} options={[{ id: ALL, label: "Tous les types" }, ...Object.entries(CONSTRAINT_KIND_LABEL).map(([id, label]) => ({ id, label }))]} />
        <TextField label="Rechercher un enseignant" className="md:w-64" value={q} onChange={setQ} />
      </form>

      {courseFilter ? <p className="font-medium">Demandes limitées à la matière {courseFilter.label}. <NextLink href="/previsionnel/contraintes" className="text-accent underline underline-offset-[3px]">Voir toutes les demandes</NextLink></p> : null}
      {readOnly ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" className="h-auto max-w-full whitespace-normal py-2 text-center leading-snug" isDisabled={pending || eligible.length === 0} onPress={() => setOpen(true)}>
            Accepter la sélection comme contraintes dures ({eligible.length})
          </Button>
          <span className="text-sm text-fg-subtle">Seules les demandes sélectionnées, à instruire et sous le seuil sont concernées.</span>
        </div>
      )}
      <StatusMessage status={status} />
      <p role="status" aria-live="polite" className="text-fg-muted">{filtered.length} demande{filtered.length > 1 ? "s" : ""} affichée{filtered.length > 1 ? "s" : ""}.</p>

      <DataTable
        label="File d’instruction des contraintes"
        columns={columns}
        rows={filtered}
        selectionMode={readOnly ? "none" : "multiple"}
        selectedKeys={selected}
        onSelectionChange={setSelected}
        defaultSort={{ column: "age", direction: "descending" }}
        emptyState={<EmptyState icon={Inbox} title="Aucune demande à instruire" description="Les demandes soumises par les enseignants apparaissent ici." />}
      />

      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Accepter ${eligible.length} demande${eligible.length > 1 ? "s" : ""} ?`}
        description={`${eligible.map((v) => `${v.teacherName} (${v.kindLabel})`).join(", ")}. Elles sont acceptées comme contraintes dures, sans modification, et les enseignants sont notifiés.`}
        confirmLabel="Accepter la sélection"
        onConfirm={() => { run(() => acceptLowImpactConstraints(eligible.map((v) => v.id))); setSelected(new Set()); }}
      />
    </div>
  );
}
