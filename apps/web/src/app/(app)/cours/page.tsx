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
    <div className="flex flex-col gap-6">
      <PageHeader title="Cours" description="Vos supports de cours du semestre, la recherche dans tous les contenus et les pages modifiées récemment." />
      <Suspense fallback={<CoursSkeleton />}>
        <Home searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
