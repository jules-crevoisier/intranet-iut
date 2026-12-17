import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { CatalogueView } from "@/features/materiel/views-student";

export const metadata: Metadata = { title: "Catalogue du matériel" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement du catalogue" />}>
      <CatalogueView searchParams={searchParams} action="/materiel/catalogue" />
    </Suspense>
  );
}
