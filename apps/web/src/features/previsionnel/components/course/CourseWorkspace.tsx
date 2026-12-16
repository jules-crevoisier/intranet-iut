"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { Button, StatusBadge, StatusIcon, Tab, TabList, TabPanel, Tabs } from "@/ui";
import { COURSE_LEVEL_LABEL, COURSE_LEVEL_TONE } from "../../lib/labels";
import { formatDateTime } from "../constraints/ConstraintBits";
import { ISSUE_TITLE } from "../../lib/quality";
import type { CourseDetail } from "../../server/course-detail";
import { EvaluationsEditor } from "./EvaluationsEditor";
import { InfoForm } from "./InfoForm";
import { LevelActions } from "./LevelActions";
import { NeedsEditor } from "./NeedsEditor";
import { ProgressionEditor } from "./ProgressionEditor";
import { StaffEditor } from "./StaffEditor";

const TABS = ["informations", "equipe", "progression", "evaluations", "besoins"] as const;

export function CourseWorkspace({ course, initialTab }: { course: CourseDetail; initialTab?: string }) {
  const [tab, setTab] = useState<string>(TABS.includes(initialTab as (typeof TABS)[number]) ? initialTab! : "informations");
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="etat" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="etat" className="text-lg font-semibold">État de la fiche</h2>
          <StatusBadge tone={COURSE_LEVEL_TONE[course.level]}>{COURSE_LEVEL_LABEL[course.level]}</StatusBadge>
        </div>
        <p className="text-fg-muted">
          L’enseignant renseigne sa matière, le responsable de formation la valide, le responsable de l’emploi du temps la verrouille avant la génération.
        </p>
        {course.circuit.comment ? <p>Dernier commentaire : {course.circuit.comment}</p> : null}
        <CircuitDates course={course} />
        {course.perms.reason ? (
          <p className="flex items-start gap-2 font-medium">
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0" /> {course.perms.reason}
          </p>
        ) : null}
        <LevelActions course={course} />
      </section>

      {course.issues.length ? (
        <section aria-labelledby="incomplet" className="flex flex-col gap-2 rounded-lg border border-border bg-warning-soft p-5 text-warning-fg">
          <h2 id="incomplet" className="font-semibold">
            {course.issues.length} point{course.issues.length > 1 ? "s" : ""} à corriger dans cette fiche
          </h2>
          <ul className="flex flex-col gap-1">
            {course.issues.map((i) => (
              <li key={i.code} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusIcon tone={i.severity === "error" ? "danger" : "warning"} className="size-4" />
                <span>
                  <span className="font-medium">{ISSUE_TITLE[i.code]}.</span> {i.message}
                </span>
                <Button variant="ghost" className="min-h-9 px-2 underline" onPress={() => setTab(i.tab)}>Aller à l’onglet concerné</Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
        <TabList aria-label="Sections de la fiche matière">
          <Tab id="informations">Informations</Tab>
          <Tab id="equipe">Équipe et répartition</Tab>
          <Tab id="progression">Progression</Tab>
          <Tab id="evaluations">Évaluations</Tab>
          <Tab id="besoins">Besoins et souhaits</Tab>
        </TabList>
        <TabPanel id="informations"><InfoForm key={JSON.stringify([course.title, course.hours, course.groupsTd, course.groupsTp, course.sessionMinutes, course.perms.edit])} course={course} /></TabPanel>
        <TabPanel id="equipe"><StaffEditor key={JSON.stringify([course.staff, course.hours, course.perms.distribute])} course={course} /></TabPanel>
        <TabPanel id="progression"><ProgressionEditor course={course} /></TabPanel>
        <TabPanel id="evaluations"><EvaluationsEditor key={JSON.stringify([course.evaluations, course.perms.evaluate])} course={course} /></TabPanel>
        <TabPanel id="besoins"><NeedsEditor course={course} /></TabPanel>
      </Tabs>
    </div>
  );
}

function CircuitDates({ course }: { course: CourseDetail }) {
  const c = course.circuit;
  const lines = [
    c.submittedAt ? `Soumise le ${formatDateTime(c.submittedAt)}` : null,
    c.validatedAt ? `validée le ${formatDateTime(c.validatedAt)}` : null,
    c.lockedAt ? `verrouillée le ${formatDateTime(c.lockedAt)}` : null,
  ].filter(Boolean);
  if (!lines.length) return null;
  return <p className="text-fg-muted">{lines.join(", ")}.</p>;
}
