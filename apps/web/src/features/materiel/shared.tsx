import { Suspense, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { EmptyState, Link, LinkButton, PageHeader, Skeleton, SkeletonGroup, StatusBadge } from "@/ui";
import { getContext } from "@/server/context";
import { canFollowNeeds, isManager, isStudent } from "./access";
import { SubNav, type SubNavLink } from "./SubNav";
import type { Place } from "./place";
import { loanState } from "./states";
import { formatDateTime } from "./tz";

const TZ = "Europe/Paris";

export function LoanStateBadge({ status, withReserves }: { status: string; withReserves?: boolean }) {
  const s = loanState(status, { withReserves });
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
}

/** Lieu de retrait ; le nom de la salle renvoie à sa fiche quand elle existe. */
export function PlaceText({ place }: { place: Place }) {
  if (!place.roomId) return <>{place.label}</>;
  return (
    <>
      <Link href={`/salles/${place.roomId}`}>{place.roomLabel ?? place.label}</Link>
      {place.location ? `, ${place.location}` : null}
    </>
  );
}

export function Period({ start, end }: { start: Date; end: Date }) {
  return (
    <span>
      {formatDateTime(start, TZ)} <span aria-hidden>→</span>
      <span className="sr-only"> jusqu’au </span> {formatDateTime(end, TZ)}
    </span>
  );
}

export function PageSkeleton({ label = "Chargement de la page" }: { label?: string }) {
  return (
    <SkeletonGroup label={label} className="flex flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </SkeletonGroup>
  );
}

export function Restricted({ message }: { message: string }) {
  return (
    <EmptyState
      icon={Lock}
      title="Cette page n’est pas disponible pour votre rôle"
      description={message}
      action={<LinkButton href="/materiel">Retour au matériel</LinkButton>}
    />
  );
}

async function NavInner() {
  const ctx = await getContext();
  const links: SubNavLink[] = [];
  if (isManager(ctx)) {
    links.push(
      { href: "/materiel/gestion", label: "File des demandes" },
      { href: "/materiel/inventaire", label: "Inventaire" },
      { href: "/materiel/planning", label: "Planning d’occupation" },
      { href: "/materiel/besoins", label: "Besoins de cours" },
      { href: "/materiel/catalogue", label: "Catalogue" },
    );
  } else if (isStudent(ctx)) {
    links.push(
      { href: "/materiel", label: "Catalogue", exact: true },
      { href: "/materiel/emprunter", label: "Emprunter" },
      { href: "/materiel/emprunts", label: "Mes emprunts" },
    );
  } else if (canFollowNeeds(ctx)) {
    links.push({ href: "/materiel", label: "Catalogue", exact: true }, { href: "/materiel/besoins", label: "Besoins de cours" });
  }
  return <SubNav links={links} />;
}

/** Navigation du module, lue sous Suspense (elle dépend du rôle). */
export function ModuleNav(): ReactNode {
  return (
    <Suspense fallback={<Skeleton className="h-11 w-full max-w-lg" />}>
      <NavInner />
    </Suspense>
  );
}

export function fullName(u: { firstName: string; lastName: string }): string {
  return `${u.firstName} ${u.lastName}`;
}

/** En-tête de page (titre unique) suivi de la navigation du module. */
export function PageFrame({
  title,
  description,
  breadcrumbs,
  actions,
  children,
}: {
  title: string;
  description?: string;
  breadcrumbs?: { label: string; href: string }[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={title}
        description={description}
        actions={actions}
        breadcrumbs={breadcrumbs ?? [{ label: "Ma journée", href: "/" }, { label: "Matériel", href: "/materiel" }]}
      />
      <ModuleNav />
      {children}
    </div>
  );
}

export function SimpleTable({ caption, headers, children }: { caption: string; headers: string[]; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={caption}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- région défilante : atteignable au clavier (WCAG 2.1.1)
      tabIndex={0}
      className="relative overflow-x-auto rounded-lg border border-border bg-surface"
    >
      <table className="w-full min-w-[44rem] border-collapse text-left text-base">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-muted">
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col" className="h-11 px-4 text-sm font-medium text-fg-muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const cellClass = "border-t border-border px-4 py-3 align-top";
