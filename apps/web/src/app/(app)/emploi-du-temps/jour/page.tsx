import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { JourPage } from "@/features/emploi-du-temps/JourPage";

export const metadata: Metadata = { title: "Journée – Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Emploi du temps" breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Jour", href: "/emploi-du-temps/jour" }]} />
      <EdtNav current="jour" />
      <JourPage searchParams={searchParams} />
    </div>
  );
}
