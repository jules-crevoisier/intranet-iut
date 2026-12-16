import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { ServiceView } from "@/features/previsionnel/components/ServiceView";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadServices } from "@/features/previsionnel/server/courses";

export const metadata: Metadata = { title: "Prévisionnel : service d’un enseignant" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  assertModuleEnabled("previsionnel");
  return (
    <Suspense fallback={<div className="flex flex-col gap-8"><PrevHeader title="Service d’un enseignant" /><PageSkeleton /></div>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex flex-col gap-8">
      {await withAccess(async (ctx) => {
        // Un enseignant ne voit que son propre service.
        if (!can.seeAllServices(ctx.dbRole) && id !== ctx.userId) notFound();
        const { services, settings } = await inTenant(ctx, (tx) => loadServices(tx, ctx, id));
        const service = services[0];
        if (!service) notFound();
        return (
          <>
            <PrevHeader title={`Service de ${service.name}`} description={`${service.statusLabel}, trigramme ${service.code}.`} crumbs={[{ label: "Services", href: "/previsionnel/services" }, { label: service.name, href: `/previsionnel/services/${id}` }]} />
            <ServiceView service={service} coefficients={settings.hetd.coefficients} canAdjust={can.adjustReductions(ctx.dbRole)} />
          </>
        );
      }, "Service d’un enseignant")}
    </div>
  );
}
