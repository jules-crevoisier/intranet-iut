import { Download, FileText, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Card, LinkButton, StatusBadge } from "@/ui";
import { formatInstant } from "./dates";
import { formatIndicator, indicatorLabels } from "./labels";
import type { DraftSummary } from "./queries";
import { compter } from "@/lib/pluriel";

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-surface-muted">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`h-10 px-3 text-sm font-medium text-fg-muted ${i > 0 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2 ${j > 0 ? "text-right tabular-nums" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Rapport de vérification : règles contrôlées, violations, dérogations, contraintes souples, traçabilité. */
export function ReportView({ draft }: { draft: DraftSummary }) {
  const r = draft.report;
  const dures = r.regles.filter((x) => x.nature === "dure");
  const souples = r.regles.filter((x) => x.nature !== "dure");
  const indicators = Object.entries(draft.indicators).filter(([k]) => indicatorLabels[k]);
  const params = draft.job?.params;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        {r.conforme == null ? (
          <StatusBadge tone="neutral">Aucun rapport de vérification</StatusBadge>
        ) : r.conforme ? (
          <StatusBadge tone="success">Aucune règle dure violée</StatusBadge>
        ) : (
          <StatusBadge tone="danger">Publication bloquée : règle dure violée</StatusBadge>
        )}
        {r.derogations.length ? <StatusBadge tone="warning">{compter(r.derogations.length, "dérogation")}</StatusBadge> : null}
        {r.stale ? <StatusBadge tone="warning">Rapport périmé : relancez la vérification</StatusBadge> : null}
        {r.source === "ancien" ? <span className="text-fg-muted">Rapport issu des données de démonstration, sans détail par règle.</span> : null}
        {r.source === "solveur" ? (
          <>
            <LinkButton variant="secondary" href={`/emploi-du-temps/brouillons/${draft.id}/rapport`} download>
              <Download aria-hidden /> Télécharger en CSV
            </LinkButton>
            <LinkButton variant="secondary" href={`/emploi-du-temps/brouillons/${draft.id}/rapport/imprimer`}>
              <FileText aria-hidden /> Version PDF
            </LinkButton>
          </>
        ) : null}
      </div>
      {r.source === "solveur" ? <p className="text-fg-muted">Rapport produit par un programme de vérification distinct du solveur : il relit le résultat et recompte chaque règle.</p> : null}

      {dures.length ? (
        <section aria-labelledby="rap-dures" className="flex flex-col gap-2">
          <h3 id="rap-dures" className="text-lg font-semibold">Règles dures</h3>
          <Table caption="Règles dures contrôlées" head={["Règle", "Éléments contrôlés", "Violations"]} rows={dures.map((x) => [x.libelle || x.regle, x.verifiee, x.violations === 0 ? "0" : <span key={x.regle} className="font-semibold text-danger-fg">{x.violations}</span>])} />
        </section>
      ) : null}

      {r.violations.length ? (
        <section aria-labelledby="rap-viol" className="flex flex-col gap-2">
          <h3 id="rap-viol" className="text-lg font-semibold">Violations</h3>
          <ul className="flex flex-col gap-1.5">
            {r.violations.map((v, i) => (
              <li key={i} className="flex items-start gap-2">
                <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0 text-danger-fg" />
                <span>{v.message}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {r.derogations.length ? (
        <section aria-labelledby="rap-derog" className="flex flex-col gap-2">
          <h3 id="rap-derog" className="text-lg font-semibold">Dérogations accordées</h3>
          <ul className="flex flex-col gap-1.5">
            {r.derogations.map((d, i) => (
              <li key={i}>
                {d.label} : règle « {d.rule} » levée le {d.at ? formatInstant(new Date(d.at)) : "date inconnue"}. Motif : {d.reason}.
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {souples.length || r.criteres.length ? (
        <section aria-labelledby="rap-souples" className="flex flex-col gap-2">
          <h3 id="rap-souples" className="text-lg font-semibold">Contraintes souples</h3>
          {r.criteres.length ? (
            <Table caption="Contraintes souples et pénalités" head={["Contrainte", "Poids", "Non tenues", "Pénalité"]} rows={r.criteres.map((c) => [c.libelle || c.contrainte, c.poids, c.valeur, c.penalite])} />
          ) : (
            <Table caption="Contraintes souples contrôlées" head={["Contrainte", "Éléments contrôlés", "Non tenues"]} rows={souples.map((x) => [x.libelle || x.regle, x.verifiee, x.violations])} />
          )}
        </section>
      ) : r.source === "ancien" ? (
        <p>{compter(r.softViolations, "contrainte souple non tenue", "contraintes souples non tenues")}.</p>
      ) : null}

      {r.warnings.length ? (
        <section aria-labelledby="rap-warn" className="flex flex-col gap-2">
          <h3 id="rap-warn" className="text-lg font-semibold">Avertissements</h3>
          <ul className="list-disc pl-5">
            {r.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {r.ignoredConstraints.length ? (
        <section aria-labelledby="rap-ign" className="flex flex-col gap-2">
          <h3 id="rap-ign" className="text-lg font-semibold">Contraintes d’enseignants non prises en compte</h3>
          <p className="text-fg-muted">Seules les contraintes acceptées entrent dans le calcul ; les autres sont signalées ici.</p>
          <ul className="list-disc pl-5">
            {r.ignoredConstraints.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {indicators.length ? (
        <section aria-labelledby="rap-ind" className="flex flex-col gap-2">
          <h3 id="rap-ind" className="text-lg font-semibold">Indicateurs de qualité</h3>
          <Table caption="Indicateurs de qualité" head={["Indicateur", "Valeur"]} rows={indicators.map(([k, v]) => [indicatorLabels[k]!.label, formatIndicator(k, v)])} />
        </section>
      ) : null}

      <Card title="Traçabilité" headingLevel={3}>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
          <dt className="text-fg-muted">Graine</dt>
          <dd>{draft.seed}</dd>
          <dt className="text-fg-muted">Version du moteur</dt>
          <dd>{draft.solverVersion}</dd>
          <dt className="text-fg-muted">Paramètres de génération</dt>
          <dd>{params ? `mode ${params.mode}, profil ${params.profile}, limite ${Math.round(params.seconds / 60)} min` : "Non enregistrés"}</dd>
          <dt className="text-fg-muted">Empreinte des données d’entrée</dt>
          <dd className="font-mono text-sm">{r.fingerprint ?? "Non calculée"}</dd>
        </dl>
      </Card>
    </div>
  );
}
