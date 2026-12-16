"use server";

import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import type { ResultatAction } from "./actions";
import { auditer, etudiantsEvaluation, nomComplet } from "./data";
import { estTypeIncident, placesUtiles, repartirSurSalles, seChevauchent, surveillantsRequis, dureePourEtudiant } from "./examen-salle";
import { dateParis } from "./examens";
import { formaterDate, formaterHeure } from "./libelles";
import * as droits from "./permissions";

const ko = (message: string, erreurs?: Record<string, string>): ResultatAction => ({ ok: false, message, erreurs });
const ok = (message: string): ResultatAction => ({ ok: true, message });
const texte = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const refus = () => ko("Action refusée : votre rôle ne permet pas cette opération.");
const maj = (id: string) => {
  revalidatePath(`/scolarite/examens/${id}`);
  revalidatePath("/scolarite/examens");
};

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Évaluation de l'établissement dont on organise la salle d'examen. */
async function evaluation(tx: TenantTx, ctx: ServerContext, id: string) {
  return tx.evaluation.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { course: { select: { code: true, title: true } } } });
}

/** Ajoute une salle à l'épreuve : refuse un chevauchement avec une autre épreuve ou un cours dans la même salle. */
export async function ajouterSalleExamen(_p: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estGestion(ctx.dbRole)) return refus();
  const evaluationId = texte(fd, "evaluationId");
  const roomId = texte(fd, "roomId");
  const heure = texte(fd, "heure");
  const duree = Number(texte(fd, "duree"));
  const alterne = fd.get("alterne") === "on";
  const erreurs: Record<string, string> = {};
  if (!roomId) erreurs.roomId = "Choisissez une salle.";
  if (!/^\d{2}:\d{2}$/.test(heure)) erreurs.heure = "Indiquez l’heure de début (HH:MM).";
  if (!Number.isInteger(duree) || duree < 15 || duree > 480) erreurs.duree = "Durée entre 15 minutes et 8 heures.";
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);
  return inTenant(ctx, async (tx) => {
    const ev = await evaluation(tx, ctx, evaluationId);
    if (!ev) return ko("Épreuve introuvable.");
    if (!ev.date) return ko("Datez d’abord l’évaluation : la salle se réserve pour un jour précis.");
    const debut = dateParis(`${ymd(ev.date)}T${heure}`);
    if (!debut) return ko("Heure invalide.", { heure: "Heure invalide." });
    const salle = await tx.room.findFirst({ where: { id: roomId, organizationId: ctx.organizationId, active: true } });
    if (!salle) return ko("Salle introuvable ou inactive.", { roomId: "Salle introuvable." });
    if (await tx.examRoomPlan.findFirst({ where: { evaluationId, roomId, organizationId: ctx.organizationId } })) return ko("Cette salle est déjà prévue pour cette épreuve.", { roomId: "Déjà prévue." });
    // Majoration maximale possible (tiers-temps) pour le contrôle de disponibilité.
    const finMax = new Date(debut.getTime() + Math.ceil(duree * (1 + 1 / 3)) * 60_000);
    const autres = await tx.examRoomPlan.findMany({ where: { roomId, organizationId: ctx.organizationId }, include: { evaluation: { select: { title: true } } } });
    const conflitExamen = autres.find((p) => seChevauchent({ debut, fin: finMax }, { debut: p.startsAt, fin: new Date(p.startsAt.getTime() + Math.ceil(p.durationMinutes * (4 / 3)) * 60_000) }));
    if (conflitExamen) return ko(`La salle est déjà prise par « ${conflitExamen.evaluation.title} » à ce moment.`, { roomId: "Salle occupée." });
    const cours = await tx.session.findFirst({ where: { organizationId: ctx.organizationId, roomId, status: { not: "ANNULEE" }, startsAt: { lt: finMax }, endsAt: { gt: debut } }, select: { startsAt: true } });
    if (cours) return ko(`La salle est occupée par une séance de cours à ${formaterHeure(cours.startsAt)}.`, { roomId: "Salle occupée." });
    const bloc = await tx.roomBlock.findFirst({ where: { organizationId: ctx.organizationId, roomId, startsAt: { lt: finMax }, endsAt: { gt: debut } }, select: { id: true } });
    if (bloc) return ko("La salle est indisponible à ce moment (blocage).", { roomId: "Salle bloquée." });
    const plan = await tx.examRoomPlan.create({ data: { organizationId: ctx.organizationId, evaluationId, roomId, startsAt: debut, durationMinutes: duree, alternate: alterne } });
    await auditer(tx, ctx, "examen.salle.ajout", "ExamRoomPlan", plan.id, { salle: salle.code });
    maj(evaluationId);
    return ok(`Salle ${salle.name} ajoutée (${salle.capacity} places).`);
  });
}

