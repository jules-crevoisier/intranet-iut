import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { CircuitForm } from "@/features/previsionnel/components/constraints/CircuitForm";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { formatDateTime } from "@/features/previsionnel/components/constraints/ConstraintBits";
import { parseCircuitSettings, SETTING_CIRCUIT } from "@/features/previsionnel/lib/settings";
import { loadScope, loadSettings } from "@/features/previsionnel/server/scope";
import { EmptyState } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : circuit et seuils des contraintes" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Circuit et seuils" /><PageSkeleton /></>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  return withAccess(async (ctx) => {
    const crumbs = [{ label: "Contraintes", href: "/previsionnel/contraintes" }, { label: "Circuit et seuils", href: "/previsionnel/contraintes/parametres" }];
    if (!can.instruct(ctx.dbRole) && !can.decideAsChef(ctx.dbRole) && ctx.dbRole !== "DIRECTION") {
      return (
        <>
          <PrevHeader title="Circuit et seuils" crumbs={crumbs} />
          <EmptyState title="Réservé à l’instruction" description="Le circuit d’instruction est paramétré par le chef de département." />
        </>
      );
    }
    const { settings, revisions } = await inTenant(ctx, async (tx) => {
      const scope = await loadScope(tx, ctx);
      const settings = await loadSettings(tx, ctx, scope);
      // Historique versionné des paramètres du circuit (SettingRevision), le plus récent d'abord.
      const rows = await tx.settingRevision.findMany({
        where: { organizationId: ctx.organizationId, setting: { key: SETTING_CIRCUIT, scopeId: { in: [ctx.scopeId, ...scope.departmentIds, ctx.organizationId] } } },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { version: true, createdAt: true, authorId: true, value: true },
      });
      const authors = await tx.user.findMany({ where: { organizationId: ctx.organizationId, id: { in: rows.map((r) => r.authorId).filter((x): x is string => !!x) } }, select: { id: true, firstName: true, lastName: true } });
      return {
        settings,
        revisions: rows.map((r) => {
          const a = authors.find((x) => x.id === r.authorId);
          return { version: r.version, at: r.createdAt.toISOString(), author: a ? `${a.firstName} ${a.lastName}` : null, circuit: parseCircuitSettings(r.value) };
        }),
      };
    });
    return (
      <>
        <PrevHeader title="Circuit et seuils" description="Qui décide, à partir de quel impact, et sous quel délai. Ces valeurs s’appliquent à tout le département." crumbs={crumbs} />
        <CircuitForm settings={settings.circuit} canEdit={can.settings(ctx.dbRole)} />
        <section aria-labelledby="historique" className="flex max-w-3xl flex-col gap-2">
          <h2 id="historique" className="text-lg font-semibold">Historique des paramètres</h2>
          {revisions.length === 0 ? (
            <p className="text-fg-muted">Aucune modification enregistrée : les valeurs par défaut s’appliquent.</p>
          ) : (
            <ol className="flex flex-col gap-1">
              {revisions.map((r) => (
                <li key={r.version}>
                  Version {r.version}, le <time dateTime={r.at}>{formatDateTime(r.at)}</time>{r.author ? ` par ${r.author}` : ""} : {r.circuit.circuit === "RESPONSABLE_SEUL" ? "responsable seul" : `responsable puis chef (seuil de ${r.circuit.seuilHeures} h par semaine)`}, délais de {r.circuit.delaiResponsableJours} et {r.circuit.delaiChefJours} jours ouvrés.
                </li>
              ))}
            </ol>
          )}
        </section>
      </>
    );
  });
}
