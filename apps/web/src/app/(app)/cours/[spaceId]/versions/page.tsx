import type { Metadata } from "next";
import { Suspense } from "react";
import { TextSkeleton } from "@/features/cours/PageSkeleton";
import { VersionsPage } from "@/features/cours/VersionsPage";
import { assertModuleEnabled } from "@/modules/guard";

export const metadata: Metadata = { title: "Versions d’un cours" };

export default function Page({ params }: { params: Promise<{ spaceId: string }> }) {
  assertModuleEnabled("cours");
  return (
    <Suspense fallback={<TextSkeleton />}>
      <VersionsPage params={params} />
    </Suspense>
  );
}
