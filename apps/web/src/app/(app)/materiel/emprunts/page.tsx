import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { MyLoansView } from "@/features/materiel/views-student";

export const metadata: Metadata = { title: "Mes emprunts" };

export default function Page() {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement de vos emprunts" />}>
      <MyLoansView />
    </Suspense>
  );
}
