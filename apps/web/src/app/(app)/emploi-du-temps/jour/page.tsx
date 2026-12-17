import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";
import { EdtActions } from "@/features/emploi-du-temps/EdtActions";
import { JourPage } from "@/features/emploi-du-temps/JourPage";

export const metadata: Metadata = { title: "Journée – Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Emploi du temps" actions={<EdtActions />} />
      <JourPage searchParams={searchParams} />
    </div>
  );
}
