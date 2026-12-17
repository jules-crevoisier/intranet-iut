"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";
import { canDeclareNeed, isFormationLead, isManager, isStudent, NOT_ALLOWED, sessionScope } from "./access";
import { loadBlockedItemIds, loadBusy, loadCatalog, loadClosures, TZ } from "./data";
import { feasibility, needLink } from "./needs";
import { validateProject, type ProjectKind } from "./project";
import { companionViolations, isFree, itemType, suggestSlots, validateRequest, type CategoryRule } from "./rules";
import { isOperable, itemName } from "./states";
import { addDaysKey, dateKeyToUtc, formatDateTime, zonedParts } from "./tz";
import { asDate, asIdList, asString, audit, fail, managerIds, notifyUsers, type ActionResult } from "./write-support";
import { compter, pluriel } from "@/lib/pluriel";

const DAY = 86_400_000;
const CONDITIONS = ["NEUF", "BON", "USE", "DEGRADE", "HORS_SERVICE"] as const;
type Condition = (typeof CONDITIONS)[number];
const isCondition = (v: unknown): v is Condition => typeof v === "string" && (CONDITIONS as readonly string[]).includes(v);
const INCIDENT_KINDS = ["PANNE", "DEGRADATION", "PERTE", "VOL", "AUTRE"] as const;
type IncidentKindValue = (typeof INCIDENT_KINDS)[number];
const isIncidentKind = (v: unknown): v is IncidentKindValue => typeof v === "string" && (INCIDENT_KINDS as readonly string[]).includes(v);

function refresh() {
  revalidatePath("/materiel", "layout");
}

/* ------------------------------ Étudiant ------------------------------ */

/** Crée une demande d'emprunt (ou un emprunt validé automatiquement si la règle ne demande pas de validation). */
export async function createLoanAction(input: unknown): Promise<ActionResult<{ loanId: string; status: string }>> {
  const ctx = await getContext();
  if (!isStudent(ctx) && (canDeclareNeed(ctx) || ctx.role === "chef-departement")) {
    return fail("Les enseignants n’empruntent pas : déclarez un besoin de cours, ce sont les étudiants qui empruntent.", "forbidden");
  }
  if (!isStudent(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const itemIds = asIdList(raw.itemIds);
  const start = asDate(raw.start);
  const end = asDate(raw.end);
  const projectKind = asString(raw.projectKind, 20);
  const motif = asString(raw.motif, 600);
  const needId = asString(raw.needId, 140);
  if (!start || !end) return fail("Les dates de retrait et de retour sont obligatoires.", "invalid");
  const projectError = validateProject(projectKind, motif);
  if (projectError) return fail(projectError, "invalid");

  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ loanId: string; status: string }>> => {
    const now = new Date();

    const late = await tx.loan.findFirst({
      where: { organizationId: ctx.organizationId, borrowerId: ctx.userId, OR: [{ status: "EN_RETARD" }, { status: "SORTI", plannedEnd: { lt: now } }] },
      select: { id: true },
    });
    if (late) return fail("Vous avez un emprunt en retard : rapportez-le avant d’en demander un nouveau.", "overdue", { loanId: late.id });

    const catalog = await loadCatalog(tx, ctx);
    const items = catalog.flatMap((c) => c.items.map((i) => ({ ...i, rule: c.rule, categoryName: c.name, place: c.place })));
    const chosen = itemIds.map((id) => items.find((i) => i.id === id));
    if (chosen.some((c) => !c)) return fail("Un des éléments choisis n’existe plus ou n’est pas ouvert à votre département.", "invalid");
    const picked = chosen as NonNullable<(typeof chosen)[number]>[];
    const unloanable = picked.find((i) => !i.rule || !i.operable);
    if (unloanable) return fail(`« ${itemName(unloanable)} » n’est pas empruntable actuellement.`, "invalid");

    const rules = [...new Map(picked.map((i) => [i.rule!.categoryId, i.rule as CategoryRule])).values()];
    const counts: Record<string, number> = {};
    const typeCounts: Record<string, Record<string, number>> = {};
    for (const i of picked) {
      counts[i.categoryId] = (counts[i.categoryId] ?? 0) + 1;
      const perCat = (typeCounts[i.categoryId] ??= {});
      const t = itemType(i.label);
      perCat[t] = (perCat[t] ?? 0) + 1;
    }
    // Un emprunt a un seul lieu de retrait (copié sur le prêt).
    const places = [...new Map(picked.map((i) => [i.place.label, i.place])).values()];
    if (places.length > 1) {
      return fail(`Ces familles se retirent à des endroits différents (${places.map((p) => p.label).join(" ; ")}) : faites un emprunt par lieu.`, "rules");
    }
    const place = places[0]!;

    const closures = await loadClosures(tx, ctx, addDaysKey(zonedParts(now, TZ).dateKey, -1), addDaysKey(zonedParts(end, TZ).dateKey, 1));
    const violations = [
      ...companionViolations([...new Set(picked.map((i) => i.categoryId))], catalog),
      ...validateRequest({ start, end, now, rules, counts, typeCounts, closures, tz: TZ }),
    ];
    if (violations.length > 0) return fail(violations[0]!.message, "rules", { messages: violations.map((v) => v.message) });

    // Verrou sur les exemplaires : le premier enregistré l'emporte.
    await tx.$queryRaw`SELECT id FROM "EquipmentItem" WHERE id = ANY(${itemIds}::text[]) ORDER BY id FOR UPDATE`;
    const busy = await loadBusy(tx, ctx.organizationId, now, start, end, itemIds);
    const taken = picked.filter((i) => !isFree(busy.get(i.id) ?? [], { start, end }));
    if (taken.length > 0) {
      const wide = await loadBusy(tx, ctx.organizationId, now, now, new Date(now.getTime() + 75 * DAY), itemIds);
      const slots = suggestSlots({ start, end, now, rules, closures, busyByItem: itemIds.map((id) => wide.get(id) ?? []), tz: TZ });
      return fail(
        `Le matériel vient d’être pris sur ce créneau : ${taken.map((i) => `« ${itemName(i)} »`).join(", ")}.`,
        "conflict",
        { suggestions: slots.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString() })) },
      );
    }

    let sessionId: string | null = null;
    let linkedNeedId: string | null = null;
    if (needId) {
      const myGroups = await tx.enrollmentGroup.findMany({
        where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId, status: "INSCRIT" } },
        select: { groupId: true },
      });
      const need = await tx.courseEquipmentNeed.findFirst({
        where: {
          id: needId,
          organizationId: ctx.organizationId,
          session: { status: { not: "ANNULEE" }, groups: { some: { groupId: { in: myGroups.map((g) => g.groupId) } } } },
        },
        select: { id: true, sessionId: true, categoryId: true, deadline: true },
      });
      if (!need) return fail("Ce besoin de cours est introuvable ou ne concerne pas vos groupes.", "notfound");
      if (need.deadline < now) return fail(`La date limite d’emprunt pour cette séance était le ${formatDateTime(need.deadline, TZ)}.`, "rules");
      if (!picked.some((i) => i.categoryId === need.categoryId)) return fail("Choisissez au moins un exemplaire de la famille demandée pour la séance.", "invalid");
      sessionId = need.sessionId;
      linkedNeedId = need.id;
    }

    const needsValidation = rules.some((r) => r.requiresValidation);
    const status = needsValidation ? "DEMANDE" : "VALIDE";
    const loan = await tx.loan.create({
      data: {
        organizationId: ctx.organizationId,
        borrowerId: ctx.userId,
        status,
        plannedStart: start,
        plannedEnd: end,
        projectKind: projectKind as ProjectKind,
        projectReason: motif,
        pickupRoomId: place.roomId,
        pickupLocation: place.location,
        sessionId,
        needId: linkedNeedId,
        decisionNote: needsValidation ? null : "Validation automatique (la règle de prêt ne demande pas de validation).",
        items: { create: picked.map((i) => ({ organizationId: ctx.organizationId, itemId: i.id })) },
      },
      select: { id: true },
    });
    await audit(tx, ctx, "loan.create", "Loan", loan.id, { items: itemIds, status, projectKind });
    if (!needsValidation) await audit(tx, ctx, "loan.validate", "Loan", loan.id, { auto: true });
    if (needsValidation) {
      await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), {
        title: "Nouvelle demande de matériel",
        body: `${compter(picked.length, "élément")}, retrait le ${formatDateTime(start, TZ)}.`,
        link: `/materiel/emprunts/${loan.id}`,
      });
    }
    return { ok: true, loanId: loan.id, status };
  });
  if (result.ok) refresh();
  return result;
}

