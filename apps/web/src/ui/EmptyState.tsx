import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** Action principale (Button, LinkButton). */
  action?: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, headingLevel = 2, className }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className={cn("mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-14 text-center", className)}>
      {Icon ? (
        <span className="grid size-12 place-items-center rounded-[10px] border border-border bg-surface text-fg-muted">
          <Icon aria-hidden className="size-6" strokeWidth={1.5} />
        </span>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Heading className="text-lg font-semibold">{title}</Heading>
        {description ? <p className="text-fg-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
