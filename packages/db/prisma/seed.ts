/**
 * Données de démonstration : 100 % FICTIVES (noms générés par faker, domaine .invalid, numéros inventés).
 * Rejouable : vide d'abord toutes les tables métier. À exécuter avec le rôle propriétaire (DATABASE_URL),
 * qui contourne la RLS : `pnpm db:seed`.
 */
import { fakerFR as faker } from '@faker-js/faker';
import { createClient } from '../src/index';
import type { Prisma } from '../src/index';
import { semerPortail } from './seed-portail';
import { semerRendus } from './seed-rendus';

try {
  process.loadEnvFile('.env');
} catch {}

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante.');
const prisma = createClient(url);

faker.seed(20261215);

/** Identifiant de forme cuid, déterministe (pour relier les lignes avant insertion en masse). */
const nid = () => 'c' + faker.string.alphanumeric({ length: 24, casing: 'lower' });
const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const at = (iso: string) => new Date(iso);
const d = (iso: string) => new Date(iso + 'T00:00:00Z');

async function vider() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const liste = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${liste} RESTART IDENTITY CASCADE`);
}

async function main() {
  await vider();

  // ---------------------------------------------------------------- Organisations
  const orgId = nid();
  const iutId = nid();
  const mmiId = nid();
  const infoId = nid();
  await prisma.organization.create({
    data: { id: orgId, organizationId: orgId, kind: 'ETABLISSEMENT', code: 'UDEMO', name: 'Université de démonstration' },
  });
  await prisma.organization.createMany({
    data: [
      { id: iutId, organizationId: orgId, parentId: orgId, kind: 'COMPOSANTE', code: 'IUTD', name: 'IUT de démonstration' },
      { id: mmiId, organizationId: orgId, parentId: iutId, kind: 'DEPARTEMENT', code: 'MMI', name: 'MMI démo' },
      { id: infoId, organizationId: orgId, parentId: iutId, kind: 'DEPARTEMENT', code: 'INFO', name: 'Informatique démo' },
    ],
  });
  const O = orgId; // tenant

  // Tous les modules sont activés sur l'établissement (et donc sur ses composantes et départements).
  await prisma.organizationModule.createMany({
    data: (['REFERENTIEL', 'PREVISIONNEL', 'CONTRAINTES', 'EMPLOI_DU_TEMPS', 'SALLES', 'MATERIEL', 'COURS', 'SCOLARITE', 'NOTIFICATIONS'] as const).map(
      (module) => ({ organizationId: O, scopeId: orgId, module, enabled: true }),
    ),
  });
  await prisma.organizationSetting.createMany({
    data: [
      {
        organizationId: O,
        scopeId: orgId,
        key: 'timeSlots',
        value: [
          { label: 'M1', start: 480, end: 570 },
          { label: 'M2', start: 585, end: 675 },
          { label: 'M3', start: 690, end: 780 },
          { label: 'A1', start: 840, end: 930 },
          { label: 'A2', start: 945, end: 1035 },
        ],
      },
      {
        organizationId: O,
        scopeId: orgId,
        key: 'vocabulary',
        value: { department: 'Département', group: 'Groupe', course: 'Ressource', period: 'Semestre' },
      },
      {
        organizationId: O,
        scopeId: orgId,
        key: 'rules',
        value: { constraintDeadlineDays: 21, maxHoursPerDay: 8, lunchBreakMinutes: 60, defaultSessionMinutes: 90 },
      },
      { organizationId: O, scopeId: mmiId, key: 'vocabulary', value: { course: 'Ressource / SAÉ', group: 'Groupe' } },
    ],
  });
  // Paramètre versionné : les règles de gestion en sont à leur version 2.
  const reglesRow = await prisma.organizationSetting.findFirstOrThrow({ where: { scopeId: orgId, key: 'rules' } });
  await prisma.organizationSetting.update({
    where: { id: reglesRow.id },
    data: { version: 2, value: { constraintDeadlineDays: 21, maxHoursPerDay: 8, lunchBreakMinutes: 60, defaultSessionMinutes: 90, maxConsecutiveHours: 4 } },
  });
  await prisma.settingRevision.createMany({
    data: [
      { organizationId: O, settingId: reglesRow.id, version: 1, value: { constraintDeadlineDays: 21, maxHoursPerDay: 8, lunchBreakMinutes: 60, defaultSessionMinutes: 90 }, note: 'Version initiale' },
      { organizationId: O, settingId: reglesRow.id, version: 2, value: { constraintDeadlineDays: 21, maxHoursPerDay: 8, lunchBreakMinutes: 60, defaultSessionMinutes: 90, maxConsecutiveHours: 4 }, note: 'Plafond de 4 h consécutives' },
    ],
  });

  // ---------------------------------------------------------------- Utilisateurs
  type NewUser = Prisma.UserCreateManyInput;
  const users: NewUser[] = [];
  const emails = new Set<string>();
  const newUser = (role: string): NewUser => {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    let base = `${ascii(firstName)}.${ascii(lastName)}`;
    let n = 1;
    let email = `${base}@demo.invalid`;
    while (emails.has(email)) email = `${base}${++n}@demo.invalid`;
    emails.add(email);
    const u: NewUser = { id: nid(), organizationId: O, ssoProvider: 'demo', ssoSubject: `demo-${role}-${users.length + 1}`, email, firstName, lastName };
    users.push(u);
    return u;
  };

  // Personnel administratif et de direction.
  const admin = newUser('admin');
  const direction = newUser('direction');
  const chefMmi = newUser('chef-mmi');
  const edtMmi = newUser('edt-mmi');
  const secretariat = newUser('secretariat');
  const gestionnaire = newUser('gestionnaire');

  // 20 enseignants : 12 MMI, 6 Info, 2 partagés (rattachés aux deux départements).
  const teachers: { user: NewUser; depts: string[]; status: 'TITULAIRE' | 'CONTRACTUEL' | 'VACATAIRE' | 'ATER' | 'DOCTORANT' }[] = [];
  const statuts = ['TITULAIRE', 'TITULAIRE', 'TITULAIRE', 'CONTRACTUEL', 'VACATAIRE', 'ATER', 'DOCTORANT'] as const;
  for (let i = 0; i < 20; i++) {
    const depts = i < 12 ? [mmiId] : i < 18 ? [infoId] : [mmiId, infoId];
    teachers.push({ user: newUser('ens'), depts, status: statuts[i % statuts.length] });
  }
  // Chef de département MMI et responsable EDT : enseignants de MMI.
  const chefUser = teachers[0]!.user;
  teachers[0]!.status = 'TITULAIRE';
  const edtUser = teachers[1]!.user;
  const respFormationUser = teachers[2]!.user;
  const demoTeacher = teachers[3]!.user;

  // 150 étudiants : 90 en MMI, 60 en Informatique.
  const students: { user: NewUser; dept: 'MMI' | 'INFO'; index: number }[] = [];
  for (let i = 0; i < 150; i++) students.push({ user: newUser('etu'), dept: i < 90 ? 'MMI' : 'INFO', index: i });

  // Comptes de démonstration : un par rôle, identifiés par ssoSubject « demo-<rôle> ». Leurs memberships portent un
  // createdAt ancien : l'application (sélecteur de rôle) retient le plus ancien membership d'un rôle.
  const demoAccounts: [NewUser, string, string][] = [
    [students[0]!.user, 'etudiant', 'ETUDIANT'],
    [demoTeacher, 'enseignant', 'ENSEIGNANT'],
    [edtUser, 'responsable-edt', 'RESPONSABLE_EDT'],
    [respFormationUser, 'responsable-formation', 'RESPONSABLE_FORMATION'],
    [chefUser, 'chef-departement', 'CHEF_DEPARTEMENT'],
    [gestionnaire, 'gestionnaire', 'GESTIONNAIRE'],
    [secretariat, 'secretariat', 'SECRETARIAT'],
    [direction, 'direction', 'DIRECTION'],
    [admin, 'admin', 'ADMIN'],
  ];
  for (const [u, slug] of demoAccounts) u.ssoSubject = `demo-${slug}`;
  await prisma.user.createMany({ data: users });

  const ancien = new Date('2026-01-01T00:00:00Z');
  const mb = (u: NewUser, scopeId: string, role: Prisma.MembershipCreateManyInput['role'], demo = false): Prisma.MembershipCreateManyInput => ({
    organizationId: O,
    userId: u.id!,
    scopeId,
    role,
    ...(demo ? { createdAt: ancien } : {}),
  });
  const memberships: Prisma.MembershipCreateManyInput[] = [
    mb(admin, orgId, 'ADMIN', true),
    mb(direction, iutId, 'DIRECTION', true),
    mb(chefMmi, infoId, 'GESTIONNAIRE'),
    mb(chefUser, mmiId, 'CHEF_DEPARTEMENT', true),
    mb(edtUser, mmiId, 'RESPONSABLE_EDT', true),
    mb(respFormationUser, mmiId, 'RESPONSABLE_FORMATION', true),
    mb(secretariat, mmiId, 'SECRETARIAT', true),
    mb(edtMmi, infoId, 'SECRETARIAT'),
    mb(gestionnaire, mmiId, 'GESTIONNAIRE', true),
  ];
  for (const t of teachers)
    for (const dept of t.depts)
      memberships.push(mb(t.user, dept, t.status === 'VACATAIRE' ? 'VACATAIRE' : 'ENSEIGNANT', t.user === demoTeacher && dept === mmiId));
  for (const s of students) memberships.push(mb(s.user, s.dept === 'MMI' ? mmiId : infoId, 'ETUDIANT', s.index === 0));
  await prisma.membership.createMany({ data: memberships });

  const codes = new Set<string>();
  await prisma.teacherProfile.createMany({
    data: teachers.map((t) => {
      let code = (ascii(t.user.firstName)[0]! + ascii(t.user.lastName).replace(/-/g, '').slice(0, 2)).toUpperCase();
      while (codes.has(code)) code = faker.string.alpha({ length: 3, casing: 'upper' });
      codes.add(code);
      return {
        organizationId: O,
        userId: t.user.id!,
        code,
        status: t.status,
        annualServiceHours: t.status === 'TITULAIRE' ? 192 : t.status === 'VACATAIRE' ? null : 96,
        homeDepartmentId: t.depts[0]!,
      };
    }),
  });
  await prisma.studentProfile.createMany({
    data: students.map((s) => ({ organizationId: O, userId: s.user.id!, studentNumber: `D${String(26000 + s.index).padStart(6, '0')}` })),
  });

  // ---------------------------------------------------------------- Référentiel
  const yearId = nid();
  await prisma.academicYear.create({
    data: { id: yearId, organizationId: O, label: '2026-2027', startsOn: d('2026-09-01'), endsOn: d('2027-08-31'), current: true },
  });
  const s1 = nid();
  const s2 = nid();
  await prisma.period.createMany({
    data: [
      { id: s1, organizationId: O, academicYearId: yearId, code: 'S1', number: 1, startsOn: d('2026-09-01'), endsOn: d('2027-01-31') },
      { id: s2, organizationId: O, academicYearId: yearId, code: 'S2', number: 2, startsOn: d('2027-02-01'), endsOn: d('2027-06-30') },
    ],
  });

  // Année universitaire suivante, non courante : permet de dupliquer les espaces de cours.
  const nextYearId = nid();
  const n1 = nid();
  const n2 = nid();
  await prisma.academicYear.create({
    data: { id: nextYearId, organizationId: O, label: '2027-2028', startsOn: d('2027-09-01'), endsOn: d('2028-08-31'), current: false },
  });
  await prisma.period.createMany({
    data: [
      { id: n1, organizationId: O, academicYearId: nextYearId, code: 'S1', number: 1, startsOn: d('2027-09-01'), endsOn: d('2028-01-31') },
      { id: n2, organizationId: O, academicYearId: nextYearId, code: 'S2', number: 2, startsOn: d('2028-02-01'), endsOn: d('2028-06-30') },
    ],
  });

  const progMmi = nid();
  const progMmi1 = nid();
  const progInfo = nid();
  const progInfo1 = nid();
  await prisma.program.createMany({
    data: [
      { id: progMmi, organizationId: O, departmentId: mmiId, code: 'MMI', name: 'BUT Métiers du multimédia et de l’internet' },
      { id: progMmi1, organizationId: O, departmentId: mmiId, parentId: progMmi, code: 'MMI1', name: 'MMI première année', level: 1 },
      { id: progInfo, organizationId: O, departmentId: infoId, code: 'INFO', name: 'BUT Informatique' },
      { id: progInfo1, organizationId: O, departmentId: infoId, parentId: progInfo, code: 'INFO1', name: 'Informatique première année', level: 1 },
    ],
  });

  // Compétences et UE du BUT MMI, semestre 1.
  const comps = [
    ['BC1', 'Comprendre'],
    ['BC2', 'Concevoir'],
    ['BC3', 'Exprimer'],
    ['BC4', 'Développer'],
    ['BC5', 'Entreprendre'],
  ] as const;
  const compIds = new Map<string, string>();
  const ueIds = new Map<string, string>();
  await prisma.competency.createMany({
    data: comps.map(([code, name]) => {
      const id = nid();
      compIds.set(code, id);
      return { id, organizationId: O, programId: progMmi, code, name };
    }),
  });
  await prisma.teachingUnit.createMany({
    data: comps.map(([code, name], i) => {
      const id = nid();
      ueIds.set(code, id);
      return { id, organizationId: O, programId: progMmi1, competencyId: compIds.get(code)!, periodId: s1, code: `UE1.${i + 1}`, name: `UE 1.${i + 1} ${name}`, ects: 6 };
    }),
  });

  // Groupes : promotion > TD > TP.
  type G = Prisma.GroupCreateManyInput & { id: string };
  const groups: G[] = [];
  const grp = (dept: string, program: string, parentId: string | null, kind: 'PROMOTION' | 'TD' | 'TP', name: string, capacity: number): G => {
    const g: G = { id: nid(), organizationId: O, departmentId: dept, academicYearId: yearId, programId: program, parentId, kind, name, capacity };
    groups.push(g);
    return g;
  };
  const structure = (dept: string, program: string, prefix: string, nTd: number, size: number) => {
    const promo = grp(dept, program, null, 'PROMOTION', `${prefix}1`, nTd * size);
    const tds = [] as { td: G; tps: G[] }[];
    for (let i = 0; i < nTd; i++) {
      const letter = String.fromCharCode(65 + i);
      const td = grp(dept, program, promo.id, 'TD', `${prefix}1-${letter}`, size);
      const tps = [grp(dept, program, td.id, 'TP', `${prefix}1-${letter}1`, size / 2), grp(dept, program, td.id, 'TP', `${prefix}1-${letter}2`, size / 2)];
      tds.push({ td, tps });
    }
    return { promo, tds };
  };
  const gMmi = structure(mmiId, progMmi1, 'MMI', 3, 30);
  const gInfo = structure(infoId, progInfo1, 'INFO', 2, 30);
  await prisma.group.createMany({ data: groups });

  // Inscriptions : MMI = 90 étudiants (3 TD de 30), dont 18 en alternance ; Info = 60 (2 TD de 30).
  const enrollments: Prisma.EnrollmentCreateManyInput[] = [];
  const enrollmentGroups: Prisma.EnrollmentGroupCreateManyInput[] = [];
  const enrollmentOf = new Map<string, string>(); // userId -> enrollmentId
  const accommodations: Prisma.AccommodationCreateManyInput[] = [];
  for (const s of students) {
    const g = s.dept === 'MMI' ? gMmi : gInfo;
    const rank = s.dept === 'MMI' ? s.index : s.index - 90;
    const tdIndex = Math.floor(rank / 30);
    const tpIndex = Math.floor((rank % 30) / 15);
    const entry = g.tds[tdIndex]!;
    const enrollmentId = nid();
    enrollmentOf.set(s.user.id!, enrollmentId);
    const alternant = s.dept === 'MMI' && rank % 5 === 0;
    enrollments.push({
      id: enrollmentId,
      organizationId: O,
      studentId: s.user.id!,
      academicYearId: yearId,
      programId: s.dept === 'MMI' ? progMmi1 : progInfo1,
      regime: alternant ? 'ALTERNANCE' : 'FI',
    });
    if (rank % 23 === 0)
      accommodations.push({ organizationId: O, enrollmentId, kind: 'TIERS_TEMPS', extraTimeRatio: 0.33, validFrom: d('2026-09-01'), validUntil: d('2027-06-30') });
    else if (rank % 41 === 0)
      accommodations.push({ organizationId: O, enrollmentId, kind: 'SALLE_ISOLEE', validFrom: d('2026-09-01'), validUntil: d('2027-06-30') });
    for (const gid of [g.promo.id, entry.td.id, entry.tps[tpIndex]!.id])
      enrollmentGroups.push({ organizationId: O, enrollmentId, groupId: gid });
  }
  await prisma.enrollment.createMany({ data: enrollments });
  await prisma.enrollmentGroup.createMany({ data: enrollmentGroups });
  await prisma.accommodation.createMany({ data: accommodations });

  // Calendrier.
  await prisma.calendarEvent.createMany({
    data: [
      { organizationId: O, academicYearId: yearId, kind: 'FERIE', title: 'Toussaint', startsOn: d('2026-11-01'), endsOn: d('2026-11-01') },
      { organizationId: O, academicYearId: yearId, kind: 'FERIE', title: 'Armistice', startsOn: d('2026-11-11'), endsOn: d('2026-11-11') },
      { organizationId: O, academicYearId: yearId, kind: 'VACANCES', title: 'Vacances de la Toussaint', startsOn: d('2026-10-24'), endsOn: d('2026-11-01') },
      { organizationId: O, academicYearId: yearId, kind: 'VACANCES', title: 'Vacances de Noël', startsOn: d('2026-12-19'), endsOn: d('2027-01-03') },
      { organizationId: O, academicYearId: yearId, kind: 'FERMETURE', title: 'Fermeture de l’IUT (pont)', startsOn: d('2026-11-12'), endsOn: d('2026-11-13'), scopeId: iutId },
      { organizationId: O, academicYearId: yearId, kind: 'EXAMEN', title: 'Semaine d’évaluations S1', startsOn: d('2027-01-11'), endsOn: d('2027-01-15'), scopeId: mmiId },
      { organizationId: O, academicYearId: yearId, kind: 'SEMAINE_ENTREPRISE', title: 'Semaine en entreprise (alternants)', startsOn: d('2026-10-12'), endsOn: d('2026-10-16'), scopeId: mmiId, groupId: gMmi.promo.id, blocksSessions: false },
      { organizationId: O, academicYearId: yearId, kind: 'SEMAINE_ENTREPRISE', title: 'Semaine en entreprise (alternants)', startsOn: d('2026-11-23'), endsOn: d('2026-11-27'), scopeId: mmiId, groupId: gMmi.promo.id, blocksSessions: false },
    ],
  });

  // Sites : le campus principal et une annexe en centre-ville (studios), 15 minutes de trajet.
  const siteCampus = nid();
  const siteAnnexe = nid();
  await prisma.site.createMany({
    data: [
      { id: siteCampus, organizationId: O, code: 'CAMPUS', name: 'Campus principal', address: '1 rue de la Démonstration' },
      { id: siteAnnexe, organizationId: O, code: 'ANNEXE', name: 'Annexe du centre-ville', address: '12 place de l’Exemple' },
    ],
  });
  await prisma.siteTravel.createMany({ data: [{ organizationId: O, fromSiteId: siteCampus, toSiteId: siteAnnexe, minutes: 15 }] });

  // Salles (certaines partagées entre départements).
  const rooms: { id: string; code: string; name: string; capacity: number; type: Prisma.RoomCreateManyInput['type']; equipment: string[]; pmr: boolean; depts: string[]; owner: string }[] = [
    ['A1', 'Amphi 1', 160, 'AMPHI', ['videoprojecteur', 'sono'], true, [mmiId, infoId], iutId],
    ['B101', 'Salle B101', 32, 'SALLE_TD', ['videoprojecteur'], true, [mmiId], mmiId],
    ['B102', 'Salle B102', 32, 'SALLE_TD', ['videoprojecteur'], false, [mmiId], mmiId],
    ['B103', 'Salle B103', 32, 'SALLE_TD', ['tableau-numerique'], true, [infoId], infoId],
    ['C201', 'Salle info C201', 30, 'SALLE_INFO', ['postes-pc', 'videoprojecteur'], true, [infoId, mmiId], infoId],
    ['C202', 'Salle info C202', 30, 'SALLE_INFO', ['postes-pc'], false, [infoId], infoId],
    ['D001', 'Salle Mac D001', 28, 'SALLE_INFO', ['postes-mac', 'videoprojecteur'], true, [mmiId], mmiId],
    ['D002', 'Salle Mac D002', 28, 'SALLE_INFO', ['postes-mac'], true, [mmiId], mmiId],
    ['S1', 'Studio vidéo', 20, 'STUDIO', ['fond-vert', 'eclairage', 'regie'], true, [mmiId], mmiId],
    ['S2', 'Studio son', 12, 'STUDIO', ['cabine-son', 'mixage'], false, [mmiId], mmiId],
    ['L1', 'Laboratoire réseau', 24, 'LABO', ['baies-reseau'], false, [infoId], infoId],
    ['B104', 'Salle B104', 40, 'SALLE_TD', ['videoprojecteur'], true, [mmiId, infoId], iutId],
    ['MAT', 'Magasin du matériel', 6, 'AUTRE', [], true, [mmiId], mmiId],
  ].map(([code, name, capacity, type, equipment, pmr, depts, owner]) => ({
    id: nid(), code: code as string, name: name as string, capacity: capacity as number, type: type as Prisma.RoomCreateManyInput['type'], equipment: equipment as string[], pmr: pmr as boolean, depts: depts as string[], owner: owner as string,
  }));
  await prisma.room.createMany({
    data: rooms.map((r) => ({ id: r.id, organizationId: O, siteId: ['S1', 'S2'].includes(r.code) ? siteAnnexe : siteCampus, code: r.code, name: r.name, building: r.code[0], capacity: r.capacity, type: r.type, equipment: r.equipment, accessiblePmr: r.pmr })),
  });
  await prisma.roomDepartment.createMany({
    data: rooms.flatMap((r) =>
      r.depts.map((dep) => ({
        organizationId: O, roomId: r.id, departmentId: dep, owner: r.owner === dep,
        bookingMode: r.owner === dep || r.owner === iutId ? ('AUTOMATIQUE' as const) : ('MANUELLE' as const),
        priority: r.owner === dep ? 10 : 5,
      })),
    ),
  });

  // ---------------------------------------------------------------- Prévisionnel : maquette MMI S1
  const mmiTeachers = teachers.filter((t) => t.depts.includes(mmiId));
  type CourseSeed = { code: string; title: string; cm: number; td: number; tp: number; ptut: number; status: 'BROUILLON' | 'A_VALIDER' | 'VALIDEE' | 'VERROUILLEE' | 'HORS_SERVICE'; ue: string[] };
  const maquette: CourseSeed[] = [
    { code: 'R1.01', title: 'Intégration web', cm: 4, td: 10, tp: 18, ptut: 0, status: 'VALIDEE', ue: ['BC4'] },
    { code: 'R1.02', title: 'Culture numérique', cm: 8, td: 12, tp: 0, ptut: 0, status: 'VALIDEE', ue: ['BC1'] },
    { code: 'R1.03', title: 'Production graphique', cm: 2, td: 8, tp: 16, ptut: 0, status: 'VALIDEE', ue: ['BC3', 'BC2'] },
    { code: 'R1.04', title: 'Production audio et vidéo', cm: 2, td: 6, tp: 20, ptut: 0, status: 'VALIDEE', ue: ['BC3'] },
    { code: 'R1.05', title: 'Anglais', cm: 0, td: 24, tp: 0, ptut: 0, status: 'VALIDEE', ue: ['BC1', 'BC5'] },
    { code: 'R1.06', title: 'Expression, communication', cm: 4, td: 16, tp: 0, ptut: 0, status: 'VALIDEE', ue: ['BC5'] },
    { code: 'R1.07', title: 'Ergonomie et accessibilité', cm: 4, td: 8, tp: 8, ptut: 0, status: 'BROUILLON', ue: ['BC2'] },
    { code: 'R1.08', title: 'Projet personnel et professionnel', cm: 0, td: 12, tp: 0, ptut: 0, status: 'VERROUILLEE', ue: ['BC5'] },
    { code: 'R1.09', title: 'Algorithmique et programmation', cm: 4, td: 8, tp: 16, ptut: 0, status: 'VALIDEE', ue: ['BC4'] },
    { code: 'R1.10', title: 'Économie et gestion', cm: 6, td: 10, tp: 0, ptut: 0, status: 'A_VALIDER', ue: ['BC5'] },
    { code: 'S1.01', title: 'SAÉ 1.01 Concevoir un site vitrine', cm: 0, td: 4, tp: 0, ptut: 30, status: 'VERROUILLEE', ue: ['BC2', 'BC4'] },
    { code: 'R1.11', title: 'Ancienne ressource (supprimée de la maquette)', cm: 0, td: 10, tp: 0, ptut: 0, status: 'HORS_SERVICE', ue: [] },
  ];
  type C = { id: string; seed: CourseSeed; leadIdx: number };
  const courses: C[] = maquette.map((seed, i) => ({ id: nid(), seed, leadIdx: (i + 3) % mmiTeachers.length }));
  await prisma.course.createMany({
    data: courses.map(({ id, seed }) => ({
      id, organizationId: O, departmentId: mmiId, academicYearId: yearId, programId: progMmi1, periodId: s1,
      code: seed.code, title: seed.title, hoursCm: seed.cm, hoursTd: seed.td, hoursTp: seed.tp, hoursPtut: seed.ptut,
      sessionMinutes: 90, groupsTd: 3, groupsTp: 6, status: seed.status,
      ...(seed.status === 'VALIDEE' || seed.status === 'VERROUILLEE' ? { submittedAt: at('2026-06-02T09:00:00Z'), validatedAt: at('2026-06-10T09:00:00Z'), validatedById: chefUser.id! } : {}),
      ...(seed.status === 'A_VALIDER' ? { submittedAt: at('2026-12-02T09:00:00Z') } : {}),
      ...(seed.status === 'VERROUILLEE' ? { lockedAt: at('2026-07-01T09:00:00Z'), lockedById: chefUser.id!, statusComment: 'Maquette figée pour l’année' } : {}),
    })),
  });
  // Année suivante : fiches en brouillon, prêtes à recevoir la duplication des espaces de cours.
  const nextCourses = [courses[0]!, courses[1]!, courses[8]!].map((from) => ({ id: nid(), from }));
  await prisma.course.createMany({
    data: nextCourses.map(({ id, from }) => ({
      id, organizationId: O, departmentId: mmiId, academicYearId: nextYearId, programId: progMmi1, periodId: n1,
      code: from.seed.code, title: from.seed.title, hoursCm: from.seed.cm, hoursTd: from.seed.td, hoursTp: from.seed.tp, hoursPtut: from.seed.ptut,
      sessionMinutes: 90, groupsTd: 3, groupsTp: 6, status: 'BROUILLON' as const,
    })),
  });
  await prisma.courseCoefficient.createMany({
    data: courses.flatMap(({ id, seed }) => seed.ue.map((ue, k) => ({ organizationId: O, courseId: id, teachingUnitId: ueIds.get(ue)!, coefficient: k === 0 ? 20 : 10 }))),
  });
  const staff: Prisma.CourseStaffCreateManyInput[] = [];
  for (const c of courses) {
    const lead = mmiTeachers[c.leadIdx]!.user;
    const second = mmiTeachers[(c.leadIdx + 3) % mmiTeachers.length]!.user;
    const co = ['R1.04', 'S1.01'].includes(c.seed.code); // co-enseignement : les heures sont partagées
    staff.push({ organizationId: O, courseId: c.id, teacherId: lead.id!, lead: true, coTeaching: co, coTeachingShare: co ? 0.5 : 1, hoursCm: c.seed.cm, hoursTd: Math.ceil(c.seed.td / 2), hoursTp: Math.ceil(c.seed.tp / 2), hoursPtut: c.seed.ptut, groupsTd: 2, groupsTp: 3 });
    if (c.seed.td + c.seed.tp > 0)
      staff.push({ organizationId: O, courseId: c.id, teacherId: second.id!, lead: false, coTeaching: co, coTeachingShare: co ? 0.5 : 1, hoursTd: Math.floor(c.seed.td / 2), hoursTp: Math.floor(c.seed.tp / 2), groupsTd: 1, groupsTp: 3 });
  }
  await prisma.courseStaff.createMany({ data: staff });
  await prisma.serviceReduction.createMany({
    data: [
      { organizationId: O, teacherId: chefUser.id!, academicYearId: yearId, kind: 'MANDAT', label: 'Direction du département', hours: 96 },
      { organizationId: O, teacherId: edtUser.id!, academicYearId: yearId, kind: 'RESPONSABILITE_PEDAGOGIQUE', label: 'Responsable des emplois du temps', hours: 24 },
      { organizationId: O, teacherId: respFormationUser.id!, academicYearId: yearId, kind: 'RESPONSABILITE_PEDAGOGIQUE', label: 'Responsable de la formation', hours: 48 },
      { organizationId: O, teacherId: mmiTeachers[6]!.user.id!, academicYearId: yearId, kind: 'RECHERCHE', label: 'Décharge de recherche', hours: 32 },
    ],
  });

  // Progression détaillée de R1.01 et R1.09, avec dépendances.
  const progItems: Prisma.ProgressionItemCreateManyInput[] = [];
  const progDeps: Prisma.ProgressionDependencyCreateManyInput[] = [];
  const progression = (course: C, titres: [string, 'CM' | 'TD' | 'TP' | 'EVALUATION'][]) => {
    let prev: string | null = null;
    titres.forEach(([title, kind], i) => {
      const id = nid();
      progItems.push({ id, organizationId: O, courseId: course.id, position: i + 1, kind, durationMinutes: 90, title, isEvaluation: kind === 'EVALUATION', evaluationKind: kind === 'EVALUATION' ? 'TP_NOTE' : null });
      if (prev) progDeps.push({ organizationId: O, itemId: id, prerequisiteId: prev, minGapDays: kind === 'EVALUATION' ? 7 : 0 });
      prev = id;
    });
  };
  progression(courses[0]!, [['Structure d’une page HTML', 'CM'], ['Balises sémantiques', 'TD'], ['Mise en forme CSS', 'TP'], ['Mise en page flexible', 'TP'], ['Responsive design', 'TP'], ['Évaluation pratique', 'EVALUATION']]);
  progression(courses[8]!, [['Variables et conditions', 'CM'], ['Boucles', 'TD'], ['Fonctions', 'TP'], ['Tableaux', 'TP'], ['Évaluation pratique', 'EVALUATION']]);
  await prisma.progressionItem.createMany({ data: progItems });
  await prisma.progressionDependency.createMany({ data: progDeps });

  await prisma.courseRequirement.createMany({
    data: [
      { organizationId: O, courseId: courses[0]!.id, sessionKind: 'TP', roomType: 'SALLE_INFO', equipment: ['postes-mac'], material: [] },
      { organizationId: O, courseId: courses[3]!.id, sessionKind: 'TP', roomType: 'STUDIO', equipment: ['fond-vert', 'eclairage'], material: ['Caméras', 'Trépieds', 'Micros'] },
      { organizationId: O, courseId: courses[1]!.id, sessionKind: 'CM', roomType: 'AMPHI', equipment: ['videoprojecteur'], material: [] },
      { organizationId: O, courseId: courses[8]!.id, sessionKind: 'TP', roomType: 'SALLE_INFO', equipment: ['postes-pc'], material: [], note: 'Postes avec éditeur de code installé' },
    ],
  });
  await prisma.placementWish.createMany({
    data: [
      { organizationId: O, courseId: courses[1]!.id, kind: 'JOUR_PREFERE', weekday: 1, weight: 4, note: 'CM de préférence le lundi matin' },
      { organizationId: O, courseId: courses[4]!.id, kind: 'PLAGE_A_EVITER', weekday: 5, startMinute: 840, endMinute: 1035, weight: 3, note: 'Éviter le vendredi après-midi' },
      { organizationId: O, courseId: courses[3]!.id, kind: 'ENCHAINEMENT', weight: 6, note: 'Deux séances de studio consécutives' },
      { organizationId: O, courseId: courses[0]!.id, userId: mmiTeachers[0]!.user.id!, kind: 'SALLE_PREFEREE', roomId: rooms.find((r) => r.code === 'D001')!.id, weight: 5 },
    ],
  });

  // ---------------------------------------------------------------- Contraintes enseignants
  const tc = (i: number, p: Partial<Prisma.TeacherConstraintCreateManyInput>): Prisma.TeacherConstraintCreateManyInput & { id: string } => ({
    id: nid(), organizationId: O, departmentId: mmiId, teacherId: mmiTeachers[i]!.user.id!, periodId: s1, kind: 'INDISPONIBILITE', reason: '', ...p,
  });
  const constraints = [
    tc(2, { status: 'BROUILLON', recurrence: 'HEBDOMADAIRE', weekdays: [3], startMinute: 840, endMinute: 1035, reason: 'Enseignement dans un autre établissement le mercredi après-midi' }),
    tc(3, { status: 'SOUMISE', recurrence: 'HEBDOMADAIRE', weekdays: [2], startMinute: 480, endMinute: 780, reason: 'Recherche : créneau réservé au laboratoire', submittedAt: at('2026-06-20T09:00:00Z'), hardness: 'PREFERENCE', weight: 6, estimatedImpact: { slotsLost: 3, sessionsAffected: 2, score: 0.04 } }),
    tc(4, { status: 'ACCEPTEE_DURE', recurrence: 'HEBDOMADAIRE', weekdays: [5], startMinute: 480, endMinute: 1035, reason: 'Activité professionnelle principale le vendredi', submittedAt: at('2026-06-12T10:00:00Z'), attachmentKey: 'demo/pieces/contrainte-0001.pdf', estimatedImpact: { slotsLost: 5, sessionsAffected: 4, score: 0.09 } }),
    tc(5, { status: 'ACCEPTEE_PREFERENCE', kind: 'PAS_DE_COURS_TARDIF', recurrence: 'PERIODE', weekdays: [], startMinute: 945, endMinute: 1035, reason: 'Garde d’enfant en fin de journée', submittedAt: at('2026-06-14T08:30:00Z'), hardness: 'DURE', weight: 5, estimatedImpact: { slotsLost: 5, sessionsAffected: 1, score: 0.02 } }),
    tc(6, { status: 'REFUSEE', recurrence: 'PERIODE', weekdays: [1, 2, 3, 4, 5], startMinute: 480, endMinute: 570, reason: 'Aucun cours avant 9h30', submittedAt: at('2026-06-15T14:00:00Z'), estimatedImpact: { slotsLost: 25, sessionsAffected: 12, score: 0.31 } }),
    tc(7, { status: 'EXPIREE', recurrence: 'PONCTUELLE', startsOn: d('2026-09-14'), endsOn: d('2026-09-18'), weekdays: [], reason: 'Colloque en septembre', submittedAt: at('2026-05-02T08:00:00Z'), expiresAt: at('2026-06-30T00:00:00Z') }),
    tc(8, { status: 'ACCEPTEE_DURE', kind: 'MAX_HEURES_JOUR', recurrence: 'PERIODE', weekdays: [], value: 6, reason: 'Limitation médicale du temps de présence (aménagement de poste)', submittedAt: at('2026-06-10T09:00:00Z') }),
    tc(9, { status: 'SOUMISE', kind: 'REGROUPEMENT_JOURS', recurrence: 'PERIODE', weekdays: [], value: 3, reason: 'Concentrer les enseignements sur trois jours', submittedAt: at('2026-06-22T16:00:00Z'), hardness: 'PREFERENCE', weight: 4 }),
    // 8 : transmise au chef (au-dessus du seuil).
    tc(10, { status: 'TRANSMISE', recurrence: 'HEBDOMADAIRE', weekdays: [1, 2], startMinute: 480, endMinute: 1035, reason: 'Mission d’enseignement dans une autre composante le lundi et le mardi', submittedAt: at('2026-06-16T09:00:00Z'), transmittedAt: at('2026-06-19T09:00:00Z'), transmittedById: edtUser.id!, transmissionNote: 'Retire 20 créneaux : au-dessus du seuil, décision du chef de département.', estimatedImpact: { slotsLost: 20, sessionsAffected: 9, score: 0.22 } }),
    // 9 : acceptée en partie (plage retenue plus étroite).
    tc(11, { status: 'PARTIELLE', recurrence: 'HEBDOMADAIRE', weekdays: [3], startMinute: 480, endMinute: 1035, reason: 'Responsabilité d’un laboratoire le mercredi', submittedAt: at('2026-06-13T09:00:00Z'), retainedWeekdays: [3], retainedStartMinute: 480, retainedEndMinute: 780, estimatedImpact: { slotsLost: 3, sessionsAffected: 2, score: 0.05 } }),
    // 10 : refusée puis contestée, déposée après le verrouillage du jeu de contraintes.
    tc(12, { status: 'SOUMISE', recurrence: 'PERIODE', weekdays: [1, 2, 3, 4, 5], startMinute: 480, endMinute: 570, reason: 'Contestation : contrainte d’horaires de crèche', submittedAt: at('2026-07-08T09:00:00Z'), contestationCount: 1, afterLock: true }),
    // 11 : portée restreinte à une matière.
    tc(13, { status: 'ACCEPTEE_PREFERENCE', scope: 'MATIERE', courseId: courses[3]!.id, kind: 'PLAGE_SOUHAITEE', recurrence: 'HEBDOMADAIRE', weekdays: [2, 4], startMinute: 840, endMinute: 1035, reason: 'Studio disponible seulement l’après-midi', submittedAt: at('2026-06-11T09:00:00Z'), hardness: 'PREFERENCE', weight: 7 }),
    // 12 et 13 : semestre 2, fenêtre de saisie ouverte.
    tc(4, { periodId: s2, status: 'SOUMISE', recurrence: 'HEBDOMADAIRE', weekdays: [5], startMinute: 840, endMinute: 1035, reason: 'Activité professionnelle le vendredi après-midi', submittedAt: at('2026-12-07T09:00:00Z'), estimatedImpact: { slotsLost: 2, sessionsAffected: 1, score: 0.02 } }),
    tc(3, { periodId: s2, status: 'BROUILLON', scope: 'TYPE_SEANCE', sessionKind: 'TP', recurrence: 'HEBDOMADAIRE', weekdays: [1], startMinute: 480, endMinute: 780, reason: 'Pas de TP le lundi matin (déplacement)' }),
  ];
  await prisma.teacherConstraint.createMany({ data: constraints });
  const decisionOf = (c: (typeof constraints)[number], outcome: Prisma.ConstraintDecisionCreateManyInput['outcome'], reason: string, iso: string): Prisma.ConstraintDecisionCreateManyInput => ({
    organizationId: O, constraintId: c.id, authorId: edtUser.id!, outcome, reason, decidedAt: at(iso),
  });
  await prisma.constraintDecision.createMany({
    data: [
      decisionOf(constraints[2]!, 'ACCEPTEE_DURE', 'Pièce justificative fournie.', '2026-06-18T10:00:00Z'),
      decisionOf(constraints[3]!, 'ACCEPTEE_PREFERENCE', 'Acceptée comme préférence : trop de séances en fin de journée sinon.', '2026-06-19T10:00:00Z'),
      decisionOf(constraints[4]!, 'REFUSEE', 'Incompatible avec les créneaux de la promotion.', '2026-06-21T10:00:00Z'),
      decisionOf(constraints[5]!, 'EXPIREE', 'Délai de dépôt dépassé.', '2026-07-01T00:00:00Z'),
      decisionOf(constraints[6]!, 'ACCEPTEE_DURE', 'Aménagement de poste confirmé par la direction.', '2026-06-12T10:00:00Z'),
      decisionOf(constraints[8]!, 'TRANSMISE', 'Retire 20 créneaux : au-dessus du seuil, décision du chef de département.', '2026-06-19T09:00:00Z'),
      decisionOf(constraints[9]!, 'PARTIELLE', 'Seule la matinée est retenue : l’après-midi est nécessaire aux TP.', '2026-06-20T09:00:00Z'),
      decisionOf(constraints[10]!, 'REFUSEE', 'Incompatible avec les créneaux de la promotion.', '2026-06-30T09:00:00Z'),
      decisionOf(constraints[11]!, 'ACCEPTEE_PREFERENCE', 'Préférence retenue pour le studio.', '2026-06-18T09:00:00Z'),
    ],
  });
  await prisma.constraintWindow.createMany({
    data: [
      { organizationId: O, departmentId: mmiId, periodId: s1, opensOn: d('2026-05-15'), closesOn: d('2026-06-30'), lockedAt: at('2026-07-05T00:00:00Z'), lockedById: edtUser.id! },
      { organizationId: O, departmentId: mmiId, periodId: s2, opensOn: d('2026-11-02'), closesOn: d('2027-01-10') },
    ],
  });

  // ---------------------------------------------------------------- Emploi du temps
  const draft1 = nid();
  const draft2 = nid();
  await prisma.timetableDraft.createMany({
    data: [
      { id: draft1, organizationId: O, departmentId: mmiId, academicYearId: yearId, periodId: s1, version: 1, seed: 42, solverVersion: 'solver-0.1.0', status: 'PUBLIE', createdById: edtUser.id!, publishedAt: at('2026-08-25T09:00:00Z'),
        verificationReport: { hardViolations: 0, softViolations: 3, warnings: ['Trou de 3 h pour le groupe MMI1-C le jeudi'] },
        indicators: { placedRatio: 1, averageGapMinutes: 42, score: 0.87 } },
      { id: draft2, organizationId: O, departmentId: mmiId, academicYearId: yearId, periodId: s1, version: 2, seed: 7, solverVersion: 'solver-0.1.0', status: 'VERIFIE', createdById: edtUser.id!,
        verificationReport: { hardViolations: 0, softViolations: 1, warnings: [] },
        indicators: { placedRatio: 1, averageGapMinutes: 30, score: 0.92 } },
    ],
  });

  // Créneaux de 90 min ; une séance par créneau (aucun conflit par construction).
  const heures = ['08:00', '09:45', '11:30', '14:00', '15:45'];
  const debutS = new Date('2026-09-07T00:00:00Z'); // lundi
  let creneau = 0;
  const prochainCreneau = () => {
    const jourIdx = Math.floor(creneau / heures.length);
    const semaine = Math.floor(jourIdx / 5);
    const jour = jourIdx % 5;
    const heure = heures[creneau % heures.length]!;
    const day = new Date(debutS.getTime() + (semaine * 7 + jour) * 86400000).toISOString().slice(0, 10);
    const startsAt = at(`${day}T${heure}:00+02:00`);
    const endsAt = new Date(startsAt.getTime() + 90 * 60000);
    creneau++;
    return { startsAt, endsAt };
  };
  const sessions: Prisma.SessionCreateManyInput[] = [];
  const sessionGroups: Prisma.SessionGroupCreateManyInput[] = [];
  const sessionTeachers: Prisma.SessionTeacherCreateManyInput[] = [];
  const amphi = rooms[0]!;
  const roomsTd = rooms.filter((r) => ['B101', 'B102', 'B104'].includes(r.code));
  const roomsTp = rooms.filter((r) => ['D001', 'D002', 'C201'].includes(r.code));
  const firstSessions: string[] = [];
  for (const c of courses.filter((x) => x.seed.status === 'VALIDEE' || x.seed.status === 'VERROUILLEE')) {
    const lead = mmiTeachers[c.leadIdx]!.user.id!;
    const add = (kind: 'CM' | 'TD' | 'TP', groupId: string, room: string) => {
      const { startsAt, endsAt } = prochainCreneau();
      const id = nid();
      sessions.push({ id, organizationId: O, departmentId: mmiId, draftId: draft1, courseId: c.id, kind, status: 'PUBLIEE', startsAt, endsAt, roomId: room });
      sessionGroups.push({ organizationId: O, sessionId: id, groupId });
      sessionTeachers.push({ organizationId: O, sessionId: id, teacherId: lead });
      firstSessions.push(id);
    };
    if (c.seed.cm > 0) add('CM', gMmi.promo.id, amphi.id);
    gMmi.tds.forEach(({ td, tps }, i) => {
      if (c.seed.td > 0) add('TD', td.id, roomsTd[i % roomsTd.length]!.id);
      if (c.seed.tp > 0) add('TP', tps[0]!.id, roomsTp[i % roomsTp.length]!.id);
    });
  }
  // Quelques séances en brouillon dans la version 2.
  for (let i = 0; i < 4; i++) {
    const c = courses[i]!;
    const { startsAt, endsAt } = prochainCreneau();
    const id = nid();
    sessions.push({ id, organizationId: O, departmentId: mmiId, draftId: draft2, courseId: c.id, kind: 'TD', status: 'BROUILLON', startsAt, endsAt, roomId: roomsTd[0]!.id });
    sessionGroups.push({ organizationId: O, sessionId: id, groupId: gMmi.tds[0]!.td.id });
    sessionTeachers.push({ organizationId: O, sessionId: id, teacherId: mmiTeachers[c.leadIdx]!.user.id! });
  }

  // Semaines publiées de décembre 2026 à janvier 2027 (hors vacances de Noël et semaine d'évaluations) :
  // trois matières par semaine en rotation, un créneau par séance (aucun conflit par construction).
  const semainesHiver = ['2026-11-30', '2026-12-07', '2026-12-14', '2027-01-04', '2027-01-18', '2027-01-25'];
  const coursPlaces = courses.filter((x) => x.seed.status === 'VALIDEE' || x.seed.status === 'VERROUILLEE');
  const winter: { id: string; courseId: string; code: string; kind: 'CM' | 'TD' | 'TP'; startsAt: Date }[] = [];
  semainesHiver.forEach((lundi, w) => {
    let slot = 0;
    for (let k = 0; k < 3; k++) {
      const c = coursPlaces[(w * 3 + k) % coursPlaces.length]!;
      const lead = mmiTeachers[c.leadIdx]!.user.id!;
      const add = (kind: 'CM' | 'TD' | 'TP', groupId: string, room: string) => {
        const jour = Math.floor(slot / heures.length);
        const heure = heures[slot % heures.length]!;
        slot++;
        const day = new Date(Date.parse(`${lundi}T00:00:00Z`) + jour * 86400000).toISOString().slice(0, 10);
        const startsAt = at(`${day}T${heure}:00${day < '2026-10-25' ? '+02:00' : '+01:00'}`);
        const id = nid();
        sessions.push({ id, organizationId: O, departmentId: mmiId, draftId: draft1, courseId: c.id, kind, status: 'PUBLIEE', startsAt, endsAt: new Date(startsAt.getTime() + 90 * 60000), roomId: room });
        sessionGroups.push({ organizationId: O, sessionId: id, groupId });
        sessionTeachers.push({ organizationId: O, sessionId: id, teacherId: lead });
        winter.push({ id, courseId: c.id, code: c.seed.code, kind, startsAt });
      };
      if (c.seed.cm > 0) add('CM', gMmi.promo.id, amphi.id);
      gMmi.tds.forEach(({ td, tps }, i) => {
        if (c.seed.td > 0) add('TD', td.id, roomsTd[i % roomsTd.length]!.id);
        if (c.seed.tp > 0) add('TP', tps[0]!.id, roomsTp[i % roomsTp.length]!.id);
      });
    }
  });
  const maintenant = new Date('2026-12-16T12:00:00Z');
  const aVenir = winter.filter((x) => x.startsAt > maintenant);

  await prisma.session.createMany({ data: sessions });
  await prisma.sessionGroup.createMany({ data: sessionGroups });
  await prisma.sessionTeacher.createMany({ data: sessionTeachers });
  await prisma.sessionChange.createMany({
    data: [
      { organizationId: O, sessionId: firstSessions[2]!, kind: 'CHANGEMENT_SALLE', authorId: edtUser.id!, reason: 'Projecteur en panne', before: { room: 'B101' }, after: { room: 'B104' }, notifiedAt: at('2026-09-04T08:00:00Z') },
      { organizationId: O, sessionId: firstSessions[5]!, kind: 'DEPLACEMENT', authorId: edtUser.id!, reason: 'Absence de l’enseignant', before: { startsAt: '2026-09-08T08:00:00+02:00' }, after: { startsAt: '2026-09-10T08:00:00+02:00' } },
    ],
  });
  const roomByCode = (code: string) => rooms.find((r) => r.code === code)!;
  const serieId = nid();
  await prisma.roomBooking.createMany({
    data: [
      { organizationId: O, roomId: roomByCode('S1').id, bookedById: mmiTeachers[4]!.user.id!, startsAt: at('2027-01-06T17:30:00+01:00'), endsAt: at('2027-01-06T19:00:00+01:00'), purpose: 'Tournage libre du club vidéo', attendance: 12, status: 'CONFIRMEE', decidedById: gestionnaire.id!, decidedAt: at('2026-12-10T09:00:00Z'), decisionNotifiedAt: at('2026-12-10T09:05:00Z') },
      { organizationId: O, roomId: amphi.id, bookedById: mmiTeachers[5]!.user.id!, startsAt: at('2027-01-14T17:30:00+01:00'), endsAt: at('2027-01-14T19:30:00+01:00'), purpose: 'Conférence invitée', attendance: 120, status: 'DEMANDEE' },
      { organizationId: O, roomId: roomByCode('B104').id, bookedById: mmiTeachers[6]!.user.id!, startsAt: at('2026-12-17T17:30:00+01:00'), endsAt: at('2026-12-17T19:00:00+01:00'), purpose: 'Réunion de préparation du forum', attendance: 55, status: 'REFUSEE', refusalReason: 'L’effectif dépasse la capacité de la salle (40 places).', decidedById: gestionnaire.id!, decidedAt: at('2026-12-12T10:00:00Z'), decisionNotifiedAt: at('2026-12-12T10:02:00Z') },
      { organizationId: O, roomId: roomByCode('S2').id, bookedById: mmiTeachers[7]!.user.id!, startsAt: at('2026-12-18T12:00:00+01:00'), endsAt: at('2026-12-18T13:30:00+01:00'), purpose: 'Enregistrement du podcast de l’association', attendance: 6, status: 'ANNULEE', refusalReason: 'Annulée par le demandeur.' },
      ...[7, 14, 21].map((jour) => ({ organizationId: O, roomId: roomByCode('D002').id, bookedById: mmiTeachers[8]!.user.id!, startsAt: at(`2027-01-${String(jour).padStart(2, '0')}T17:30:00+01:00`), endsAt: at(`2027-01-${String(jour).padStart(2, '0')}T19:00:00+01:00`), purpose: 'Atelier hebdomadaire de montage', attendance: 15, status: 'CONFIRMEE' as const, seriesId: serieId, decidedById: gestionnaire.id!, decidedAt: at('2026-12-14T09:00:00Z') })),
    ],
  });
  await prisma.roomBlock.createMany({
    data: [
      { organizationId: O, roomId: roomByCode('S1').id, kind: 'TRAVAUX', startsAt: at('2027-01-25T08:00:00+01:00'), endsAt: at('2027-01-27T18:00:00+01:00'), reason: 'Remplacement de l’éclairage du plateau', createdById: gestionnaire.id! },
      { organizationId: O, roomId: amphi.id, kind: 'EVENEMENT', startsAt: at('2027-01-12T07:00:00+01:00'), endsAt: at('2027-01-12T19:00:00+01:00'), reason: 'Épreuve commune de la semaine d’évaluations', createdById: edtUser.id! },
    ],
  });

  // ---------------------------------------------------------------- Matériel (règles façon Matos MMI)
  // Précision seulement : la salle (Magasin du matériel) est déjà nommée par pickupRoomId.
  const lieuRetrait = 'Guichet, ouvert de 9 h à 12 h et de 14 h à 17 h';
  const salleRetrait = roomByCode('MAT').id;
  const demiJournees = [
    { label: 'Matin', weekdays: [1, 2, 3, 4, 5], start: 480, end: 720 },
    { label: 'Après-midi', weekdays: [1, 2, 3, 4, 5], start: 780, end: 1080 },
  ];
  const creneauxRetrait = [
    { label: 'Retrait du matin', weekdays: [1, 2, 3, 4, 5], start: 540, end: 720 },
    { label: 'Retrait de l’après-midi', weekdays: [1, 2, 3, 4, 5], start: 840, end: 1020 },
  ];
  type Cat = { name: string; items: string[]; acc: string[]; h: number; unit: 'DEMI_JOURNEE' | 'CRENEAU'; perLoan: number; perType: number | null; validation: boolean };
  const categories: Cat[] = [
    { name: 'Caméras', items: ['Caméra hybride', 'Caméra de poing'], acc: ['batterie', 'carte SD', 'sacoche'], h: 24, unit: 'DEMI_JOURNEE', perLoan: 3, perType: null, validation: true },
    { name: 'Trépieds et stabilisateurs', items: ['Trépied vidéo', 'Stabilisateur'], acc: ['plateau'], h: 24, unit: 'DEMI_JOURNEE', perLoan: 3, perType: null, validation: true },
    { name: 'Micros et enregistreurs', items: ['Micro canon', 'Enregistreur audio'], acc: ['bonnette', 'câble XLR'], h: 24, unit: 'DEMI_JOURNEE', perLoan: 4, perType: null, validation: true },
    { name: 'Éclairage', items: ['Panneau LED', 'Projecteur Fresnel'], acc: ['pied', 'alimentation'], h: 24, unit: 'DEMI_JOURNEE', perLoan: 4, perType: null, validation: true },
    { name: 'Casques VR', items: ['Casque de réalité virtuelle'], acc: ['manettes', 'chargeur'], h: 168, unit: 'CRENEAU', perLoan: 1, perType: null, validation: true },
    { name: 'Tablettes', items: ['Tablette graphique', 'Tablette tactile'], acc: ['stylet', 'chargeur'], h: 168, unit: 'CRENEAU', perLoan: 1, perType: null, validation: false },
    { name: 'Accessoires', items: ['Batterie de rechange', 'Carte SD 128 Go', 'Câble XLR 5 m'], acc: [], h: 24, unit: 'DEMI_JOURNEE', perLoan: 6, perType: 1, validation: false },
  ];
  const catIds: string[] = [];
  const itemIds: { id: string; cat: number }[] = [];
  await prisma.equipmentCategory.createMany({
    data: categories.map((c) => {
      const id = nid();
      catIds.push(id);
      return { id, organizationId: O, departmentId: mmiId, name: c.name, description: `Matériel du département MMI : ${c.name.toLowerCase()}`, pickupRoomId: salleRetrait, pickupLocation: lieuRetrait };
    }),
  });
  await prisma.loanRule.createMany({
    data: categories.map((c, i) => ({
      organizationId: O, categoryId: catIds[i]!, maxDurationHours: c.h, minNoticeHours: 24, maxItemsPerLoan: c.perLoan, maxItemsPerType: c.perType,
      bookingUnit: c.unit, allowedWindows: c.unit === 'DEMI_JOURNEE' ? demiJournees : creneauxRetrait, requiresValidation: c.validation,
    })),
  });
  const items: Prisma.EquipmentItemCreateManyInput[] = [];
  let inv = 1;
  categories.forEach((c, ci) => {
    for (let k = 0; k < 7; k++) {
      const id = nid();
      itemIds.push({ id, cat: ci });
      items.push({
        id, organizationId: O, categoryId: catIds[ci]!, inventoryNumber: `INV-${String(inv++).padStart(4, '0')}`,
        label: `${c.items[k % c.items.length]} n°${k + 1}`, condition: (['NEUF', 'BON', 'BON', 'USE', 'BON', 'DEGRADE', 'BON'] as const)[k],
        status: 'DISPONIBLE', accessories: c.acc,
      });
    }
  });
  await prisma.equipmentItem.createMany({ data: items });

  // Besoins de matériel déclarés par les enseignants pour des séances à venir.
  const besoinsDef: [string, number, number, string][] = [
    ['R1.04', 0, 1, 'Une caméra par binôme ; batterie et carte SD fournies par le magasin.'],
    ['R1.04', 2, 1, 'Un enregistreur audio par binôme.'],
    ['R1.03', 3, 1, 'Un panneau LED pour la séance de portrait.'],
    ['R1.09', 5, 1, 'Une tablette pour tester l’interface tactile.'],
    ['R1.01', 4, 1, 'Un casque pour la démonstration de réalité virtuelle.'],
  ];
  const besoins: (Prisma.CourseEquipmentNeedCreateManyInput & { id: string; startsAt: Date })[] = [];
  for (const [code, cat, qty, instruction] of besoinsDef) {
    const seance = aVenir.find((x) => x.code === code && x.kind === 'TP');
    const cours = courses.find((x) => x.seed.code === code)!;
    if (!seance) continue;
    besoins.push({
      id: nid(), organizationId: O, sessionId: seance.id, categoryId: catIds[cat]!, quantityPerStudent: qty,
      deadline: new Date(seance.startsAt.getTime() - 48 * 3600000), instruction, declaredById: mmiTeachers[cours.leadIdx]!.user.id!, startsAt: seance.startsAt,
    });
  }
  await prisma.courseEquipmentNeed.createMany({ data: besoins.map(({ startsAt, ...b }) => (void startsAt, b)) });

  const studentsMmi = students.filter((s) => s.dept === 'MMI');
  type LoanDef = { status: Prisma.LoanCreateManyInput['status']; cat: number; start: string; reason: string; kind: 'COURS' | 'SAE' | 'PERSO' | 'ASSO'; need?: number; cancel?: string; note?: string };
  const loanDefs: LoanDef[] = [
    { status: 'DEMANDE', cat: 0, start: '2027-01-18T14:00:00+01:00', reason: 'Tournage de la séance de production audio et vidéo', kind: 'COURS', need: 0 },
    { status: 'VALIDE', cat: 2, start: '2026-12-17T09:00:00+01:00', reason: 'Enregistrement d’un podcast', kind: 'SAE' },
    { status: 'SORTI', cat: 0, start: '2026-12-16T09:00:00+01:00', reason: 'Reportage sur le marché de Noël', kind: 'PERSO' },
    { status: 'RENDU', cat: 1, start: '2026-11-18T09:00:00+01:00', reason: 'Prises de vue pour le portfolio', kind: 'PERSO' },
    { status: 'RENDU', cat: 3, start: '2026-11-25T14:00:00+01:00', reason: 'Portrait en studio', kind: 'COURS' },
    { status: 'EN_RETARD', cat: 0, start: '2026-12-10T09:00:00+01:00', reason: 'Interview pour la ressource Culture numérique', kind: 'COURS' },
    { status: 'REFUSE', cat: 4, start: '2026-12-03T09:00:00+01:00', reason: 'Demande de casque pour un usage personnel', kind: 'PERSO', note: 'Le prêt est réservé aux projets pédagogiques.' },
    { status: 'RENDU', cat: 2, start: '2026-11-12T09:00:00+01:00', reason: 'Captation du gala de l’association', kind: 'ASSO' },
    { status: 'ANNULE', cat: 5, start: '2026-12-14T14:00:00+01:00', reason: 'Prise de notes graphiques pendant le CM', kind: 'COURS', cancel: 'Séance déplacée : l’emprunt n’est plus nécessaire.' },
    // À remettre aujourd'hui (le présent du jeu de données est le 16 décembre 2026, 14 h à Paris).
    { status: 'VALIDE', cat: 3, start: '2026-12-16T14:00:00+01:00', reason: 'Éclairage pour le tournage du court métrage de la SAÉ', kind: 'SAE' },
  ];
  // Retrait toujours dans les heures d'ouverture du magasin (9 h à 12 h, 14 h à 17 h, jours ouvrés, heure de Paris).
  const retraitOuvert = (t: Date): Date => {
    const paris = (x: Date) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(x).map((q) => [q.type, q.value]));
      return { jour: p.weekday!, minute: Number(p.hour) * 60 + Number(p.minute) };
    };
    let cur = t;
    for (let i = 0; i < 400; i++) {
      const { jour, minute } = paris(cur);
      const ouvre = !['Sat', 'Sun'].includes(jour) && ((minute >= 540 && minute <= 720) || (minute >= 840 && minute <= 1020));
      if (ouvre) return cur;
      cur = new Date(cur.getTime() - 15 * 60000); // on recule jusqu'au créneau d'ouverture précédent
    }
    return t;
  };
  const loans: (Prisma.LoanCreateManyInput & { id: string })[] = [];
  const loanItems: Prisma.LoanItemCreateManyInput[] = [];
  loanDefs.forEach((l, i) => {
    const id = nid();
    const besoin = l.need !== undefined ? besoins[l.need] : undefined;
    const start = retraitOuvert(besoin ? new Date(besoin.startsAt.getTime() - 3600000) : at(l.start));
    const end = new Date(start.getTime() + categories[l.cat]!.h * 3600000);
    const out = ['SORTI', 'RENDU', 'EN_RETARD'].includes(l.status!);
    loans.push({
      id, organizationId: O, borrowerId: studentsMmi[(i * 7) % studentsMmi.length]!.user.id!, validatedById: ['DEMANDE', 'ANNULE'].includes(l.status!) ? null : gestionnaire.id!,
      status: l.status, plannedStart: start, plannedEnd: end, pickedUpAt: out ? start : null,
      returnedAt: l.status === 'RENDU' ? end : null, projectKind: l.kind, projectReason: l.reason,
      pickupRoomId: salleRetrait, pickupLocation: lieuRetrait,
      cancelledAt: l.status === 'ANNULE' ? at('2026-12-13T16:00:00Z') : null, cancelReason: l.cancel ?? null,
      needId: besoin?.id ?? null, sessionId: besoin?.sessionId ?? null, decisionNote: l.note ?? null,
    });
    const owned = itemIds.filter((it) => it.cat === l.cat);
    for (let k = 0; k < (categories[l.cat]!.perLoan > 1 ? 2 : 1); k++)
      loanItems.push({ organizationId: O, loanId: id, itemId: owned[(i + k) % owned.length]!.id, returnCondition: l.status === 'RENDU' ? 'BON' : null });
  });
  await prisma.loan.createMany({ data: loans });
  await prisma.loanItem.createMany({ data: loanItems });
  await prisma.equipmentIncident.createMany({
    data: [
      { organizationId: O, itemId: itemIds[5]!.id, kind: 'PANNE', description: 'La batterie ne tient plus la charge.', status: 'EN_REPARATION', reportedById: gestionnaire.id! },
      { organizationId: O, itemId: itemIds[8]!.id, loanId: loans[3]!.id, kind: 'DEGRADATION', description: 'Rayure sur la plaque de fixation.', status: 'RESOLU', reportedById: gestionnaire.id!, resolvedAt: at('2026-11-20T12:00:00Z') },
    ],
  });

  // ---------------------------------------------------------------- Cours en ligne
  const spaces = [courses[0]!, courses[8]!, courses[1]!].map((c) => ({ id: nid(), course: c }));
  await prisma.courseSpace.createMany({ data: spaces.map((s) => ({ id: s.id, organizationId: O, courseId: s.course.id, title: s.course.seed.title, status: 'ACTIVE' as const })) });
  // Espaces de l'année suivante, préparés par duplication des espaces actifs.
  await prisma.courseSpace.createMany({
    data: nextCourses.map((n, i) => ({ organizationId: O, courseId: n.id, title: n.from.seed.title, status: 'A_VENIR' as const, sourceSpaceId: spaces[i]!.id })),
  });
  const pageOf = new Map<string, { racine: string; chap1: string }>();
  const audiences: Prisma.CoursePageAudienceCreateManyInput[] = [];
  const pages: Prisma.CoursePageCreateManyInput[] = [];
  const versions: Prisma.CoursePageVersionCreateManyInput[] = [];
  const attachments: Prisma.AttachmentCreateManyInput[] = [];
  for (const sp of spaces) {
    const author = mmiTeachers[sp.course.leadIdx]!.user.id!;
    const racine = nid();
    const mk = (id: string, parentId: string | null, slug: string, title: string, position: number, md: string, published: boolean, visibility: 'ENSEIGNANTS' | 'INSCRITS' | 'ORGANISATION' | 'DEPARTEMENTS' | 'GROUPES', version = 1) => {
      pages.push({ id, organizationId: O, spaceId: sp.id, parentId, slug, title, position, contentMd: md, version, published, visibility, authorId: author });
      for (let v = 1; v <= version; v++)
        versions.push({ organizationId: O, pageId: id, version: v, title, contentMd: v === version ? md : md.replace(/\n.*$/, '\n(première rédaction)'), authorId: author });
    };
    mk(racine, null, 'presentation', 'Présentation', 0, `# ${sp.course.seed.title}\n\nObjectifs, modalités d’évaluation et planning de la ressource.\n\n- Volume : ${sp.course.seed.cm + sp.course.seed.td + sp.course.seed.tp} h\n- Évaluation : contrôle continu\n`, true, 'ORGANISATION', 2);
    const chap1 = nid();
    mk(chap1, null, 'chapitre-1', 'Chapitre 1', 1, '# Chapitre 1\n\nNotions de base et premiers exercices.\n', true, 'INSCRITS');
    mk(nid(), chap1, 'exercices', 'Exercices', 0, '## Exercices\n\n1. Premier exercice\n2. Second exercice\n', true, 'INSCRITS');
    mk(nid(), null, 'corriges', 'Corrigés (enseignants)', 2, '# Corrigés\n\nRéservé à l’équipe pédagogique.\n', false, 'ENSEIGNANTS');
    pageOf.set(sp.course.id, { racine, chap1 });
    // Publication programmée : visible à la reprise de janvier.
    const programmee = nid();
    mk(programmee, null, 'ressources-janvier', 'Ressources de la reprise', 3, '# Ressources de la reprise\n\nSujets et consignes de la semaine d’évaluations.\n', true, 'INSCRITS');
    pages.find((p) => p.id === programmee)!.publishAt = at('2027-01-04T07:00:00Z');
    // Visibilité par département, puis par groupe.
    const annonce = nid();
    mk(annonce, null, 'annonce-departement', 'Annonce au département', 4, '# Annonce\n\nInformation à destination de tout le département.\n', true, 'DEPARTEMENTS');
    audiences.push({ organizationId: O, pageId: annonce, departmentId: mmiId });
    const consignes = nid();
    mk(consignes, null, 'consignes-td-a', 'Consignes du groupe TD A', 5, '# Consignes\n\nTravail préparatoire pour le groupe MMI1-A.\n', true, 'GROUPES');
    audiences.push({ organizationId: O, pageId: consignes, groupId: gMmi.tds[0]!.td.id });
    attachments.push({ organizationId: O, spaceId: sp.id, pageId: chap1, fileName: 'support-chapitre-1.pdf', mimeType: 'application/pdf', sizeBytes: 248_000, storageKey: `demo/cours/${sp.id}/support-chapitre-1.pdf`, uploadedById: author });
  }
  await prisma.coursePage.createMany({ data: pages });
  await prisma.coursePageVersion.createMany({ data: versions });
  await prisma.attachment.createMany({ data: attachments });
  await prisma.coursePageAudience.createMany({ data: audiences });
  // Séances liées aux pages de cours : le CM à la présentation, les TD et TP au chapitre.
  for (const [courseId, { racine, chap1 }] of pageOf) {
    await prisma.session.updateMany({ where: { organizationId: O, courseId, kind: 'CM' }, data: { coursePageId: racine } });
    await prisma.session.updateMany({ where: { organizationId: O, courseId, kind: { in: ['TD', 'TP'] } }, data: { coursePageId: chap1 } });
  }

  // ---------------------------------------------------------------- Scolarité (MMI)
  const evals = [courses[0]!, courses[1]!, courses[8]!].map((c, i) => ({
    id: nid(), course: c, kind: (['TP_NOTE', 'DS', 'CONTROLE_CONTINU'] as const)[i]!, date: d(['2026-10-20', '2026-11-17', '2026-12-08'][i]!),
  }));
  await prisma.evaluation.createMany({
    data: evals.map((e) => ({ id: e.id, organizationId: O, courseId: e.course.id, periodId: s1, title: `Évaluation ${e.course.seed.code}`, kind: e.kind, date: e.date, maxScore: 20, published: true })),
  });
  const grades: Prisma.GradeCreateManyInput[] = [];
  for (const e of evals)
    for (const s of studentsMmi) {
      const absent = faker.number.int({ min: 0, max: 40 }) === 0;
      grades.push({ organizationId: O, evaluationId: e.id, studentId: s.user.id!, status: absent ? 'ABSENT' : 'NOTE', value: absent ? null : faker.number.float({ min: 5, max: 19, fractionDigits: 2 }) });
    }
  await prisma.grade.createMany({ data: grades });
  await prisma.grade.updateMany({
    where: { evaluationId: evals[1]!.id, studentId: studentsMmi[3]!.user.id! },
    data: { status: 'ABSENT_JUSTIFIE', value: null, comment: 'Absence justifiée (convocation)' },
  });
  // Évaluation à venir dont les notes seront publiées automatiquement.
  await prisma.evaluation.create({
    data: { organizationId: O, courseId: courses[3]!.id, periodId: s1, title: 'Évaluation R1.04 (reprise)', kind: 'TP_NOTE', date: d('2027-01-12'), maxScore: 20, published: false, publishAt: at('2027-01-20T07:00:00Z') },
  });
  await prisma.makeUpRequest.createMany({
    data: [
      { organizationId: O, evaluationId: evals[0]!.id, studentId: studentsMmi[3]!.user.id!, status: 'DEMANDE', reason: 'Absent à l’évaluation pour une convocation officielle.' },
      { organizationId: O, evaluationId: evals[0]!.id, studentId: studentsMmi[5]!.user.id!, status: 'ACCEPTE', reason: 'Absence justifiée le jour de l’évaluation.', response: 'Rattrapage accordé.', decidedById: mmiTeachers[courses[0]!.leadIdx]!.user.id!, decidedAt: at('2026-10-24T09:00:00Z'), scheduledAt: at('2027-01-20T09:45:00+01:00') },
      { organizationId: O, evaluationId: evals[0]!.id, studentId: studentsMmi[9]!.user.id!, status: 'REFUSE', reason: 'Je n’étais pas disponible.', response: 'Aucune absence justifiée à cette date : le rattrapage est refusé.', automatic: true, decidedAt: at('2026-10-23T09:00:00Z') },
    ],
  });

  const absences: (Prisma.AbsenceCreateManyInput & { id: string })[] = [];
  const justifs: (Prisma.JustificationCreateManyInput & { id: string })[] = [];
  const motifs = [
    { code: 'sante', label: 'Raison de santé', category: 'SANTE' as const },
    { code: 'transport', label: 'Panne de transport', category: 'TRANSPORT' as const },
    { code: 'convocation', label: 'Convocation officielle', category: 'CONVOCATION' as const },
    { code: 'entreprise', label: 'Obligation en entreprise', category: 'PROFESSIONNEL' as const },
  ];
  let courant: { studentId: string; jid: string } | null = null;
  for (let i = 0; i < 16; i++) {
    const studentId: string = i === 1 && courant ? (courant as { studentId: string }).studentId : studentsMmi[faker.number.int({ min: 0, max: studentsMmi.length - 1 })]!.user.id!;
    const sid = firstSessions[i]!;
    const sess = sessions.find((x) => x.id === sid)!;
    const retard = i % 4 === 1;
    const lateMinutes = retard ? 10 + i : null;
    const justif = i % 3 !== 2 || i === 1;
    const etat: 'ACCEPTEE' | 'EN_ATTENTE' | 'COMPLEMENT_DEMANDE' | 'REFUSEE' | null = !justif ? null : i === 1 ? 'ACCEPTEE' : i % 3 === 0 ? 'ACCEPTEE' : i === 4 ? 'COMPLEMENT_DEMANDE' : i === 10 ? 'REFUSEE' : 'EN_ATTENTE';
    const status = etat === 'ACCEPTEE' ? 'JUSTIFIEE' : etat === null || etat === 'REFUSEE' ? 'NON_JUSTIFIEE' : 'EN_ATTENTE';
    let jid: string | null = null;
    if (justif) {
      if (i === 1 && courant) jid = (courant as { jid: string }).jid; // un même justificatif couvre deux absences
      else {
        jid = nid();
        const m = motifs[i % motifs.length]!;
        const decide = etat === 'ACCEPTEE' || etat === 'REFUSEE';
        justifs.push({
          id: jid, organizationId: O, studentId, status: etat!, reasonCode: m.code, reasonLabel: m.label, category: m.category,
          comment: i % 5 === 0 ? 'Merci de tenir compte de la pièce jointe.' : null, submittedAt: at('2026-09-29T08:00:00Z'), late: i === 7,
          documentKey: `demo/justificatifs/${jid}.pdf`, documentName: 'justificatif.pdf', documentMime: 'application/pdf', documentSize: 118_000 + i * 1000,
          documentDeleteAt: decide ? at('2026-10-30T09:00:00Z') : null,
          complementRequest: etat === 'COMPLEMENT_DEMANDE' ? 'Merci de joindre la page complète du document.' : null,
          decidedById: decide ? secretariat.id! : null, decidedAt: decide ? at('2026-09-30T09:00:00Z') : null,
          decisionNote: etat === 'ACCEPTEE' ? 'Absence justifiée' : etat === 'REFUSEE' ? 'Pièce non conforme' : null,
        });
        courant = { studentId, jid };
      }
    }
    absences.push({
      id: nid(), organizationId: O, studentId, sessionId: sid, startsAt: sess.startsAt as Date,
      endsAt: retard ? new Date((sess.startsAt as Date).getTime() + lateMinutes! * 60000) : (sess.endsAt as Date),
      kind: retard ? 'RETARD' : 'ABSENCE', lateMinutes, status, justificationId: jid,
    });
  }
  await prisma.justification.createMany({ data: justifs });
  await prisma.absence.createMany({ data: absences });
  // Appels clôturés : les séances de septembre sont closes ; seul le secrétariat peut les corriger.
  const enseignantDeSeance = new Map(sessionTeachers.map((t) => [t.sessionId, t.teacherId]));
  await prisma.sessionAttendance.createMany({
    data: firstSessions.slice(0, 40).map((sid) => ({
      organizationId: O, sessionId: sid, closedAt: new Date((sessions.find((x) => x.id === sid)!.endsAt as Date).getTime() + 5 * 60000), closedById: enseignantDeSeance.get(sid) ?? null,
    })),
  });

  const results: (Prisma.SemesterResultCreateManyInput & { id: string })[] = studentsMmi.slice(0, 30).map((s) => ({
    id: nid(), organizationId: O, studentId: s.user.id!, periodId: s1, average: faker.number.float({ min: 7, max: 17, fractionDigits: 2 }), ectsEarned: 30,
  }));
  await prisma.semesterResult.createMany({ data: results });
  await prisma.ueResult.createMany({
    data: results.flatMap((r) => [...ueIds.values()].map((ue) => {
      const avg = faker.number.float({ min: 6, max: 18, fractionDigits: 2 });
      return { organizationId: O, semesterResultId: r.id, teachingUnitId: ue, average: avg, validated: avg >= 10 };
    })),
  });
  await prisma.juryDecision.createMany({
    data: results.map((r, i) => ({
      organizationId: O, semesterResultId: r.id, juryDate: d('2027-02-04'), decidedById: chefUser.id!,
      outcome: Number(r.average) >= 10 ? ('VALIDE' as const) : i % 2 === 0 ? ('VALIDE_PAR_COMPENSATION' as const) : ('AJOURNE' as const),
      code: Number(r.average) >= 10 ? 'ADM' : i % 2 === 0 ? 'CMP' : 'AJ',
    })),
  });
  const entreprises = ['Atelier Pixel', 'Studio Lumen', 'Agence Boréal', 'Fabrique Numérique', 'Collectif Horizon', 'Agence Mistral'];
  await prisma.internship.createMany({
    data: studentsMmi.slice(0, 6).map((s, i) => ({
      organizationId: O, studentId: s.user.id!, academicYearId: yearId, tutorId: mmiTeachers[i]!.user.id!, companyName: entreprises[i]!,
      subject: 'Stage de découverte des métiers du numérique', status: (['RECHERCHE', 'CONVENTION_SIGNEE', 'EN_COURS', 'TERMINE', 'EN_COURS', 'RECHERCHE'] as const)[i]!,
      startsOn: d('2027-04-05'), endsOn: d('2027-04-30'),
    })),
  });

  // ---------------------------------------------------------------- Transverse
  await prisma.notification.createMany({
    data: [
      { organizationId: O, userId: mmiTeachers[3]!.user.id!, kind: 'CONTRAINTE', title: 'Votre contrainte a été soumise', link: '/contraintes' },
      { organizationId: O, userId: mmiTeachers[4]!.user.id!, kind: 'CONTRAINTE', title: 'Contrainte acceptée comme contrainte dure', link: '/contraintes', readAt: at('2026-06-19T08:00:00Z') },
      { organizationId: O, userId: mmiTeachers[6]!.user.id!, kind: 'CONTRAINTE', title: 'Contrainte refusée', body: 'Incompatible avec les créneaux de la promotion.', link: '/contraintes' },
      { organizationId: O, userId: studentsMmi[0]!.user.id!, kind: 'EMPLOI_DU_TEMPS', title: 'Changement de salle pour votre prochaine séance', link: '/emploi-du-temps' },
      { organizationId: O, userId: studentsMmi[7]!.user.id!, kind: 'PRET_MATERIEL', title: 'Votre prêt est validé', link: '/materiel' },
      { organizationId: O, userId: studentsMmi[14]!.user.id!, kind: 'PRET_MATERIEL', title: 'Retour du matériel en retard', link: '/materiel' },
      { organizationId: O, userId: studentsMmi[1]!.user.id!, kind: 'NOTE', title: 'Nouvelle note publiée', link: '/notes' },
      { organizationId: O, userId: studentsMmi[2]!.user.id!, kind: 'COURS', title: 'Nouvelle page dans Intégration web', link: '/cours' },
    ],
  });
  await prisma.icsFeed.createMany({
    data: [
      { organizationId: O, kind: 'PERSONNE', targetId: demoTeacher.id!, epoch: 1, lastUsedAt: at('2026-12-15T07:30:00Z') },
      { organizationId: O, kind: 'GROUPE', targetId: gMmi.tds[0]!.td.id, epoch: 0 },
      { organizationId: O, kind: 'GROUPE', targetId: gMmi.tds[1]!.td.id, epoch: 2, revokedAt: at('2026-12-10T10:00:00Z'), revokedById: edtUser.id! },
      { organizationId: O, kind: 'SALLE', targetId: amphi.id, epoch: 0 },
    ],
  });
  await prisma.integrationConnector.createMany({
    data: [
      { organizationId: O, kind: 'SSO', name: 'CAS de démonstration', status: 'INACTIF', enabled: false, config: { protocole: 'cas', url: 'https://cas.demo.invalid', attributs: { identifiant: 'uid', courriel: 'mail' } }, secretRef: 'CAS_CLIENT_SECRET' },
      { organizationId: O, kind: 'SOLVEUR', name: 'Solveur d’emploi du temps', status: 'ACTIF', enabled: true, config: { url: 'http://localhost:8000', delaiMaxSecondes: 120 }, secretRef: 'SOLVER_API_KEY', lastCheckedAt: at('2026-12-15T08:00:00Z') },
      { organizationId: O, kind: 'SCOLARITE', name: 'Application de scolarité', status: 'EN_ERREUR', enabled: true, config: { mode: 'connecte', url: 'https://scolarite.demo.invalid/api' }, secretRef: 'SCOLARITE_API_TOKEN', lastCheckedAt: at('2026-12-15T08:00:00Z'), lastError: 'Délai de réponse dépassé' },
      { organizationId: O, kind: 'STOCKAGE', name: 'Stockage objet des pièces', status: 'ACTIF', enabled: true, config: { fournisseur: 's3', bucket: 'nexus-demo', region: 'eu-west-3' }, secretRef: 'S3_SECRET_KEY' },
    ],
  });
  await prisma.auditLog.createMany({
    data: [
      { organizationId: O, actorId: edtUser.id!, action: 'constraint.decide', entityType: 'TeacherConstraint', entityId: constraints[2]!.id, details: { outcome: 'ACCEPTEE_DURE' } },
      { organizationId: O, actorId: edtUser.id!, action: 'timetable.publish', entityType: 'TimetableDraft', entityId: draft1, details: { version: 1 } },
      { organizationId: O, actorId: gestionnaire.id!, action: 'loan.validate', entityType: 'Loan', entityId: loans[1]!.id },
      { organizationId: O, actorId: admin.id!, action: 'module.enable', entityType: 'OrganizationModule', details: { module: 'MATERIEL', scope: 'MMI' } },
    ],
  });

  await semerPortail(prisma, orgId);
  await semerRendus(prisma, orgId);

  console.log('Comptes de démonstration (ssoSubject, courriel) :');
  for (const [u, slug, role] of demoAccounts) console.log(`  ${role.padEnd(22)} demo-${slug.padEnd(22)} ${u.email}`);
  const compte = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "User"`;
  console.log(`Seed terminé : tenant ${orgId}, ${compte[0]!.n} utilisateurs.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