/** Annulation par l'emprunteur (ou le gestionnaire) avant le retrait. */
export async function cancelLoanAction(loanId: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  const id = asString(loanId, 64);
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const loan = await tx.loan.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { id: true, borrowerId: true, status: true } });
    if (!loan) return fail("Cet emprunt est introuvable.", "notfound");
    if (loan.borrowerId !== ctx.userId && !isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
    const byBorrower = loan.borrowerId === ctx.userId;
    if (loan.status !== "DEMANDE" && loan.status !== "VALIDE") return fail("Seul un emprunt non retiré peut être annulé.", "invalid");
    const done = await tx.loan.updateMany({
      where: { id, organizationId: ctx.organizationId, status: { in: ["DEMANDE", "VALIDE"] } },
      data: {
        status: "ANNULE",
        cancelledAt: new Date(),
        cancelReason: byBorrower ? "Annulé par l’emprunteur." : "Annulé par le gestionnaire.",
      },
    });
    if (done.count === 0) return fail("L’emprunt a changé d’état entre-temps : actualisez la page.", "invalid");
    await audit(tx, ctx, "loan.cancel", "Loan", id, { previous: loan.status });
    if (loan.status === "VALIDE" && loan.borrowerId === ctx.userId) {
      await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), { title: "Un emprunt validé a été annulé", link: `/materiel/emprunts/${id}` });
    }
    if (loan.borrowerId !== ctx.userId) {
      await notifyUsers(tx, ctx.organizationId, [loan.borrowerId], { title: "Votre emprunt a été annulé par le gestionnaire", link: `/materiel/emprunts/${id}` });
    }
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/**
 * Prolongation par l'emprunteur : nouveau retour (jour et heure de Paris). Accordée seulement si le matériel reste libre
 * jusque-là, si les règles de la famille (durée, créneaux, fermetures) l'autorisent et si l'emprunt n'est pas en retard.
 */
export async function extendLoanAction(loanId: unknown, jour: unknown, heure: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isStudent(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(loanId, 64);
  const dateKey = asString(jour, 10);
  const hhmm = /^(\d{2}):(\d{2})$/.exec(asString(heure, 5));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !hhmm) return fail("Indiquez le nouveau jour et la nouvelle heure de retour.", "invalid");
  const newEnd = dateKeyToUtc(dateKey, Number(hhmm[1]) * 60 + Number(hhmm[2]));
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const now = new Date();
    const loan = await tx.loan.findFirst({
      where: { id, organizationId: ctx.organizationId, borrowerId: ctx.userId },
      include: { items: { select: { itemId: true } } },
    });
    if (!loan) return fail("Cet emprunt est introuvable.", "notfound");
    if (loan.status !== "VALIDE" && loan.status !== "SORTI") return fail("Seul un emprunt validé ou en cours peut être prolongé.", "invalid");
    if (loan.plannedEnd < now) return fail("Cet emprunt est en retard : rapportez le matériel au lieu de le prolonger.", "overdue");
    if (!(newEnd > loan.plannedEnd)) return fail("Le nouveau retour doit être après le retour prévu actuel.", "invalid");
    if (newEnd.getTime() - loan.plannedEnd.getTime() > 14 * DAY) return fail("Une prolongation ne peut pas dépasser 14 jours.", "rules");

    const itemIds = loan.items.map((i) => i.itemId);
    const catalog = await loadCatalog(tx, ctx);
    const items = catalog.flatMap((c) => c.items.map((i) => ({ ...i, rule: c.rule })));
    const picked = itemIds.map((x) => items.find((i) => i.id === x)).filter((i): i is NonNullable<typeof i> => !!i);
    if (picked.length !== itemIds.length || picked.some((i) => !i.rule)) return fail("Ce matériel n’est plus prolongeable : contactez le gestionnaire.", "invalid");
    const rules = [...new Map(picked.map((i) => [i.rule!.categoryId, i.rule as CategoryRule])).values()];
    const counts: Record<string, number> = {};
    const typeCounts: Record<string, Record<string, number>> = {};
    for (const i of picked) {
      counts[i.categoryId] = (counts[i.categoryId] ?? 0) + 1;
      const perCat = (typeCounts[i.categoryId] ??= {});
      const t = itemType(i.label);
      perCat[t] = (perCat[t] ?? 0) + 1;
    }
    const closures = await loadClosures(tx, ctx, addDaysKey(zonedParts(loan.plannedStart, TZ).dateKey, -1), addDaysKey(zonedParts(newEnd, TZ).dateKey, 1));
    // Le délai de préavis ne s'applique pas : le prêt a déjà commencé ou est déjà accordé.
    const violations = validateRequest({ start: loan.plannedStart, end: newEnd, now: new Date(loan.plannedStart.getTime() - 90 * DAY), rules, counts, typeCounts, closures, tz: TZ });
    if (violations.length > 0) return fail(violations[0]!.message, "rules", { messages: violations.map((v) => v.message) });

    await tx.$queryRaw`SELECT id FROM "EquipmentItem" WHERE id = ANY(${itemIds}::text[]) ORDER BY id FOR UPDATE`;
    const busy = await loadBusy(tx, ctx.organizationId, now, loan.plannedEnd, newEnd, itemIds);
    const taken = picked.filter((i) => !isFree((busy.get(i.id) ?? []).filter((s) => s.loanId !== id), { start: loan.plannedEnd, end: newEnd }));
    if (taken.length > 0) return fail(`Impossible de prolonger : ${taken.map((i) => `« ${itemName(i)} »`).join(", ")} est réservé juste après votre retour.`, "conflict");

    await tx.loan.update({ where: { id }, data: { plannedEnd: newEnd } });
    await audit(tx, ctx, "loan.extend", "Loan", id, { avant: loan.plannedEnd.toISOString(), apres: newEnd.toISOString() });
    await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), { title: "Emprunt prolongé", body: `Nouveau retour le ${formatDateTime(newEnd, TZ)}.`, link: `/materiel/emprunts/${id}` });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/**
 * Réservation par l'enseignant : bloque des exemplaires d'une famille pour l'une de ses séances (de son début à sa fin).
 * Le prêt est validé d'office et rattaché à la séance ; l'enseignant le retire au comptoir comme n'importe quel emprunt.
 */
