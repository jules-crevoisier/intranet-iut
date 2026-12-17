import type { Metadata } from "next";
import { Suspense } from "react";
import { Home } from "@/features/cours/Home";
import { CoursSkeleton } from "@/features/cours/PageSkeleton";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";

export const metadata: Metadata = { title: "Cours" };

export default function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[]; archives?: string | string[] }> }) {
  assertModuleEnabled("cours");
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <PageHeader title="Cours" />
          <CoursSkeleton />
        </div>
      }
    >
      <Home searchParams={searchParams} />
    </Suspense>
  );
}
