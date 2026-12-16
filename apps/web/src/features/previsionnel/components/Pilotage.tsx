import NextLink from "next/link";
import { Card, StatusIcon } from "@/ui";
import { COURSE_LEVEL_LABEL, type CourseLevel } from "../lib/labels";
import { fmtDay } from "../lib/windows";
import type { Pilotage } from "../server/pilotage";
import { pluriel } from "@/lib/pluriel";

function Row({ label, count, href, linkLabel, tone }: { label: (n: number) => string; count: number | null; href: string; linkLabel: string; tone: "danger" | "warning" | "success" }) {
  if (count == null) return null;
  const ok = count === 0;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
      <span className="flex items-center gap-2">
        <StatusIcon tone={ok ? "success" : tone} className="size-4" />
        <span>
          <strong className="tabular-nums">{count}</strong> {label(count)}
          {ok ? " : rien à signaler" : ""}
        </span>
      </span>
      {ok ? null : <NextLink href={href} className="font-medium text-accent underline underline-offset-[3px]">{linkLabel}</NextLink>}
    </li>
  );
}

/** Tableau de pilotage : indicateurs en texte, chacun mène à la liste à traiter. */
export function PilotagePanel({ data }: { data: Pilotage }) {
  const { counts, byLevel, maquette, campaign } = data;
  return (
    <Card title="Points d’attention" headingLevel={2}>
      <p className="text-fg-muted">
        Année {maquette.scope.year?.label ?? "non ouverte"}, {counts.activeCourses} matière{counts.activeCourses > 1 ? "s" : ""} en service.{" "}
        {(["BROUILLON", "A_VALIDER", "VALIDEE", "VERROUILLEE"] as CourseLevel[]).map((l) => `${COURSE_LEVEL_LABEL[l]} : ${byLevel[l] ?? 0}`).join(", ")}.
      </p>
      {campaign ? (
        <p>
          Saisie des contraintes ouverte pour le semestre {campaign.periodCode}, fermeture le {fmtDay(campaign.closesOn)}.{" "}
          <NextLink href="/previsionnel/contraintes/fenetres" className="font-medium text-accent underline underline-offset-[3px]">Suivre la participation</NextLink>
        </p>
      ) : null}
      <ul className="flex flex-col divide-y divide-border">
        <Row label={(n) => `${pluriel(n, "matière")} sans responsable`} count={counts.noLead} href="/previsionnel/qualite#NO_LEAD" linkLabel="Voir les matières concernées" tone="danger" />
        <Row label={(n) => `${pluriel(n, "matière")} dont la progression n’est pas définie`} count={counts.noProgression} href="/previsionnel/qualite#NO_PROGRESSION" linkLabel="Voir les matières concernées" tone="warning" />
        <Row label={(n) => `${pluriel(n, "matière")} aux volumes incohérents`} count={counts.volumes} href="/previsionnel/qualite#STAFF_VOLUME" linkLabel="Voir les matières concernées" tone="warning" />
        <Row label={(n) => `${pluriel(n, "enseignant")} au-dessus de leur service`} count={counts.servicesOver} href="/previsionnel/services" linkLabel="Ouvrir les services" tone="warning" />
        <Row label={(n) => `${pluriel(n, "contrainte")} en attente d’instruction`} count={counts.pendingConstraints} href="/previsionnel/contraintes?etat=a-instruire" linkLabel="Ouvrir la file d’instruction" tone="warning" />
      </ul>
    </Card>
  );
}
