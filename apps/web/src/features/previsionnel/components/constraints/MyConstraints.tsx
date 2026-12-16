import { LinkButton } from "@/ui";
import NextLink from "next/link";
import { fmtNumber } from "../../lib/labels";
import type { CircuitSettings } from "../../lib/settings";
import type { ConstraintView } from "../../server/constraints";
import { formatDateTime, StateBadge } from "./ConstraintBits";
import { SubmitDrafts } from "./SubmitDrafts";

/** « Mes contraintes » : suivi des statuts, décision et motif toujours visibles. */
export function MyConstraints({ views, circuit }: { views: ConstraintView[]; circuit: CircuitSettings }) {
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
                      {v.status === "BROUILLON" ? <span className="block text-sm text-fg-subtle">Brouillon à modifier ou à soumettre</span> : null}
                    </th>
                    <td className="px-4 py-3">{v.impact.computable ? `${fmtNumber(v.impact.hoursLostPerWeek)} h par semaine, ${v.impact.courses.length} matière${v.impact.courses.length > 1 ? "s" : ""}` : "Non calculable"}</td>
                    <td className="px-4 py-3"><StateBadge view={v} /></td>
                    <td className="px-4 py-3">
                      {v.lastDecision ? (
                        <>
                          <span className="block text-sm text-fg-muted"><time dateTime={v.lastDecision.decidedAt}>{formatDateTime(v.lastDecision.decidedAt)}</time></span>
                          <span className="block">{v.lastDecision.reason}</span>
                          {v.workflow.partial ? <span className="block text-sm text-fg-muted">La plage retenue est plus étroite que la demande initiale : ouvrez la contrainte pour comparer.</span> : null}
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
