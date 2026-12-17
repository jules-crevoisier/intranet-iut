import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

/** Icône dans un cercle fin, devant un titre de carte. */
export function CardIcon({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-[2.375rem] shrink-0 place-items-center rounded-[8px] bg-[#f2f1ed] text-[#5f5f5c]", className)}>
      <Icon className="size-5" strokeWidth={1.6} />
    </span>
  );
}

export interface CardProps {
  title?: string;
  /** Niveau du titre pour respecter la hiérarchie de la page. */
  headingLevel?: 2 | 3;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Pastille ou icône devant le titre. */
  icon?: ReactNode;
  /** Remplace le fond blanc bordé (ex. fond teinté d'un module). */
  surface?: string;
}

/** Conteneur sobre : fond, bordure fine, titre. Rien d'autre. */
export function Card({ title, headingLevel = 2, actions, children, className, icon, surface }: CardProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div data-card className={cn("flex flex-col gap-5 rounded-lg p-6", surface ?? "border border-border bg-surface", className)}>
      {title || actions ? (
        <div className="flex items-center justify-between gap-3">
          {title ? (
            <div className="flex min-w-0 items-center gap-3">
              {icon}
              <Heading className="text-[1.0625rem] font-medium leading-snug">{title}</Heading>
            </div>
          ) : (
            <span />
          )}
          {actions}
        </div>
      ) : null}
      {children}
    </div>
  );
}