export async function reserveForSessionAction(input: unknown): Promise<ActionResult<{ loanId: string; count: number }>> {
  const ctx = await getContext();
  if (!canDeclareNeed(ctx)) return fail("Seuls les enseignants et les responsables de formation réservent du matériel pour une séance.", "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const categoryId = asString(raw.categoryId, 64);
  const sessionId = asString(raw.sessionId, 64);
  const quantity = Math.floor(Number(raw.quantity));
  if (!categoryId || !sessionId) return fail("Choisissez une séance.", "invalid");
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 30) return fail("Indiquez une quantité entre 1 et 30.", "invalid");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ loanId: string; count: number }>> => {
    const now = new Date();
    const session = await tx.session.findFirst({
      where: { id: sessionId, organizationId: ctx.organizationId, status: "PUBLIEE", startsAt: { gte: now }, ...sessionScope(ctx) },
      select: { id: true, startsAt: true, endsAt: true, course: { select: { title: true } } },
    });
    if (!session) return fail("Cette séance n’existe plus ou n’est plus à venir.", "notfound");
    const catalog = await loadCatalog(tx, ctx);
    const cat = catalog.find((c) => c.id === categoryId);
    if (!cat || !cat.rule) return fail("Cette famille n’est pas ouverte au prêt.", "invalid");
    const candidates = cat.items.filter((i) => i.operable);
    await tx.$queryRaw`SELECT id FROM "EquipmentItem" WHERE id = ANY(${candidates.map((i) => i.id)}::text[]) ORDER BY id FOR UPDATE`;
    const busy = await loadBusy(tx, ctx.organizationId, now, session.startsAt, session.endsAt, candidates.map((i) => i.id));
    const free = candidates.filter((i) => isFree(busy.get(i.id) ?? [], { start: session.startsAt, end: session.endsAt }));
    if (free.length < quantity) {
      return fail(
        free.length === 0
          ? `Aucun exemplaire de « ${cat.name} » n’est libre pendant cette séance.`
          : `Seulement ${compter(free.length, "exemplaire libre", "exemplaires libres")} de « ${cat.name} » pendant cette séance.`,
        "conflict",
      );
    }
    const picked = free.slice(0, quantity);
    const loan = await tx.loan.create({
      data: {
        organizationId: ctx.organizationId,
        borrowerId: ctx.userId,
        status: "VALIDE",
        plannedStart: session.startsAt,
        plannedEnd: session.endsAt,
        projectKind: "COURS",
        projectReason: `Séance « ${session.course.title} »`,
        pickupRoomId: cat.place.roomId,
        pickupLocation: cat.place.location,
        sessionId: session.id,
        decisionNote: "Réservé par l’enseignant pour sa séance.",
        items: { create: picked.map((i) => ({ organizationId: ctx.organizationId, itemId: i.id })) },
      },
      select: { id: true },
    });
    await audit(tx, ctx, "loan.reserve-session", "Loan", loan.id, { sessionId: session.id, items: picked.map((i) => i.id) });
    await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), {
      title: "Matériel réservé pour une séance",
      body: `${compter(picked.length, "élément")} de « ${cat.name} » pour « ${session.course.title} », le ${formatDateTime(session.startsAt, TZ)}.`,
      link: `/materiel/emprunts/${loan.id}`,
    });
    return { ok: true, loanId: loan.id, count: picked.length };
  });
  if (result.ok) refresh();
  return result;
}

/* ------------------------------ Gestionnaire ------------------------------ */

export async function validateLoanAction(loanId: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(loanId, 64);
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const now = new Date();
    const loan = await tx.loan.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include: { items: { include: { item: { select: { id: true, categoryId: true, label: true, inventoryNumber: true, status: true, condition: true } } } } },
    });
    if (!loan) return fail("Cet emprunt est introuvable.", "notfound");
    if (loan.status !== "DEMANDE") return fail("Seule une demande en attente peut être validée.", "invalid");
    if (loan.plannedEnd < now) return fail("Le retour prévu est déjà passé : refusez la demande avec un motif.", "invalid");

    const itemIds = loan.items.map((i) => i.itemId);
    await tx.$queryRaw`SELECT id FROM "EquipmentItem" WHERE id = ANY(${itemIds}::text[]) ORDER BY id FOR UPDATE`;
    const blocked = await loadBlockedItemIds(tx, ctx.organizationId);
    const others = await loadBusy(tx, ctx.organizationId, now, loan.plannedStart, loan.plannedEnd);
    const taken = new Set(itemIds);
    for (const li of loan.items) {
      // Une demande en attente d'un autre étudiant ne bloque pas ; seuls les prêts validés ou remis comptent.
      const spans = (others.get(li.itemId) ?? []).filter((s) => s.loanId !== id && s.status !== "DEMANDE");
      const ok = isOperable(li.item) && !blocked.has(li.itemId) && isFree(spans, { start: loan.plannedStart, end: loan.plannedEnd });
      if (ok) continue;
      const pool = await tx.equipmentItem.findMany({
        where: { organizationId: ctx.organizationId, categoryId: li.item.categoryId, id: { notIn: [...taken] } },
        select: { id: true, label: true, inventoryNumber: true, status: true, condition: true },
        orderBy: { inventoryNumber: "asc" },
      });
      const poolBusy = await loadBusy(tx, ctx.organizationId, now, loan.plannedStart, loan.plannedEnd, pool.map((p) => p.id));
      const replacement = pool.find(
        (p) => isOperable(p) && !blocked.has(p.id) && isFree((poolBusy.get(p.id) ?? []).filter((s) => s.status !== "DEMANDE"), { start: loan.plannedStart, end: loan.plannedEnd }),
      );
      if (!replacement) {
        return fail(
          `Conflit : « ${itemName(li.item)} » n’est plus disponible sur ce créneau et aucun exemplaire équivalent n’est libre. Refusez la demande ou proposez un autre créneau.`,
          "conflict",
        );
      }
      await tx.loanItem.update({ where: { id: li.id }, data: { itemId: replacement.id } });
      taken.add(replacement.id);
    }
    const done = await tx.loan.updateMany({
      where: { id, organizationId: ctx.organizationId, status: "DEMANDE" },
      data: { status: "VALIDE", validatedById: ctx.userId, decisionNote: null },
    });
    if (done.count === 0) return fail("La demande a changé d’état entre-temps : actualisez la page.", "invalid");
    await audit(tx, ctx, "loan.validate", "Loan", id, { items: [...taken] });
    await notifyUsers(tx, ctx.organizationId, [loan.borrowerId], {
      title: "Votre demande de matériel est validée",
      body: `Retrait le ${formatDateTime(loan.plannedStart, TZ)}.`,
      link: `/materiel/emprunts/${id}`,
    });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

