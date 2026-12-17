import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportPage } from "@/features/cours/ImportPage";
import { TextSkeleton } from "@/features/cours/PageSkeleton";
import { assertModuleEnabled } from "@/modules/guard";

export const metadata: Metadata = { title: "Importer depuis BookStack" };

export default function Page() {
  assertModuleEnabled("cours");
  return (
    <Suspense fallback={<TextSkeleton />}>
      <ImportPage />
    </Suspense>
  );
}
