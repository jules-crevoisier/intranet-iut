import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { LoanDetailView } from "@/features/materiel/views-student";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LoanDetailView id={id} />;
}

export const metadata: Metadata = { title: "Détail d’un emprunt" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement de l’emprunt" />}>
      <Content params={params} />
    </Suspense>
  );
}