export async function refuseLoanAction(loanId: unknown, motif: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(loanId, 64);
  const reason = asString(motif, 500);
  if (reason.length < 3) return fail("Le motif du refus est obligatoire.", "invalid");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const loan = await tx.loan.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { borrowerId: true } });
    if (!loan) return fail("Cet emprunt est introuvable.", "notfound");
    const done = await tx.loan.updateMany({
      where: { id, organizationId: ctx.organizationId, status: { in: ["DEMANDE", "VALIDE"] } },
      data: { status: "REFUSE", validatedById: ctx.userId, decisionNote: reason },
    });
    if (done.count === 0) return fail("L’emprunt a changé d’état entre-temps : actualisez la page.", "invalid");
    await audit(tx, ctx, "loan.refuse", "Loan", id, { motif: reason });
    await notifyUsers(tx, ctx.organizationId, [loan.borrowerId], { title: "Votre demande de matériel est refusée", body: reason, link: `/materiel/emprunts/${id}` });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/** Remise au comptoir : la liste de contrôle des accessoires est consignée dans le journal. */
export async function handOutLoanAction(loanId: unknown, input: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(loanId, 64);
  const raw = (input ?? {}) as Record<string, unknown>;
  const comment = asString(raw.comment, 500);
  const missing = Array.isArray(raw.missingAccessories) ? raw.missingAccessories.filter((x): x is string => typeof x === "string").slice(0, 30) : [];
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const now = new Date();
    const loan = await tx.loan.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include: { items: { include: { item: { select: { id: true, label: true, inventoryNumber: true, status: true, condition: true } } } } },
    });
    if (!loan) return fail("Emprunt introuvable.", "notfound");
    if (loan.status !== "VALIDE") return fail("Seul un emprunt validé peut être remis.", "invalid");
    const blocked = await loadBlockedItemIds(tx, ctx.organizationId);
    const notReady = loan.items.find((i) => !isOperable(i.item) || blocked.has(i.itemId) || i.item.status === "SORTI");
    if (notReady) return fail(`« ${itemName(notReady.item)} » n’est pas disponible à la remise (sorti, en panne ou en maintenance).`, "conflict");
    const done = await tx.loan.updateMany({ where: { id, organizationId: ctx.organizationId, status: "VALIDE" }, data: { status: "SORTI", pickedUpAt: now } });
    if (done.count === 0) return fail("L’emprunt a changé d’état entre-temps : actualisez la page.", "invalid");
    await tx.equipmentItem.updateMany({ where: { organizationId: ctx.organizationId, id: { in: loan.items.map((i) => i.itemId) } }, data: { status: "SORTI" } });
    await audit(tx, ctx, "loan.handout", "Loan", id, { items: loan.items.map((i) => i.itemId), missingAccessories: missing, comment });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/** Retour : état constaté par élément ; un retour avec réserves crée une fiche de panne et retire l'exemplaire des disponibilités. */
export async function returnLoanAction(loanId: unknown, input: unknown): Promise<ActionResult<{ incidents: number }>> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(loanId, 64);
  const raw = (input ?? {}) as Record<string, unknown>;
  const list = Array.isArray(raw.returns) ? (raw.returns as Record<string, unknown>[]) : [];
  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ incidents: number }>> => {
    const now = new Date();
    const loan = await tx.loan.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { items: { include: { item: true } } } });
    if (!loan) return fail("Emprunt introuvable.", "notfound");
    if (loan.status !== "SORTI" && loan.status !== "EN_RETARD") return fail("Seul un emprunt remis peut être réceptionné (il est peut-être déjà rendu).", "invalid");
    const parsed: { li: (typeof loan.items)[number]; condition: Condition; reserve: boolean; comment: string; missing: string[] }[] = [];
    for (const li of loan.items) {
      const r = list.find((x) => x.itemId === li.itemId);
      if (!r || !isCondition(r.condition)) return fail(`Indiquez l’état au retour de « ${itemName(li.item)} ».`, "invalid");
      const missing = Array.isArray(r.missingAccessories) ? r.missingAccessories.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
      const reserve = r.reserve === true || missing.length > 0 || r.condition === "DEGRADE" || r.condition === "HORS_SERVICE";
      const itemComment = asString(r.comment, 500);
      if (reserve && itemComment.length < 3 && missing.length === 0) return fail(`Décrivez la réserve pour « ${itemName(li.item)} ».`, "invalid");
      parsed.push({ li, condition: r.condition, reserve, comment: itemComment, missing });
    }
    const done = await tx.loan.updateMany({
      where: { id, organizationId: ctx.organizationId, status: { in: ["SORTI", "EN_RETARD"] } },
      data: { status: "RENDU", returnedAt: now },
    });
    if (done.count === 0) return fail("Cet emprunt vient déjà d’être rendu.", "invalid");
    let incidents = 0;
    for (const p of parsed) {
      await tx.loanItem.update({ where: { id: p.li.id }, data: { returnCondition: p.condition } });
      const description = [p.comment, p.missing.length ? `Accessoires manquants : ${p.missing.join(", ")}.` : ""].filter(Boolean).join(" ");
      if (p.reserve) {
        await tx.equipmentIncident.create({
          data: {
            organizationId: ctx.organizationId,
            itemId: p.li.itemId,
            loanId: id,
            reportedById: ctx.userId,
            kind: p.condition === "HORS_SERVICE" ? "PANNE" : "DEGRADATION",
            description: description || "Réserve émise au retour.",
          },
        });
        incidents++;
        await tx.equipmentItem.update({ where: { id: p.li.itemId }, data: { condition: p.condition, status: "MAINTENANCE" } });
      } else {
        await tx.equipmentItem.update({ where: { id: p.li.itemId }, data: { condition: p.condition, status: "DISPONIBLE" } });
      }
    }
    await audit(tx, ctx, "loan.return", "Loan", id, { withReserves: incidents > 0, incidents, comment: asString(raw.comment, 500) });
    if (incidents > 0) {
      await notifyUsers(tx, ctx.organizationId, [loan.borrowerId], { title: "Votre retour a été reçu avec réserves", link: `/materiel/emprunts/${id}` });
    }
    return { ok: true, incidents };
  });
  if (result.ok) refresh();
  return result;
}

