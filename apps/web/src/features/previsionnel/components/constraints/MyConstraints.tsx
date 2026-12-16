import { LinkButton, StatusBadge } from "@/ui";
import NextLink from "next/link";
import { fmtNumber } from "../../lib/labels";
import { canSubmitIn, fmtDay, todayIso, WINDOW_STATE_LABEL, WINDOW_STATE_TONE } from "../../lib/windows";
import type { WindowStateView } from "../../server/windows";
import type { CircuitSettings } from "../../lib/settings";
import type { ConstraintView } from "../../server/constraints";
import { formatDateTime, StateBadge } from "./ConstraintBits";
import { SubmitDrafts } from "./SubmitDrafts";

/** « Mes contraintes » : suivi des statuts, décision et motif toujours visibles. */
export function MyConstraints({ views, circuit, windows }: { views: ConstraintView[]; circuit: CircuitSettings; windows: WindowStateView[] }) {
  const drafts = views.filter((v) => v.status === "BROUILLON");
  const totalHours = views.filter((v) => v.status !== "REFUSEE" && v.status !== "EXPIREE" && v.status !== "BROUILLON").reduce((s, v) => s + v.impact.hoursLostTotal, 0);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-fg-muted">
          {views.length === 0 ? "Aucune contrainte saisie pour l’instant." : `${views.length} contrainte${views.length > 1 ? "s" : ""} au total. Heures de créneaux retirées par les demandes en cours ou acceptées : ${fmtNumber(totalHours, 1)} h.`}
        </p>
        <LinkButton href="/previsionnel/contraintes/nouvelle" variant="primary">Nouvelle contrainte</LinkButton>
      </div>

      {windows.length ? (
        <section aria-labelledby="fenetres" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5">
          <h2 id="fenetres" className="text-lg font-semibold">Fenêtres de saisie</h2>
          <ul className="flex flex-col gap-2">
            {windows.map((w) => {
              const check = canSubmitIn(w, todayIso());
              return (
                <li key={w.id} className="flex flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">Semestre {w.periodCode}</span>
                    <StatusBadge tone={WINDOW_STATE_TONE[w.state]}>{WINDOW_STATE_LABEL[w.state]}</StatusBadge>
                    <span className="text-fg-muted">du {fmtDay(w.opensOn)} au {fmtDay(w.closesOn)}</span>
                  </span>
                  {check.message ? <span className="text-fg-muted">{check.message}</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {drafts.length ? <SubmitDrafts drafts={drafts.map((d) => ({ id: d.id, label: `${d.kindLabel} : ${d.rangeLabel}`, hoursPerWeek: d.impact.hoursLostPerWeek, percent: d.impact.percent, over: d.impact.overThreshold, fullDays: d.impact.fullDays }))} circuit={circuit} /> : null}

      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">Toutes mes contraintes</h2>
        {views.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface p-6">
            <p className="text-lg font-semibold">Vous n’avez saisi aucune contrainte.</p>
            <p className="mt-1 text-fg-muted">Déclarez une indisponibilité, une préférence ou un plafond : chaque demande est instruite et vous êtes informé de la décision et de son motif.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full min-w-[56rem] border-collapse text-left">
              <caption className="sr-only">Mes contraintes, avec leur état et la dernière décision</caption>
              <thead className="bg-surface-muted text-sm text-fg-muted">
                <tr>
                  <th scope="col" className="h-11 px-4 font-medium">Contrainte</th>
                  <th scope="col" className="h-11 px-4 font-medium">Impact estimé</th>
                  <th scope="col" className="h-11 px-4 font-medium">État</th>
                  <th scope="col" className="h-11 px-4 font-medium">Dernière décision et motif</th>
                </tr>
              </thead>
              <tbody>
                {views.map((v) => (
                  <tr key={v.id} className="border-t border-border align-top">
                    <th scope="row" className="px-4 py-3 text-left font-normal">
                      <NextLink href={v.status === "BROUILLON" ? `/previsionnel/contraintes/nouvelle?brouillon=${v.id}` : `/previsionnel/contraintes/${v.id}`} className="font-medium text-accent underline underline-offset-[3px]">
                        {v.kindLabel}
                      </NextLink>
                      <span className="block text-sm text-fg-muted">{v.rangeLabel}{v.periodCode ? `, semestre ${v.periodCode}` : ""}</span>
                      <span className="block text-sm text-fg-muted">{v.scopeLabel}</span>
                      {v.status === "BROUILLON" ? <span className="block text-sm text-fg-subtle">Brouillon à modifier ou à soumettre</span> : null}
                    </th>
                    <td className="px-4 py-3">{v.impact.computable ? `${fmtNumber(v.impact.hoursLostPerWeek)} h par semaine, ${v.impact.courses.length} matière${v.impact.courses.length > 1 ? "s" : ""}` : "Non calculable"}</td>
                    <td className="px-4 py-3">
                      <StateBadge view={v} />
                      {v.afterLock ? <span className="mt-1 block text-sm text-warning-fg">Déposée après le verrouillage du jeu de contraintes</span> : null}
                      {v.contestationCount > 0 ? <span className="mt-1 block text-sm text-fg-muted">{v.contestationCount} contestation{v.contestationCount > 1 ? "s" : ""}</span> : null}
                      {v.transmittedAt ? <span className="mt-1 block text-sm text-fg-muted">Transmise au chef de département</span> : null}
                    </td>
                    <td className="px-4 py-3">
                      {v.lastDecision ? (
                        <>
                          <span className="block text-sm text-fg-muted"><time dateTime={v.lastDecision.decidedAt}>{formatDateTime(v.lastDecision.decidedAt)}</time></span>
                          <span className="block font-medium">{v.lastDecision.outcomeLabel}{v.lastDecision.author ? `, par ${v.lastDecision.author}` : ""}</span>
                          <span className="block">{v.lastDecision.reason}</span>
                          {v.retainedLabel ? <span className="block text-sm text-fg-muted">Plage retenue : {v.retainedLabel}. Demande initiale : {v.rangeLabel}.</span> : null}
                        </>
                      ) : (
                        <span className="text-fg-subtle">Aucune décision</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
