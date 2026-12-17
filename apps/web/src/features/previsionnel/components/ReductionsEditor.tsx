"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog, IconButton, Select, TextField } from "@/ui";
import { addServiceReduction, deleteServiceReduction } from "../actions";
import { fmtNumber, REDUCTION_KIND_LABEL } from "../lib/labels";
import { fieldError, StatusMessage, useRunner } from "./useRunner";

interface Reduction {
  id: string;
  kind: string;
  label: string;
  hours: number;
}

/** Décharges de l'année (ServiceReduction) : retranchées du service dû. Le chef de département les ajuste. */
export function ReductionsEditor({ teacherId, name, reductions, canAdjust }: { teacherId: string; name: string; reductions: Reduction[]; canAdjust: boolean }) {
  const { pending, status, run } = useRunner();
  const [del, setDel] = useState<Reduction | null>(null);
  const [kind, setKind] = useState("RESPONSABILITE_PEDAGOGIQUE");
  const [label, setLabel] = useState("");
  const [hours, setHours] = useState("");
  const total = reductions.reduce((s, r) => s + r.hours, 0);
  return (
    <section aria-labelledby="decharges" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <h2 id="decharges" className="text-lg font-semibold">Décharges de service</h2>
      {reductions.length === 0 ? (
        <p className="text-fg-muted">Aucune décharge enregistrée pour {name} cette année.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {reductions.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  <span className="font-medium">{r.label}</span>
                  <span className="text-fg-muted">, {REDUCTION_KIND_LABEL[r.kind] ?? r.kind}, {fmtNumber(r.hours)} HETD</span>
                </span>
                {canAdjust ? <IconButton label={`Retirer la décharge ${r.label}`} icon={<Trash2 aria-hidden />} isDisabled={pending} onPress={() => setDel(r)} /> : null}
              </li>
            ))}
          </ul>
          <p className="font-medium">Total des décharges : {fmtNumber(total)} HETD.</p>
        </>
      )}
      {canAdjust ? (
        <form
          className="flex flex-col gap-4 rounded-lg border border-border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addServiceReduction(teacherId, { kind, label, hours }), (r) => r.ok && (setLabel(""), setHours("")));
          }}
        >
          <h3 className="font-semibold">Ajouter une décharge</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="Nature" selectedKey={kind} onSelectionChange={(k) => setKind(String(k))} options={Object.entries(REDUCTION_KIND_LABEL).map(([id, l]) => ({ id, label: l }))} errorMessage={fieldError(status, "kind")} />
            <TextField label="Intitulé" isRequired value={label} onChange={setLabel} isInvalid={!!fieldError(status, "label")} errorMessage={fieldError(status, "label")} />
            <TextField label="HETD" inputMode="decimal" isRequired value={hours} onChange={setHours} isInvalid={!!fieldError(status, "hours")} errorMessage={fieldError(status, "hours")} />
          </div>
          <StatusMessage status={status} />
          <div><Button type="submit" isDisabled={pending}>Ajouter la décharge</Button></div>
        </form>
      ) : null}
      <ConfirmDialog
        isOpen={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Retirer la décharge « ${del?.label ?? ""} » ?`}
        description={`Le service dû de ${name} augmente de ${del ? fmtNumber(del.hours) : 0} HETD. L’action est journalisée.`}
        confirmLabel="Retirer"
        onConfirm={() => del && run(() => deleteServiceReduction(teacherId, del.id))}
      />
    </section>
  );
}
