"use client";

import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Checkbox, ComboBox, IconButton, StatusIcon, TextField } from "@/ui";
import { saveCourseStaff } from "../../actions";
import { TEACHING_TYPES, fmtHours } from "../../lib/labels";
import type { CourseDetail } from "../../server/course-detail";
import { fieldError, StatusMessage, useRunner } from "../useRunner";

interface Row {
  teacherId: string;
  name: string;
  otherDepartment: string | null;
  lead: boolean;
  hoursCm: string;
  hoursTd: string;
  hoursTp: string;
  hoursPtut: string;
  groupsTd: string;
  groupsTp: string;
  coTeaching: boolean;
  coTeachingShare: string;
}

const s = (n: number) => (n ? String(n).replace(".", ",") : "0");
const n = (v: string) => Number(v.replace(",", ".")) || 0;

/** Équipe pédagogique : un bloc par intervenant, écart entre heures réparties et volume affiché en texte et en direct. */
export function StaffEditor({ course }: { course: CourseDetail }) {
  const { pending, status, run } = useRunner();
  const editable = course.perms.distribute;
  const [rows, setRows] = useState<Row[]>(
    course.staff.map((t) => ({
      teacherId: t.teacherId, name: t.name, otherDepartment: t.otherDepartment, lead: t.lead,
      hoursCm: s(t.hours.CM), hoursTd: s(t.hours.TD), hoursTp: s(t.hours.TP), hoursPtut: s(t.hours.PTUT),
      groupsTd: String(t.groupsTd), groupsTp: String(t.groupsTp),
      coTeaching: t.coTeaching, coTeachingShare: s(t.coTeachingShare),
    })),
  );
  const [input, setInput] = useState("");

  const options = useMemo(
    () => course.directory.filter((d) => !rows.some((r) => r.teacherId === d.id)).map((d) => ({ id: d.id, label: `${d.name} (${d.code})${d.otherDepartment && d.department ? ` – ${d.department}` : ""}` })),
    [course.directory, rows],
  );

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const setLead = (i: number, lead: boolean) => setRows((rs) => rs.map((r, k) => ({ ...r, lead: k === i ? lead : lead ? false : r.lead })));

  const sums = { CM: 0, TD: 0, TP: 0, PTUT: 0 };
  for (const r of rows) {
    sums.CM += n(r.hoursCm);
    sums.TD += n(r.hoursTd);
    sums.TP += n(r.hoursTp);
    sums.PTUT += n(r.hoursPtut);
  }
  const gaps = TEACHING_TYPES.map((t) => ({ t, expected: course.hours[t], done: Math.round(sums[t] * 100) / 100, gap: Math.round((course.hours[t] - sums[t]) * 100) / 100 })).filter((g) => g.expected > 0 || g.done > 0);

  return (
    <form
      className="flex max-w-4xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCourseStaff(course.id, rows.map((r) => ({ teacherId: r.teacherId, lead: r.lead, hoursCm: r.hoursCm, hoursTd: r.hoursTd, hoursTp: r.hoursTp, hoursPtut: r.hoursPtut, groupsTd: r.groupsTd, groupsTp: r.groupsTp, coTeaching: r.coTeaching, coTeachingShare: r.coTeachingShare }))));
      }}
    >
      <section aria-labelledby="ecart" className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4">
        <h3 id="ecart" className="font-semibold">Heures réparties contre heures attendues</h3>
        <ul className="flex flex-col gap-1" role="status" aria-live="polite">
          {gaps.map((g) => (
            <li key={g.t} className="flex items-center gap-2">
              <StatusIcon tone={g.gap === 0 ? "success" : "warning"} className="size-4" />
              <span>
                {g.t} : {fmtHours(g.done)} réparties sur {fmtHours(g.expected)} attendues
                {g.gap === 0 ? ", écart nul." : g.gap > 0 ? `, ${fmtHours(g.gap)} non réparties.` : `, ${fmtHours(-g.gap)} de trop.`}
              </span>
            </li>
          ))}
          {gaps.length === 0 ? <li>Aucun volume dans la matière.</li> : null}
        </ul>
      </section>

      {rows.length === 0 ? <p className="text-fg-muted">Aucun intervenant. Ajoutez le responsable de la matière puis répartissez les heures.</p> : null}

      {rows.map((r, i) => (
        <fieldset key={r.teacherId} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" disabled={!editable}>
          <legend className="px-1 font-semibold">
            {r.name}
            {r.otherDepartment ? <span className="font-normal text-fg-muted"> (département : {r.otherDepartment})</span> : null}
          </legend>
          {fieldError(status, `row-${i}`) ? <p className="font-medium text-danger-fg">{fieldError(status, `row-${i}`)}</p> : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Checkbox isSelected={r.lead} onChange={(v) => setLead(i, v)} isDisabled={!editable}>Responsable de la matière</Checkbox>
            {editable ? <IconButton label={`Retirer ${r.name} de l’équipe`} icon={<Trash2 aria-hidden />} onPress={() => setRows((rs) => rs.filter((_, k) => k !== i))} /> : null}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <TextField label="CM (h)" inputMode="decimal" value={r.hoursCm} onChange={(v) => update(i, { hoursCm: v })} isReadOnly={!editable} />
            <TextField label="TD (h)" inputMode="decimal" value={r.hoursTd} onChange={(v) => update(i, { hoursTd: v })} isReadOnly={!editable} />
            <TextField label="TP (h)" inputMode="decimal" value={r.hoursTp} onChange={(v) => update(i, { hoursTp: v })} isReadOnly={!editable} />
            <TextField label="PTUT (h)" inputMode="decimal" value={r.hoursPtut} onChange={(v) => update(i, { hoursPtut: v })} isReadOnly={!editable} />
            <TextField label="Groupes de TD" inputMode="numeric" value={r.groupsTd} onChange={(v) => update(i, { groupsTd: v })} isReadOnly={!editable} />
            <TextField label="Groupes de TP" inputMode="numeric" value={r.groupsTp} onChange={(v) => update(i, { groupsTp: v })} isReadOnly={!editable} />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <Checkbox isSelected={r.coTeaching} onChange={(v) => update(i, { coTeaching: v, coTeachingShare: v && (n(r.coTeachingShare) <= 0 || n(r.coTeachingShare) >= 1) ? "0,5" : r.coTeachingShare })} isDisabled={!editable}>Co-enseignement (séances tenues à plusieurs)</Checkbox>
            {r.coTeaching ? (
              <TextField label="Part comptée dans le service" description="0,5 : la moitié des heures. Les heures de la matière restent à répartir en entier." inputMode="decimal" value={r.coTeachingShare} onChange={(v) => update(i, { coTeachingShare: v })} isReadOnly={!editable} isInvalid={!!fieldError(status, `row-${i}`)} className="w-full sm:w-72" />
            ) : null}
          </div>
        </fieldset>
      ))}
      {fieldError(status, "lead") ? <p className="font-medium text-danger-fg">{fieldError(status, "lead")}</p> : null}

      {editable ? (
        <div className="flex flex-col gap-4">
          <ComboBox
            label="Ajouter un intervenant"
            description="L’annuaire regroupe les enseignants de tous les départements."
            placeholder="Rechercher un nom ou un trigramme"
            options={options}
            selectedKey={null}
            inputValue={input}
            onInputChange={setInput}
            onSelectionChange={(k) => {
              const d = course.directory.find((x) => x.id === k);
              if (!d) return;
              setRows((rs) => [...rs, { teacherId: d.id, name: d.name, otherDepartment: d.otherDepartment ? d.department : null, lead: rs.length === 0, hoursCm: "0", hoursTd: "0", hoursTp: "0", hoursPtut: "0", groupsTd: "0", groupsTp: "0", coTeaching: false, coTeachingShare: "1" }]);
              setInput("");
            }}
          />
          <div className="flex flex-col gap-2">
            <div><Button type="submit" isDisabled={pending}>Enregistrer la répartition</Button></div>
            <StatusMessage status={status} />
            <p className="text-sm text-fg-subtle">L’enregistrement reste possible quand les heures ne sont pas toutes réparties : un avertissement est affiché et la matière apparaît au contrôle qualité.</p>
          </div>
        </div>
      ) : (
        <p className="text-fg-muted">{course.perms.reason ?? "Vous ne pouvez pas modifier la répartition de cette matière."}</p>
      )}
    </form>
  );
}
