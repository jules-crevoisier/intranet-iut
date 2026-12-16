import type { Metadata } from "next";
import { Suspense } from "react";
import { Chargement } from "@/features/administration/commun/Chargement";
import { AgendaMois } from "@/features/agenda/AgendaMois";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { PageHeader } from "@/ui";

export const metadata: Metadata = { title: "Agenda" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("agenda");
  const m = getModule("agenda");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={m.label} description={m.description} breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: m.label, href: m.route }]} />
      <Suspense fallback={<Chargement label="Chargement de l’agenda" />}>
        <AgendaMois searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
