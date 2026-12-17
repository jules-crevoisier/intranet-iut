"use server";

import { revalidatePath } from "next/cache";
import type { Prisma, TenantTx } from "@nexus/db";
import { refus, succes, type EtatAction } from "@/features/administration/commun/etat";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { detectConflicts, type Slot } from "./conflicts";
import { formatInstant, formatRange, isValidYmd, parisParts, parisToInstant, parseTime, weekStart } from "./dates";
import { loadSlots } from "./instance-builder";
import { isManager, loadConflictInputs } from "./queries";

/** Séances saisies à la main (hors génération) : ajout et annulation, réservés au responsable de l'emploi du temps. */

const RESERVE = "Cette action est réservée au responsable de l’emploi du temps.";
const types = ["CM", "TD", "TP", "PTUT", "EVALUATION", "SAE", "AUTRE"] as const;
type Type = (typeof types)[number];

const texte = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string).trim() : "");
const liste = (f: FormData, k: string) => f.getAll(k).filter((v): v is string => typeof v === "string" && v !== "");

async function notifier(tx: TenantTx, org: string, ids: string[], n: { title: string; body: string; link: string }) {
  const uniques = [...new Set(ids)];
  if (!uniques.length) return 0;
  await tx.notification.createMany({ data: uniques.map((userId) => ({ organizationId: org, userId, kind: "EMPLOI_DU_TEMPS" as const, title: n.title, body: n.body, link: n.link })) });
  return uniques.length;
}

async function concernes(tx: TenantTx, org: string, sessionId: string): Promise<string[]> {
  const [profs, groupes] = await Promise.all([
    tx.sessionTeacher.findMany({ where: { organizationId: org, sessionId }, select: { teacherId: true } }),
    tx.sessionGroup.findMany({ where: { organizationId: org, sessionId }, select: { groupId: true } }),
  ]);
  const etudiants = await tx.enrollment.findMany({
    where: { organizationId: org, academicYear: { current: true }, groups: { some: { groupId: { in: groupes.map((g) => g.groupId) } } } },
    select: { studentId: true },
  });
  return [...profs.map((p) => p.teacherId), ...etudiants.map((e) => e.studentId)];
}

async function auditer(tx: TenantTx, ctx: ServerContext, action: string, id: string | null, details: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType: "Session", entityId: id, details } });
}

