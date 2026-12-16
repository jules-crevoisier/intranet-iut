import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";

/** Ajoute une ligne au journal d'audit (ajout seul), dans la transaction de l'action. Jamais de donnée sensible dans `details`. */
export async function ecrireAudit(
  tx: TenantTx,
  ctx: ServerContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>,
) {
  await tx.auditLog.create({
    data: {
      organizationId: ctx.organizationId,
      actorId: ctx.userId,
      action,
      entityType,
      entityId,
      details: (details ?? {}) as object,
    },
  });
}
