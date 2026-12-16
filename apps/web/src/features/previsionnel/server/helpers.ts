import "server-only";
import type { Prisma, Role as DbRole, TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";

/** Ligne d'audit (ajout seul). Aucune donnée sensible dans `details`. */
export async function writeAudit(tx: TenantTx, ctx: ServerContext, action: string, entityType: string, entityId: string | null, details?: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType, entityId, details: details ?? undefined } });
}

/** Utilisateurs d'un rôle donné dans des nœuds donnés (pour les notifications internes). */
export async function usersWithRole(tx: TenantTx, ctx: ServerContext, scopeIds: string[], roles: DbRole[]): Promise<string[]> {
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

/**
 * Enregistre un paramètre du nœud et sa révision : la version courante augmente à chaque changement,
 * l'ancienne valeur reste lisible dans SettingRevision (coefficients HETD, circuit des contraintes).
 */
export async function saveSetting(tx: TenantTx, ctx: ServerContext, scopeId: string, key: string, value: Prisma.InputJsonValue, note?: string): Promise<string> {
  const existing = await tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, scopeId, key } });
  if (existing) {
    const version = existing.version + 1;
    await tx.organizationSetting.update({ where: { id: existing.id }, data: { value, version, updatedById: ctx.userId } });
    await tx.settingRevision.create({ data: { organizationId: ctx.organizationId, settingId: existing.id, version, value, authorId: ctx.userId, note: note ?? null } });
    return existing.id;
  }
  const created = await tx.organizationSetting.create({ data: { organizationId: ctx.organizationId, scopeId, key, value, version: 1, updatedById: ctx.userId } });
  await tx.settingRevision.create({ data: { organizationId: ctx.organizationId, settingId: created.id, version: 1, value, authorId: ctx.userId, note: note ?? null } });
  return created.id;
}
