/** Code de sortie 0 si aucun établissement n'existe (base à remplir), 1 sinon. Utilisé par deploy/migrer.sh. */
import { createClient } from '../src/index';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante.');
const prisma = createClient(url);
const n = await prisma.organization.count();
await prisma.$disconnect();
process.exit(n === 0 ? 0 : 1);
