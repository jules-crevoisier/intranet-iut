import { cn } from "@/ui/cn";

export function Brand({ hideName, className }: { hideName?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-accent text-sm font-bold text-accent-fg">
        N
      </span>
      <span className={hideName ? "sr-only" : "truncate"}>Nexus</span>
    </span>
  );
}
