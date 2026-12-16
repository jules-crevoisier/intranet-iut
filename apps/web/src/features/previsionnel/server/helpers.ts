import "server-only";
import type { Prisma, TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { SETTING_WORKFLOW, parseWorkflowMap, type WorkflowEntry } from "../lib/settings";

/** Ligne d'audit (ajout seul). Aucune donnée sensible dans `details`. */
export async function writeAudit(tx: TenantTx, ctx: ServerContext, action: string, entityType: string, entityId: string | null, details?: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType, entityId, details: details ?? undefined } });
}

/** Met à jour l'entrée de circuit de validation d'une matière (stockée dans OrganizationSetting, au nœud du département). */
export async function setWorkflowEntry(tx: TenantTx, ctx: ServerContext, departmentId: string, courseId: string, entry: WorkflowEntry | null) {
  const existing = await tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, scopeId: departmentId, key: SETTING_WORKFLOW } });
  const map = parseWorkflowMap(existing?.value);
  if (entry) map[courseId] = entry;
  else delete map[courseId];
  const value = map as unknown as Prisma.InputJsonValue;
  if (existing) await tx.organizationSetting.update({ where: { id: existing.id }, data: { value } });
  else await tx.organizationSetting.create({ data: { organizationId: ctx.organizationId, scopeId: departmentId, key: SETTING_WORKFLOW, value } });
}

/** Utilisateurs d'un rôle donné dans des nœuds donnés (pour les notifications internes). */
export async function usersWithRole(
  tx: TenantTx,
  ctx: ServerContext,
  scopeIds: string[],
  roles: ("RESPONSABLE_EDT" | "CHEF_DEPARTEMENT" | "ADMIN" | "RESPONSABLE_FORMATION")[],
): Promise<string[]> {
  const rows = await tx.membership.findMany({
    where: { organizationId: ctx.organizationId, role: { in: roles }, OR: [{ scopeId: { in: scopeIds } }, { scopeId: ctx.organizationId }] },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

export async function notify(tx: TenantTx, ctx: ServerContext, userIds: string[], kind: "CONTRAINTE" | "SYSTEME", title: string, link: string, body?: string) {
  const ids = [...new Set(userIds)].filter((id) => id !== ctx.userId);
  if (!ids.length) return;
  await tx.notification.createMany({ data: ids.map((userId) => ({ organizationId: ctx.organizationId, userId, kind, title, body: body ?? null, link })) });
}