async function planGere(tx: TenantTx, ctx: ServerContext, planId: string) {
  return tx.examRoomPlan.findFirst({ where: { id: planId, organizationId: ctx.organizationId }, include: { evaluation: { select: { id: true, title: true, published: true } }, room: { select: { name: true } } } });
}

export async function retirerSalleExamen(planId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estGestion(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const plan = await planGere(tx, ctx, planId);
    if (!plan) return ko("Salle introuvable.");
    if (await tx.examSeat.findFirst({ where: { planId, signedAt: { not: null } }, select: { id: true } })) return ko("Des étudiants ont déjà émargé dans cette salle : elle ne peut plus être retirée.");
    await tx.examRoomPlan.delete({ where: { id: planId } });
    await auditer(tx, ctx, "examen.salle.retrait", "ExamRoomPlan", planId, {});
    maj(plan.evaluation.id);
    return ok(`Salle ${plan.room.name} retirée de l’épreuve.`);
  });
}

/** (Re)génère les tables de toutes les salles de l'épreuve. Refuse si quelqu'un a déjà émargé. */
export async function genererTables(evaluationId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estGestion(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const ev = await evaluation(tx, ctx, evaluationId);
    if (!ev?.date) return ko("Épreuve introuvable ou sans date.");
    const plans = await tx.examRoomPlan.findMany({ where: { evaluationId, organizationId: ctx.organizationId }, include: { room: true } });
    if (!plans.length) return ko("Ajoutez d’abord au moins une salle.");
    if (await tx.examSeat.findFirst({ where: { organizationId: ctx.organizationId, plan: { evaluationId }, signedAt: { not: null } }, select: { id: true } })) return ko("Des étudiants ont déjà émargé : le plan de salle ne peut plus être refait.");
    const concernes = (await etudiantsEvaluation(tx, ctx.organizationId, ev)).filter((c) => !c.demissionnaire);
    if (!concernes.length) return ko("Aucun étudiant n’est concerné par cette épreuve.");
    const r = repartirSurSalles(
      concernes.map((c) => ({ id: c.id, nom: c.nom, amenagements: c.amenagements })),
      plans.map((p) => ({ planId: p.id, capacite: p.room.capacity, alterne: p.alternate, accessible: p.room.accessiblePmr })),
      ev.date,
    );
    if (r.sansPlace.length) return ko(`Les salles ne suffisent pas : il manque ${r.sansPlace.length} place${r.sansPlace.length > 1 ? "s" : ""} (${concernes.length} étudiants pour ${plans.reduce((s, p) => s + placesUtiles({ capacite: p.room.capacity, alterne: p.alternate }), 0)} places). Ajoutez une salle ou désactivez le placement alterné.`);
    await tx.examSeat.deleteMany({ where: { organizationId: ctx.organizationId, plan: { evaluationId } } });
    await tx.examSeat.createMany({ data: r.tables.map((t) => ({ organizationId: ctx.organizationId, planId: t.planId, studentId: t.etudiantId, seatNumber: t.numero, adapted: t.adapte })) });
    await auditer(tx, ctx, "examen.tables", "Evaluation", evaluationId, { etudiants: concernes.length });
    maj(evaluationId);
    return ok(`${concernes.length} étudiants placés, dont ${r.tables.filter((t) => t.adapte).length} en place adaptée.`);
  });
}

