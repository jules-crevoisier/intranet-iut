import type { ReactNode } from "react";
import { StatusBadge } from "@/ui";
import { RISK_LABEL, type ImpactResult } from "../../lib/impact";
import { fmtNumber } from "../../lib/labels";
import type { ConstraintView } from "../../server/constraints";

export function StateBadge({ view }: { view: Pick<ConstraintView, "tone" | "statusLabel"> }) {
  return <StatusBadge tone={view.tone}>{view.statusLabel}</StatusBadge>;
}

export function RiskText({ impact }: { impact: ImpactResult }) {
  const tone = impact.risk === "ELEVE" ? "danger" : impact.risk === "MOYEN" ? "warning" : "success";
  return <StatusBadge tone={tone}>Risque {RISK_LABEL[impact.risk].toLowerCase()}</StatusBadge>;
}

/** Impact estimé, en texte : jamais un graphique seul. */
export function ImpactDetails({ impact, heading }: { impact: ImpactResult; heading?: ReactNode }) {
  if (!impact.computable) return <p>{impact.summary}</p>;
  return (
    <div className="flex flex-col gap-3">
      {heading}
      <ul className="flex flex-col gap-1">
        <li>
          Créneaux retirés : <strong>{fmtNumber(impact.slotsLostPerWeek)} par semaine concernée</strong>, soit {fmtNumber(impact.hoursLostPerWeek)} h par semaine et {fmtNumber(impact.hoursLostTotal)} h sur la période.
        </li>
        <li>Part des créneaux possibles de l’enseignant : <strong>{fmtNumber(impact.percent, 1)} %</strong>{impact.fullDays ? `, dont ${impact.fullDays} jour${impact.fullDays > 1 ? "s" : ""} entier${impact.fullDays > 1 ? "s" : ""} sans cours` : ""}.</li>
        <li>
          Séances à déplacer ou à placer ailleurs : environ <strong>{impact.sessionsAffected}</strong>.
        </li>
        <li>
          Matières touchées :{" "}
          {impact.courses.length
            ? impact.courses.map((c) => `${c.code} – ${c.title} (environ ${fmtNumber(c.expectedSessions, 1)} séance${c.expectedSessions >= 2 ? "s" : ""})`).join(" ; ")
            : "aucune"}
          .
        </li>
        <li>
          Risque d’infaisabilité : <strong>{RISK_LABEL[impact.risk]}</strong>. {impact.riskReasons.join(" ")}
        </li>
      </ul>
      {impact.overThreshold ? (
        <p className="font-medium text-warning-fg">
          Au-dessus du seuil du département : {impact.thresholdReasons.join(" ")} Cette demande sera instruite par le chef de département.
        </p>
      ) : (
        <p className="text-fg-muted">Sous le seuil du département : la demande est instruite par le responsable de l’emploi du temps.</p>
      )}
      <p className="text-sm text-fg-subtle">Estimation calculée à partir des séances à placer et de la grille horaire ; elle ne remplace pas la simulation du solveur.</p>
    </div>
  );
}

const fmtDateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" });
export const formatDateTime = (iso: string) => fmtDateTime.format(new Date(iso));
