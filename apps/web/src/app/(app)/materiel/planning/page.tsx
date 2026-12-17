import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { PlanningView } from "@/features/materiel/views-manager";

export const metadata: Metadata = { title: "Planning d’occupation du matériel" };

export default function Page() {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement du planning" />}>
      <PlanningView />
    </Suspense>
  );
}
