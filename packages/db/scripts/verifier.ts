/**
 * Contrôles de la base de démonstration et de la RLS (`pnpm db:verifier`).
 * Utilise DATABASE_URL (propriétaire) pour les comptages et APP_DATABASE_URL (rôle soumis à la RLS).
 */
import { createClient, withOrganization } from '../src/index';

try {
  process.loadEnvFile('.env');
} catch {}

const proprio = createClient(process.env.DATABASE_URL!);
const app = createClient(process.env.APP_DATABASE_URL!);
let echecs = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? 'OK     ' : 'ÉCHEC  '} ${msg}`);
  if (!cond) echecs++;
};

const racine = await proprio.organization.findFirstOrThrow({ where: { parentId: null } });
const tenant = racine.id;

// Comptages (propriétaire).
const [enseignants, etudiants, contraintes, cours, seances, prets] = await Promise.all([
  proprio.teacherProfile.count(), proprio.studentProfile.count(), proprio.teacherConstraint.count(),
  proprio.course.count(), proprio.session.count(), proprio.loan.count(),
]);
console.log({ enseignants, etudiants, contraintes, cours, seances, prets });
ok(enseignants === 20 && etudiants === 150, '20 enseignants, 150 étudiants');
const parStatut = await proprio.teacherConstraint.groupBy({ by: ['status'], _count: true });
ok(parStatut.length >= 5, `contraintes à ${parStatut.length} statuts : ${parStatut.map((s) => s.status).join(', ')}`);
const orphelins = await proprio.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint n FROM "Session" s WHERE "organizationId" <> ${tenant}`;
ok(orphelins[0]!.n === 0n, 'toutes les séances portent le bon organizationId');

// RLS (rôle applicatif).
const sansTenant = await app.user.count();
ok(sansTenant === 0, `sans app.organization_id : ${sansTenant} utilisateur visible (attendu 0)`);
const avec = await withOrganization(tenant, (tx) => tx.user.count(), app);
ok(avec === 176, `avec le bon tenant : ${avec} utilisateurs (attendu 176)`);
const autre = await withOrganization('autre-etablissement', (tx) => tx.user.count(), app);
ok(autre === 0, `avec un autre tenant : ${autre} utilisateur (attendu 0)`);

let refus = false;
try {
  await withOrganization('autre-etablissement', (tx) =>
    tx.notification.create({ data: { organizationId: tenant, userId: 'x', kind: 'SYSTEME', title: 'intrus' } }), app);
} catch { refus = true; }
ok(refus, 'insertion avec un organizationId étranger refusée (WITH CHECK)');

let auditModifie = false;
try {
  await withOrganization(tenant, (tx) => tx.auditLog.updateMany({ data: { action: 'falsifie' } }), app);
  auditModifie = true;
} catch {}
ok(!auditModifie, 'AuditLog non modifiable par le rôle applicatif');
const audit = await withOrganization(tenant, (tx) => tx.auditLog.create({ data: { organizationId: tenant, action: 'verif.test', entityType: 'Verif' } }), app);
ok(Boolean(audit.id), 'AuditLog : ajout autorisé');

await proprio.auditLog.deleteMany({ where: { action: 'verif.test' } });
await proprio.$disconnect();
await app.$disconnect();
process.exit(echecs ? 1 : 0);