/** Affecte un surveillant : refuse s'il est déjà surveillant ou en cours au même moment. */
export async function affecterSurveillant(_p: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estGestion(ctx.dbRole)) return refus();
  const planId = texte(fd, "planId");
  const userId = texte(fd, "userId");
  if (!userId) return ko("Choisissez un surveillant.", { userId: "Choisissez un surveillant." });
  return inTenant(ctx, async (tx) => {
    const plan = await planGere(tx, ctx, planId);
    if (!plan) return ko("Salle introuvable.");
    const u = await tx.user.findFirst({ where: { id: userId, organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null } }, select: { firstName: true, lastName: true } });
    if (!u) return ko("Cet enseignant est introuvable.", { userId: "Introuvable." });
    if (await tx.examSupervisor.findFirst({ where: { planId, userId } })) return ko(`${nomComplet(u)} surveille déjà cette salle.`, { userId: "Déjà affecté." });
    const debut = plan.startsAt;
    const fin = new Date(debut.getTime() + Math.ceil(plan.durationMinutes * (4 / 3)) * 60_000);
    const autres = await tx.examSupervisor.findMany({ where: { userId, organizationId: ctx.organizationId, planId: { not: planId } }, include: { plan: { include: { evaluation: { select: { title: true } } } } } });
    const pris = autres.find((a) => seChevauchent({ debut, fin }, { debut: a.plan.startsAt, fin: new Date(a.plan.startsAt.getTime() + Math.ceil(a.plan.durationMinutes * (4 / 3)) * 60_000) }));
    if (pris) return ko(`${nomComplet(u)} surveille déjà « ${pris.plan.evaluation.title} » à ce moment.`, { userId: "Indisponible." });
    const cours = await tx.session.findFirst({ where: { organizationId: ctx.organizationId, status: { not: "ANNULEE" }, startsAt: { lt: fin }, endsAt: { gt: debut }, teachers: { some: { teacherId: userId } } }, include: { course: { select: { code: true } } } });
    if (cours) return ko(`${nomComplet(u)} a cours à ce moment (${cours.course.code}, ${formaterHeure(cours.startsAt)}).`, { userId: "A cours." });
    const premier = !(await tx.examSupervisor.findFirst({ where: { planId } }));
    await tx.examSupervisor.create({ data: { organizationId: ctx.organizationId, planId, userId, isHead: premier || fd.get("responsable") === "on" } });
    await auditer(tx, ctx, "examen.surveillant.ajout", "ExamRoomPlan", planId, { userId });
    maj(plan.evaluation.id);
    return ok(`${nomComplet(u)} surveille la salle ${plan.room.name}.`);
  });
}

export async function retirerSurveillant(planId: string, userId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estGestion(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const plan = await planGere(tx, ctx, planId);
    if (!plan) return ko("Salle introuvable.");
    await tx.examSupervisor.deleteMany({ where: { planId, userId, organizationId: ctx.organizationId } });
    const reste = await tx.examSupervisor.findMany({ where: { planId }, orderBy: { id: "asc" } });
    if (reste.length && !reste.some((s) => s.isHead)) await tx.examSupervisor.update({ where: { id: reste[0]!.id }, data: { isHead: true } });
    await auditer(tx, ctx, "examen.surveillant.retrait", "ExamRoomPlan", planId, { userId });
    maj(plan.evaluation.id);
    return ok("Surveillant retiré.");
  });
}

/** Envoie les convocations aux étudiants placés et aux surveillants, une fois les tables et les surveillants prêts. */
export async function convoquer(evaluationId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estGestion(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const ev = await evaluation(tx, ctx, evaluationId);
    if (!ev?.date) return ko("Épreuve introuvable ou sans date.");
    const plans = await tx.examRoomPlan.findMany({
      where: { evaluationId, organizationId: ctx.organizationId },
      include: { room: { select: { name: true } }, seats: { include: { student: { select: { id: true } } } }, supervisors: true },
    });
    if (!plans.length) return ko("Aucune salle n’est prévue.");
    const sansTables = plans.filter((p) => p.seats.length === 0);
    if (sansTables.length === plans.length) return ko("Générez d’abord le plan de salle.");
    const concernes = (await etudiantsEvaluation(tx, ctx.organizationId, ev)).filter((c) => !c.demissionnaire);
    const places = new Set(plans.flatMap((p) => p.seats.map((s) => s.studentId)));
    const manquants = concernes.filter((c) => !places.has(c.id));
    if (manquants.length) return ko(`${manquants.length} étudiant${manquants.length > 1 ? "s" : ""} sans table (${manquants.slice(0, 3).map((m) => m.nom).join(", ")}…) : régénérez le plan avant de convoquer.`);
    const insuffisant = plans.find((p) => p.supervisors.length < surveillantsRequis(p.seats.length));
    if (insuffisant) return ko(`La salle ${insuffisant.room.name} n’a pas assez de surveillants (${surveillantsRequis(insuffisant.seats.length)} requis).`);
    const parId = new Map(concernes.map((c) => [c.id, c]));
    const notifs: { organizationId: string; userId: string; kind: "EMPLOI_DU_TEMPS"; title: string; body: string; link: string }[] = [];
    for (const p of plans) {
      for (const s of p.seats) {
        const c = parId.get(s.studentId);
        const minutes = dureePourEtudiant(p.durationMinutes, c?.amenagements ?? [], ev.date);
        notifs.push({
          organizationId: ctx.organizationId,
          userId: s.studentId,
          kind: "EMPLOI_DU_TEMPS",
          title: `Convocation : ${ev.title}`,
          body: `Le ${formaterDate(p.startsAt)} à ${formaterHeure(p.startsAt)}, salle ${p.room.name}, table ${s.seatNumber}. Durée : ${minutes} minutes${minutes > p.durationMinutes ? " (temps majoré)" : ""}.`,
          link: "/scolarite/examens",
        });
      }
      for (const sv of p.supervisors)
        notifs.push({ organizationId: ctx.organizationId, userId: sv.userId, kind: "EMPLOI_DU_TEMPS", title: `Surveillance : ${ev.title}`, body: `Le ${formaterDate(p.startsAt)} à ${formaterHeure(p.startsAt)}, salle ${p.room.name}${sv.isHead ? " (responsable de salle)" : ""}.`, link: `/scolarite/examens/${evaluationId}` });
    }
    await tx.notification.createMany({ data: notifs });
    await tx.examRoomPlan.updateMany({ where: { evaluationId, organizationId: ctx.organizationId }, data: { convokedAt: new Date() } });
    await auditer(tx, ctx, "examen.convocation", "Evaluation", evaluationId, { destinataires: notifs.length });
    maj(evaluationId);
    return ok(`${notifs.length} convocations envoyées.`);
  });
}

