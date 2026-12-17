import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";

export interface Failure {
  ok: false;
  error: string;
  code?: "overdue" | "conflict" | "rules" | "forbidden" | "invalid" | "notfound";
  loanId?: string;
  suggestions?: { start: string; end: string }[];
  messages?: string[];
}

export type ActionResult<T extends object = object> = ({ ok: true } & T) | Failure;

export function fail(
  error: string,
  code?: Failure["code"],
  extra: { loanId?: string; suggestions?: { start: string; end: string }[]; messages?: string[] } = {},
): Failure {
  return { ok: false, error, ...(code ? { code } : {}), ...extra };
}

export async function audit(
  tx: TenantTx,
  ctx: ServerContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, string | number | boolean | null | string[]>,
) {
  await tx.auditLog.create({
    data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType, entityId, ...(details ? { details } : {}) },
  });
}

export async function notifyUsers(
  tx: TenantTx,
  organizationId: string,
  userIds: string[],
  n: { title: string; body?: string; link?: string },
) {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  await tx.notification.createMany({
    data: unique.map((userId) => ({ organizationId, userId, kind: "PRET_MATERIEL" as const, title: n.title, body: n.body ?? null, link: n.link ?? null })),
  });
}

export async function managerIds(tx: TenantTx, organizationId: string): Promise<string[]> {
  const rows = await tx.membership.findMany({
    where: { organizationId, role: { in: ["GESTIONNAIRE", "ADMIN"] } },
    select: { userId: true },
    distinct: ["userId"],
  });
  return rows.map((r) => r.userId);
}

export function asString(v: unknown, max = 2000): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function asDate(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function asIdList(v: unknown, max = 50): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 64))].slice(0, max);
}
