import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { PageSkeleton } from "@/features/materiel/shared";
import { NeedSessionView } from "@/features/materiel/views-teacher";

async function Content({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return <NeedSessionView sessionId={sessionId} />;
}

export const metadata: Metadata = { title: "Besoin de matériel pour une séance" };

export default function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  assertModuleEnabled("materiel");
  return (
    <Suspense fallback={<PageSkeleton label="Chargement de la séance" />}>
      <Content params={params} />
    </Suspense>
  );
}
