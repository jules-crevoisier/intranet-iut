import { cn } from "@/ui/cn";

/** Pictogramme : deux nœuds reliés (le « nexus »). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={cn("size-9 shrink-0 text-accent", className)}>
      <path d="M9 23 L23 9" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="9" cy="23" r="5" fill="currentColor" />
      <circle cx="23" cy="9" r="5" fill="currentColor" />
    </svg>
  );
}

/** Marque et nom du produit. */
export function Brand({ hideName, className }: { hideName?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-[1.0625rem] font-bold tracking-tight", className)}>
      <BrandMark className="size-8" />
      <span className={hideName ? "sr-only" : "truncate"}>Nexus</span>
    </span>
  );
}
