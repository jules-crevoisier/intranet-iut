"use client";

import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { useRole } from "@/lib/session";
import {
  adminActivity,
  adminModuleHealth,
  constraintsToReview,
  demoDay,
  demoUsers,
  loanRequests,
  studentLoans,
  studentSessions,
  teacherLoans,
  teacherSessions,
  teacherTasks,
  type DemoLoan,
  type DemoSession,
  type DemoTask,
} from "@/mocks/data";
import type { Role } from "@/modules/registry";
import { Card } from "@/ui/Card";
import { EmptyState } from "@/ui/EmptyState";
import { PageHeader } from "@/ui/PageHeader";
import { StatusBadge } from "@/ui/StatusBadge";
import { DataTable, type DataColumn } from "@/ui/Table";
import { LinkButton } from "@/ui/Button";

function SessionList({ sessions }: { sessions: DemoSession[] }) {
  if (sessions.length === 0) {
    return <EmptyState icon={Clock} headingLevel={3} title="Aucune séance aujourd’hui" description="Profitez-en pour avancer sur vos autres tâches." />;
  }
  return (
    <ul className="flex flex-col gap-1">
      {sessions.map((s) => (
        <li key={s.id} className="grid grid-cols-1 gap-x-4 gap-y-1 rounded-md px-1 py-3 sm:grid-cols-[8.5rem_1fr_auto]">
          <p className="whitespace-nowrap pt-px font-medium tabular-nums">
            {s.start}
            <span className="text-fg-subtle"> à {s.end}</span>
          </p>
          <div className="min-w-0">
            <p className="font-medium">{s.title}</p>
            <p className="text-fg-muted">
              {s.kind} · groupe {s.group} · {s.room}
            </p>
          </div>
          {s.note ? (
            <div className="sm:col-start-3 sm:row-start-1">
              <StatusBadge tone={s.note.tone}>{s.note.label}</StatusBadge>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function LoanList({ loans, empty }: { loans: DemoLoan[]; empty: string }) {
  if (loans.length === 0) return <p className="text-fg-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-4">
      {loans.map((l) => (
        <li key={l.id} className="flex flex-col items-start gap-1.5">
          <p className="font-medium">
            {l.item} <span className="font-normal text-fg-muted">· {l.detail}</span>
          </p>
          <p className="text-fg-muted">{l.due}</p>
          <StatusBadge tone={l.tone}>{l.state}</StatusBadge>
        </li>
      ))}
    </ul>
  );
}

function TaskList({ tasks }: { tasks: DemoTask[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {tasks.map((t) => (
        <li key={t.id} className="flex flex-col items-start gap-1.5">
          <p className="font-medium">{t.label}</p>
          <p className="text-fg-muted">{t.detail}</p>
          <StatusBadge tone={t.tone}>{t.state}</StatusBadge>
        </li>
      ))}
    </ul>
  );
}

function Grid({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <div className="flex min-w-0 flex-col gap-6">{aside}</div>
    </div>
  );
}

interface LoanRow {
  id: string;
  item: string;
  requester: string;
  period: string;
  state: string;
  tone: DemoTask["tone"];
}

const loanColumns: DataColumn<LoanRow>[] = [
  { id: "item", header: "Matériel", isRowHeader: true, sortValue: (r) => r.item, cell: (r) => <span className="font-medium">{r.item}</span> },
  { id: "requester", header: "Demandeur", cell: (r) => r.requester },
  { id: "period", header: "Échéance", cell: (r) => r.period },
  { id: "state", header: "État", sortValue: (r) => r.state, cell: (r) => <StatusBadge tone={r.tone}>{r.state}</StatusBadge> },
];

const views: Record<Role, () => ReactNode> = {
  etudiant: () => (
    <Grid
      main={
        <Card title="Mes séances du jour">
          <SessionList sessions={studentSessions} />
        </Card>
      }
      aside={
        <>
          <Card title="Matériel à rendre">
            <LoanList loans={studentLoans} empty="Aucun matériel à rendre." />
          </Card>
          <Card title="Scolarité">
            <TaskList
              tasks={[
                { id: "e1", label: "Justificatif d’absence à déposer", detail: "Absence du 12 janvier, à déposer avant lundi", tone: "warning", state: "À faire" },
                { id: "e2", label: "Notes du contrôle de bases de données", detail: "Publiées ce matin", tone: "info", state: "Nouveau" },
              ]}
            />
          </Card>
        </>
      }
    />
  ),
  enseignant: () => (
    <Grid
      main={
        <Card title="Mes séances du jour">
          <SessionList sessions={teacherSessions} />
        </Card>
      }
      aside={
        <>
          <Card title="Matériel réservé">
            <LoanList loans={teacherLoans} empty="Aucun matériel réservé." />
          </Card>
          <Card title="À faire cette semaine">
            <TaskList tasks={teacherTasks} />
          </Card>
        </>
      }
    />
  ),
  "responsable-edt": () => (
    <Grid
      main={
        <Card title="Contraintes à instruire">
          <TaskList tasks={constraintsToReview} />
        </Card>
      }
      aside={
        <>
          <Card title="Génération de l’emploi du temps">
            <div className="flex flex-col items-start gap-2">
              <p className="font-medium">Semaines 4 à 8</p>
              <p className="text-fg-muted">Dernier calcul hier à 18:20. Deux séances restent à placer.</p>
              <StatusBadge tone="warning">2 séances non placées</StatusBadge>
              <LinkButton href="/emploi-du-temps" variant="secondary" className="mt-2">
                Ouvrir l’emploi du temps
              </LinkButton>
            </div>
          </Card>
          <Card title="Séances du jour concernées">
            <SessionList sessions={studentSessions.slice(2)} />
          </Card>
        </>
      }
    />
  ),
  gestionnaire: () => (
    <Grid
      main={
        <Card title="Demandes et retours du jour">
          <DataTable<LoanRow> label="Demandes et retours de matériel du jour" columns={loanColumns} rows={loanRequests} />
        </Card>
      }
      aside={
        <>
          <Card title="Salles à préparer">
            <TaskList
              tasks={[
                { id: "g1", label: "Salle info 3, avant 13:30", detail: "Reconfiguration des postes pour le TP de développement web", tone: "warning", state: "À faire" },
                { id: "g2", label: "Amphi A, vidéoprojecteur", detail: "Lampe à remplacer", tone: "danger", state: "Panne signalée" },
              ]}
            />
          </Card>
        </>
      }
    />
  ),
  administrateur: () => (
    <Grid
      main={
        <Card title="État des modules">
          <ul className="flex flex-col gap-3">
            {adminModuleHealth.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{m.label}</span>
                <StatusBadge tone={m.tone}>{m.state}</StatusBadge>
              </li>
            ))}
          </ul>
        </Card>
      }
      aside={
        <>
          <Card title="Comptes à valider">
            <TaskList tasks={[{ id: "ad1", label: "3 nouveaux comptes enseignants", detail: "Rattachement au département à confirmer", tone: "warning", state: "À valider" }]} />
          </Card>
          <Card title="Activité récente">
            <ul className="flex flex-col gap-3">
              {adminActivity.map((a) => (
                <li key={a.id}>
                  <p className="font-medium">{a.label}</p>
                  <p className="text-fg-muted">{a.when}</p>
                </li>
              ))}
            </ul>
          </Card>
        </>
      }
    />
  ),
};

/** Tableau de bord « Ma journée », propre à chaque rôle. */
export function Dashboard() {
  const role = useRole();
  const user = demoUsers[role];
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Ma journée"
        description={`Bonjour ${user.name.split(" ")[0]}. ${demoDay.label[0].toUpperCase()}${demoDay.label.slice(1)}, ${demoDay.week.toLowerCase()}.`}
      />
      {views[role]()}
    </div>
  );
}
