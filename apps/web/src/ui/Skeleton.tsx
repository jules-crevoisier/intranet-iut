import type { ReactNode } from "react";
import { cn } from "./cn";

/** Bloc de chargement décoratif (masqué aux lecteurs d'écran). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("animate-[ui-pulse_1.6s_ease-in-out_infinite] rounded-md bg-surface-hover", className)}
    />
  );
}

/** Regroupe des Skeleton et annonce le chargement une seule fois. */
export function SkeletonGroup({
  label = "Chargement en cours",
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
