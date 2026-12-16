"use client";

import { useState } from "react";
import { Button, TextField } from "@/ui";
import { updateCourseInfo } from "../../actions";
import type { CourseDetail } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

const s = (n: number) => String(n).replace(".", ",");

/** Informations de la fiche : intitulé, volumes, séance, groupes, coefficients par UE. Lecture seule si la fiche n'est pas modifiable. */
export function InfoForm({ course }: { course: CourseDetail }) {
  const { pending, status, run } = useRunner();
  const ro = !course.perms.edit;
  const [title, setTitle] = useState(course.title);
  const [v, setV] = useState({ hoursCm: s(course.hours.CM), hoursTd: s(course.hours.TD), hoursTp: s(course.hours.TP), hoursPtut: s(course.hours.PTUT), sessionMinutes: String(course.sessionMinutes), groupsTd: String(course.groupsTd), groupsTp: String(course.groupsTp) });
  const [coefs, setCoefs] = useState<Record<string, string>>(Object.fromEntries(course.coefficients.map((c) => [c.teachingUnitId, c.coefficient == null ? "" : s(c.coefficient)])));
  const set = (k: keyof typeof v) => (val: string) => setV((x) => ({ ...x, [k]: val }));
  const err = (k: string) => fieldError(status, k);

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateCourseInfo(course.id, { title, ...v, coefficients: course.coefficients.map((c) => ({ teachingUnitId: c.teachingUnitId, coefficient: coefs[c.teachingUnitId] ?? "" })) }));
      }}
    >
      <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
        <div><dt className="text-fg-subtle">Code</dt><dd className="font-medium">{course.code}</dd></div>
        <div><dt className="text-fg-subtle">Semestre et année</dt><dd className="font-medium">{course.periodCode}, {course.yearLabel}</dd></div>
        <div><dt className="text-fg-subtle">Parcours</dt><dd className="font-medium">{course.programCode} – {course.programName}</dd></div>
        <div><dt className="text-fg-subtle">Département</dt><dd className="font-medium">{course.departmentName}</dd></div>
      </dl>

      <TextField label="Intitulé" isRequired value={title} onChange={setTitle} isReadOnly={ro} isInvalid={!!err("title")} errorMessage={err("title")} />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">Volumes de la maquette, en heures</legend>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <TextField label="CM" inputMode="decimal" value={v.hoursCm} onChange={set("hoursCm")} isReadOnly={ro} isInvalid={!!err("hoursCm")} errorMessage={err("hoursCm")} />
          <TextField label="TD" inputMode="decimal" value={v.hoursTd} onChange={set("hoursTd")} isReadOnly={ro} isInvalid={!!err("hoursTd")} errorMessage={err("hoursTd")} />
          <TextField label="TP" inputMode="decimal" value={v.hoursTp} onChange={set("hoursTp")} isReadOnly={ro} isInvalid={!!err("hoursTp")} errorMessage={err("hoursTp")} />
          <TextField label="PTUT" inputMode="decimal" value={v.hoursPtut} onChange={set("hoursPtut")} isReadOnly={ro} isInvalid={!!err("hoursPtut")} errorMessage={err("hoursPtut")} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">Séances et groupes</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Durée d’une séance (minutes)" description="90 minutes par défaut" inputMode="numeric" value={v.sessionMinutes} onChange={set("sessionMinutes")} isReadOnly={ro} isInvalid={!!err("sessionMinutes")} errorMessage={err("sessionMinutes")} />
          <TextField label="Groupes de TD" inputMode="numeric" value={v.groupsTd} onChange={set("groupsTd")} isReadOnly={ro} isInvalid={!!err("groupsTd")} errorMessage={err("groupsTd")} />
          <TextField label="Groupes de TP" inputMode="numeric" value={v.groupsTp} onChange={set("groupsTp")} isReadOnly={ro} isInvalid={!!err("groupsTp")} errorMessage={err("groupsTp")} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">UE et compétences visées, avec coefficients</legend>
        {course.coefficients.length === 0 ? (
          <p className="text-fg-muted">Aucune UE n’est définie pour ce parcours et ce semestre dans le référentiel.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {course.coefficients.map((c) => (
              <TextField
                key={c.teachingUnitId}
                label={`${c.code} – ${c.name}`}
                description={c.competency ? `Compétence ${c.competency}. Laisser vide si la matière ne compte pas dans cette UE.` : "Laisser vide si la matière ne compte pas dans cette UE."}
                inputMode="decimal"
                value={coefs[c.teachingUnitId] ?? ""}
                onChange={(val) => setCoefs((x) => ({ ...x, [c.teachingUnitId]: val }))}
                isReadOnly={ro}
                isInvalid={!!err(`coef-${c.teachingUnitId}`)}
                errorMessage={err(`coef-${c.teachingUnitId}`)}
              />
            ))}
          </div>
        )}
      </fieldset>

      {ro ? null : (
        <div className="flex flex-col gap-2">
          <div><Button type="submit" isDisabled={pending}>Enregistrer les informations</Button></div>
          <StatusMessage status={status} />
        </div>
      )}
    </form>
  );
}
