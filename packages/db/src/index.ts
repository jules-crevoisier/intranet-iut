import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from './generated/prisma/client';

// Tout le client généré (modèles, énumérations, types Prisma) est ré-exporté.
export * from './generated/prisma/client';

/** Client interactif d'une transaction (celui que reçoit withOrganization). */
export type TenantTx = Prisma.TransactionClient;

/** Crée un client Prisma sur l'URL donnée (adaptateur pg, pool de connexions par client). */
export function createClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globale = globalThis as unknown as { __intranetDb?: PrismaClient };

/**
 * Client partagé de l'application. Lit APP_DATABASE_URL (rôle `intranet_app`, soumis à la RLS),
 * à défaut DATABASE_URL. En production, APP_DATABASE_URL doit toujours être renseignée :
 * avec le rôle propriétaire la RLS serait contournée.
 */
export function db(): PrismaClient {
  const url = process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('APP_DATABASE_URL (ou DATABASE_URL) n’est pas renseignée.');
  globale.__intranetDb ??= createClient(url);
  return globale.__intranetDb;
}

/**
 * Exécute `fn` dans une transaction où le tenant est fixé (`app.organization_id`), de sorte que la RLS
 * ne laisse voir et écrire que les lignes de cet établissement. C'est le SEUL point d'entrée
 * autorisé pour lire ou écrire des données métier depuis l'application.
 *
 *   const cours = await withOrganization(orgId, (tx) => tx.course.findMany({ where: { organizationId: orgId } }));
 *
 * Garder aussi le filtre `organizationId` dans les requêtes (règle du dépôt) : la RLS est le filet.
 */
export async function withOrganization<T>(
  organizationId: string,
  fn: (tx: TenantTx) => Promise<T>,
  client: PrismaClient = db(),
): Promise<T> {
  if (!organizationId) throw new Error('organizationId requis.');
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId}, true)`;
    return fn(tx);
  });
}
