"use client";

import { useState } from "react";
import { Button, Card, TextField } from "@/ui";
import { saveHetdSettings } from "../actions";
import type { HetdSettings } from "../lib/settings";
import { fieldError, StatusMessage, useRunner } from "./useRunner";

const s = (n: number) => String(n).replace(".", ",");

/** Coefficients d'équivalence TD et tolérance de dépassement, en paramètre du département. */
export function HetdSettingsForm({ settings, canEdit }: { settings: HetdSettings; canEdit: boolean }) {
  const { pending, status, run } = useRunner();
  const [v, setV] = useState({ CM: s(settings.coefficients.CM), TD: s(settings.coefficients.TD), TP: s(settings.coefficients.TP), PTUT: s(settings.coefficients.PTUT), tolerance: s(settings.tolerance) });
  const set = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  return (
    <Card title="Coefficients d’équivalence TD" headingLevel={2}>
      <p className="max-w-3xl text-fg-muted">
        Un CM compte {s(settings.coefficients.CM)} HETD par heure, un TD {s(settings.coefficients.TD)}, un TP {s(settings.coefficients.TP)}. Ces valeurs par défaut sont à confirmer avec l’établissement.
        {canEdit ? "" : " Seul le chef de département les modifie."}
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveHetdSettings(v));
        }}
      >
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <TextField label="CM" inputMode="decimal" value={v.CM} onChange={set("CM")} isReadOnly={!canEdit} />
          <TextField label="TD" inputMode="decimal" value={v.TD} onChange={set("TD")} isReadOnly={!canEdit} />
          <TextField label="TP" inputMode="decimal" value={v.TP} onChange={set("TP")} isReadOnly={!canEdit} />
          <TextField label="PTUT" inputMode="decimal" value={v.PTUT} onChange={set("PTUT")} isReadOnly={!canEdit} />
          <TextField label="Tolérance (HETD)" inputMode="decimal" description="Dépassement toléré" value={v.tolerance} onChange={set("tolerance")} isReadOnly={!canEdit} isInvalid={!!fieldError(status, "tolerance")} errorMessage={fieldError(status, "tolerance")} />
        </div>
        {canEdit ? (
          <div className="flex flex-col gap-2">
            <div><Button type="submit" isDisabled={pending}>Enregistrer les coefficients</Button></div>
            <StatusMessage status={status} />
          </div>
        ) : null}
      </form>
    </Card>
  );
}
