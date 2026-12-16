"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, RadioGroup, Select, TextArea, TextField } from "@/ui";
import { previewConstraintImpact, saveConstraintDraft, submitConstraint, type ConstraintDraft, type ImpactPreview } from "../../actions-contraintes";
import { CONSTRAINT_KIND_LABEL, CONSTRAINT_RECURRENCE_LABEL, CONSTRAINT_SCOPE_LABEL, SESSION_KIND_LABEL, WEEKDAY_LABEL, capitalize } from "../../lib/labels";
import { canSubmitIn, todayIso } from "../../lib/windows";
import type { WindowStateView } from "../../server/windows";
import { MAX_REASON, MIN_REASON } from "../../lib/constraint-workflow";
import { timeOptions } from "../../lib/time-options";
import { fieldError, StatusMessage, useRunner } from "../useRunner";
import { ImpactDetails } from "./ConstraintBits";

export interface WizardPeriod {
  id: string;
  code: string;
}

const NONE = "none";
const VALUE_KINDS: Record<string, { label: string; hint: string }> = {
  MAX_HEURES_JOUR: { label: "Nombre d’heures maximum par jour", hint: "Par exemple 6" },
  MAX_JOURS_SEMAINE: { label: "Nombre de jours maximum par semaine", hint: "Par exemple 3" },
  REGROUPEMENT_JOURS: { label: "Nombre de jours sur lesquels regrouper les cours", hint: "Par exemple 2" },
};
const TIMES = [{ id: NONE, label: "Non précisée" }, ...timeOptions()];
const STEPS = ["Type et caractère", "Quand", "Portée", "Motif", "Impact et envoi"];
const LAST = STEPS.length - 1;
const SCOPE_KINDS = ["CM", "TD", "TP", "PTUT"];

