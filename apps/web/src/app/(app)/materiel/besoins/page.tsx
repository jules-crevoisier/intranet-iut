import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { NeedsListView } from "@/features/materiel/views-teacher";

export const metadata: Metadata = { title: "Matériel pour mes séances" };

export default function Page() {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement des séances" />}>
      <NeedsListView />
    </Suspense>
  );
}
