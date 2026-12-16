"use client";

import { Check, Lock } from "lucide-react";
import { cn } from "@/ui/cn";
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
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-labelledby="etat" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <h2 id="etat" className="text-lg font-bold">Avancement de la fiche</h2>
          <p className="text-sm text-fg-muted">L’enseignant renseigne, le responsable de formation valide, le responsable de l’emploi du temps verrouille.</p>
          <Circuit level={course.level} />
          <CircuitDates course={course} />
          {course.circuit.comment ? <p>Dernier commentaire : {course.circuit.comment}</p> : null}
          {course.perms.reason ? (
            <p className="flex items-start gap-2 font-medium">
              <Lock aria-hidden className="mt-0.5 size-4 shrink-0" /> {course.perms.reason}
            </p>
          ) : null}
          <LevelActions course={course} />
        </section>

        {course.issues.length ? (
          <section aria-labelledby="incomplet" className="flex flex-col gap-2 rounded-lg bg-warning-soft p-5 text-warning-fg">
            <h2 id="incomplet" className="flex items-center gap-2 text-lg font-bold">
              <StatusIcon tone="warning" className="size-5" />
              {course.issues.length} point{course.issues.length > 1 ? "s" : ""} à corriger
            </h2>
            <ul className="flex flex-col gap-1">
              {course.issues.map((i) => (
                <li key={i.code}>
                  <Button variant="ghost" className="h-auto min-h-11 w-full justify-start whitespace-normal px-2 py-1.5 text-left font-semibold text-warning-fg underline-offset-2 data-[hovered]:underline" onPress={() => setTab(i.tab)}>
                    <span>
                      {ISSUE_TITLE[i.code]}
                      <span className="block text-sm font-normal">{i.message}</span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section aria-label="Contrôle de la fiche" className="flex items-center gap-3 rounded-lg bg-tint-mint p-5 font-bold text-tint-mint-fg">
            <StatusIcon tone="success" className="size-5" />
            Aucun point à corriger dans cette fiche.
          </section>
        )}
      </div>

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

const STEPS = [
  { level: "BROUILLON", label: "Renseignée" },
  { level: "A_VALIDER", label: "Soumise" },
  { level: "VALIDEE", label: "Validée" },
  { level: "VERROUILLEE", label: "Verrouillée" },
] as const;

/** Circuit de la fiche en quatre étapes : faites (coche), en cours (pastille pleine), à venir. L'état est écrit, pas seulement coloré. */
function Circuit({ level }: { level: CourseDetail["level"] }) {
  if (level === "HORS_SERVICE") return <StatusBadge tone="neutral">{COURSE_LEVEL_LABEL[level]}</StatusBadge>;
  const current = STEPS.findIndex((x) => x.level === level);
  return (
    <ol className="grid gap-2 sm:grid-cols-4">
      {STEPS.map((step, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={step.level} aria-current={now ? "step" : undefined} className={cn("flex items-center gap-2.5 rounded-md px-3 py-2.5", now ? "bg-accent text-accent-fg" : done ? "bg-tint-mint text-tint-mint-fg" : "bg-surface-muted text-fg-muted")}>
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold", now ? "bg-white text-accent" : done ? "bg-[#0f7a4a] text-white" : "border border-border-input")}>
              {done ? <Check aria-hidden className="size-4" /> : i + 1}
            </span>
            <span className="text-sm font-bold leading-snug">
              {step.label}
              <span className="sr-only">{done ? ", étape faite" : now ? ", étape actuelle" : ", à venir"}</span>
            </span>
          </li>
        );
      })}
    </ol>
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
  return <p className="text-sm text-fg-muted first-letter:uppercase">{lines.join(", ")}.</p>;
}