export function ConstraintWizard({ periods, initial, courses, groups, windows }: { periods: WizardPeriod[]; initial?: ConstraintDraft; courses: { id: string; label: string }[]; groups: { id: string; name: string }[]; windows: WindowStateView[] }) {
  const router = useRouter();
  const { pending, status, run } = useRunner();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<ConstraintDraft>(
    initial ?? { periodId: periods[0]?.id ?? null, kind: "INDISPONIBILITE", recurrence: "HEBDOMADAIRE", hardness: "DURE", weekdays: [], startMinute: null, endMinute: null, value: null, startsOn: null, endsOn: null, reason: "", scope: "TOUTES_MATIERES", courseId: null, sessionKind: null, groupId: null },
  );
  const [preview, setPreview] = useState<ImpactPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const patch = (p: Partial<ConstraintDraft>) => setD((x) => ({ ...x, ...p }));
  const valueKind = VALUE_KINDS[d.kind];
  const ponctuelle = d.recurrence === "PONCTUELLE";
  const err = (k: string) => fieldError(status, k);

  // Le titre d'étape reçoit le focus à chaque changement d'étape.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [step]);

  // Impact en direct : région aria-live, calcul serveur après une courte pause.
  useEffect(() => {
    if (step < LAST) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const r = await previewConstraintImpact(d);
        if (!alive) return;
        if (r.ok) { setPreview(r.data); setPreviewError(null); } else { setPreview(null); setPreviewError(r.error); }
      } catch {
        if (alive) setPreviewError("L’estimation d’impact est momentanément indisponible.");
      }
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [step, d]);

  const save = (andSubmit: boolean) =>
    run(async () => {
      const saved = await saveConstraintDraft(d);
      if (!saved.ok) return saved;
      if (!andSubmit) return saved;
      const sent = await submitConstraint(saved.data.id);
      return sent.ok ? { ...sent, data: saved.data } : sent;
    }, (r) => { if (r.ok) router.push("/previsionnel/contraintes"); });

  const toggleDay = (day: number, on: boolean) => patch({ weekdays: on ? [...new Set([...d.weekdays, day])].sort() : d.weekdays.filter((x) => x !== day) });
  const short = d.reason.trim().length < MIN_REASON;
  const scope = d.scope ?? "TOUTES_MATIERES";
  const windowCheck = canSubmitIn(windows.find((w) => w.periodId === d.periodId) ?? null, todayIso());
  const scopeIncomplete = (scope === "MATIERE" && !d.courseId) || (scope === "TYPE_SEANCE" && !d.sessionKind) || (scope === "GROUPE" && !d.groupId);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className="font-medium">Étape {step + 1} sur {STEPS.length}</p>
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none focus-visible:outline-2 focus-visible:outline-accent">{STEPS[step]}</h2>

      {step === 0 ? (
        <div className="flex flex-col gap-5">
          <Select label="Type de contrainte" selectedKey={d.kind} onSelectionChange={(k) => patch({ kind: String(k), weekdays: [], startMinute: null, endMinute: null, value: null })} options={Object.entries(CONSTRAINT_KIND_LABEL).map(([id, label]) => ({ id, label }))} errorMessage={err("kind")} />
          <RadioGroup
            label="Caractère de la demande"
            value={d.hardness}
            onChange={(v) => patch({ hardness: v })}
            options={[
              { value: "DURE", label: "Obligatoire", description: "Impossible pour vous, par exemple un autre emploi ou un trajet. Elle doit être respectée." },
              { value: "PREFERENCE", label: "Préférence", description: "Souhaitable mais négociable. Le responsable la pondère." },
            ]}
          />
        </div>
      ) : null}

      {step === 1 ? (
        <div className="flex flex-col gap-5">
          {periods.length > 1 ? <Select label="Semestre concerné" selectedKey={d.periodId ?? undefined} onSelectionChange={(k) => patch({ periodId: String(k) })} options={periods.map((p) => ({ id: p.id, label: `Semestre ${p.code}` }))} /> : null}
          <Select label="Récurrence" selectedKey={d.recurrence} onSelectionChange={(k) => patch({ recurrence: String(k) })} options={Object.entries(CONSTRAINT_RECURRENCE_LABEL).map(([id, label]) => ({ id, label }))} errorMessage={err("recurrence")} />
          {valueKind ? (
            <TextField label={valueKind.label} description={valueKind.hint} inputMode="numeric" isRequired value={d.value == null ? "" : String(d.value)} onChange={(v) => patch({ value: v })} isInvalid={!!err("value")} errorMessage={err("value")} />
          ) : (
            <>
              {d.kind !== "AUTRE" && d.kind !== "PAS_DE_COURS_TARDIF" ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 font-medium">Jours concernés{ponctuelle ? " (facultatif pour une date précise)" : ""}</legend>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {[1, 2, 3, 4, 5].map((day) => (
                      <Checkbox key={day} isSelected={d.weekdays.includes(day)} onChange={(on) => toggleDay(day, on)}>{capitalize(WEEKDAY_LABEL[day]!)}</Checkbox>
                    ))}
                  </div>
                  {err("weekdays") ? <p className="font-medium text-danger-fg">{err("weekdays")}</p> : null}
                </fieldset>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="De" selectedKey={d.startMinute == null ? NONE : String(d.startMinute)} onSelectionChange={(k) => patch({ startMinute: k === NONE ? null : Number(k) })} options={TIMES} description="Toute la journée si non précisée" />
                <Select label="À" selectedKey={d.endMinute == null ? NONE : String(d.endMinute)} onSelectionChange={(k) => patch({ endMinute: k === NONE ? null : Number(k) })} options={TIMES} isInvalid={!!err("endMinute")} errorMessage={err("endMinute")} />
              </div>
            </>
          )}
          {ponctuelle || d.recurrence === "PERIODE" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label={ponctuelle ? "Date de début" : "Début de la période"} type="date" isRequired={ponctuelle} value={d.startsOn ?? ""} onChange={(v) => patch({ startsOn: v || null })} isInvalid={!!err("startsOn")} errorMessage={err("startsOn")} />
              <TextField label={ponctuelle ? "Date de fin" : "Fin de la période"} type="date" value={d.endsOn ?? ""} onChange={(v) => patch({ endsOn: v || null })} isInvalid={!!err("endsOn")} errorMessage={err("endsOn")} />
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-5">
          <RadioGroup
            label="À quoi s’applique la contrainte"
            value={scope}
            onChange={(v) => patch({ scope: v, courseId: null, sessionKind: null, groupId: null })}
            options={Object.entries(CONSTRAINT_SCOPE_LABEL).map(([value, label]) => ({ value, label, ...(value === "TOUTES_MATIERES" ? { description: "Tous vos enseignements du semestre." } : {}) }))}
          />
          {scope === "MATIERE" ? (
            courses.length ? <Select label="Matière concernée" selectedKey={d.courseId ?? undefined} onSelectionChange={(k) => patch({ courseId: String(k) })} options={courses} isInvalid={!!err("courseId")} errorMessage={err("courseId")} />
              : <p className="font-medium text-warning-fg">Aucune matière ne vous est répartie pour l’instant : choisissez une autre portée.</p>
          ) : null}
          {scope === "TYPE_SEANCE" ? <Select label="Type de séance concerné" selectedKey={d.sessionKind ?? undefined} onSelectionChange={(k) => patch({ sessionKind: String(k) })} options={SCOPE_KINDS.map((k) => ({ id: k, label: SESSION_KIND_LABEL[k]! }))} isInvalid={!!err("sessionKind")} errorMessage={err("sessionKind")} /> : null}
          {scope === "GROUPE" ? (
            groups.length ? <Select label="Groupe concerné" selectedKey={d.groupId ?? undefined} onSelectionChange={(k) => patch({ groupId: String(k) })} options={groups.map((g) => ({ id: g.id, label: g.name }))} isInvalid={!!err("groupId")} errorMessage={err("groupId")} />
              : <p className="font-medium text-warning-fg">Aucun groupe n’est défini pour votre département : choisissez une autre portée.</p>
          ) : null}
          <p className="text-fg-muted">Une contrainte limitée à une matière, un type de séance ou un groupe ne retire pas de créneaux aux autres enseignements : son impact est calculé sur ce seul périmètre.</p>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="flex flex-col gap-3">
          <TextArea
            label="Motif de la demande"
            description={`Obligatoire, ${MIN_REASON} caractères au minimum. Il sera lu par la personne qui instruit votre demande.`}
            isRequired
            rows={5}
            maxLength={MAX_REASON}
            value={d.reason}
            onChange={(v) => patch({ reason: v })}
            isInvalid={!!err("reason")}
            errorMessage={err("reason")}
          />
          <p aria-live="polite" className="text-sm text-fg-muted">{d.reason.trim().length} caractères sur {MAX_REASON}. {short ? `Encore ${MIN_REASON - d.reason.trim().length} avant de pouvoir continuer.` : ""}</p>
          {preview?.genericReason ? <p className="font-medium text-warning-fg">Ce motif est très général. Précisez la cause (contrainte professionnelle, trajet, garde d’enfant…) pour faciliter l’instruction.</p> : null}
        </div>
      ) : null}

      {step === LAST ? (
        <div className="flex flex-col gap-5">
          <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            <div><dt className="text-fg-subtle">Type</dt><dd className="font-medium">{CONSTRAINT_KIND_LABEL[d.kind]}, {d.hardness === "DURE" ? "obligatoire" : "préférence"}</dd></div>
            <div><dt className="text-fg-subtle">Récurrence</dt><dd className="font-medium">{CONSTRAINT_RECURRENCE_LABEL[d.recurrence]}</dd></div>
            <div><dt className="text-fg-subtle">Portée</dt><dd className="font-medium">{CONSTRAINT_SCOPE_LABEL[scope]}{scope === "MATIERE" ? ` : ${courses.find((c) => c.id === d.courseId)?.label ?? ""}` : scope === "TYPE_SEANCE" ? ` : ${SESSION_KIND_LABEL[d.sessionKind ?? ""] ?? ""}` : scope === "GROUPE" ? ` : ${groups.find((g) => g.id === d.groupId)?.name ?? ""}` : ""}</dd></div>
            <div className="sm:col-span-2"><dt className="text-fg-subtle">Motif</dt><dd>{d.reason}</dd></div>
          </dl>
          <section aria-labelledby="impact" className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4">
            <h3 id="impact" className="font-semibold">Impact estimé de votre demande</h3>
            <div role="status" aria-live="polite">
              {previewError ? <p className="font-medium text-danger-fg">{previewError}</p> : preview ? <ImpactDetails impact={preview.impact} /> : <p className="text-fg-muted">Calcul de l’impact en cours…</p>}
            </div>
          </section>
          {windowCheck.message ? <p className={windowCheck.allowed ? "font-medium text-warning-fg" : "font-medium text-danger-fg"}>{windowCheck.message}</p> : null}
          <StatusMessage status={status} />
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          {step > 0 ? <Button variant="secondary" isDisabled={pending} onPress={() => setStep(step - 1)}>Étape précédente</Button> : null}
          {step === LAST ? <Button variant="secondary" isDisabled={pending} onPress={() => save(false)}>Enregistrer comme brouillon</Button> : null}
        </div>
        {step < LAST ? (
          <Button isDisabled={(step === 2 && scopeIncomplete) || (step === 3 && short)} onPress={() => setStep(step + 1)}>Étape suivante</Button>
        ) : (
          <Button isDisabled={pending || short || scopeIncomplete || !windowCheck.allowed} onPress={() => save(true)}>Soumettre la contrainte</Button>
        )}
      </div>
    </div>
  );
}
