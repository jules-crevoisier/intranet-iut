"use client";

import { Clock, GraduationCap, Layers, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Input, TextField as AriaTextField, Label } from "react-aria-components";
import { Button, TextField } from "@/ui";
import { cn } from "@/ui/cn";
import { IconChip } from "@/ui/IconChip";
import { updateCourseInfo } from "../../actions";
import type { CourseDetail } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

const s = (n: number) => String(n).replace(".", ",");
const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

const TYPES = [
  { key: "hoursCm", label: "CM", long: "Cours magistral", tile: "bg-tint-violet text-tint-violet-fg", groups: null },
  { key: "hoursTd", label: "TD", long: "Travaux dirigés", tile: "bg-tint-sky text-tint-sky-fg", groups: "groupsTd" },
  { key: "hoursTp", label: "TP", long: "Travaux pratiques", tile: "bg-tint-mint text-tint-mint-fg", groups: "groupsTp" },
  { key: "hoursPtut", label: "PTUT", long: "Projet tutoré", tile: "bg-tint-sand text-tint-sand-fg", groups: null },
] as const;

/** Section numérotée de la fiche : un titre, une phrase qui dit à quoi elle sert, puis les champs. */
function Section({ n, title, help, icon, solid, children }: { n: number; title: string; help: string; icon: typeof Clock; solid: string; children: ReactNode }) {
  const id = `fiche-section-${n}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 md:p-6">
      <div className="flex items-start gap-3">
        <IconChip icon={icon} solid={solid} />
        <div className="flex flex-col gap-0.5">
          <h3 id={id} className="text-lg font-bold">
            <span className="sr-only">Étape {n} : </span>
            {title}
          </h3>
          <p className="text-fg-muted">{help}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** Champ numérique court avec son unité affichée à droite. */
function NumberField({ label, unit, value, onChange, readOnly, error, className, wideUnit }: { wideUnit?: boolean; label: string; unit: string; value: string; onChange: (v: string) => void; readOnly: boolean; error?: string; className?: string }) {
  return (
    <AriaTextField value={value} onChange={onChange} isReadOnly={readOnly} isInvalid={!!error} inputMode="decimal" className={cn("flex flex-col gap-1", className)}>
      <Label className="text-sm font-semibold">{label}</Label>
      <span className="flex items-center gap-2">
        <Input className="h-11 w-20 rounded-md border border-border-input bg-bg px-3 text-right text-lg font-bold tabular-nums outline-none read-only:border-transparent read-only:bg-transparent read-only:px-0 read-only:text-left data-[invalid]:border-danger" />
        <span className={cn("font-semibold", wideUnit && "min-w-[7.5rem]")}>{unit}</span>
      </span>
      {error ? <span className="text-sm font-medium text-danger-fg">{error}</span> : null}
    </AriaTextField>
  );
}

/** Informations de la fiche : intitulé, volumes, séance, groupes, coefficients par UE. Lecture seule si la fiche n'est pas modifiable. */
export function InfoForm({ course }: { course: CourseDetail }) {
  const { pending, status, run } = useRunner();
  const ro = !course.perms.edit;
  const [title, setTitle] = useState(course.title);
  const [v, setV] = useState({ hoursCm: s(course.hours.CM), hoursTd: s(course.hours.TD), hoursTp: s(course.hours.TP), hoursPtut: s(course.hours.PTUT), sessionMinutes: String(course.sessionMinutes), groupsTd: String(course.groupsTd), groupsTp: String(course.groupsTp) });
  const [coefs, setCoefs] = useState<Record<string, string>>(Object.fromEntries(course.coefficients.map((c) => [c.teachingUnitId, c.coefficient == null ? "" : s(c.coefficient)])));
  const set = (k: keyof typeof v) => (val: string) => setV((x) => ({ ...x, [k]: val }));
  const err = (k: string) => fieldError(status, k);

  const total = TYPES.reduce((acc, t) => acc + num(v[t.key]), 0);
  const minutes = num(v.sessionMinutes) || 90;
  const sessionsOf = (h: number) => Math.ceil((h * 60) / minutes);
  const counted = course.coefficients.filter((c) => (coefs[c.teachingUnitId] ?? "").trim() !== "");

  return (
    <form
      className="flex max-w-5xl flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateCourseInfo(course.id, { title, ...v, coefficients: course.coefficients.map((c) => ({ teachingUnitId: c.teachingUnitId, coefficient: coefs[c.teachingUnitId] ?? "" })) }));
      }}
    >
      {/* Résumé : ce qu'on doit comprendre au premier coup d'œil. */}
      <section aria-label="Résumé de la matière" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col justify-center rounded-lg bg-band p-4 text-white">
          <span className="text-[2rem] font-extrabold leading-none tabular-nums">{fmt(total)} h</span>
          <span className="mt-1 font-semibold">au total pour un étudiant</span>
        </div>
        {TYPES.map((t) => {
          const h = num(v[t.key]);
          const g = t.groups ? num(v[t.groups]) : 0;
          return (
            <div key={t.key} className={cn("flex flex-col gap-1 rounded-lg p-4", t.tile)}>
              <span className="text-sm font-bold">
                {t.label} <span className="font-medium">· {t.long}</span>
              </span>
              <span className="text-2xl font-extrabold leading-tight text-fg tabular-nums">{fmt(h)} h</span>
              <span className="text-sm font-medium">
                {h === 0 ? "Aucune séance" : `${sessionsOf(h)} séance${sessionsOf(h) > 1 ? "s" : ""}${t.groups ? `, ${fmt(g)} groupe${g > 1 ? "s" : ""}` : ""}`}
              </span>
            </div>
          );
        })}
      </section>

      <Section n={1} title="Identité de la matière" help="Ces informations viennent du référentiel. Seul l’intitulé peut être modifié." icon={GraduationCap} solid="bg-[#5b3ae0]">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-fg-muted">Code</dt><dd className="font-bold">{course.code}</dd></div>
          <div><dt className="text-sm text-fg-muted">Semestre et année</dt><dd className="font-bold">{course.periodCode}, {course.yearLabel}</dd></div>
          <div><dt className="text-sm text-fg-muted">Parcours</dt><dd className="font-bold">{course.programCode} – {course.programName}</dd></div>
          <div><dt className="text-sm text-fg-muted">Département</dt><dd className="font-bold">{course.departmentName}</dd></div>
        </dl>
        <TextField label="Intitulé" isRequired value={title} onChange={setTitle} isReadOnly={ro} isInvalid={!!err("title")} errorMessage={err("title")} className="max-w-xl" />
      </Section>

      <Section n={2} title="Heures prévues par la maquette" help="Le nombre d’heures qu’un étudiant suit dans chaque type de cours. Mettre 0 si le type n’existe pas pour cette matière." icon={Clock} solid="bg-[#1a64b8]">
        <div className="flex flex-wrap gap-x-10 gap-y-4">
          {TYPES.map((t) => (
            <NumberField key={t.key} label={`${t.label} (${t.long.toLowerCase()})`} unit="h" value={v[t.key]} onChange={set(t.key)} readOnly={ro} error={err(t.key)} />
          ))}
        </div>
      </Section>

      <Section n={3} title="Séances et groupes" help="La durée d’une séance sert à calculer le nombre de séances à placer dans l’emploi du temps. Le nombre de groupes dit combien de fois chaque TD ou TP est répété." icon={Users} solid="bg-[#0f7a4a]">
        <div className="flex flex-wrap gap-x-10 gap-y-4">
          <NumberField label="Durée d’une séance" unit="minutes" value={v.sessionMinutes} onChange={set("sessionMinutes")} readOnly={ro} error={err("sessionMinutes")} />
          <NumberField label="Groupes de TD" unit="groupes" value={v.groupsTd} onChange={set("groupsTd")} readOnly={ro} error={err("groupsTd")} />
          <NumberField label="Groupes de TP" unit="groupes" value={v.groupsTp} onChange={set("groupsTp")} readOnly={ro} error={err("groupsTp")} />
        </div>
        <p className="rounded-md bg-surface-muted px-4 py-3">
          Soit <strong>{sessionsOf(num(v.hoursTd)) * num(v.groupsTd) + sessionsOf(num(v.hoursTp)) * num(v.groupsTp) + sessionsOf(num(v.hoursCm))} séances</strong> à placer dans l’emploi du temps pour toute la promotion.
        </p>
      </Section>

      <Section n={4} title="Coefficients par UE" help="Indiquez le poids de la matière dans chaque unité d’enseignement. Laissez vide si elle ne compte pas dans cette UE." icon={Layers} solid="bg-[#b8275e]">
        {course.coefficients.length === 0 ? (
          <p className="text-fg-muted">Aucune UE n’est définie pour ce parcours et ce semestre dans le référentiel.</p>
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-border">
              {course.coefficients.map((c) => (
                <li key={c.teachingUnitId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 flex-col">
                    <span className="font-bold">{c.name}</span>
                    <span className="text-sm text-fg-muted">{c.code}{c.competency ? `, compétence ${c.competency}` : ""}</span>
                  </div>
                  <NumberField
                    label={`Coefficient`}
                    unit={(coefs[c.teachingUnitId] ?? "").trim() === "" ? "ne compte pas" : "compte"}
                    value={coefs[c.teachingUnitId] ?? ""}
                    onChange={(val) => setCoefs((x) => ({ ...x, [c.teachingUnitId]: val }))}
                    readOnly={ro}
                    error={err(`coef-${c.teachingUnitId}`)}
                    wideUnit
                    className="sm:flex-row sm:items-center sm:gap-3 [&>label]:sr-only"
                  />
                </li>
              ))}
            </ul>
            <p className="text-sm font-medium text-fg-muted">
              La matière compte dans {counted.length} UE sur {course.coefficients.length}.
            </p>
          </>
        )}
      </Section>

      {ro ? null : (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface px-5 py-3">
          <Button type="submit" variant="primary" isDisabled={pending}>
            Enregistrer la fiche
          </Button>
          <StatusMessage status={status} />
        </div>
      )}
    </form>
  );
}