/* ------------------------------ Pannes et inventaire ------------------------------ */

export async function reportIncidentAction(input: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  const raw = (input ?? {}) as Record<string, unknown>;
  const itemId = asString(raw.itemId, 64);
  const loanId = asString(raw.loanId, 64) || null;
  const description = asString(raw.description, 1000);
  if (!isIncidentKind(raw.kind)) return fail("Choisissez le type de problème.", "invalid");
  if (description.length < 3) return fail("Décrivez le problème en quelques mots.", "invalid");
  const kind = raw.kind;
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const item = await tx.equipmentItem.findFirst({ where: { id: itemId, organizationId: ctx.organizationId }, select: { id: true, label: true, inventoryNumber: true } });
    if (!item) return fail("Exemplaire introuvable.", "notfound");
    if (!isManager(ctx)) {
      if (isStudent(ctx)) {
        const own = loanId
          ? await tx.loanItem.findFirst({ where: { organizationId: ctx.organizationId, loanId, itemId, loan: { borrowerId: ctx.userId } }, select: { id: true } })
          : null;
        if (!own) return fail("Vous pouvez signaler un problème uniquement sur le matériel de vos emprunts.", "forbidden");
      } else if (!canDeclareNeed(ctx)) return fail(NOT_ALLOWED, "forbidden");
    }
    const incident = await tx.equipmentIncident.create({
      data: { organizationId: ctx.organizationId, itemId, loanId, reportedById: ctx.userId, kind, description },
      select: { id: true },
    });
    if (isManager(ctx) && (kind === "PANNE" || kind === "PERTE" || kind === "VOL")) {
      await tx.equipmentItem.update({
        where: { id: itemId },
        data: { status: kind === "PANNE" ? "MAINTENANCE" : "RETIRE", ...(kind === "PANNE" ? { condition: "HORS_SERVICE" } : {}) },
      });
    }
    await audit(tx, ctx, "incident.create", "EquipmentIncident", incident.id, { itemId, kind });
    if (kind === "PANNE" || kind === "PERTE" || kind === "VOL") {
      const impacted = await tx.loanItem.findMany({
        where: {
          organizationId: ctx.organizationId,
          itemId,
          loan: { status: { in: ["DEMANDE", "VALIDE"] }, plannedEnd: { gt: new Date() }, ...(loanId ? { NOT: { id: loanId } } : {}) },
        },
        select: { loan: { select: { id: true, borrowerId: true } } },
      });
      await notifyUsers(tx, ctx.organizationId, impacted.map((i) => i.loan.borrowerId), {
        title: "Panne sur un emprunt prévu",
        body: `« ${itemName(item)} » est signalé en panne : le gestionnaire vous proposera un remplaçant.`,
        link: "/materiel/emprunts",
      });
    }
    await notifyUsers(tx, ctx.organizationId, (await managerIds(tx, ctx.organizationId)).filter((u) => u !== ctx.userId), {
      title: `Problème signalé : ${itemName(item)}`,
      body: description,
      link: "/materiel/gestion?onglet=pannes",
    });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

export async function updateIncidentAction(incidentId: unknown, status: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(incidentId, 64);
  if (status !== "EN_REPARATION" && status !== "RESOLU" && status !== "CLOS_SANS_SUITE") return fail("État de panne inconnu.", "invalid");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const inc = await tx.equipmentIncident.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { id: true, itemId: true, kind: true, status: true } });
    if (!inc) return fail("Fiche de panne introuvable.", "notfound");
    if (inc.status === "RESOLU" || inc.status === "CLOS_SANS_SUITE") return fail("Cette panne est déjà close.", "invalid");
    const closed = status !== "EN_REPARATION";
    await tx.equipmentIncident.update({ where: { id }, data: { status, resolvedAt: closed ? new Date() : null } });
    if (closed && inc.kind !== "PERTE" && inc.kind !== "VOL") {
      const stillOpen = await tx.equipmentIncident.count({
        where: { organizationId: ctx.organizationId, itemId: inc.itemId, id: { not: id }, status: { in: ["OUVERT", "EN_REPARATION"] }, kind: { in: ["PANNE", "PERTE", "VOL", "DEGRADATION"] } },
      });
      if (stillOpen === 0) {
        await tx.equipmentItem.updateMany({
          where: { id: inc.itemId, organizationId: ctx.organizationId, status: "MAINTENANCE" },
          data: { status: "DISPONIBLE", ...(status === "RESOLU" ? { condition: "BON" } : {}) },
        });
      }
    }
    await audit(tx, ctx, "incident.update", "EquipmentIncident", id, { status });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

export async function setItemStatusAction(itemId: unknown, status: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(itemId, 64);
  if (status !== "DISPONIBLE" && status !== "MAINTENANCE" && status !== "RETIRE") return fail("État d’exemplaire inconnu.", "invalid");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const item = await tx.equipmentItem.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { id: true, status: true, label: true, inventoryNumber: true } });
    if (!item) return fail("Exemplaire introuvable.", "notfound");
    if (item.status === "SORTI") return fail("Cet exemplaire est actuellement prêté : enregistrez d’abord son retour.", "invalid");
    await tx.equipmentItem.update({ where: { id }, data: { status } });
    await audit(tx, ctx, "item.status", "EquipmentItem", id, { from: item.status, to: status });
    if (status !== "DISPONIBLE") {
      const impacted = await tx.loanItem.findMany({
        where: { organizationId: ctx.organizationId, itemId: id, loan: { status: { in: ["DEMANDE", "VALIDE"] }, plannedEnd: { gt: new Date() } } },
        select: { loan: { select: { borrowerId: true } } },
      });
      await notifyUsers(tx, ctx.organizationId, impacted.map((i) => i.loan.borrowerId), {
        title: "Matériel indisponible sur un emprunt prévu",
        body: `« ${itemName(item)} » est retiré du prêt : le gestionnaire vous proposera un remplaçant.`,
        link: "/materiel/emprunts",
      });
    }
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

