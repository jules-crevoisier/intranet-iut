import type { Metadata } from "next";
import NextLink from "next/link";
import { CircleCheck } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { LockPerimeter } from "@/features/previsionnel/components/LockPerimeter";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { COURSE_LEVEL_LABEL } from "@/features/previsionnel/lib/labels";
import { ISSUE_TITLE, issueHref, type IssueCode } from "@/features/previsionnel/lib/quality";
import { loadQuality } from "@/features/previsionnel/server/courses";
import { Card, EmptyState, StatusBadge } from "@/ui";
import { compter } from "@/lib/pluriel";

export const metadata: Metadata = { title: "Prévisionnel : contrôle qualité et verrouillage" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <PrevHeader title="Contrôle qualité et verrouillage" description="Anomalies de la maquette à corriger avant de verrouiller un semestre pour la génération de l’emploi du temps." crumbs={[{ label: "Contrôle qualité", href: "/previsionnel/qualite" }]} />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

const ORDER: IssueCode[] = ["NO_LEAD", "NO_VOLUME", "GROUPS", "NO_PROGRESSION", "PROGRESSION_VOLUME", "STAFF_VOLUME", "NO_COEFFICIENT", "SESSION_STEP"];

async function Content() {
  return withAccess(async (ctx) => {
    if (!can.seeAllServices(ctx.dbRole)) {
      return <EmptyState title="Réservé aux responsables" description="Le contrôle qualité est destiné aux responsables de formation, au responsable de l’emploi du temps et au chef de département." />;
    }
    const q = await inTenant(ctx, (tx) => loadQuality(tx, ctx));
    const canLock = can.lock(ctx.dbRole);
    const groups = ORDER.map((code) => ({ code, items: q.issues.filter((i) => i.code === code) })).filter((g) => g.items.length);
    return (
      <>
        <section aria-labelledby="anomalies" className="flex flex-col gap-4">
          <h2 id="anomalies" className="text-lg font-semibold">Anomalies par type</h2>
          {groups.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface">
              <EmptyState icon={CircleCheck} title="Aucune anomalie." description="Toutes les matières en service passent les contrôles." />
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.code} id={g.code} className="scroll-mt-20">
              <Card title={`${ISSUE_TITLE[g.code]} (${g.items.length})`} headingLevel={3}>
                <ul className="flex flex-col divide-y divide-border">
                  {g.items.map((i) => (
                    <li key={`${i.courseId}-${i.code}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <StatusBadge tone={i.severity === "error" ? "danger" : "warning"}>{i.severity === "error" ? "Bloquante" : "À vérifier"}</StatusBadge>
                        <span>{i.message}</span>
                      </span>
                      <NextLink href={issueHref(i)} className="font-medium text-accent underline underline-offset-[3px]">
                        Corriger {i.courseCode}
                      </NextLink>
                    </li>
                  ))}
                </ul>
              </Card>
              </div>
            ))
          )}
        </section>

        <section aria-labelledby="verrouillage" className="flex flex-col gap-4">
          <h2 id="verrouillage" className="text-lg font-semibold">Verrouillage avant la génération</h2>
          <p className="max-w-3xl text-fg-muted">
            Le verrouillage d’un semestre est possible quand toutes ses matières sont validées, avec un responsable, des volumes, des groupes, une progression et des coefficients. Sinon, chaque matière bloquante est citée avec un lien de correction.
          </p>
          {q.periods.map((p) => {
            const rows = q.rows.filter((r) => r.periodId === p.id && r.level !== "HORS_SERVICE");
            if (!rows.length) return null;
            const blockers = rows.flatMap((r) => {
              const reasons = [
                ...(r.level === "BROUILLON" || r.level === "A_VALIDER" ? [{ text: `Fiche non validée (${COURSE_LEVEL_LABEL[r.level]}).`, href: `/previsionnel/matieres/${r.id}` }] : []),
                ...r.issues.filter((i) => i.severity === "error" || i.code === "NO_PROGRESSION" || i.code === "NO_COEFFICIENT").map((i) => ({ text: i.message, href: i.href })),
              ];
              return reasons.map((x) => ({ ...x, id: r.id, code: r.code }));
            });
            const locked = rows.filter((r) => r.level === "VERROUILLEE").length;
            const readyCourses = rows.length - new Set(blockers.map((b) => b.id)).size;
            return (
              <Card key={p.id} title={`Semestre ${p.code}`} headingLevel={3}>
                <p>
                  {readyCourses} matière{readyCourses > 1 ? "s" : ""} prête{readyCourses > 1 ? "s" : ""} sur {rows.length}, dont {locked} déjà verrouillée{locked > 1 ? "s" : ""}.{" "}
                  {blockers.length === 0 ? <span className="font-medium text-success-fg">Le semestre peut être verrouillé.</span> : <span className="font-medium text-warning-fg">Le semestre est bloqué par {compter(new Set(blockers.map((b) => b.id)).size, "matière")}.</span>}
                </p>
                {blockers.length ? (
                  <ul className="flex flex-col gap-1">
                    {blockers.map((b, i) => (
                      <li key={`${b.id}-${i}`}>
                        {b.text}{" "}
                        <NextLink href={b.href} className="font-medium text-accent underline underline-offset-[3px]">Corriger {b.code}</NextLink>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {canLock ? <LockPerimeter periodId={p.id} periodCode={p.code} disabled={locked === rows.length} /> : <p className="text-fg-muted">Seul le responsable de l’emploi du temps verrouille un semestre.</p>}
              </Card>
            );
          })}
        </section>
      </>
    );
  });
}
