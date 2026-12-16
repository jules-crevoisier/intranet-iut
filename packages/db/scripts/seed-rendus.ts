/** Rejoue uniquement les rendus de démonstration : `pnpm db:seed:rendus`. */
import { createClient } from '../src/index';
import { semerRendus } from '../prisma/seed-rendus';

try {
  process.loadEnvFile('.env');
} catch {}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante.');
const prisma = createClient(url);
const code = process.env.NEXUS_ORGANIZATION_CODE ?? 'UDEMO';
try {
  const org = await prisma.organization.findFirst({ where: { kind: 'ETABLISSEMENT', code }, select: { id: true } });
  if (!org) throw new Error(`Établissement « ${code} » introuvable.`);
  console.log(`Rendus : ${await semerRendus(prisma, org.id)}.`);
} finally {
  await prisma.$disconnect();
}
