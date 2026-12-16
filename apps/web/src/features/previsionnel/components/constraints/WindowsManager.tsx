"use client";

import { useState } from "react";
import { Button, Card, ConfirmDialog, Dialog, Select, StatusBadge, TextArea, TextField } from "@/ui";
import { createConstraintWindow, extendConstraintWindow, remindNonRespondents, setConstraintWindowLock } from "../../actions-contraintes";
import { fmtDay, WINDOW_STATE_LABEL, WINDOW_STATE_TONE } from "../../lib/windows";
import type { WindowsData, WindowView } from "../../server/windows";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

type Ask = { kind: "EXTEND"; window: WindowView } | { kind: "UNLOCK"; window: WindowView } | null;

/** Fenêtres de saisie des contraintes : état, participation, prolongation, verrouillage du jeu, relance. */
export function WindowsManager({ data, canManage }: { data: WindowsData; canManage: boolean }) {
  const { pending, status, run, clear } = useRunner();
  const [ask, setAsk] = useState<Ask>(null);
  const [text, setText] = useState("");
  const [day, setDay] = useState("");
  const [lock, setLock] = useState<WindowView | null>(null);
  const [slot, setSlot] = useState(data.missing[0] ? `${data.missing[0].departmentId}|${data.missing[0].periodId}` : "");
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");

  const open = (a: NonNullable<Ask>) => {
    setText("");
    setDay("");
    clear();
    setAsk(a);
  };

  return (
    <div className="flex flex-col gap-6">
      <StatusMessage status={status} />
      {data.windows.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-6">
          <p className="text-lg font-semibold">Aucune fenêtre de saisie ouverte.</p>
          <p className="mt-1 text-fg-muted">Tant qu’aucune fenêtre n’est définie pour un semestre, les enseignants saisissent sans limite de dates. Créez une fenêtre pour encadrer la campagne.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {data.windows.map((w) => {
            const rate = w.teacherCount ? Math.round((w.respondentCount / w.teacherCount) * 100) : 0;
            return (
              <li key={w.id}>
                <Card title={`${w.departmentName}, semestre ${w.periodCode}`} headingLevel={2}>
                  <p className="flex flex-wrap items-center gap-3">
                    <StatusBadge tone={WINDOW_STATE_TONE[w.state]}>{WINDOW_STATE_LABEL[w.state]}</StatusBadge>
                    <span>Du {fmtDay(w.opensOn)} au {fmtDay(w.closesOn)}.</span>
                    {w.lockedAt ? <span className="text-fg-muted">Verrouillé{w.lockedByName ? ` par ${w.lockedByName}` : ""}.</span> : null}
                  </p>
                  <p>
                    Participation : <strong>{w.respondentCount} enseignant{w.respondentCount > 1 ? "s" : ""} sur {w.teacherCount}</strong> ({rate} %) ont soumis au moins une contrainte.
                    {` ${w.counts.soumises} demande${w.counts.soumises > 1 ? "s" : ""} à instruire, ${w.counts.transmises} chez le chef, ${w.counts.decidees} décidée${w.counts.decidees > 1 ? "s" : ""}`}
                    {w.counts.apresVerrouillage ? `, dont ${w.counts.apresVerrouillage} déposée${w.counts.apresVerrouillage > 1 ? "s" : ""} après le verrouillage` : ""}.
                  </p>
                  {w.nonRespondents.length ? (
                    <details>
                      <summary className="cursor-pointer font-medium">{w.nonRespondents.length} enseignant{w.nonRespondents.length > 1 ? "s" : ""} sans réponse</summary>
                      <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
                        {w.nonRespondents.map((n) => <li key={n}>{n}</li>)}
                      </ul>
                    </details>
                  ) : <p className="text-fg-muted">Tous les enseignants du département ont répondu.</p>}
                  {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      {!w.lockedAt ? <Button variant="secondary" isDisabled={pending} onPress={() => open({ kind: "EXTEND", window: w })}>Prolonger la fenêtre</Button> : null}
                      {!w.lockedAt ? <Button variant="secondary" isDisabled={pending || w.state === "PLANIFIEE"} onPress={() => setLock(w)}>Verrouiller le jeu de contraintes</Button> : <Button variant="secondary" isDisabled={pending} onPress={() => open({ kind: "UNLOCK", window: w })}>Rouvrir le jeu de contraintes</Button>}
                      {w.nonRespondents.length && !w.lockedAt ? <Button variant="secondary" isDisabled={pending} onPress={() => run(() => remindNonRespondents(w.id))}>Relancer les enseignants sans réponse</Button> : null}
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {canManage && data.missing.length ? (
        <form
          className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-surface p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const [departmentId, periodId] = slot.split("|");
            run(() => createConstraintWindow({ departmentId: departmentId ?? "", periodId: periodId ?? "", opensOn: opens, closesOn: closes }), (r) => r.ok && (setOpens(""), setCloses("")));
          }}
        >
          <h2 className="text-lg font-semibold">Ouvrir une fenêtre de saisie</h2>
          <Select label="Département et semestre" selectedKey={slot} onSelectionChange={(k) => setSlot(String(k))} options={data.missing.map((m) => ({ id: `${m.departmentId}|${m.periodId}`, label: `${m.departmentName}, semestre ${m.periodCode}` }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Ouverture" type="date" isRequired value={opens} onChange={setOpens} isInvalid={!!fieldError(status, "opensOn")} errorMessage={fieldError(status, "opensOn")} />
            <TextField label="Fermeture" type="date" isRequired value={closes} onChange={setCloses} isInvalid={!!fieldError(status, "closesOn")} errorMessage={fieldError(status, "closesOn")} />
          </div>
          <div><Button type="submit" isDisabled={pending}>Créer la fenêtre</Button></div>
          <p className="text-sm text-fg-subtle">Les enseignants du département sont notifiés à la création.</p>
        </form>
      ) : null}

      <Dialog isOpen={!!ask} onOpenChange={(o) => !o && setAsk(null)} title={ask?.kind === "EXTEND" ? "Prolonger la fenêtre de saisie" : "Rouvrir le jeu de contraintes"} size="md">
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ask) return;
              run(() => (ask.kind === "EXTEND" ? extendConstraintWindow(ask.window.id, day, text) : setConstraintWindowLock(ask.window.id, false, text)), (r) => r.ok && close());
            }}
          >
            {ask?.kind === "EXTEND" ? <TextField label={`Nouvelle fermeture (actuellement le ${fmtDay(ask.window.closesOn)})`} type="date" isRequired value={day} onChange={setDay} isInvalid={!!fieldError(status, "closesOn")} errorMessage={fieldError(status, "closesOn")} /> : null}
            <TextArea label="Motif (journalisé)" description="Obligatoire, 10 caractères au minimum. Les enseignants le lisent." isRequired value={text} onChange={setText} isInvalid={!!fieldError(status, "reason")} errorMessage={fieldError(status, "reason")} />
            <StatusMessage status={status} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>Annuler</Button>
              <Button type="submit" isDisabled={pending}>{ask?.kind === "EXTEND" ? "Prolonger" : "Rouvrir"}</Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        isOpen={!!lock}
        onOpenChange={(o) => !o && setLock(null)}
        destructive={false}
        title={`Verrouiller le jeu de contraintes du semestre ${lock?.periodCode ?? ""} ?`}
        description="Plus aucune modification sans réouverture motivée : toute nouvelle demande sera marquée comme déposée après le verrouillage. Les enseignants concernés sont notifiés."
        confirmLabel="Verrouiller"
        onConfirm={() => lock && run(() => setConstraintWindowLock(lock.id, true))}
      />
    </div>
  );
}
