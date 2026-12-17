import type { Metadata } from "next";
import { Suspense } from "react";
import { TextSkeleton } from "@/features/cours/PageSkeleton";
import { SessionDayPage } from "@/features/cours/SessionDayPage";
import { assertModuleEnabled } from "@/modules/guard";

export const metadata: Metadata = { title: "Cours du jour" };

export default function Page({ params, searchParams }: { params: Promise<{ sessionId: string }>; searchParams: Promise<{ page?: string | string[] }> }) {
  assertModuleEnabled("cours");
  return (
    <Suspense fallback={<TextSkeleton />}>
      <SessionDayPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
