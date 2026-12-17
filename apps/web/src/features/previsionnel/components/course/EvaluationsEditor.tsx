"use client";

import NextLink from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog, Dialog, Select, StatusBadge, TextField } from "@/ui";
import { createEvaluation, deleteEvaluation, updateEvaluation } from "../../actions";
import { EVALUATION_KIND_LABEL, fmtNumber } from "../../lib/labels";
import { fmtDay } from "../../lib/windows";
import type { CourseDetail, EvaluationView } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

const NONE = "none";

/** Écran 7 : évaluations prévues d'une matière (forme, date, poids, barème, groupe), confrontées à la progression. */
export function EvaluationsEditor({ course }: { course: CourseDetail }) {
  const { pending, status, run } = useRunner();
  const editable = course.perms.evaluate;
  const [edit, setEdit] = useState<EvaluationView | "new" | null>(null);
  const [del, setDel] = useState<EvaluationView | null>(null);
  const totalWeight = course.evaluations.reduce((s, e) => s + e.weight, 0);
  const planned = course.plannedEvaluationItems.length;
  const missing = planned - course.evaluations.length;

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <section aria-labelledby="eval-etat" className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4">
        <h3 id="eval-etat" className="font-semibold">Évaluations de la matière</h3>
        <p role="status" aria-live="polite">
          {course.evaluations.length} évaluation{course.evaluations.length > 1 ? "s" : ""} déclarée{course.evaluations.length > 1 ? "s" : ""}, {planned} séance{planned > 1 ? "s" : ""} d’évaluation dans la progression.
          {missing > 0 ? ` Il manque ${missing} évaluation${missing > 1 ? "s" : ""} à déclarer pour couvrir la progression.` : ""}
          {missing < 0 ? ` ${-missing} évaluation${-missing > 1 ? "s" : ""} sans séance dédiée dans la progression.` : ""}
        </p>
        {!editable ? <p className="text-fg-muted">{course.perms.reason ?? "Vous ne pouvez pas modifier les évaluations de cette matière."}</p> : null}
      </section>

      {course.evaluations.length === 0 ? (
        <p className="text-fg-muted">Aucune évaluation prévue pour l’instant.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {course.evaluations.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">{e.title}</span>
                <StatusBadge tone="neutral">{EVALUATION_KIND_LABEL[e.kind] ?? e.kind}</StatusBadge>
                <StatusBadge tone={e.published ? "success" : "neutral"}>{e.published ? "Notes publiées" : "Notes non publiées"}</StatusBadge>
              </div>
              <p className="text-fg-muted">
                {e.date ? `Le ${fmtDay(e.date)}` : "Date à fixer"}. Poids {fmtNumber(e.weight, 2)}
                {totalWeight > 0 ? ` (${Math.round((e.weight / totalWeight) * 100)} % de la matière)` : ""}, barème sur {fmtNumber(e.maxScore, 2)}.
                {` ${e.groupName ? `Groupe ${e.groupName}.` : "Toute la promotion."}`}
                {` ${e.gradeCount} note${e.gradeCount > 1 ? "s" : ""} saisie${e.gradeCount > 1 ? "s" : ""}`}
                {e.makeUpCount ? `, ${e.makeUpCount} rattrapage${e.makeUpCount > 1 ? "s" : ""}` : ""}.
              </p>
              <div className="flex flex-wrap gap-2">
                <NextLink href={`/scolarite/notes/${e.id}`} className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-[3px] md:min-h-6">Saisir ou consulter les notes</NextLink>
                {editable ? (
                  <>
                    <Button variant="secondary" aria-label={`Modifier l’évaluation ${e.title}`} isDisabled={pending} onPress={() => setEdit(e)}><Pencil aria-hidden /> Modifier</Button>
                    <Button variant="ghost" aria-label={`Supprimer l’évaluation ${e.title}`} isDisabled={pending || e.gradeCount > 0} onPress={() => setDel(e)}><Trash2 aria-hidden /> Supprimer</Button>
                  </>
                ) : null}
              </div>
              {editable && e.gradeCount > 0 ? <p className="text-sm text-fg-subtle">Des notes existent : l’évaluation ne peut plus être supprimée.</p> : null}
            </li>
          ))}
        </ul>
      )}

      {course.plannedEvaluationItems.length ? (
        <section aria-labelledby="eval-prog" className="flex flex-col gap-2">
          <h3 id="eval-prog" className="font-semibold">Séances d’évaluation de la progression</h3>
          <ul className="flex flex-col gap-1">
            {course.plannedEvaluationItems.map((i) => (
              <li key={i.id}>{i.position}. {i.title}{i.evaluationKind ? `, ${EVALUATION_KIND_LABEL[i.evaluationKind] ?? i.evaluationKind}` : ""}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <StatusMessage status={status} />
      {editable ? <div><Button isDisabled={pending} onPress={() => setEdit("new")}>Ajouter une évaluation</Button></div> : null}

      {edit ? <EvaluationDialog course={course} evaluation={edit === "new" ? null : edit} onClose={() => setEdit(null)} /> : null}
      <ConfirmDialog
        isOpen={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Supprimer l’évaluation « ${del?.title ?? ""} » ?`}
        description="Elle n’a aucune note : la suppression est définitive et journalisée."
        confirmLabel="Supprimer"
        onConfirm={() => del && run(() => deleteEvaluation(course.id, del.id))}
      />
    </div>
  );
}

function EvaluationDialog({ course, evaluation, onClose }: { course: CourseDetail; evaluation: EvaluationView | null; onClose: () => void }) {
  const { pending, status, run } = useRunner();
  const [title, setTitle] = useState(evaluation?.title ?? "");
  const [kind, setKind] = useState(evaluation?.kind ?? "DS");
  const [date, setDate] = useState(evaluation?.date?.slice(0, 10) ?? "");
  const [weight, setWeight] = useState(evaluation ? String(evaluation.weight).replace(".", ",") : "1");
  const [maxScore, setMaxScore] = useState(evaluation ? String(evaluation.maxScore).replace(".", ",") : "20");
  const [groupId, setGroupId] = useState(evaluation?.groupId ?? NONE);
  const err = (f: string) => fieldError(status, f);
  const locked = !!evaluation && evaluation.gradeCount > 0;
  return (
    <Dialog isOpen onOpenChange={(o) => !o && onClose()} title={evaluation ? "Modifier l’évaluation" : "Ajouter une évaluation"} size="md">
      {({ close }) => (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const input = { title, kind, date, weight, maxScore, groupId: groupId === NONE ? "" : groupId };
            run(() => (evaluation ? updateEvaluation(course.id, evaluation.id, input) : createEvaluation(course.id, input)), (r) => r.ok && close());
          }}
        >
          <TextField label="Intitulé" isRequired value={title} onChange={setTitle} isInvalid={!!err("title")} errorMessage={err("title")} />
          <Select label="Forme" selectedKey={kind} onSelectionChange={(k) => setKind(String(k))} options={Object.entries(EVALUATION_KIND_LABEL).map(([id, label]) => ({ id, label }))} errorMessage={err("kind")} />
          <TextField label="Date visée" description={`Dans le semestre, du ${fmtDay(course.period.startsOn)} au ${fmtDay(course.period.endsOn)}. Laisser vide si elle n’est pas fixée.`} type="date" value={date} onChange={setDate} isInvalid={!!err("date")} errorMessage={err("date")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Poids" inputMode="decimal" value={weight} onChange={setWeight} isInvalid={!!err("weight")} errorMessage={err("weight")} />
            <TextField label="Barème (sur)" inputMode="decimal" value={maxScore} onChange={setMaxScore} isReadOnly={locked} description={locked ? "Figé : des notes sont saisies." : undefined} isInvalid={!!err("maxScore")} errorMessage={err("maxScore")} />
          </div>
          <Select label="Groupe évalué" selectedKey={groupId} onSelectionChange={(k) => setGroupId(String(k))} options={[{ id: NONE, label: "Toute la promotion" }, ...course.groups.map((g) => ({ id: g.id, label: g.name }))]} errorMessage={err("groupId")} />
          <StatusMessage status={status} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onPress={close}>Annuler</Button>
            <Button type="submit" isDisabled={pending}>{evaluation ? "Enregistrer" : "Ajouter l’évaluation"}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
