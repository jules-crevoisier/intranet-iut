import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";
import { EdtActions } from "@/features/emploi-du-temps/EdtActions";
import { WeekPage, type RawSearchParams } from "@/features/emploi-du-temps/WeekPage";

export const metadata: Metadata = { title: "Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Emploi du temps" actions={<EdtActions />}
      />
      <WeekPage basePath="/emploi-du-temps" searchParams={searchParams} />
    </div>
  );
}
