/**
 * Rejoue uniquement les annonces et liens rapides de démonstration de l'établissement UDEMO,
 * sans toucher aux autres données : `pnpm db:seed:portail`.
 */
import { createClient } from '../src/index';
import { semerPortail } from '../prisma/seed-portail';

try {
  process.loadEnvFile('.env');
} catch {}

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante.');
const prisma = createClient(url);

const code = process.env.NEXUS_ORGANIZATION_CODE ?? 'UDEMO';
try {
  const org = await prisma.organization.findFirst({ where: { kind: 'ETABLISSEMENT', code }, select: { id: true } });
  if (!org) throw new Error(`Établissement « ${code} » introuvable : lancer pnpm db:seed.`);
  const r = await semerPortail(prisma, org.id);
  console.log(`Portail : ${r.annonces} annonces et ${r.liens} liens rapides.`);
} finally {
  await prisma.$disconnect();
}
