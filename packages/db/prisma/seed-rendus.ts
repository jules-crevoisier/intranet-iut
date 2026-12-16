/**
 * Rendus et évaluations à venir (données FICTIVES) pour l'agenda des rendus : SAÉ, projets, oraux, DS.
 * Rejouable : supprime d'abord les évaluations portant ces mêmes titres.
 */
import type { PrismaClient } from '../src/index';

export async function semerRendus(prisma: PrismaClient, organizationId: string): Promise<number> {
  const O = organizationId;
  const mmi = await prisma.organization.findFirst({ where: { organizationId: O, kind: 'DEPARTEMENT', code: 'MMI' }, select: { id: true } });
  if (!mmi) return 0;
  const courses = await prisma.course.findMany({ where: { organizationId: O, departmentId: mmi.id }, orderBy: { code: 'asc' }, select: { id: true, code: true, title: true, periodId: true } });
  if (courses.length === 0) return 0;
  const pick = (i: number) => courses[i % courses.length]!;
  const items: { title: string; kind: 'SAE' | 'PROJET' | 'ORAL' | 'DS' | 'TP_NOTE'; date: string; c: number }[] = [
    { title: 'Rendu de la maquette du site vitrine', kind: 'SAE', date: '2026-12-18', c: 0 },
    { title: 'Dossier de veille technologique', kind: 'PROJET', date: '2026-12-21', c: 2 },
    { title: 'Soutenance orale de projet', kind: 'ORAL', date: '2027-01-07', c: 4 },
    { title: 'Devoir surveillé', kind: 'DS', date: '2027-01-11', c: 1 },
    { title: 'Rendu du montage vidéo', kind: 'PROJET', date: '2027-01-14', c: 6 },
    { title: 'Portfolio de compétences', kind: 'SAE', date: '2027-01-22', c: 3 },
  ];
  await prisma.evaluation.deleteMany({ where: { organizationId: O, title: { in: items.map((i) => i.title) } } });
  await prisma.evaluation.createMany({
    data: items.map((it) => {
      const c = pick(it.c);
      return { organizationId: O, courseId: c.id, periodId: c.periodId, title: it.title, kind: it.kind, date: new Date(`${it.date}T00:00:00Z`), maxScore: 20, published: false };
    }),
  });
  return items.length;
}
