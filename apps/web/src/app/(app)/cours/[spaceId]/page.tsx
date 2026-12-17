import type { Metadata } from "next";
import { Suspense } from "react";
import { TextSkeleton } from "@/features/cours/PageSkeleton";
import { SpaceHome } from "@/features/cours/SpaceHome";
import { assertModuleEnabled } from "@/modules/guard";

export const metadata: Metadata = { title: "Espace de cours" };

export default function Page({ params }: { params: Promise<{ spaceId: string }> }) {
  assertModuleEnabled("cours");
  return (
    <Suspense fallback={<TextSkeleton />}>
      <SpaceHome params={params} />
    </Suspense>
  );
}
