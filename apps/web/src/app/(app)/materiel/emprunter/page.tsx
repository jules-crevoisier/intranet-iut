import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { BorrowView } from "@/features/materiel/views-student";

export const metadata: Metadata = { title: "Emprunter du matériel" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement de l’assistant d’emprunt" />}>
      <BorrowView searchParams={searchParams} />
    </Suspense>
  );
}
