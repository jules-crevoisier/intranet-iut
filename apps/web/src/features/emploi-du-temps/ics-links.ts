import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { epochKey, signToken, type IcsKind } from "./ics-token";
import { isManager } from "./queries";

/** Secret de signature des flux ICS : EDT_ICS_SECRET (ou AUTH_SECRET). Obligatoire en production. */
export function icsSecret(): string {
  const s = process.env.EDT_ICS_SECRET ?? process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("EDT_ICS_SECRET est requis en production pour signer les flux ICS.");
  return "nexus-dev-ics-secret-ne-pas-utiliser-en-production";
}

/** Génération courante d'un flux (0 tant qu'il n'a jamais été régénéré). */
export async function currentEpoch(tx: TenantTx, org: string, kind: IcsKind, id: string): Promise<number> {
  const row = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId: org, key: epochKey(kind, id) } }, select: { value: true } });
  const v = row?.value as { epoch?: unknown } | null | undefined;
  return typeof v?.epoch === "number" ? v.epoch : 0;
}

export async function bumpEpoch(tx: TenantTx, org: string, kind: IcsKind, id: string): Promise<number> {
  const next = (await currentEpoch(tx, org, kind, id)) + 1;
  await tx.organizationSetting.upsert({
    where: { scopeId_key: { scopeId: org, key: epochKey(kind, id) } },
    create: { organizationId: org, scopeId: org, key: epochKey(kind, id), value: { epoch: next } },
    update: { value: { epoch: next } },
  });
  return next;
}

export async function tokenFor(tx: TenantTx, org: string, kind: IcsKind, id: string): Promise<string> {
  return signToken({ o: org, k: kind, i: id, e: await currentEpoch(tx, org, kind, id) }, icsSecret());
}

/** Qui peut s'abonner à quoi : chacun à son propre flux, le responsable à tous, l'étudiant à ses groupes. */
export function canSubscribe(ctx: Pick<ServerContext, "role" | "userId">, kind: IcsKind, id: string, ownGroupIds: string[]): boolean {
  if (isManager(ctx)) return true;
  if (kind === "personne") return id === ctx.userId;
  if (kind === "groupe") return ctx.role === "etudiant" && ownGroupIds.includes(id);
  return false;
}
