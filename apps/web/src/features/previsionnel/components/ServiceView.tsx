import NextLink from "next/link";
import { StatusBadge, type Tone } from "@/ui";
import { ReductionsEditor } from "./ReductionsEditor";
import { fmtHours, fmtNumber } from "../lib/labels";
import type { HetdCoefficients } from "../lib/hetd";
import type { TeacherService } from "../server/courses";

const TONE: Record<string, Tone> = { "sur-service": "warning", "sous-service": "info", equilibre: "success", "dans-la-tolerance": "info" };
const NAME: Record<string, string> = { "sur-service": "Dépassement", "sous-service": "Sous-service", equilibre: "Service atteint", "dans-la-tolerance": "Dans la tolérance" };

export function BalanceBadge({ state }: { state: string | null }) {
  if (!state) return <span className="text-fg-subtle">Sans service dû</span>;
  return <StatusBadge tone={TONE[state] ?? "neutral"}>{NAME[state] ?? state}</StatusBadge>;
}

/** Service d'un enseignant : matières, volumes, HETD, solde. Tableau sémantique, solde lu en phrase. */
export function ServiceView({ service, coefficients, canAdjust = false }: { service: TeacherService; coefficients: HetdCoefficients; canAdjust?: boolean }) {
  const { summary } = service;
  const fmt = (n: number) => (n ? fmtNumber(n) : "—");
  const multiDepartments = new Set(Object.values(service.departments)).size > 1;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="solde" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5">
        <h2 id="solde" className="text-lg font-semibold">Solde de {service.name}</h2>
        <p className="flex flex-wrap items-center gap-3">
          <BalanceBadge state={summary.state} />
          <span className="font-medium">{summary.label}.</span>
        </p>
        <p className="text-fg-muted">
          {fmtNumber(summary.totalHetd)} HETD réparties (co-enseignement : seule la part déclarée est comptée)
          {summary.due != null ? `, service dû de ${fmtNumber(summary.due)} HETD${summary.reductions ? `, dont ${fmtNumber(summary.reductions)} HETD de décharges` : ", aucune décharge enregistrée"}` : ", aucun service dû défini pour ce statut"}.
        </p>
        {service.provisionalLines > 0 ? (
          <p className="font-medium text-warning-fg">
            Service provisoire : {service.provisionalLines} matière{service.provisionalLines > 1 ? "s" : ""} ne sont pas encore validées, leurs volumes peuvent encore changer.
          </p>
        ) : null}
      </section>

      <ReductionsEditor teacherId={service.teacherId} name={service.name} reductions={service.reductions} canAdjust={canAdjust} />

      <section aria-labelledby="detail" className="flex flex-col gap-3">
        <h2 id="detail" className="text-lg font-semibold">Détail par matière</h2>
        {summary.lines.length === 0 ? (
          <p className="text-fg-muted">Aucune heure n’est répartie à ce nom pour l’année.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full min-w-max border-collapse text-left">
              <caption className="sr-only">Matières, volumes et heures équivalent TD de {service.name}</caption>
              <thead className="bg-surface-muted text-sm text-fg-muted">
                <tr>
                  <th scope="col" className="h-11 px-4 font-medium">Matière</th>
                  <th scope="col" className="h-11 px-4 text-right font-medium">CM (h)</th>
                  <th scope="col" className="h-11 px-4 text-right font-medium">TD (h)</th>
                  <th scope="col" className="h-11 px-4 text-right font-medium">TP (h)</th>
                  <th scope="col" className="h-11 px-4 text-right font-medium">PTUT (h)</th>
                  <th scope="col" className="h-11 px-4 text-right font-medium">Total en HETD</th>
                </tr>
              </thead>
              <tbody>
                {summary.lines.map((l) => (
                  <tr key={l.courseId} className="border-t border-border">
                    <th scope="row" className="px-4 py-3 font-medium">
                      <NextLink href={`/previsionnel/matieres/${l.courseId}`} className="text-accent underline underline-offset-[3px]">{l.code} – {l.title}</NextLink>
                      {service.coTeaching[l.courseId] != null ? <span className="block text-sm font-normal text-fg-muted">Co-enseignement : {Math.round(service.coTeaching[l.courseId]! * 100)} % des heures comptées</span> : null}
                      {multiDepartments ? <span className="block text-sm font-normal text-fg-muted">Département : {service.departments[l.courseId] ?? "non renseigné"}</span> : null}
                    </th>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt(l.hours.CM ?? 0)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt(l.hours.TD ?? 0)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt(l.hours.TP ?? 0)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt(l.hours.PTUT ?? 0)}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{fmtNumber(l.hetd)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-surface-muted font-semibold">
                  <th scope="row" className="px-4 py-3">Total</th>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtHours(summary.hoursByType.CM)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtHours(summary.hoursByType.TD)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtHours(summary.hoursByType.TP)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtHours(summary.hoursByType.PTUT)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtNumber(summary.totalHetd)} HETD</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="text-sm text-fg-subtle">
          Coefficients appliqués : CM {fmtNumber(coefficients.CM)}, TD {fmtNumber(coefficients.TD)}, TP {fmtNumber(coefficients.TP)}, PTUT {fmtNumber(coefficients.PTUT)}. Valeurs par défaut à confirmer avec l’établissement.
        </p>
      </section>
    </div>
  );
}
