import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { cn } from "./cn";

export interface PageHeaderProps {
  /** Titre de page : un seul h1 par page. */
  title: string;
  description?: string;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
  className?: string;
}

/**
 * En-tête de page : bandeau blanc pleine largeur collé à la barre du haut,
 * titre à gauche, actions à droite. La navigation du module se place juste dessous.
 */
export function PageHeader({ title, description, breadcrumbs, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "nx-pagehead -mx-[calc(50vw-50%)] -mt-8 mb-0 border-b border-border bg-surface px-[calc(50vw-50%)] pb-6 pt-6",
        className,
      )}
    >
      <div className="flex flex-col gap-2">
        {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-[1.625rem] font-normal leading-tight md:text-[1.875rem]">{title}</h1>
            {description ? <p className="max-w-2xl text-[0.875rem] text-fg">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}
