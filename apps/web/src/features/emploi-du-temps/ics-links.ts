import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { feedKindOf, signToken, type IcsKind } from "./ics-token";
import { seesAllPlannings } from "./queries";

/** Secret de signature des flux ICS : EDT_ICS_SECRET (ou AUTH_SECRET). Obligatoire en production. */
export function icsSecret(): string {
  const s = process.env.EDT_ICS_SECRET ?? process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("EDT_ICS_SECRET est requis en production pour signer les flux ICS.");
  return "nexus-dev-ics-secret-ne-pas-utiliser-en-production";
}

export interface FeedState {
  epoch: number;
  revoked: boolean;
}

/** État d'un flux (IcsFeed) ; absent = jamais créé. */
export async function findFeed(tx: TenantTx, org: string, kind: IcsKind, id: string) {
  return tx.icsFeed.findUnique({ where: { organizationId_kind_targetId: { organizationId: org, kind: feedKindOf[kind], targetId: id } } });
}

/** Régénère le flux : l'ancien jeton cesse de fonctionner (epoch + 1) et le flux est réactivé. */
export async function bumpEpoch(tx: TenantTx, org: string, kind: IcsKind, id: string): Promise<number> {
  const feed = await tx.icsFeed.upsert({
    where: { organizationId_kind_targetId: { organizationId: org, kind: feedKindOf[kind], targetId: id } },
    create: { organizationId: org, kind: feedKindOf[kind], targetId: id, epoch: 1 },
    update: { epoch: { increment: 1 }, revokedAt: null, revokedById: null },
  });
  return feed.epoch;
}

/** Désactive le flux jusqu'à régénération : tous les liens existants répondent « révoqué ». */
export async function revokeFeed(tx: TenantTx, org: string, kind: IcsKind, id: string, userId: string): Promise<void> {
  await tx.icsFeed.upsert({
    where: { organizationId_kind_targetId: { organizationId: org, kind: feedKindOf[kind], targetId: id } },
    create: { organizationId: org, kind: feedKindOf[kind], targetId: id, revokedAt: new Date(), revokedById: userId },
    update: { revokedAt: new Date(), revokedById: userId },
  });
}

/** Jeton courant d'un flux (le flux est créé à la première demande) et son état. */
export async function tokenFor(tx: TenantTx, org: string, kind: IcsKind, id: string): Promise<{ token: string; revoked: boolean }> {
  const feed = await tx.icsFeed.upsert({
    where: { organizationId_kind_targetId: { organizationId: org, kind: feedKindOf[kind], targetId: id } },
    create: { organizationId: org, kind: feedKindOf[kind], targetId: id },
    update: {},
  });
  return { token: signToken({ o: org, k: kind, i: id, e: feed.epoch }, icsSecret()), revoked: feed.revokedAt != null };
}

/** Qui peut s'abonner à quoi : chacun à son propre flux, l'étudiant à ses groupes, les rôles de lecture globale à tous. */
export function canSubscribe(ctx: Pick<ServerContext, "role" | "userId">, kind: IcsKind, id: string, ownGroupIds: string[]): boolean {
  if (kind === "personne" && id === ctx.userId) return true;
  if (seesAllPlannings(ctx)) return true;
  if (kind === "groupe") return ctx.role === "etudiant" && ownGroupIds.includes(id);
  return false;
}
