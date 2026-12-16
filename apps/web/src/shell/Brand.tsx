import { cn } from "@/ui/cn";

/** Marque : deux nœuds reliés (le « nexus ») et le nom. */
export function Brand({ hideName, className }: { hideName?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-[1.0625rem] font-bold tracking-tight", className)}>
      <svg aria-hidden viewBox="0 0 32 32" className="size-8 shrink-0">
        <rect width="32" height="32" rx="9" className="fill-accent" />
        <path d="M10 22 L22 10" style={{ stroke: "var(--accent-fg)" }} strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        <circle cx="10" cy="22" r="4" style={{ fill: "var(--accent-fg)" }} />
        <circle cx="22" cy="10" r="4" style={{ fill: "var(--accent-fg)" }} />
      </svg>
      <span className={hideName ? "sr-only" : "truncate"}>Nexus</span>
    </span>
  );
}