export async function saveItemAction(input: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const id = asString(raw.id, 64) || null;
  const categoryId = asString(raw.categoryId, 64);
  const label = asString(raw.label, 120);
  const inventoryNumber = asString(raw.inventoryNumber, 40);
  const note = asString(raw.note, 300) || null;
  const accessories = asString(raw.accessories, 400)
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 20);
  const condition = raw.condition;
  if (label.length < 3) return fail("La désignation doit comporter au moins 3 caractères et décrire le matériel (ex. « Objectif 24-70 mm f/2,8 »).", "invalid");
  if (inventoryNumber.length < 2) return fail("La référence interne est obligatoire.", "invalid");
  if (!isCondition(condition)) return fail("Choisissez l’état de l’exemplaire.", "invalid");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const cat = await tx.equipmentCategory.findFirst({ where: { id: categoryId, organizationId: ctx.organizationId }, select: { id: true } });
    if (!cat) return fail("Choisissez la famille de matériel.", "notfound");
    const dup = await tx.equipmentItem.findFirst({ where: { organizationId: ctx.organizationId, inventoryNumber, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
    if (dup) return fail("Cette référence interne existe déjà.", "invalid");
    if (id) {
      const done = await tx.equipmentItem.updateMany({ where: { id, organizationId: ctx.organizationId }, data: { categoryId, label, inventoryNumber, note, accessories, condition } });
      if (done.count === 0) return fail("Exemplaire introuvable.", "notfound");
      await audit(tx, ctx, "item.update", "EquipmentItem", id, { label, inventoryNumber });
    } else {
      const created = await tx.equipmentItem.create({ data: { organizationId: ctx.organizationId, categoryId, label, inventoryNumber, note, accessories, condition }, select: { id: true } });
      await audit(tx, ctx, "item.create", "EquipmentItem", created.id, { label, inventoryNumber });
    }
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/* ------------------------------ Gestionnaire : familles et règles de prêt ------------------------------ */

const BOOKING_UNITS = ["DEMI_JOURNEE", "CRENEAU", "LIBRE"] as const;

/** Crée ou modifie une famille de matériel et sa règle de prêt. `windows` absent = plages de retrait inchangées. */
export async function saveFamilyAction(input: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const id = asString(raw.id, 64) || null;
  const name = asString(raw.name, 80);
  const description = asString(raw.description, 300) || null;
  const pickupLocation = asString(raw.pickupLocation, 120) || null;
  const photoUrl = asString(raw.photoUrl, 500) || null;
  if (photoUrl && !/^https:\/\/[^\s]+$/.test(photoUrl)) return fail("L’adresse de la photo doit commencer par https://.", "invalid");
  const companionCategoryIds = Array.isArray(raw.companionCategoryIds)
    ? [...new Set((raw.companionCategoryIds as unknown[]).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].filter((x) => x !== id).slice(0, 20)
    : [];
  const lent = raw.lent === true;
  const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
  const maxDurationHours = num(raw.maxDurationHours);
  const minNoticeHours = num(raw.minNoticeHours);
  const maxItemsPerLoan = num(raw.maxItemsPerLoan);
  const maxItemsPerType = raw.maxItemsPerType === "" || raw.maxItemsPerType == null ? null : num(raw.maxItemsPerType);
  const bookingUnit = raw.bookingUnit;
  const requiresValidation = raw.requiresValidation !== false;
  if (name.length < 2) return fail("Le nom de la famille comporte au moins 2 caractères.", "invalid");
  let windows: { weekdays: number[]; start: number; end: number }[] | undefined;
  if (lent) {
    if (!Number.isInteger(maxDurationHours) || maxDurationHours < 1 || maxDurationHours > 24 * 60) return fail("La durée maximale d’un prêt est un nombre d’heures entre 1 et 1 440.", "invalid");
    if (!Number.isInteger(minNoticeHours) || minNoticeHours < 0 || minNoticeHours > 24 * 60) return fail("Le délai de prévenance est un nombre d’heures entre 0 et 1 440.", "invalid");
    if (!Number.isInteger(maxItemsPerLoan) || maxItemsPerLoan < 1 || maxItemsPerLoan > 50) return fail("Le nombre maximal d’éléments par emprunt est entre 1 et 50.", "invalid");
    if (maxItemsPerType !== null && (!Number.isInteger(maxItemsPerType) || maxItemsPerType < 1 || maxItemsPerType > 50)) return fail("Le plafond par type est vide ou entre 1 et 50.", "invalid");
    if (typeof bookingUnit !== "string" || !(BOOKING_UNITS as readonly string[]).includes(bookingUnit)) return fail("Choisissez l’unité de réservation.", "invalid");
    if (raw.windows !== undefined) {
      const w = raw.windows as { weekdays?: unknown; start?: unknown; end?: unknown } | null;
      const days = Array.isArray(w?.weekdays) ? (w!.weekdays as unknown[]).filter((d): d is number => Number.isInteger(d) && (d as number) >= 1 && (d as number) <= 7) : [];
      const start = num(w?.start);
      const end = num(w?.end);
      if (days.length === 0) return fail("Choisissez au moins un jour de retrait.", "invalid");
      if (!(start >= 0) || !(end > start) || end > 1440) return fail("L’heure de fin de retrait doit suivre l’heure de début.", "invalid");
      windows = [{ weekdays: [...new Set(days)].sort(), start, end }];
    }
  }
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const dup = await tx.equipmentCategory.findFirst({ where: { organizationId: ctx.organizationId, name, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
    if (dup) return fail("Une famille porte déjà ce nom.", "invalid");
    const connues = companionCategoryIds.length
      ? (await tx.equipmentCategory.findMany({ where: { organizationId: ctx.organizationId, id: { in: companionCategoryIds } }, select: { id: true } })).map((c) => c.id)
      : [];
    let categoryId = id;
    if (id) {
      const done = await tx.equipmentCategory.updateMany({ where: { id, organizationId: ctx.organizationId }, data: { name, description, pickupLocation, photoUrl, companionCategoryIds: connues } });
      if (done.count === 0) return fail("Famille introuvable.", "notfound");
      await audit(tx, ctx, "family.update", "EquipmentCategory", id, { name });
    } else {
      const created = await tx.equipmentCategory.create({ data: { organizationId: ctx.organizationId, name, description, pickupLocation, photoUrl, companionCategoryIds: connues }, select: { id: true } });
      categoryId = created.id;
      await audit(tx, ctx, "family.create", "EquipmentCategory", created.id, { name });
    }
    if (lent) {
      const data = { maxDurationHours, minNoticeHours, maxItemsPerLoan, maxItemsPerType, bookingUnit: bookingUnit as (typeof BOOKING_UNITS)[number], requiresValidation };
      await tx.loanRule.upsert({
        where: { categoryId: categoryId! },
        create: { organizationId: ctx.organizationId, categoryId: categoryId!, ...data, allowedWindows: windows ?? [] },
        update: { ...data, ...(windows ? { allowedWindows: windows } : {}) },
      });
    } else {
      await tx.loanRule.deleteMany({ where: { categoryId: categoryId!, organizationId: ctx.organizationId } });
    }
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/** Supprime une famille vide (sans exemplaire ni besoin de cours). */
export async function deleteFamilyAction(id: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const cat = await tx.equipmentCategory.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { name: true, _count: { select: { items: true, needs: true } } } });
    if (!cat) return fail("Famille introuvable.", "notfound");
    if (cat._count.items > 0) return fail(`Suppression refusée : ${compter(cat._count.items, "exemplaire est rattaché", "exemplaires sont rattachés")} à cette famille. Archivez-les d’abord.`, "invalid");
    if (cat._count.needs > 0) return fail("Suppression refusée : des besoins de cours utilisent cette famille.", "invalid");
    await tx.equipmentCategory.delete({ where: { id } });
    await audit(tx, ctx, "family.delete", "EquipmentCategory", id, { name: cat.name });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/* ------------------------------ Enseignant : besoins de cours ------------------------------ */

type DeclareResult = ActionResult<{ needId: string; warning: string | null; required: number; available: number }>;

export async function declareNeedAction(input: unknown): Promise<DeclareResult> {
  const ctx = await getContext();
  if (!canDeclareNeed(ctx)) return fail("Seuls les enseignants et les responsables de formation déclarent un besoin de cours.", "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const sessionId = asString(raw.sessionId, 64);
  const categoryId = asString(raw.categoryId, 64);
  const quantity = typeof raw.quantity === "number" ? raw.quantity : Number(raw.quantity);
  const deadline = asDate(raw.deadline);
  const instruction = asString(raw.instruction, 1000);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return fail("La quantité par étudiant doit être un entier entre 1 et 20.", "invalid");
  if (!deadline) return fail("La date limite d’emprunt est obligatoire.", "invalid");

  const result = await inTenant(ctx, async (tx): Promise<DeclareResult> => {
    const now = new Date();
    const session = await tx.session.findFirst({
      where: { id: sessionId, organizationId: ctx.organizationId, ...sessionScope(ctx) },
      select: { id: true, startsAt: true, status: true, course: { select: { title: true } }, groups: { select: { groupId: true } } },
    });
    if (!session) return fail("Séance introuvable ou qui ne vous est pas rattachée.", "notfound");
    if (session.status === "ANNULEE" || session.startsAt <= now) return fail("Le besoin doit porter sur une séance à venir.", "invalid");
    const cat = (await loadCatalog(tx, ctx)).find((c) => c.id === categoryId);
    if (!cat || !cat.rule) return fail("Famille de matériel introuvable ou sans règle de prêt.", "notfound");
    const latest = new Date(session.startsAt.getTime() - cat.rule.minNoticeHours * 3_600_000);
    if (deadline > latest) {
      return fail(`La date limite doit laisser le délai minimum de la famille avant la séance : au plus tard ${formatDateTime(latest, TZ)}.`, "rules");
    }
    if (deadline <= now) return fail("La date limite d’emprunt doit être dans le futur.", "invalid");

    const members = await tx.enrollmentGroup.findMany({
      where: { organizationId: ctx.organizationId, groupId: { in: session.groups.map((g) => g.groupId) }, enrollment: { status: "INSCRIT" } },
      select: { enrollment: { select: { studentId: true } } },
    });
    const studentIds = [...new Set(members.map((m) => m.enrollment.studentId))];
    const operable = cat.items.filter((i) => i.operable).length;
    const f = feasibility(operable, studentIds.length, quantity);

    const existed = await tx.courseEquipmentNeed.findUnique({ where: { sessionId_categoryId: { sessionId, categoryId } }, select: { id: true } });
    const need = await tx.courseEquipmentNeed.upsert({
      where: { sessionId_categoryId: { sessionId, categoryId } },
      create: { organizationId: ctx.organizationId, sessionId, categoryId, quantityPerStudent: quantity, deadline, instruction: instruction || null, declaredById: ctx.userId },
      update: { quantityPerStudent: quantity, deadline, instruction: instruction || null },
      select: { id: true },
    });
    await audit(tx, ctx, existed ? "need.update" : "need.declare", "CourseEquipmentNeed", need.id, { sessionId, categoryId, quantity, deadline: deadline.toISOString() });
    await notifyUsers(tx, ctx.organizationId, studentIds, {
      title: `Matériel à emprunter pour « ${session.course.title} »`,
      body: `${cat.name}, ${quantity} par étudiant, avant le ${formatDateTime(deadline, TZ)}.`,
      link: needLink(need.id),
    });
    let warning: string | null = null;
    if (!f.enough) {
      warning = `Stock insuffisant pour ${compter(studentIds.length, "étudiant")} : ${compter(f.available, "exemplaire")} en service pour ${f.required} ${pluriel(f.required, "demandé", "demandés")}. Le gestionnaire est prévenu.`;
      await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), {
        title: "Stock insuffisant pour un besoin de cours",
        body: `${cat.name} pour « ${session.course.title} » : ${compter(f.available, "disponible")}, ${compter(f.required, "demandé")}.`,
        link: "/materiel/gestion",
      });
    }
    return { ok: true, needId: need.id, warning, required: f.required, available: f.available };
  });
  if (result.ok) refresh();
  return result;
}

export async function removeNeedAction(needId: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!canDeclareNeed(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(needId, 64);
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const row = await tx.courseEquipmentNeed.findFirst({
      where: { id, organizationId: ctx.organizationId, session: sessionScope(ctx) },
      select: { id: true, sessionId: true, categoryId: true, declaredById: true },
    });
    if (!row) return fail("Ce besoin n’existe plus.", "notfound");
    if (row.declaredById !== ctx.userId && !isFormationLead(ctx)) return fail(NOT_ALLOWED, "forbidden");
    await tx.courseEquipmentNeed.delete({ where: { id } });
    await audit(tx, ctx, "need.remove", "CourseEquipmentNeed", id, { sessionId: row.sessionId, categoryId: row.categoryId });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/** Relance en un clic des étudiants du groupe qui n'ont pas encore emprunté pour le besoin. */
export async function remindStudentsAction(needId: unknown): Promise<ActionResult<{ reminded: number }>> {
  const ctx = await getContext();
  if (!canDeclareNeed(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const id = asString(needId, 64);
  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ reminded: number }>> => {
    const need = await tx.courseEquipmentNeed.findFirst({
      where: { id, organizationId: ctx.organizationId, session: sessionScope(ctx) },
      select: { id: true, session: { select: { id: true, course: { select: { title: true } }, groups: { select: { groupId: true } } } } },
    });
    if (!need) return fail("Aucun besoin déclaré pour cette séance.", "notfound");
    const members = await tx.enrollmentGroup.findMany({
      where: { organizationId: ctx.organizationId, groupId: { in: need.session.groups.map((g) => g.groupId) }, enrollment: { status: "INSCRIT" } },
      select: { enrollment: { select: { studentId: true } } },
    });
    const studentIds = [...new Set(members.map((m) => m.enrollment.studentId))];
    const done = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, needId: id, borrowerId: { in: studentIds }, status: { notIn: ["REFUSE", "ANNULE"] } },
      select: { borrowerId: true },
    });
    const doneIds = new Set(done.map((d) => d.borrowerId));
    const todo = studentIds.filter((s) => !doneIds.has(s));
    await notifyUsers(tx, ctx.organizationId, todo, {
      title: `Rappel : matériel à emprunter pour « ${need.session.course.title} »`,
      link: needLink(id),
    });
    await audit(tx, ctx, "need.remind", "CourseEquipmentNeed", id, { reminded: todo.length });
    return { ok: true, reminded: todo.length };
  });
  if (result.ok) refresh();
  return result;
}


/**
 * Rappels de la journée : retrait demain, retour dans les 24 heures, retard. Un même rappel n'est jamais renvoyé dans
 * les 20 heures, donc le bouton peut être pressé plusieurs fois (ou appelé par une tâche planifiée).
 */
export async function sendReturnRemindersAction(): Promise<ActionResult<{ sent: number }>> {
  const ctx = await getContext();
  if (!isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ sent: number }>> => {
    const now = new Date();
    const dans24 = new Date(now.getTime() + DAY);
    const loans = await tx.loan.findMany({
      where: {
        organizationId: ctx.organizationId,
        OR: [
          { status: "VALIDE", plannedStart: { gte: now, lt: dans24 } },
          { status: { in: ["SORTI", "EN_RETARD"] }, plannedEnd: { lt: dans24 } },
        ],
      },
      select: { id: true, borrowerId: true, status: true, plannedStart: true, plannedEnd: true },
    });
    const depuis = new Date(now.getTime() - 20 * 3_600_000);
    let sent = 0;
    for (const l of loans) {
      const retard = l.plannedEnd < now;
      const title = l.status === "VALIDE" ? "Retrait de matériel demain" : retard ? "Matériel en retard : merci de le rapporter" : "Retour de matériel dans les 24 heures";
      const body = l.status === "VALIDE" ? `Retrait prévu le ${formatDateTime(l.plannedStart, TZ)}.` : `Retour prévu le ${formatDateTime(l.plannedEnd, TZ)}.`;
      const link = `/materiel/emprunts/${l.id}`;
      const deja = await tx.notification.findFirst({ where: { organizationId: ctx.organizationId, userId: l.borrowerId, title, link, createdAt: { gt: depuis } }, select: { id: true } });
      if (deja) continue;
      await notifyUsers(tx, ctx.organizationId, [l.borrowerId], { title, body, link });
      sent++;
    }
    await audit(tx, ctx, "loan.reminders", "Loan", null, { envoyes: sent, concernes: loans.length });
    return { ok: true, sent };
  });
  if (result.ok) refresh();
  return result;
}

/**
 * Réservation en une fois, par l'enseignant, d'une liste de matériel pour l'une de ses séances
 * (« je connais ma liste » : plusieurs familles et quantités, tout ou rien, un seul prêt).
 */
export async function reserveSessionKitAction(input: unknown): Promise<ActionResult<{ loanId: string; count: number }>> {
  const ctx = await getContext();
  if (!canDeclareNeed(ctx)) return fail("Seuls les enseignants et les responsables de formation réservent du matériel pour une séance.", "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const sessionId = asString(raw.sessionId, 64);
  const lignesBrutes = Array.isArray(raw.lines) ? raw.lines.slice(0, 30) : [];
  const lignes = lignesBrutes
    .map((l) => {
      const o = (l ?? {}) as Record<string, unknown>;
      return { categoryId: asString(o.categoryId, 64), quantity: Math.floor(Number(o.quantity)) };
    })
    .filter((l) => l.categoryId && Number.isFinite(l.quantity) && l.quantity > 0);
  if (!sessionId) return fail("Choisissez une séance.", "invalid");
  if (lignes.length === 0) return fail("Indiquez au moins un matériel à réserver.", "invalid");
  if (lignes.some((l) => l.quantity > 30)) return fail("30 exemplaires au plus par famille.", "invalid");
  if (new Set(lignes.map((l) => l.categoryId)).size !== lignes.length) return fail("Une famille apparaît deux fois.", "invalid");
  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ loanId: string; count: number }>> => {
    const now = new Date();
    const session = await tx.session.findFirst({
      where: { id: sessionId, organizationId: ctx.organizationId, status: "PUBLIEE", startsAt: { gte: now }, ...sessionScope(ctx) },
      select: { id: true, startsAt: true, endsAt: true, course: { select: { title: true } } },
    });
    if (!session) return fail("Cette séance n’existe plus ou n’est plus à venir.", "notfound");
    const catalog = await loadCatalog(tx, ctx);
    const choisis: { id: string }[] = [];
    let lieu: { roomId: string | null; location: string | null } | null = null;
    const noms: string[] = [];
    for (const l of lignes) {
      const cat = catalog.find((c) => c.id === l.categoryId);
      if (!cat || !cat.rule) return fail("Une des familles n’est pas ouverte au prêt.", "invalid");
      const candidates = cat.items.filter((i) => i.operable);
      await tx.$queryRaw`SELECT id FROM "EquipmentItem" WHERE id = ANY(${candidates.map((i) => i.id)}::text[]) ORDER BY id FOR UPDATE`;
      const busy = await loadBusy(tx, ctx.organizationId, now, session.startsAt, session.endsAt, candidates.map((i) => i.id));
      const free = candidates.filter((i) => isFree(busy.get(i.id) ?? [], { start: session.startsAt, end: session.endsAt }));
      if (free.length < l.quantity) {
        return fail(
          free.length === 0
            ? `Aucun exemplaire de « ${cat.name} » n’est libre pendant cette séance.`
            : `Seulement ${compter(free.length, "exemplaire libre", "exemplaires libres")} de « ${cat.name} » pendant cette séance.`,
          "conflict",
        );
      }
      choisis.push(...free.slice(0, l.quantity));
      lieu ??= { roomId: cat.place.roomId, location: cat.place.location };
      noms.push(`${l.quantity} × ${cat.name}`);
    }
    const loan = await tx.loan.create({
      data: {
        organizationId: ctx.organizationId,
        borrowerId: ctx.userId,
        status: "VALIDE",
        plannedStart: session.startsAt,
        plannedEnd: session.endsAt,
        projectKind: "COURS",
        projectReason: `Séance « ${session.course.title} »`,
        pickupRoomId: lieu?.roomId ?? null,
        pickupLocation: lieu?.location ?? null,
        sessionId: session.id,
        decisionNote: "Réservé par l’enseignant pour sa séance.",
        items: { create: choisis.map((i) => ({ organizationId: ctx.organizationId, itemId: i.id })) },
      },
      select: { id: true },
    });
    await audit(tx, ctx, "loan.reserve-session", "Loan", loan.id, { sessionId: session.id, items: choisis.map((i) => i.id) });
    await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), {
      title: "Matériel réservé pour une séance",
      body: `${noms.join(", ")} pour « ${session.course.title} », le ${formatDateTime(session.startsAt, TZ)}.`,
      link: `/materiel/emprunts/${loan.id}`,
    });
    return { ok: true, loanId: loan.id, count: choisis.length };
  });
  if (result.ok) refresh();
  return result;
}
