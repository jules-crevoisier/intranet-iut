import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorPage } from "@/features/cours/EditorPage";
import { TextSkeleton } from "@/features/cours/PageSkeleton";
import { assertModuleEnabled } from "@/modules/guard";

export const metadata: Metadata = { title: "Modifier une page de cours" };

export default function Page({ params }: { params: Promise<{ spaceId: string; pageId: string }> }) {
  assertModuleEnabled("cours");
  return (
    <Suspense fallback={<TextSkeleton />}>
      <EditorPage params={params} />
    </Suspense>
  );
}