/** Droit de tenir la salle : surveillant affecté à cette salle, ou gestion. */
async function peutTenirSalle(tx: TenantTx, ctx: ServerContext, planId: string) {
  if (droits.estGestion(ctx.dbRole)) return true;
  return !!(await tx.examSupervisor.findFirst({ where: { planId, userId: ctx.userId, organizationId: ctx.organizationId }, select: { id: true } }));
}

/** Émarge (ou annule l'émargement de) l'étudiant installé à une table. */
export async function emarger(seatId: string, signe: boolean): Promise<ResultatAction> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const seat = await tx.examSeat.findFirst({ where: { id: seatId, organizationId: ctx.organizationId }, include: { plan: { include: { evaluation: { select: { id: true } } } } } });
    if (!seat) return ko("Table introuvable.");
    if (!(await peutTenirSalle(tx, ctx, seat.planId))) return refus();
    await tx.examSeat.update({ where: { id: seatId }, data: { signedAt: signe ? new Date() : null } });
    await auditer(tx, ctx, signe ? "examen.emargement" : "examen.emargement.annule", "ExamSeat", seatId, {});
    maj(seat.plan.evaluation.id);
    return ok(signe ? "Présence enregistrée." : "Émargement annulé.");
  });
}

/** Saisit un incident au procès-verbal de la salle. */
export async function saisirIncident(_p: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  const planId = texte(fd, "planId");
  const kind = texte(fd, "kind");
  const description = texte(fd, "description");
  const studentId = texte(fd, "studentId") === "aucun" ? "" : texte(fd, "studentId");
  const erreurs: Record<string, string> = {};
  if (!estTypeIncident(kind)) erreurs.kind = "Choisissez le type d’incident.";
  if (description.length < 5) erreurs.description = "Décrivez l’incident (5 caractères au moins).";
  if (description.length > 1000) erreurs.description = "1000 caractères au plus.";
  if (Object.keys(erreurs).length) return ko("Le formulaire contient des erreurs.", erreurs);
  return inTenant(ctx, async (tx) => {
    const plan = await planGere(tx, ctx, planId);
    if (!plan) return ko("Salle introuvable.");
    if (!(await peutTenirSalle(tx, ctx, planId))) return refus();
    if (studentId && !(await tx.examSeat.findFirst({ where: { planId, studentId } }))) return ko("Cet étudiant n’est pas placé dans cette salle.", { studentId: "Étudiant inconnu." });
    const inc = await tx.examIncident.create({ data: { organizationId: ctx.organizationId, planId, studentId: studentId || null, authorId: ctx.userId, kind, description, occurredAt: new Date() } });
    await auditer(tx, ctx, "examen.incident", "ExamIncident", inc.id, { kind });
    maj(plan.evaluation.id);
    return ok("Incident inscrit au procès-verbal.");
  });
}

