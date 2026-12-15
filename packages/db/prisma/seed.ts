/**
 * Données de démonstration : 100 % FICTIVES (noms générés par faker, domaine .invalid, numéros inventés).
 * Rejouable : vide d'abord toutes les tables métier. À exécuter avec le rôle propriétaire (DATABASE_URL),
 * qui contourne la RLS : `pnpm db:seed`.
 */
import { fakerFR as faker } from '@faker-js/faker';
import { createClient } from '../src/index';
import type { Prisma } from '../src/index';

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

  await prisma.organizationModule.createMany({
    data: [
      ...(['REFERENTIEL', 'PREVISIONNEL', 'CONTRAINTES', 'EMPLOI_DU_TEMPS', 'SALLES', 'MATERIEL', 'COURS', 'SCOLARITE', 'NOTIFICATIONS'] as const).map(
        (module) => ({ organizationId: O, scopeId: orgId, module, enabled: true }),
      ),
      // Le département Informatique n'utilise pas (encore) le matériel ni la scolarité.
      { organizationId: O, scopeId: infoId, module: 'MATERIEL' as const, enabled: false },
      { organizationId: O, scopeId: infoId, module: 'SCOLARITE' as const, enabled: false },
    ],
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
  void chefMmi;
  void edtMmi;

  // 150 étudiants : 90 en MMI, 60 en Informatique.
  const students: { user: NewUser; dept: 'MMI' | 'INFO'; index: number }[] = [];
  for (let i = 0; i < 150; i++) students.push({ user: newUser('etu'), dept: i < 90 ? 'MMI' : 'INFO', index: i });

  await prisma.user.createMany({ data: users });

  const mb = (u: NewUser, scopeId: string, role: Prisma.MembershipCreateManyInput['role']): Prisma.MembershipCreateManyInput => ({
    organizationId: O,
    userId: u.id!,
    scopeId,
    role,
  });
  const memberships: Prisma.MembershipCreateManyInput[] = [
    mb(admin, orgId, 'ADMIN'),
    mb(direction, iutId, 'DIRECTION'),
    mb(chefMmi, mmiId, 'GESTIONNAIRE'),
    mb(chefUser, mmiId, 'CHEF_DEPARTEMENT'),
    mb(edtUser, mmiId, 'RESPONSABLE_EDT'),
    mb(teachers[2]!.user, mmiId, 'RESPONSABLE_FORMATION'),
    mb(edtMmi, mmiId, 'SECRETARIAT'),
    mb(secretariat, infoId, 'SECRETARIAT'),
    mb(gestionnaire, mmiId, 'GESTIONNAIRE'),
  ];
  for (const t of teachers)
    for (const dept of t.depts) memberships.push(mb(t.user, dept, t.status === 'VACATAIRE' ? 'VACATAIRE' : 'ENSEIGNANT'));
  for (const s of students) memberships.push(mb(s.user, s.dept === 'MMI' ? mmiId : infoId, 'ETUDIANT'));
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
      accommodations: rank % 23 === 0 ? ['tiers-temps'] : rank % 41 === 0 ? ['salle-isolee'] : [],
    });
    for (const gid of [g.promo.id, entry.td.id, entry.tps[tpIndex]!.id])
      enrollmentGroups.push({ organizationId: O, enrollmentId, groupId: gid });
  }
  await prisma.enrollment.createMany({ data: enrollments });
  await prisma.enrollmentGroup.createMany({ data: enrollmentGroups });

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
  ].map(([code, name, capacity, type, equipment, pmr, depts, owner]) => ({
    id: nid(), code: code as string, name: name as string, capacity: capacity as number, type: type as Prisma.RoomCreateManyInput['type'], equipment: equipment as string[], pmr: pmr as boolean, depts: depts as string[], owner: owner as string,
  }));
  await prisma.room.createMany({
    data: rooms.map((r) => ({ id: r.id, organizationId: O, code: r.code, name: r.name, building: r.code[0], capacity: r.capacity, type: r.type, equipment: r.equipment, accessiblePmr: r.pmr })),
  });
  await prisma.roomDepartment.createMany({
    data: rooms.flatMap((r) => r.depts.map((dep) => ({ organizationId: O, roomId: r.id, departmentId: dep, owner: r.owner === dep }))),
  });

  // ---------------------------------------------------------------- Prévisionnel : maquette MMI S1
  const mmiTeachers = teachers.filter((t) => t.depts.includes(mmiId));
  type CourseSeed = { code: string; title: string; cm: number; td: number; tp: number; ptut: number; status: 'BROUILLON' | 'VALIDE' | 'HORS_SERVICE'; ue: string[] };
  const maquette: CourseSeed[] = [
    { code: 'R1.01', title: 'Intégration web', cm: 4, td: 10, tp: 18, ptut: 0, status: 'VALIDE', ue: ['BC4'] },
    { code: 'R1.02', title: 'Culture numérique', cm: 8, td: 12, tp: 0, ptut: 0, status: 'VALIDE', ue: ['BC1'] },
    { code: 'R1.03', title: 'Production graphique', cm: 2, td: 8, tp: 16, ptut: 0, status: 'VALIDE', ue: ['BC3', 'BC2'] },
    { code: 'R1.04', title: 'Production audio et vidéo', cm: 2, td: 6, tp: 20, ptut: 0, status: 'VALIDE', ue: ['BC3'] },
    { code: 'R1.05', title: 'Anglais', cm: 0, td: 24, tp: 0, ptut: 0, status: 'VALIDE', ue: ['BC1', 'BC5'] },
    { code: 'R1.06', title: 'Expression, communication', cm: 4, td: 16, tp: 0, ptut: 0, status: 'VALIDE', ue: ['BC5'] },
    { code: 'R1.07', title: 'Ergonomie et accessibilité', cm: 4, td: 8, tp: 8, ptut: 0, status: 'BROUILLON', ue: ['BC2'] },
    { code: 'R1.08', title: 'Projet personnel et professionnel', cm: 0, td: 12, tp: 0, ptut: 0, status: 'VALIDE', ue: ['BC5'] },
    { code: 'R1.09', title: 'Algorithmique et programmation', cm: 4, td: 8, tp: 16, ptut: 0, status: 'VALIDE', ue: ['BC4'] },
    { code: 'R1.10', title: 'Économie et gestion', cm: 6, td: 10, tp: 0, ptut: 0, status: 'BROUILLON', ue: ['BC5'] },
    { code: 'S1.01', title: 'SAÉ 1.01 Concevoir un site vitrine', cm: 0, td: 4, tp: 0, ptut: 30, status: 'VALIDE', ue: ['BC2', 'BC4'] },
    { code: 'R1.11', title: 'Ancienne ressource (supprimée de la maquette)', cm: 0, td: 10, tp: 0, ptut: 0, status: 'HORS_SERVICE', ue: [] },
  ];
  type C = { id: string; seed: CourseSeed; leadIdx: number };
  const courses: C[] = maquette.map((seed, i) => ({ id: nid(), seed, leadIdx: i % mmiTeachers.length }));
  await prisma.course.createMany({
    data: courses.map(({ id, seed }) => ({
      id, organizationId: O, departmentId: mmiId, academicYearId: yearId, programId: progMmi1, periodId: s1,
      code: seed.code, title: seed.title, hoursCm: seed.cm, hoursTd: seed.td, hoursTp: seed.tp, hoursPtut: seed.ptut,
      sessionMinutes: 90, groupsTd: 3, groupsTp: 6, status: seed.status,
    })),
  });
  await prisma.courseCoefficient.createMany({
    data: courses.flatMap(({ id, seed }) => seed.ue.map((ue, k) => ({ organizationId: O, courseId: id, teachingUnitId: ueIds.get(ue)!, coefficient: k === 0 ? 20 : 10 }))),
  });
  const staff: Prisma.CourseStaffCreateManyInput[] = [];
  for (const c of courses) {
    const lead = mmiTeachers[c.leadIdx]!.user;
    const second = mmiTeachers[(c.leadIdx + 3) % mmiTeachers.length]!.user;
    staff.push({ organizationId: O, courseId: c.id, teacherId: lead.id!, lead: true, hoursCm: c.seed.cm, hoursTd: Math.ceil(c.seed.td / 2), hoursTp: Math.ceil(c.seed.tp / 2), hoursPtut: c.seed.ptut, groupsTd: 2, groupsTp: 3 });
    if (c.seed.td + c.seed.tp > 0)
      staff.push({ organizationId: O, courseId: c.id, teacherId: second.id!, lead: false, hoursTd: Math.floor(c.seed.td / 2), hoursTp: Math.floor(c.seed.tp / 2), groupsTd: 1, groupsTp: 3 });
  }
  await prisma.courseStaff.createMany({ data: staff });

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
  for (const c of courses.filter((x) => x.seed.status === 'VALIDE')) {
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
  await prisma.session.createMany({ data: sessions });
  await prisma.sessionGroup.createMany({ data: sessionGroups });
  await prisma.sessionTeacher.createMany({ data: sessionTeachers });
  await prisma.sessionChange.createMany({
    data: [
      { organizationId: O, sessionId: firstSessions[2]!, kind: 'CHANGEMENT_SALLE', authorId: edtUser.id!, reason: 'Projecteur en panne', before: { room: 'B101' }, after: { room: 'B104' }, notifiedAt: at('2026-09-04T08:00:00Z') },
      { organizationId: O, sessionId: firstSessions[5]!, kind: 'DEPLACEMENT', authorId: edtUser.id!, reason: 'Absence de l’enseignant', before: { startsAt: '2026-09-08T08:00:00+02:00' }, after: { startsAt: '2026-09-10T08:00:00+02:00' } },
    ],
  });
  await prisma.roomBooking.createMany({
    data: [
      { organizationId: O, roomId: rooms.find((r) => r.code === 'S1')!.id, bookedById: mmiTeachers[4]!.user.id!, startsAt: at('2026-10-01T17:30:00+02:00'), endsAt: at('2026-10-01T19:00:00+02:00'), purpose: 'Tournage libre du club vidéo', status: 'CONFIRMEE' },
      { organizationId: O, roomId: amphi.id, bookedById: mmiTeachers[5]!.user.id!, startsAt: at('2026-10-08T17:30:00+02:00'), endsAt: at('2026-10-08T19:30:00+02:00'), purpose: 'Conférence invitée', status: 'DEMANDEE' },
    ],
  });

  // ---------------------------------------------------------------- Matériel
  const categories = [
    { name: 'Caméras', prefix: 'CAM', items: ['Caméra hybride', 'Caméra de poing'], acc: ['batterie', 'carte SD', 'sacoche'], h: 72 },
    { name: 'Trépieds et stabilisateurs', prefix: 'TRP', items: ['Trépied vidéo', 'Stabilisateur'], acc: ['plateau'], h: 72 },
    { name: 'Micros et enregistreurs', prefix: 'MIC', items: ['Micro canon', 'Enregistreur audio'], acc: ['bonnette', 'câble XLR'], h: 48 },
    { name: 'Éclairage', prefix: 'ECL', items: ['Panneau LED', 'Projecteur Fresnel'], acc: ['pied', 'alimentation'], h: 48 },
    { name: 'Ordinateurs portables', prefix: 'PC', items: ['Portable de prêt'], acc: ['chargeur', 'souris'], h: 168 },
  ];
  const catIds: string[] = [];
  const itemIds: { id: string; cat: number }[] = [];
  await prisma.equipmentCategory.createMany({
    data: categories.map((c) => {
      const id = nid();
      catIds.push(id);
      return { id, organizationId: O, departmentId: mmiId, name: c.name, description: `Matériel du département MMI : ${c.name.toLowerCase()}` };
    }),
  });
  await prisma.loanRule.createMany({
    data: categories.map((c, i) => ({
      organizationId: O, categoryId: catIds[i]!, maxDurationHours: c.h, minNoticeHours: 24, maxItemsPerLoan: 4,
      allowedWindows: [{ weekdays: [1, 2, 3, 4, 5], start: 540, end: 1020 }], requiresValidation: i !== 4,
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

  const studentsMmi = students.filter((s) => s.dept === 'MMI');
  const loanDefs: { status: Prisma.LoanCreateManyInput['status']; cat: number; day: string; reason: string }[] = [
    { status: 'DEMANDE', cat: 0, day: '2026-10-05', reason: 'Tournage du court-métrage de la SAÉ 1.01' },
    { status: 'VALIDE', cat: 2, day: '2026-10-06', reason: 'Enregistrement d’un podcast' },
    { status: 'SORTI', cat: 0, day: '2026-09-28', reason: 'Reportage sur le festival du quartier' },
    { status: 'RENDU', cat: 1, day: '2026-09-14', reason: 'Prises de vue pour le portfolio' },
    { status: 'RENDU', cat: 3, day: '2026-09-16', reason: 'Portrait en studio' },
    { status: 'EN_RETARD', cat: 0, day: '2026-09-21', reason: 'Interview pour la ressource Culture numérique' },
    { status: 'REFUSE', cat: 4, day: '2026-09-24', reason: 'Demande de portable pour un usage personnel' },
    { status: 'RENDU', cat: 2, day: '2026-09-10', reason: 'Prise de son pour un montage' },
  ];
  const loans: Prisma.LoanCreateManyInput[] = [];
  const loanItems: Prisma.LoanItemCreateManyInput[] = [];
  loanDefs.forEach((l, i) => {
    const id = nid();
    const start = at(`${l.day}T10:00:00+02:00`);
    const end = new Date(start.getTime() + 48 * 3600000);
    const out = ['SORTI', 'RENDU', 'EN_RETARD'].includes(l.status!);
    loans.push({
      id, organizationId: O, borrowerId: studentsMmi[i * 7]!.user.id!, validatedById: l.status === 'DEMANDE' ? null : gestionnaire.id!,
      status: l.status, plannedStart: start, plannedEnd: end, pickedUpAt: out ? start : null,
      returnedAt: l.status === 'RENDU' ? end : null, projectReason: l.reason,
      sessionId: i === 0 ? firstSessions[3]! : null, decisionNote: l.status === 'REFUSE' ? 'Le prêt est réservé aux projets pédagogiques.' : null,
    });
    const owned = itemIds.filter((it) => it.cat === l.cat);
    for (let k = 0; k < 2; k++)
      loanItems.push({ organizationId: O, loanId: id, itemId: owned[(i + k) % owned.length]!.id, returnCondition: l.status === 'RENDU' ? 'BON' : null });
  });
  await prisma.loan.createMany({ data: loans });
  await prisma.loanItem.createMany({ data: loanItems });
  await prisma.equipmentIncident.createMany({
    data: [
      { organizationId: O, itemId: itemIds[5]!.id, kind: 'PANNE', description: 'La batterie ne tient plus la charge.', status: 'EN_REPARATION', reportedById: gestionnaire.id! },
      { organizationId: O, itemId: itemIds[12]!.id, loanId: loans[3]!.id, kind: 'DEGRADATION', description: 'Rayure sur la plaque de fixation.', status: 'RESOLU', reportedById: gestionnaire.id!, resolvedAt: at('2026-09-20T12:00:00Z') },
    ],
  });

  // ---------------------------------------------------------------- Cours en ligne
  const spaces = [courses[0]!, courses[8]!, courses[1]!].map((c) => ({ id: nid(), course: c }));
  await prisma.courseSpace.createMany({ data: spaces.map((s) => ({ id: s.id, organizationId: O, courseId: s.course.id, title: s.course.seed.title })) });
  const pages: Prisma.CoursePageCreateManyInput[] = [];
  const versions: Prisma.CoursePageVersionCreateManyInput[] = [];
  const attachments: Prisma.AttachmentCreateManyInput[] = [];
  for (const sp of spaces) {
    const author = mmiTeachers[sp.course.leadIdx]!.user.id!;
    const racine = nid();
    const mk = (id: string, parentId: string | null, slug: string, title: string, position: number, md: string, published: boolean, visibility: 'ENSEIGNANTS' | 'INSCRITS' | 'ORGANISATION', version = 1) => {
      pages.push({ id, organizationId: O, spaceId: sp.id, parentId, slug, title, position, contentMd: md, version, published, visibility, authorId: author });
      for (let v = 1; v <= version; v++)
        versions.push({ organizationId: O, pageId: id, version: v, title, contentMd: v === version ? md : md.replace(/\n.*$/, '\n(première rédaction)'), authorId: author });
    };
    mk(racine, null, 'presentation', 'Présentation', 0, `# ${sp.course.seed.title}\n\nObjectifs, modalités d’évaluation et planning de la ressource.\n\n- Volume : ${sp.course.seed.cm + sp.course.seed.td + sp.course.seed.tp} h\n- Évaluation : contrôle continu\n`, true, 'ORGANISATION', 2);
    const chap1 = nid();
    mk(chap1, null, 'chapitre-1', 'Chapitre 1', 1, '# Chapitre 1\n\nNotions de base et premiers exercices.\n', true, 'INSCRITS');
    mk(nid(), chap1, 'exercices', 'Exercices', 0, '## Exercices\n\n1. Premier exercice\n2. Second exercice\n', true, 'INSCRITS');
    mk(nid(), null, 'corriges', 'Corrigés (enseignants)', 2, '# Corrigés\n\nRéservé à l’équipe pédagogique.\n', false, 'ENSEIGNANTS');
    attachments.push({ organizationId: O, spaceId: sp.id, pageId: chap1, fileName: 'support-chapitre-1.pdf', mimeType: 'application/pdf', sizeBytes: 248_000, storageKey: `demo/cours/${sp.id}/support-chapitre-1.pdf`, uploadedById: author });
  }
  await prisma.coursePage.createMany({ data: pages });
  await prisma.coursePageVersion.createMany({ data: versions });
  await prisma.attachment.createMany({ data: attachments });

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

  const absences: (Prisma.AbsenceCreateManyInput & { id: string })[] = [];
  const justifs: Prisma.JustificationCreateManyInput[] = [];
  for (let i = 0; i < 16; i++) {
    const s = studentsMmi[faker.number.int({ min: 0, max: studentsMmi.length - 1 })]!;
    const sid = firstSessions[i]!;
    const sess = sessions.find((x) => x.id === sid)!;
    const justif = i % 3 !== 2;
    const status = !justif ? 'NON_JUSTIFIEE' : i % 3 === 0 ? 'JUSTIFIEE' : 'EN_ATTENTE';
    const a = { id: nid(), organizationId: O, studentId: s.user.id!, sessionId: sid, startsAt: sess.startsAt as Date, endsAt: sess.endsAt as Date, status } as const;
    absences.push(a);
    if (justif)
      justifs.push({
        organizationId: O, absenceId: a.id, studentId: s.user.id!, status: status === 'JUSTIFIEE' ? 'ACCEPTEE' : 'EN_ATTENTE',
        documentReceived: true, decidedById: status === 'JUSTIFIEE' ? chefUser.id! : null, decidedAt: status === 'JUSTIFIEE' ? at('2026-09-30T09:00:00Z') : null,
        decisionNote: status === 'JUSTIFIEE' ? 'Absence justifiée' : null,
      });
  }
  await prisma.absence.createMany({ data: absences });
  await prisma.justification.createMany({ data: justifs });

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
      organizationId: O, semesterResultId: r.id, juryDate: d('2027-02-04'),
      outcome: Number(r.average) >= 10 ? 'VALIDE' : i % 2 === 0 ? 'VALIDE_PAR_COMPENSATION' : 'AJOURNE',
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
  await prisma.auditLog.createMany({
    data: [
      { organizationId: O, actorId: edtUser.id!, action: 'constraint.decide', entityType: 'TeacherConstraint', entityId: constraints[2]!.id, details: { outcome: 'ACCEPTEE_DURE' } },
      { organizationId: O, actorId: edtUser.id!, action: 'timetable.publish', entityType: 'TimetableDraft', entityId: draft1, details: { version: 1 } },
      { organizationId: O, actorId: gestionnaire.id!, action: 'loan.validate', entityType: 'Loan', entityId: loans[1]!.id },
      { organizationId: O, actorId: admin.id!, action: 'module.enable', entityType: 'OrganizationModule', details: { module: 'MATERIEL', scope: 'MMI' } },
    ],
  });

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
