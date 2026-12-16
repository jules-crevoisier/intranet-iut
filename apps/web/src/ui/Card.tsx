import type { ReactNode } from "react";
import { cn } from "./cn";

export interface CardProps {
  title?: string;
  /** Niveau du titre pour respecter la hiérarchie de la page. */
  headingLevel?: 2 | 3;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Conteneur sobre : fond, bordure fine, titre. Rien d'autre. */
export function Card({ title, headingLevel = 2, actions, children, className }: CardProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className={cn("flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 md:p-6", className)}>
      {title || actions ? (
        <div className="flex items-center justify-between gap-3">
          {title ? <Heading className="text-xl font-bold leading-snug">{title}</Heading> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </div>
  );
}
