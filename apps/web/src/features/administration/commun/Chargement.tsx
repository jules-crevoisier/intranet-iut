import { Skeleton, SkeletonGroup } from "@/ui";

export function Chargement({ label = "Chargement de la page" }: { label?: string }) {
  return (
    <SkeletonGroup label={label} className="flex flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-5 w-96 max-w-full" />
      <Skeleton className="h-64 w-full" />
    </SkeletonGroup>
  );
}
