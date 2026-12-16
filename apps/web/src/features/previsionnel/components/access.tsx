import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { getContext, type ServerContext } from "@/server/context";
import { getModule, roleLabels } from "@/modules/registry";
import { EmptyState, LinkButton, PageHeader } from "@/ui";
import { PrevNav } from "./PrevNav";

/** Rôles qui ont accès au module (registre) ; sinon, un état clair plutôt qu'une page vide. */
export async function withAccess(render: (ctx: ServerContext) => Promise<ReactNode> | ReactNode, deniedTitle?: string): Promise<ReactNode> {
  const ctx = await getContext();
  const mod = getModule("previsionnel");
  if (!mod.roles.includes(ctx.role)) {
    return (
      <>
      {deniedTitle ? <PageHeader title={deniedTitle} /> : null}
      <EmptyState
        icon={Lock}
        title="Ce module n’est pas disponible pour votre rôle"
        description={`Le rôle « ${roleLabels[ctx.role]} » n’y a pas accès. Changez de rôle de démonstration ou retournez à votre journée.`}
        action={<LinkButton href="/">Retour à Ma journée</LinkButton>}
      />
      </>
    );
  }
  return render(ctx);
}

export function PrevHeader({ title, description, crumbs, actions }: { title: string; description?: string; crumbs?: { label: string; href: string }[]; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Prévisionnel", href: "/previsionnel" }, ...(crumbs ?? [])]}
        actions={actions}
      />
      <PrevNav />
    </div>
  );
}
