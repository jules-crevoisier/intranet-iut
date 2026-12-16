import type { Metadata } from "next";
import { Users } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { HetdSettingsForm } from "@/features/previsionnel/components/HetdSettingsForm";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { ServiceView } from "@/features/previsionnel/components/ServiceView";
import { ServicesTable } from "@/features/previsionnel/components/ServicesTable";
import { toRows } from "@/features/previsionnel/lib/service-rows";
import { fmtNumber } from "@/features/previsionnel/lib/labels";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadServices } from "@/features/previsionnel/server/courses";
import { EmptyState } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : services des enseignants" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <PrevHeader title="Services des enseignants" description="Heures réparties en équivalent TD, comparées au service dû de chaque enseignant." crumbs={[{ label: "Services", href: "/previsionnel/services" }]} />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  return withAccess(async (ctx) => {
    const all = can.seeAllServices(ctx.dbRole);
    const { services, settings } = await inTenant(ctx, (tx) => loadServices(tx, ctx, all ? undefined : ctx.userId));
    if (!all) {
      const mine = services[0];
      if (!mine) return <EmptyState icon={Users} title="Aucun service calculé" description="Aucune heure n’est répartie à votre nom pour l’année en cours." />;
      return <ServiceView service={mine} coefficients={settings.hetd.coefficients} />;
    }
    if (services.length === 0) return <EmptyState icon={Users} title="Aucun enseignant" description="Aucun enseignant n’est rattaché au département pour cette année." />;
    const total = services.reduce((s, x) => s + x.summary.totalHetd, 0);
    const due = services.reduce((s, x) => s + (x.summary.effectiveDue ?? 0), 0);
    const over = services.filter((s) => s.summary.state === "sur-service").length;
    return (
      <>
        <section aria-labelledby="totaux" className="flex flex-col gap-1">
          <h2 id="totaux" className="text-lg font-semibold">Totaux du département</h2>
          <p className="text-fg-muted">
            {fmtNumber(total)} HETD réparties pour {fmtNumber(due)} HETD de service dû. {over} enseignant{over > 1 ? "s" : ""} au-dessus de leur service.
          </p>
        </section>
        <section aria-labelledby="liste" className="flex flex-col gap-3">
          <h2 id="liste" className="text-lg font-semibold">Un service par enseignant</h2>
          <ServicesTable rows={toRows(services)} />
        </section>
        <HetdSettingsForm settings={settings.hetd} canEdit={can.settings(ctx.dbRole)} />
      </>
    );
  });
}
