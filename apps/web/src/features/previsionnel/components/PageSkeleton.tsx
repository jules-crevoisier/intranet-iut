import { Skeleton, SkeletonGroup } from "@/ui";

export function PageSkeleton({ label = "Chargement du prévisionnel" }: { label?: string }) {
  return (
    <SkeletonGroup label={label} className="flex flex-col gap-4">
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-64 w-full" />
    </SkeletonGroup>
  );
}
