import { cn } from "@/ui/cn";

/** Pictogramme : deux nœuds reliés (le « nexus »). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={cn("size-9 shrink-0", className)}>
      <rect width="32" height="32" rx="9" fill="#6d52ff" />
      <path d="M10 22 L22 10" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      <circle cx="10" cy="22" r="4" fill="#ffffff" />
      <circle cx="22" cy="10" r="4" fill="#ffffff" />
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