/** Ajoute une séance publiée. Les règles de conflit sont contrôlées ; seule la capacité peut être dérogée, avec un motif. */
export async function creerSeance(_prev: EtatAction, fd: FormData): Promise<EtatAction> {
  const ctx = await getContext();
  if (!isManager(ctx)) return refus(RESERVE);

  const courseId = texte(fd, "coursId");
  const kind = texte(fd, "type") as Type;
  const date = texte(fd, "date");
  const debut = parseTime(texte(fd, "debut"));
  const fin = parseTime(texte(fd, "fin"));
  const roomId = texte(fd, "salleId");
  const groupIds = liste(fd, "groupeIds");
  const teacherIds = liste(fd, "enseignantIds");
  const motif = texte(fd, "motif");
  const derogation = texte(fd, "derogation");

  const erreurs: string[] = [];
  if (!courseId) erreurs.push("Choisissez la matière.");
  if (!types.includes(kind)) erreurs.push("Choisissez le type de séance.");
  if (!isValidYmd(date)) erreurs.push("La date n’est pas valide.");
  if (debut == null) erreurs.push("L’heure de début n’est pas valide.");
  if (fin == null) erreurs.push("L’heure de fin n’est pas valide.");
  if (debut != null && fin != null && fin <= debut) erreurs.push("L’heure de fin doit suivre l’heure de début.");
  if (groupIds.length === 0) erreurs.push("Choisissez au moins un groupe.");
  if (motif.length < 3) erreurs.push("Indiquez le motif de l’ajout : il est communiqué aux personnes concernées.");
  if (erreurs.length || debut == null || fin == null) return refus("La séance n’est pas valide.", erreurs);

  const resultat = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const course = await tx.course.findFirst({ where: { id: courseId, organizationId: ctx.organizationId }, select: { id: true, title: true, code: true, departmentId: true } });
    if (!course) return refus("Matière introuvable.");
    const [groupes, profs] = await Promise.all([
      tx.group.count({ where: { organizationId: ctx.organizationId, id: { in: groupIds } } }),
      tx.user.count({ where: { organizationId: ctx.organizationId, id: { in: teacherIds } } }),
    ]);
    if (groupes !== groupIds.length) return refus("Un des groupes choisis n’existe pas.");
    if (profs !== teacherIds.length) return refus("Un des enseignants choisis n’existe pas.");
    if (roomId && !(await tx.room.findFirst({ where: { id: roomId, organizationId: ctx.organizationId, active: true }, select: { id: true } }))) return refus("Salle introuvable ou désactivée.");

    const grille = await loadSlots(tx, ctx.organizationId, course.departmentId);
    const problemes: { message: string; derogable: boolean }[] = [];
    if (!grille.some((s) => s.start === debut)) problemes.push({ message: `Horaire de début hors grille. Créneaux : ${grille.map((s) => formatRange(s.start, s.end)).join(", ")}.`, derogable: false });
    else if (!grille.some((s) => s.end === fin)) problemes.push({ message: "L’heure de fin doit tomber sur la fin d’un créneau de la grille.", derogable: false });

    const start = parisToInstant(date, debut);
    const end = parisToInstant(date, fin);
    if (end.getTime() <= Date.now()) problemes.push({ message: "Cette séance est déjà passée.", derogable: false });
    const { context, others } = await loadConflictInputs(tx, { organizationId: ctx.organizationId, draftId: null, departmentId: course.departmentId, start, end });
    const candidat: Slot = { id: "nouvelle", label: course.title, start: start.getTime(), end: end.getTime(), roomId: roomId || null, teacherIds, groupIds };
    for (const c of detectConflicts(candidat, others, context)) problemes.push({ message: c.message, derogable: c.derogable });

    const bloquants = problemes.filter((p) => !p.derogable);
    if (bloquants.length) return refus("Séance refusée : une règle essentielle est violée.", problemes.map((p) => p.message));
    const derogables = problemes.filter((p) => p.derogable);
    if (derogables.length && derogation.length < 5) {
      return refus("Une dérogation motivée est nécessaire (au moins 5 caractères dans le champ « Motif de la dérogation »).", derogables.map((p) => p.message));
    }

    const session = await tx.session.create({
      data: {
        organizationId: ctx.organizationId,
        departmentId: course.departmentId,
        courseId: course.id,
        kind,
        status: "PUBLIEE",
        startsAt: start,
        endsAt: end,
        roomId: roomId || null,
        note: derogables.length ? `Dérogation : ${derogation}` : null,
        groups: { create: groupIds.map((groupId) => ({ organizationId: ctx.organizationId, groupId })) },
        teachers: { create: teacherIds.map((teacherId) => ({ organizationId: ctx.organizationId, teacherId })) },
      },
    });
    const change = await tx.sessionChange.create({
      data: { organizationId: ctx.organizationId, sessionId: session.id, kind: "CREATION", authorId: ctx.userId, reason: motif, before: {}, after: { startsAt: start.toISOString(), endsAt: end.toISOString(), roomId: roomId || null } },
    });
    const notifies = await notifier(tx, ctx.organizationId, await concernes(tx, ctx.organizationId, session.id), {
      title: `Séance ajoutée : ${course.title}`,
      body: `Le ${formatInstant(start)}, de ${formatRange(debut, fin)}. Motif : ${motif}.`,
      link: `/emploi-du-temps?semaine=${weekStart(parisParts(start).ymd)}&seance=${session.id}`,
    });
    await tx.sessionChange.update({ where: { id: change.id }, data: { notifiedAt: new Date() } });
    await auditer(tx, ctx, "session.create", session.id, { cours: course.code, debut: start.toISOString(), motif, derogation: derogables.length ? derogation : null, notifies });
    return succes(`Séance ajoutée au ${formatInstant(start)}. ${notifies} personne${notifies > 1 ? "s ont" : " a"} été notifiée${notifies > 1 ? "s" : ""}.`);
  });
  if (resultat.ok) revalidatePath("/emploi-du-temps", "layout");
  return resultat;
}

/** Annule une séance publiée : elle reste visible comme annulée, les personnes concernées sont prévenues. */
export async function annulerSeance(sessionId: string, _prev: EtatAction, fd: FormData): Promise<EtatAction> {
  const ctx = await getContext();
  if (!isManager(ctx)) return refus(RESERVE);
  const motif = texte(fd, "motif");
  if (motif.length < 3) return refus("Indiquez le motif de l’annulation : il est communiqué aux personnes concernées.");

  const resultat = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const s = await tx.session.findFirst({ where: { id: sessionId, organizationId: ctx.organizationId }, include: { course: { select: { title: true } } } });
    if (!s) return refus("Séance introuvable.");
    if (s.status === "ANNULEE") return refus("Cette séance est déjà annulée.");
    if (s.status !== "PUBLIEE") return refus("Seule une séance publiée peut être annulée ; une séance de brouillon se retire en rejetant le brouillon.");
    await tx.session.update({ where: { id: s.id }, data: { status: "ANNULEE" } });
    const change = await tx.sessionChange.create({
      data: { organizationId: ctx.organizationId, sessionId: s.id, kind: "ANNULATION", authorId: ctx.userId, reason: motif, before: { startsAt: s.startsAt.toISOString(), roomId: s.roomId }, after: { annulee: true } },
    });
    const notifies = await notifier(tx, ctx.organizationId, await concernes(tx, ctx.organizationId, s.id), {
      title: `Séance annulée : ${s.course.title}`,
      body: `La séance du ${formatInstant(s.startsAt)} est annulée. Motif : ${motif}.`,
      link: `/emploi-du-temps?semaine=${weekStart(parisParts(s.startsAt).ymd)}`,
    });
    await tx.sessionChange.update({ where: { id: change.id }, data: { notifiedAt: new Date() } });
    await auditer(tx, ctx, "session.cancel", s.id, { debut: s.startsAt.toISOString(), motif, notifies });
    return succes(`Séance annulée. ${notifies} personne${notifies > 1 ? "s ont" : " a"} été notifiée${notifies > 1 ? "s" : ""}.`);
  });
  if (resultat.ok) revalidatePath("/emploi-du-temps", "layout");
  return resultat;
}
