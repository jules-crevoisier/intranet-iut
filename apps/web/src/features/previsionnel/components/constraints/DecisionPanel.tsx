"use client";

import { useState } from "react";
import { Button, Checkbox, ConfirmDialog, Select, TextArea, TextField } from "@/ui";
import { contestConstraint, instructConstraint, withdrawConstraint, type InstructionInput } from "../../actions-contraintes";
import { ACTION_LABEL, MAX_CONTESTATIONS, MAX_REASON, MIN_REASON, type CAction } from "../../lib/constraint-workflow";
import { WEEKDAY_LABEL, capitalize } from "../../lib/labels";
import { timeOptions } from "../../lib/time-options";
import type { ConstraintView } from "../../server/constraints";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

const NONE = "none";
const TIMES = [{ id: NONE, label: "Non précisée" }, ...timeOptions()];
type DecisionAction = InstructionInput["action"];
const DECISIONS: DecisionAction[] = ["ACCEPT_DURE", "ACCEPT_PREFERENCE", "ACCEPT_PARTIAL", "REFUSE", "TRANSMIT", "EXPIRE"];

/** Décision motivée de l'instructeur ; retrait et contestation côté enseignant. */
export function DecisionPanel({ view, overSentence }: { view: ConstraintView; overSentence: string | null }) {
  const { pending, status, run } = useRunner();
  const decisions = DECISIONS.filter((a) => view.actions.includes(a));
  const [action, setAction] = useState<DecisionAction | null>(decisions[0] ?? null);
  const [reason, setReason] = useState("");
  const [weight, setWeight] = useState("5");
  const [partialHardness, setPartialHardness] = useState<"DURE" | "PREFERENCE">("PREFERENCE");
  // La plage retenue part de la demande initiale (jamais modifiée) et doit être plus étroite.
  const [days, setDays] = useState<number[]>(view.weekdays);
  const [start, setStart] = useState(view.startMinute == null ? NONE : String(view.startMinute));
  const [end, setEnd] = useState(view.endMinute == null ? NONE : String(view.endMinute));
  const [confirm, setConfirm] = useState<null | "WITHDRAW">(null);
  const [contest, setContest] = useState(false);
  const [contestReason, setContestReason] = useState("");
  const err = (k: string) => fieldError(status, k);
  const canWithdraw = view.actions.includes("WITHDRAW");
  const canContest = view.actions.includes("CONTEST");

  return (
    <div className="flex flex-col gap-6">
      {decisions.length ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!action) return;
            const input: InstructionInput = { action, reason, weight: action === "ACCEPT_PREFERENCE" || (action === "ACCEPT_PARTIAL" && partialHardness === "PREFERENCE") ? weight : undefined };
            if (action === "ACCEPT_PARTIAL") {
              input.partialHardness = partialHardness;
              input.retained = { weekdays: days, startMinute: start === NONE ? null : Number(start), endMinute: end === NONE ? null : Number(end) };
            }
            run(() => instructConstraint(view.id, input));
          }}
        >
          {overSentence ? <p className="font-medium text-warning-fg">{overSentence}</p> : null}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-semibold">Décision</legend>
            {decisions.map((a) => (
              <label key={a} className="flex min-h-6 items-center gap-3">
                <input type="radio" name="decision" value={a} checked={action === a} onChange={() => setAction(a)} className="size-5 accent-[var(--color-accent)]" />
                <span>{ACTION_LABEL[a as CAction]}</span>
              </label>
            ))}
          </fieldset>

          {action === "ACCEPT_PREFERENCE" || (action === "ACCEPT_PARTIAL" && partialHardness === "PREFERENCE") ? (
            <TextField label="Poids de la préférence, de 1 (faible) à 10 (fort)" inputMode="numeric" value={weight} onChange={setWeight} isInvalid={!!err("weight")} errorMessage={err("weight")} className="sm:w-64" />
          ) : null}

          {action === "ACCEPT_PARTIAL" ? (
            <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <legend className="px-1 font-semibold">Plage retenue, plus étroite que la demande</legend>
              <Select label="Caractère de la plage retenue" selectedKey={partialHardness} onSelectionChange={(k) => setPartialHardness(String(k) as "DURE" | "PREFERENCE")} options={[{ id: "DURE", label: "Contrainte dure" }, { id: "PREFERENCE", label: "Préférence pondérée" }]} />
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {[1, 2, 3, 4, 5].map((d) => (
                  <Checkbox key={d} isSelected={days.includes(d)} onChange={(on) => setDays((x) => (on ? [...new Set([...x, d])].sort() : x.filter((y) => y !== d)))}>{capitalize(WEEKDAY_LABEL[d]!)}</Checkbox>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="De" selectedKey={start} onSelectionChange={(k) => setStart(String(k))} options={TIMES} />
                <Select label="À" selectedKey={end} onSelectionChange={(k) => setEnd(String(k))} options={TIMES} />
              </div>
              {err("retained") ? <p className="font-medium text-danger-fg">{err("retained")}</p> : null}
            </fieldset>
          ) : null}

          <TextArea
            label={action === "TRANSMIT" ? "Avis pour le chef de département" : action === "EXPIRE" ? "Motif de la clôture" : "Motif de la décision"}
            description={action === "ACCEPT_DURE" ? "Facultatif pour une acceptation sans modification." : `Obligatoire, ${MIN_REASON} caractères au minimum. ${action === "TRANSMIT" ? "Le chef de département le lira avec la demande." : "L’enseignant le lira."}`}
            isRequired={action !== "ACCEPT_DURE"}
            rows={4}
            maxLength={MAX_REASON}
            value={reason}
            onChange={setReason}
            isInvalid={!!err("reason")}
            errorMessage={err("reason")}
          />
          <StatusMessage status={status} />
          <div><Button type="submit" isDisabled={pending || !action}>Enregistrer la décision</Button></div>
        </form>
      ) : null}

      {canWithdraw || canContest ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {canWithdraw ? <Button variant="secondary" isDisabled={pending} onPress={() => setConfirm("WITHDRAW")}>Retirer la demande</Button> : null}
            {canContest ? <Button variant="secondary" isDisabled={pending} onPress={() => setContest((v) => !v)} aria-expanded={contest}>Contester la décision</Button> : null}
          </div>
          {contest ? (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); run(() => contestConstraint(view.id, contestReason)); }}>
              <TextArea label="Motif de la contestation" description={`Obligatoire, ${MIN_REASON} caractères au minimum. Vous pouvez contester ${MAX_CONTESTATIONS - view.contestationCount} fois.`} isRequired rows={4} value={contestReason} onChange={setContestReason} isInvalid={!!err("reason")} errorMessage={err("reason")} />
              <StatusMessage status={status} />
              <div><Button type="submit" isDisabled={pending}>Envoyer la contestation</Button></div>
            </form>
          ) : <StatusMessage status={status} />}
        </div>
      ) : null}

      {!decisions.length && !canWithdraw && !canContest ? <p className="text-fg-muted">Aucune action n’est disponible pour vous dans l’état actuel.</p> : null}

      <ConfirmDialog
        isOpen={confirm === "WITHDRAW"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Retirer cette demande ?"
        description="La demande revient à l’état de brouillon. Elle n’est plus instruite tant que vous ne la soumettez pas à nouveau."
        confirmLabel="Retirer la demande"
        onConfirm={() => run(() => withdrawConstraint(view.id))}
      />
    </div>
  );
}
