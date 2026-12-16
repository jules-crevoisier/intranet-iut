import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createClient, withOrganization, type PrismaClient, type Role as DbRole, type TenantTx } from "@nexus/db";
import type { Role } from "@/modules/registry";

/** Nom du cookie qui porte le rôle de démonstration (miroir du sélecteur de rôle). */
export const ROLE_COOKIE = "nexus-role";

/** Rôle de l'interface vers rôle en base. */
const ROLE_MAP: Record<Role, DbRole> = {
  etudiant: "ETUDIANT",
  enseignant: "ENSEIGNANT",
  "responsable-edt": "RESPONSABLE_EDT",
  "responsable-formation": "RESPONSABLE_FORMATION",
  "chef-departement": "CHEF_DEPARTEMENT",
  gestionnaire: "GESTIONNAIRE",
  secretariat: "SECRETARIAT",
  direction: "DIRECTION",
  administrateur: "ADMIN",
};

export type ServerContext = {
  /** Établissement racine (tenant). */
  organizationId: string;
  /** Nœud de rattachement de l'utilisateur (département le plus souvent). */
  scopeId: string;
  userId: string;
  role: Role;
  dbRole: DbRole;
};

let ownerClient: PrismaClient | undefined;
let organizationIdCache: string | undefined;

/**
 * Démonstration uniquement : retrouve l'établissement par son code (NEXUS_ORGANIZATION_CODE, défaut UDEMO)
 * avec le rôle propriétaire. Sera remplacé par le SSO, qui fournira directement l'établissement.
 */
async function resolveOrganizationId(): Promise<string> {
  if (process.env.NEXUS_ORGANIZATION_ID) return process.env.NEXUS_ORGANIZATION_ID;
  if (organizationIdCache) return organizationIdCache;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL ou NEXUS_ORGANIZATION_ID requis pour la démonstration.");
  ownerClient ??= createClient(url);
  const code = process.env.NEXUS_ORGANIZATION_CODE ?? "UDEMO";
  const org = await ownerClient.organization.findFirst({ where: { kind: "ETABLISSEMENT", code }, select: { id: true } });
  if (!org) throw new Error(`Établissement de démonstration « ${code} » introuvable : lancer pnpm db:seed.`);
  organizationIdCache = org.id;
  return org.id;
}

function isRole(v: string | undefined): v is Role {
  return !!v && v in ROLE_MAP;
}

/** Contexte de la requête courante : établissement, utilisateur de démonstration et rôle. */
export async function getContext(): Promise<ServerContext> {
  // Les transactions Prisma génèrent des identifiants aléatoires : pas de lecture pendant le prérendu.
  await connection();
  const jar = await cookies();
  const raw = jar.get(ROLE_COOKIE)?.value;
  const role: Role = isRole(raw) ? raw : "enseignant";
  const dbRole = ROLE_MAP[role];
  const organizationId = await resolveOrganizationId();
  const membership = await withOrganization(organizationId, (tx) =>
    tx.membership.findFirst({
      where: { organizationId, role: dbRole },
      orderBy: { createdAt: "asc" },
      select: { userId: true, scopeId: true },
    }),
  );
  if (!membership) throw new Error(`Aucun compte de démonstration pour le rôle ${dbRole}.`);
  return { organizationId, scopeId: membership.scopeId, userId: membership.userId, role, dbRole };
}

/** Exécute fn dans une transaction limitée à l'établissement du contexte (RLS). Seul accès autorisé aux données. */
export function inTenant<T>(ctx: ServerContext, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  return withOrganization(ctx.organizationId, fn);
}

