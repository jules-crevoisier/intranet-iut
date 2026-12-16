import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { CourseWorkspace } from "@/features/previsionnel/components/course/CourseWorkspace";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { loadCourseDetail } from "@/features/previsionnel/server/course-detail";

export const metadata: Metadata = { title: "Prévisionnel : fiche matière" };

export default function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ onglet?: string }> }) {
  assertModuleEnabled("previsionnel");
  return (
    <Suspense fallback={<div className="flex flex-col gap-8"><PrevHeader title="Fiche matière" /><PageSkeleton /></div>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ onglet?: string }> }) {
  const [{ id }, { onglet }] = await Promise.all([params, searchParams]);
  return (
    <div className="flex flex-col gap-8">
      {await withAccess(async (ctx) => {
        const course = await inTenant(ctx, (tx) => loadCourseDetail(tx, ctx, id));
        if (!course) notFound();
        return (
          <>
            <PrevHeader title={`${course.code} – ${course.title}`} description={`Semestre ${course.periodCode}, ${course.programCode} – ${course.programName}, ${course.departmentName}.`} crumbs={[{ label: `${course.code} – ${course.title}`, href: `/previsionnel/matieres/${course.id}` }]} />
            <CourseWorkspace course={course} initialTab={onglet} />
          </>
        );
      }, "Fiche matière")}
    </div>
  );
}
