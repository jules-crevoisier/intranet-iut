"use client";

import { ArrowDown, ArrowUp, ListOrdered, Pencil, Plus, Trash2, Link2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, ConfirmDialog, Dialog, EmptyState, Select, StatusBadge, TextField } from "@/ui";
import {
  addProgressionDependency, addProgressionItem, deleteProgressionItem, moveProgressionItem, removeProgressionDependency, updateProgressionItem,
} from "../../actions";
import { SESSION_KIND_LABEL, fmtHours } from "../../lib/labels";
import { fmtDuration } from "../../lib/progression";
import type { CourseDetail } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

type Item = CourseDetail["progression"][number];

const KIND_OPTIONS = ["CM", "TD", "TP", "PTUT", "SAE", "AUTRE"].map((k) => ({ id: k, label: SESSION_KIND_LABEL[k]! }));
const EVAL_OPTIONS = [
  { id: "DS", label: "Devoir surveillé" },
  { id: "CONTROLE_CONTINU", label: "Contrôle continu" },
  { id: "TP_NOTE", label: "TP noté" },
  { id: "ORAL", label: "Oral" },
  { id: "PROJET", label: "Projet" },
  { id: "SAE", label: "SAÉ" },
  { id: "AUTRE", label: "Autre" },
];

export function ProgressionEditor({ course }: { course: CourseDetail }) {
  const { pending, status, run } = useRunner();
  const items = course.progression;
  const editable = course.perms.edit;
  const focusAfter = useRef<{ id: string; dir: "up" | "down" } | null>(null);
  const [edit, setEdit] = useState<Item | "new" | null>(null);
  const [moveItem, setMoveItem] = useState<Item | null>(null);
  const [depItem, setDepItem] = useState<Item | null>(null);
  const [delItem, setDelItem] = useState<Item | null>(null);

  // Après un déplacement, le focus revient sur le bouton utilisé (ou sur son opposé s'il est désactivé).
  useEffect(() => {
    const t = focusAfter.current;
    if (!t) return;
    focusAfter.current = null;
    const first = document.querySelector<HTMLElement>(`[data-move="${t.id}-${t.dir}"]`);
    const other = document.querySelector<HTMLElement>(`[data-move="${t.id}-${t.dir === "up" ? "down" : "up"}"]`);
    (first && !first.hasAttribute("disabled") && first.getAttribute("aria-disabled") !== "true" ? first : other)?.focus();
  }, [items]);

  const total = items.reduce((s, i) => s + i.durationMinutes, 0);
  const expected = course.hours.CM + course.hours.TD + course.hours.TP + course.hours.PTUT;
  const gap = total - expected * 60;
  const w = course.progressionWarnings;

  const move = (item: Item, to: number, dir: "up" | "down") => {
    focusAfter.current = { id: item.id, dir };
    run(() => moveProgressionItem(course.id, item.id, to));
  };

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <section aria-labelledby="bilan" className="flex flex-col gap-1 rounded-lg border border-border bg-surface-muted p-4">
        <h3 id="bilan" className="font-semibold">Durée de la progression contre volume de la matière</h3>
        <p>
          {items.length} séance{items.length > 1 ? "s" : ""}, {fmtDuration(total)} au total pour un volume de {fmtHours(expected)}.{" "}
          {items.length === 0 ? "La progression n’est pas définie." : gap === 0 ? "Les durées correspondent." : gap > 0 ? `Écart : ${fmtDuration(gap)} en trop.` : `Écart : ${fmtDuration(-gap)} manquantes.`}
        </p>
        {w.cycle ? (
          <p className="font-medium text-danger-fg">
            Erreur : dépendance circulaire ({w.cycle.map((id) => `« ${items.find((i) => i.id === id)?.title ?? id} »`).join(" puis ")}). Retirez un des prérequis.
          </p>
        ) : null}
        {w.order.map((o, k) => (
          <p key={k} className="font-medium text-warning-fg">
            Avertissement : « {o.itemTitle} » est placée avant son prérequis « {o.prerequisiteTitle} ».
          </p>
        ))}
      </section>

      <div role="status" aria-live="polite" className="min-h-6">
        <StatusMessage status={status} />
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState icon={ListOrdered} title="Progression non définie" description="Ajoutez les séances prévues dans l’ordre : cours, travaux dirigés, travaux pratiques et évaluations." />
        </div>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Séances de la progression, dans l’ordre">
          {items.map((it, idx) => (
            <li key={it.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">
                  <span className="sr-only">Séance </span>
                  {it.position}. {it.title}
                </span>
                <StatusBadge tone={it.isEvaluation ? "warning" : "neutral"}>{SESSION_KIND_LABEL[it.kind] ?? it.kind}</StatusBadge>
                <span className="text-fg-muted">{fmtDuration(it.durationMinutes)}</span>
                {it.isEvaluation && it.evaluationKind ? <span className="text-fg-muted">Forme : {EVAL_OPTIONS.find((o) => o.id === it.evaluationKind)?.label ?? it.evaluationKind}</span> : null}
              </div>
              {it.prerequisites.length ? (
                <ul className="flex flex-wrap items-center gap-2 text-sm">
                  <li className="text-fg-muted">Prérequis :</li>
                  {it.prerequisites.map((p) => (
                    <li key={p.depId} className="flex items-center gap-1 rounded-md bg-surface-muted pl-2">
                      {p.label}
                      {editable ? (
                        <Button variant="ghost" className="min-h-9 px-2" aria-label={`Retirer le prérequis ${p.label} de « ${it.title} »`} isDisabled={pending} onPress={() => run(() => removeProgressionDependency(course.id, p.depId))}>
                          <X aria-hidden />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {editable ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" data-move={`${it.id}-up`} aria-label={`Monter la séance « ${it.title} »`} isDisabled={pending || idx === 0} onPress={() => move(it, it.position - 1, "up")}>
                    <ArrowUp aria-hidden /> Monter
                  </Button>
                  <Button variant="secondary" data-move={`${it.id}-down`} aria-label={`Descendre la séance « ${it.title} »`} isDisabled={pending || idx === items.length - 1} onPress={() => move(it, it.position + 1, "down")}>
                    <ArrowDown aria-hidden /> Descendre
                  </Button>
                  <Button variant="ghost" aria-label={`Déplacer la séance « ${it.title} » à la position…`} isDisabled={pending} onPress={() => setMoveItem(it)}>Déplacer à la position…</Button>
                  <Button variant="ghost" aria-label={`Modifier la séance « ${it.title} »`} isDisabled={pending} onPress={() => setEdit(it)}><Pencil aria-hidden /> Modifier</Button>
                  <Button variant="ghost" aria-label={`Prérequis de la séance « ${it.title} »`} isDisabled={pending || items.length < 2} onPress={() => setDepItem(it)}><Link2 aria-hidden /> Ajouter un prérequis</Button>
                  <Button variant="ghost" aria-label={`Supprimer la séance « ${it.title} »`} isDisabled={pending} onPress={() => setDelItem(it)}><Trash2 aria-hidden /> Supprimer</Button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      {editable ? (
        <div><Button isDisabled={pending} onPress={() => setEdit("new")}><Plus aria-hidden /> Ajouter une séance</Button></div>
      ) : (
        <p className="text-fg-muted">{course.perms.reason ?? "Vous ne pouvez pas modifier la progression de cette matière."}</p>
      )}

      {edit ? <ItemDialog key={edit === "new" ? "new" : edit.id} course={course} item={edit === "new" ? null : edit} onClose={() => setEdit(null)} /> : null}
      {moveItem ? <MoveDialog item={moveItem} count={items.length} onClose={() => setMoveItem(null)} onMove={(pos) => { setMoveItem(null); focusAfter.current = { id: moveItem.id, dir: pos < moveItem.position ? "up" : "down" }; run(() => moveProgressionItem(course.id, moveItem.id, pos)); }} /> : null}
      {depItem ? <DepDialog item={depItem} items={items} onClose={() => setDepItem(null)} onAdd={(pre) => { setDepItem(null); run(() => addProgressionDependency(course.id, depItem.id, pre)); }} /> : null}
      <ConfirmDialog
        isOpen={!!delItem}
        onOpenChange={(o) => !o && setDelItem(null)}
        title="Supprimer cette séance ?"
        description={delItem ? `La séance « ${delItem.title} » et ses dépendances seront supprimées. Les rangs suivants sont renumérotés.` : ""}
        confirmLabel="Supprimer la séance"
        onConfirm={() => delItem && run(() => deleteProgressionItem(course.id, delItem.id))}
      />
    </div>
  );
}

function MoveDialog({ item, count, onClose, onMove }: { item: Item; count: number; onClose: () => void; onMove: (pos: number) => void }) {
  const [pos, setPos] = useState(String(item.position));
  const n = Number(pos);
  const invalid = !Number.isInteger(n) || n < 1 || n > count;
  return (
    <Dialog isOpen onOpenChange={(o) => !o && onClose()} title="Déplacer à la position…" description={`Séance « ${item.title} », actuellement en position ${item.position} sur ${count}.`} size="sm">
      {({ close }) => (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!invalid) onMove(n); }}>
          <TextField label={`Nouvelle position (de 1 à ${count})`} inputMode="numeric" isRequired value={pos} onChange={setPos} isInvalid={invalid} errorMessage={`Indiquez un nombre entier de 1 à ${count}.`} autoFocus />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onPress={close}>Annuler</Button>
            <Button type="submit" isDisabled={invalid}>Déplacer</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function DepDialog({ item, items, onClose, onAdd }: { item: Item; items: Item[]; onClose: () => void; onAdd: (prerequisiteId: string) => void }) {
  const existing = new Set(item.prerequisites.map((p) => p.itemId));
  const options = items.filter((i) => i.id !== item.id && !existing.has(i.id)).map((i) => ({ id: i.id, label: `${i.position}. ${i.title}` }));
  const [pre, setPre] = useState<string | null>(null);
  return (
    <Dialog isOpen onOpenChange={(o) => !o && onClose()} title="Ajouter un prérequis" description={`Séance qui doit avoir eu lieu avant « ${item.title} ». Une dépendance circulaire est refusée.`} size="sm">
      {({ close }) => (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (pre) onAdd(pre); }}>
          {options.length === 0 ? <p className="text-fg-muted">Toutes les autres séances sont déjà des prérequis.</p> : <Select label="Séance prérequise" isRequired options={options} selectedKey={pre} onSelectionChange={(k) => setPre(String(k))} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onPress={close}>Annuler</Button>
            <Button type="submit" isDisabled={!pre}>Ajouter le prérequis</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function ItemDialog({ course, item, onClose }: { course: CourseDetail; item: Item | null; onClose: () => void }) {
  const { pending, status, run } = useRunner();
  const [title, setTitle] = useState(item?.title ?? "");
  const [kind, setKind] = useState(item && item.kind !== "EVALUATION" ? item.kind : "TD");
  const [duration, setDuration] = useState(String(item?.durationMinutes ?? course.sessionMinutes));
  const [isEval, setIsEval] = useState(item?.isEvaluation ?? false);
  const [evalKind, setEvalKind] = useState(item?.evaluationKind ?? "DS");
  const err = (k: string) => fieldError(status, k);
  return (
    <Dialog isOpen onOpenChange={(o) => !o && onClose()} title={item ? "Modifier la séance" : "Ajouter une séance"} description={item ? undefined : "La séance est ajoutée à la fin de la progression ; vous pourrez ensuite la déplacer."} size="md">
      {({ close }) => (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const input = { title, kind, durationMinutes: duration, isEvaluation: isEval, evaluationKind: isEval ? evalKind : undefined };
            run(() => (item ? updateProgressionItem(course.id, item.id, input) : addProgressionItem(course.id, input)), (r) => r.ok && close());
          }}
        >
          <TextField label="Titre de la séance" isRequired value={title} onChange={setTitle} isInvalid={!!err("title")} errorMessage={err("title")} autoFocus />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type de séance" options={KIND_OPTIONS} selectedKey={kind} onSelectionChange={(k) => setKind(String(k))} isDisabled={isEval} description={isEval ? "Une évaluation a son propre type." : undefined} errorMessage={err("kind")} />
            <TextField label="Durée (minutes)" inputMode="numeric" isRequired value={duration} onChange={setDuration} isInvalid={!!err("durationMinutes")} errorMessage={err("durationMinutes")} />
          </div>
          <Checkbox isSelected={isEval} onChange={setIsEval}>Cette séance est une évaluation</Checkbox>
          {isEval ? <Select label="Forme de l’évaluation" options={EVAL_OPTIONS} selectedKey={evalKind} onSelectionChange={(k) => setEvalKind(String(k))} errorMessage={err("evaluationKind")} /> : null}
          <StatusMessage status={status} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onPress={close}>Annuler</Button>
            <Button type="submit" isDisabled={pending}>{item ? "Enregistrer" : "Ajouter la séance"}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
