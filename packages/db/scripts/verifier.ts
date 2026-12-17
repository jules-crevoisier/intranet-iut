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
ok(parStatut.length >= 7, `contraintes à ${parStatut.length} statuts : ${parStatut.map((s) => s.status).join(', ')}`);
const orphelins = await proprio.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint n FROM "Session" s WHERE "organizationId" <> ${tenant}`;
ok(orphelins[0]!.n === 0n, 'toutes les séances portent le bon organizationId');

// Consolidation : modules, comptes de démonstration, séances à venir, année suivante, besoins, statuts.
const modules = await proprio.organizationModule.count({ where: { scopeId: tenant, enabled: true } });
ok(modules === 9, `${modules} modules activés sur l'établissement (attendu 9)`);
const roles = ['ETUDIANT', 'ENSEIGNANT', 'RESPONSABLE_EDT', 'RESPONSABLE_FORMATION', 'CHEF_DEPARTEMENT', 'GESTIONNAIRE', 'SECRETARIAT', 'DIRECTION', 'ADMIN'] as const;
for (const role of roles) {
  const m = await proprio.membership.findFirst({ where: { role }, orderBy: { createdAt: 'asc' }, include: { user: true } });
  ok(Boolean(m?.user.ssoSubject.startsWith('demo-')), `compte de démonstration pour ${role}`);
}
const aVenir = await proprio.session.count({ where: { status: 'PUBLIEE', startsAt: { gt: new Date('2026-12-16T12:00:00Z') } } });
ok(aVenir > 20, `${aVenir} séances publiées à venir`);
const suivante = await proprio.academicYear.findFirst({ where: { label: '2027-2028', current: false } });
ok(Boolean(suivante), 'année 2027-2028 non courante');
const besoins = await proprio.courseEquipmentNeed.count();
ok(besoins >= 3, `${besoins} besoins de matériel de cours`);
const statutsFiche = await proprio.course.groupBy({ by: ['status'] });
ok(['BROUILLON', 'A_VALIDER', 'VALIDEE', 'VERROUILLEE', 'HORS_SERVICE'].every((x) => statutsFiche.some((g) => g.status === x)), 'fiches matière aux 5 statuts');
const statutsPret = new Set((await proprio.loan.findMany({ select: { status: true } })).map((l) => l.status));
ok(statutsPret.has('ANNULE') && statutsPret.has('EN_RETARD'), 'prêts : statut ANNULE présent');
ok(parStatut.some((s) => s.status === 'TRANSMISE') && parStatut.some((s) => s.status === 'PARTIELLE'), 'contraintes TRANSMISE et PARTIELLE présentes');
const liees = await proprio.session.count({ where: { coursePageId: { not: null } } });
ok(liees > 0, `${liees} séances liées à une page de cours`);
const sansRls = await proprio.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint n FROM pg_tables t WHERE t.schemaname = 'public' AND NOT t.rowsecurity
  AND EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.tablename AND c.column_name = 'organizationId')`;
ok(sansRls[0]!.n === 0n, 'RLS activée sur toutes les tables à organizationId');

// RLS (rôle applicatif).
const sansTenant = await app.user.count();
ok(sansTenant === 0, `sans app.organization_id : ${sansTenant} utilisateur visible (attendu 0)`);
const avec = await withOrganization(tenant, (tx) => tx.user.count(), app);
ok(avec === 176, `avec le bon tenant : ${avec} utilisateurs (attendu 176)`);
const autre = await withOrganization('autre-etablissement', (tx) => tx.user.count(), app);
ok(autre === 0, `avec un autre tenant : ${autre} utilisateur (attendu 0)`);

const sansTenantBesoins = await app.courseEquipmentNeed.count();
const avecBesoins = await withOrganization(tenant, (tx) => tx.courseEquipmentNeed.count(), app);
ok(sansTenantBesoins === 0 && avecBesoins === besoins, `RLS sur CourseEquipmentNeed : ${sansTenantBesoins} sans tenant, ${avecBesoins} avec`);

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
