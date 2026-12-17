import type { Metadata } from "next";
import { Suspense } from "react";
import { TextSkeleton } from "@/features/cours/PageSkeleton";
import { PageReader } from "@/features/cours/PageReader";
import { assertModuleEnabled } from "@/modules/guard";

export const metadata: Metadata = { title: "Page de cours" };

export default function Page({ params }: { params: Promise<{ spaceId: string; pageId: string }> }) {
  assertModuleEnabled("cours");
  return (
    <Suspense fallback={<TextSkeleton />}>
      <PageReader params={params} />
    </Suspense>
  );
}
