import { Skeleton, SkeletonGroup } from "@/ui";

export function CoursSkeleton() {
  return (
    <SkeletonGroup label="Chargement des cours" className="flex flex-col gap-4">
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </SkeletonGroup>
  );
}

export function TextSkeleton() {
  return (
    <SkeletonGroup label="Chargement de la page" className="flex max-w-[68ch] flex-col gap-3">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="mt-4 h-6 w-1/2" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </SkeletonGroup>
  );
}
