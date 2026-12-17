import { Skeleton, SkeletonGroup } from "@/ui";

export default function Loading() {
  return (
    <SkeletonGroup label="Chargement de l’emploi du temps" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-11 w-full max-w-xl" />
      <Skeleton className="h-96 w-full" />
    </SkeletonGroup>
  );
}
