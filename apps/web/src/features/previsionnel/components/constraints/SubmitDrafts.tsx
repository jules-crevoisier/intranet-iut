"use client";

import { useState } from "react";
import { Button, Card, ConfirmDialog } from "@/ui";
import { submitConstraints } from "../../actions-contraintes";
import { fmtNumber } from "../../lib/labels";
import type { CircuitSettings } from "../../lib/settings";
import { StatusMessage, useRunner } from "../useRunner";

interface Draft {
  id: string;
  label: string;
  hoursPerWeek: number;
  percent: number;
  over: boolean;
  fullDays: number;
}

/** Récapitulatif avant soumission : impact cumulé, seuil du département et chemin de validation prévu. */
export function SubmitDrafts({ drafts, circuit }: { drafts: Draft[]; circuit: CircuitSettings }) {
  const { pending, status, run } = useRunner();
  const [open, setOpen] = useState(false);
  const hours = drafts.reduce((s, d) => s + d.hoursPerWeek, 0);
  const percent = drafts.reduce((s, d) => s + d.percent, 0);
  const days = drafts.reduce((s, d) => s + d.fullDays, 0);
  const twoLevels = circuit.circuit === "RESPONSABLE_PUIS_CHEF";
  const cumulOver = twoLevels && ((circuit.seuilHeures > 0 && hours > circuit.seuilHeures) || (circuit.seuilPourcent > 0 && percent > circuit.seuilPourcent) || (circuit.seuilJoursEntiers > 0 && days >= circuit.seuilJoursEntiers));
  const anyOver = drafts.some((d) => d.over);
  return (
    <Card title={`Récapitulatif avant soumission (${drafts.length} brouillon${drafts.length > 1 ? "s" : ""})`} headingLevel={2}>
      <ul className="flex flex-col gap-1">
        {drafts.map((d) => (
          <li key={d.id}>{d.label}{d.over ? " (au-dessus du seuil)" : ""}</li>
        ))}
      </ul>
      <p>
        Impact cumulé indicatif : <strong>{fmtNumber(hours, 1)} h retirées par semaine</strong>, {fmtNumber(percent, 1)} % des créneaux possibles. Seuil du département : {fmtNumber(circuit.seuilHeures)} h par semaine, {fmtNumber(circuit.seuilPourcent)} % des créneaux{circuit.seuilJoursEntiers ? `, ${circuit.seuilJoursEntiers} jour entier` : ""}.
      </p>
      <p className={cumulOver || anyOver ? "font-medium text-warning-fg" : "text-fg-muted"}>
        {cumulOver || anyOver
          ? `Chemin de validation prévu : le responsable de l’emploi du temps transmet ${anyOver && !cumulOver ? "les demandes au-dessus du seuil" : "l’ensemble"} au chef de département, qui décide.`
          : "Chemin de validation prévu : le responsable de l’emploi du temps instruit vos demandes."}{" "}
        Délai de réponse annoncé : {circuit.delaiResponsableJours} jours ouvrés{twoLevels ? `, puis ${circuit.delaiChefJours} jours ouvrés si la demande est transmise` : ""}.
      </p>
      <div className="flex flex-col gap-2">
        <div><Button isDisabled={pending} onPress={() => setOpen(true)}>Soumettre {drafts.length > 1 ? `les ${drafts.length} contraintes` : "la contrainte"}</Button></div>
        <StatusMessage status={status} />
      </div>
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        destructive={false}
        title="Soumettre vos contraintes ?"
        description="Une fois soumises, elles ne sont plus modifiables : vous pourrez les retirer tant qu’elles n’ont pas été transmises. Aucune contrainte n’entre dans la génération sans décision motivée."
        confirmLabel="Soumettre"
        onConfirm={() => run(() => submitConstraints(drafts.map((d) => d.id)))}
      />
    </Card>
  );
}
