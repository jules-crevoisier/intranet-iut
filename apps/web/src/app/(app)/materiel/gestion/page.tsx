import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { QueueView } from "@/features/materiel/views-manager";

export const metadata: Metadata = { title: "File des demandes de matériel" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement de la file" />}>
      <QueueView searchParams={searchParams} />
    </Suspense>
  );
}
