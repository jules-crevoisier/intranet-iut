"use client";

import { useState } from "react";
import { Button, Select, TextField } from "@/ui";
import { saveCircuitSettings } from "../../actions";
import type { CircuitKind, CircuitSettings } from "../../lib/settings";
import { StatusMessage, useRunner } from "../useRunner";

const s = (n: number) => String(n).replace(".", ",");

/** Paramétrage du circuit d'instruction : un ou deux niveaux, seuils de transmission, délais. */
export function CircuitForm({ settings, canEdit }: { settings: CircuitSettings; canEdit: boolean }) {
  const { pending, status, run } = useRunner();
  const [circuit, setCircuit] = useState<CircuitKind>(settings.circuit);
  const [v, setV] = useState({ seuilHeures: s(settings.seuilHeures), seuilPourcent: s(settings.seuilPourcent), seuilJoursEntiers: s(settings.seuilJoursEntiers), delaiResponsableJours: s(settings.delaiResponsableJours), delaiChefJours: s(settings.delaiChefJours) });
  const set = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  const two = circuit === "RESPONSABLE_PUIS_CHEF";
  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCircuitSettings({ circuit, seuilHeures: v.seuilHeures as unknown as number, seuilPourcent: v.seuilPourcent as unknown as number, seuilJoursEntiers: v.seuilJoursEntiers as unknown as number, delaiResponsableJours: v.delaiResponsableJours as unknown as number, delaiChefJours: v.delaiChefJours as unknown as number }));
      }}
    >
      <Select
        label="Circuit d’instruction"
        description="Valeur par défaut à confirmer avec le département."
        selectedKey={circuit}
        onSelectionChange={(k) => setCircuit(String(k) as CircuitKind)}
        isDisabled={!canEdit}
        options={[
          { id: "RESPONSABLE_SEUL", label: "Le responsable de l’emploi du temps décide seul" },
          { id: "RESPONSABLE_PUIS_CHEF", label: "Le responsable décide sous le seuil, le chef décide au-dessus" },
        ]}
      />
      <fieldset className="flex flex-col gap-3" disabled={!two || !canEdit}>
        <legend className="mb-1 text-base font-semibold">Seuils de transmission au chef</legend>
        <p className="text-fg-muted">{two ? "Une demande qui dépasse l’un de ces seuils est transmise au chef de département. Mettez 0 pour désactiver un seuil." : "Sans circuit à deux niveaux, les seuils ne s’appliquent pas."}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Heures retirées par semaine" inputMode="decimal" value={v.seuilHeures} onChange={set("seuilHeures")} isReadOnly={!canEdit} />
          <TextField label="Part des créneaux retirés (%)" inputMode="decimal" value={v.seuilPourcent} onChange={set("seuilPourcent")} isReadOnly={!canEdit} />
          <TextField label="Jours entiers sans cours" inputMode="numeric" value={v.seuilJoursEntiers} onChange={set("seuilJoursEntiers")} isReadOnly={!canEdit} />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3" disabled={!canEdit}>
        <legend className="mb-1 text-base font-semibold">Délais de réponse, en jours ouvrés</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Responsable de l’emploi du temps" inputMode="numeric" value={v.delaiResponsableJours} onChange={set("delaiResponsableJours")} isReadOnly={!canEdit} />
          <TextField label="Chef de département" inputMode="numeric" value={v.delaiChefJours} onChange={set("delaiChefJours")} isReadOnly={!canEdit || !two} />
        </div>
      </fieldset>
      {canEdit ? (
        <div className="flex flex-col gap-2">
          <div><Button type="submit" isDisabled={pending}>Enregistrer le circuit</Button></div>
          <StatusMessage status={status} />
        </div>
      ) : (
        <p className="text-fg-muted">Seul le chef de département modifie le circuit et les seuils. Le responsable de l’emploi du temps les consulte.</p>
      )}
    </form>
  );
}
