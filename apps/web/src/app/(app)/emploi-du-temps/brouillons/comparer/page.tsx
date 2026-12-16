import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext } from "@/server/context";
import { Button, Card, EmptyState, PageHeader, Select, Skeleton, SkeletonGroup } from "@/ui";
import { compareDrafts } from "@/features/emploi-du-temps/compare";
import { formatInstant } from "@/features/emploi-du-temps/dates";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { formatIndicator, indicatorLabels } from "@/features/emploi-du-temps/labels";
import { canReadDrafts, loadDraftSessionRows, loadDrafts, type DraftSummary } from "@/features/emploi-du-temps/queries";
import type { RawSearchParams } from "@/features/emploi-du-temps/WeekPage";
import { compter } from "@/lib/pluriel";

export const metadata: Metadata = { title: "Comparer deux brouillons - Emploi du temps" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const name = (d: DraftSummary) => `${d.departmentName}, ${d.periodCode}, version ${d.version}`;

async function Content({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const ctx = await getContext();
  if (!canReadDrafts(ctx)) return <EmptyState icon={Lock} title="Comparaison non accessible avec votre rôle" description="La comparaison de brouillons n’est pas accessible avec votre rôle." />;
  const sp = await searchParams;
  const drafts = await loadDrafts(ctx);
  const a = drafts.find((d) => d.id === first(sp.a));
  const b = drafts.find((d) => d.id === first(sp.b));
  const options = drafts.map((d) => ({ id: d.id, label: name(d) }));

  const picker = (
    <form method="get" className="grid items-end gap-4 sm:grid-cols-3">
      <Select label="Premier brouillon" name="a" defaultSelectedKey={a?.id} options={options} isRequired />
      <Select label="Second brouillon" name="b" defaultSelectedKey={b?.id} options={options} isRequired />
      <div>
        <Button type="submit">Comparer</Button>
      </div>
    </form>
  );

  if (drafts.length < 2) {
    return <EmptyState title={drafts.length === 0 ? "Aucun brouillon" : "Un seul brouillon"} description="Il faut au moins deux brouillons pour les comparer. Lancez une nouvelle génération pour en obtenir un second." />;
  }
  if (!a || !b || a.id === b.id) {
    return (
      <div className="flex flex-col gap-4">
        {picker}
        <p className="text-fg-muted">Choisissez deux brouillons différents.</p>
      </div>
    );
  }

  const [ra, rb] = await Promise.all([loadDraftSessionRows(ctx, a.id), loadDraftSessionRows(ctx, b.id)]);
  const diff = compareDrafts(ra, rb);
  const keys = [...new Set([...Object.keys(a.indicators), ...Object.keys(b.indicators)])].filter((k) => indicatorLabels[k]);

  return (
    <div className="flex flex-col gap-8">
      {picker}
      <section aria-labelledby="cmp-ind" className="flex flex-col gap-2">
        <h2 id="cmp-ind" className="text-xl font-semibold">Indicateurs côte à côte</h2>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-max border-collapse text-left">
            <caption className="sr-only">Indicateurs des deux brouillons</caption>
            <thead>
              <tr className="bg-surface-muted">
                <th scope="col" className="h-10 px-3 text-sm font-medium text-fg-muted">Indicateur</th>
                <th scope="col" className="h-10 px-3 text-right text-sm font-medium text-fg-muted">{name(a)}</th>
                <th scope="col" className="h-10 px-3 text-right text-sm font-medium text-fg-muted">{name(b)}</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Règles dures violées", va: a.report.conforme == null ? "Non vérifié" : String(a.report.hardViolations), vb: b.report.conforme == null ? "Non vérifié" : String(b.report.hardViolations) },
                { label: "Contraintes souples non tenues", va: String(a.report.softViolations), vb: String(b.report.softViolations) },
                { label: "Séances", va: String(a.sessionCount), vb: String(b.sessionCount) },
                ...keys.map((k) => ({ label: indicatorLabels[k]!.label, va: a.indicators[k] != null ? formatIndicator(k, a.indicators[k]!) : "—", vb: b.indicators[k] != null ? formatIndicator(k, b.indicators[k]!) : "—" })),
              ].map((r) => (
                <tr key={r.label} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 font-normal">{r.label}</th>
                  <td className="px-3 py-2 text-right tabular-nums">{r.va}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.vb}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="cmp-seances" className="flex flex-col gap-3">
        <h2 id="cmp-seances" className="text-xl font-semibold">Séances qui diffèrent</h2>
        <p>
          {compter(diff.identical, "séance identique", "séances identiques")}, {compter(diff.changed.length, "modifiée")}, {diff.onlyA.length} seulement dans le premier brouillon, {diff.onlyB.length} seulement dans le second.
        </p>
        {diff.changed.length === 0 && diff.onlyA.length === 0 && diff.onlyB.length === 0 ? <p className="font-medium">Les deux brouillons sont identiques séance par séance.</p> : null}
        {diff.changed.length ? (
          <Card title="Séances déplacées ou modifiées" headingLevel={3}>
            <ul className="flex flex-col gap-3">
              {diff.changed.map((c) => (
                <li key={c.key}>
                  <p className="font-medium">{c.label}</p>
                  <ul className="list-disc pl-5 text-fg-muted">
                    {c.differences.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {diff.onlyA.length ? (
          <Card title={`Seulement dans ${name(a)}`} headingLevel={3}>
            <ul className="list-disc pl-5">
              {diff.onlyA.map((r) => (
                <li key={r.key}>{r.label}, {formatInstant(new Date(r.startsAt))}</li>
              ))}
            </ul>
          </Card>
        ) : null}
        {diff.onlyB.length ? (
          <Card title={`Seulement dans ${name(b)}`} headingLevel={3}>
            <ul className="list-disc pl-5">
              {diff.onlyB.map((r) => (
                <li key={r.key}>{r.label}, {formatInstant(new Date(r.startsAt))}</li>
              ))}
            </ul>
          </Card>
        ) : null}
      </section>
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Comparer deux brouillons"
        description="Indicateurs côte à côte et liste des séances qui diffèrent."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Brouillons", href: "/emploi-du-temps/brouillons" }, { label: "Comparer", href: "/emploi-du-temps/brouillons/comparer" }]}
      />
      <EdtNav current="brouillons" />
      <Suspense fallback={<SkeletonGroup label="Chargement de la comparaison"><Skeleton className="h-64 w-full" /></SkeletonGroup>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
