import { CircleAlert, CircleCheck, CircleDashed, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

/** Chaque état a sa propre forme d'icône : jamais la couleur seule. */
const tones: Record<Tone, { icon: LucideIcon; classes: string; text: string }> = {
  success: { icon: CircleCheck, classes: "bg-success-soft text-success-fg", text: "text-success-fg" },
  warning: { icon: TriangleAlert, classes: "bg-warning-soft text-warning-fg", text: "text-warning-fg" },
  danger: { icon: CircleAlert, classes: "bg-danger-soft text-danger-fg", text: "text-danger-fg" },
  info: { icon: Info, classes: "bg-accent-soft text-accent-soft-fg", text: "text-accent" },
  neutral: { icon: CircleDashed, classes: "bg-surface-muted text-fg-muted", text: "text-fg-muted" },
};

export function StatusIcon({ tone, className }: { tone: Tone; className?: string }) {
  const Icon = tones[tone].icon;
  return <Icon aria-hidden className={cn("shrink-0", tones[tone].text, className)} />;
}

export interface StatusBadgeProps {
  tone: Tone;
  /** Le libellé textuel de l'état est obligatoire. */
  children: ReactNode;
  className?: string;
}

export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  const Icon = tones[tone].icon;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold leading-5 whitespace-nowrap",
        tones[tone].classes,
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}
