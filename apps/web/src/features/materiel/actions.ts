"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";
import { isManager, isStudent, isTeacher, NOT_ALLOWED } from "./access";
import { loadBlockedItemIds, loadBusy, loadCatalog, loadClosures, TZ } from "./data";
import { feasibility, needKey, parseNeedId } from "./needs";
import { encodeProject, validateProject, type ProjectKind } from "./project";
import { isFree, suggestSlots, validateRequest, type CategoryRule } from "./rules";
import { CANCEL_NOTE, isOperable, itemName } from "./states";
import { addDaysKey, formatDateTime, zonedParts } from "./tz";
import { asDate, asIdList, asString, audit, fail, managerIds, notifyUsers, type ActionResult } from "./write-support";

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
  if (isTeacher(ctx)) {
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
    const items = catalog.flatMap((c) => c.items.map((i) => ({ ...i, rule: c.rule, categoryName: c.name })));
    const chosen = itemIds.map((id) => items.find((i) => i.id === id));
    if (chosen.some((c) => !c)) return fail("Un des éléments choisis n’existe plus ou n’est pas ouvert à votre département.", "invalid");
    const picked = chosen as NonNullable<(typeof chosen)[number]>[];
    const unloanable = picked.find((i) => !i.rule || !i.operable);
    if (unloanable) return fail(`« ${itemName(unloanable)} » n’est pas empruntable actuellement.`, "invalid");

    const rules = [...new Map(picked.map((i) => [i.rule!.categoryId, i.rule as CategoryRule])).values()];
    const counts: Record<string, number> = {};
    for (const i of picked) counts[i.categoryId] = (counts[i.categoryId] ?? 0) + 1;

    const closures = await loadClosures(tx, ctx, addDaysKey(zonedParts(now, TZ).dateKey, -1), addDaysKey(zonedParts(end, TZ).dateKey, 1));
    const violations = validateRequest({ start, end, now, rules, counts, closures, tz: TZ });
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
    if (needId) {
      const ids = parseNeedId(needId);
      const setting = ids
        ? await tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, key: needKey(ids.sessionId, ids.categoryId) }, select: { value: true } })
        : null;
      if (ids && setting) {
        const deadline = asDate((setting.value as { deadline?: unknown } | null)?.deadline);
        if (deadline && deadline < now) return fail(`La date limite d’emprunt pour cette séance était le ${formatDateTime(deadline, TZ)}.`, "rules");
        sessionId = ids.sessionId;
      }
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
        projectReason: encodeProject(projectKind as ProjectKind, motif),
        sessionId,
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
        body: `${picked.length} élément(s), retrait le ${formatDateTime(start, TZ)}.`,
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
    if (loan.status !== "DEMANDE" && loan.status !== "VALIDE") return fail("Seul un emprunt non retiré peut être annulé.", "invalid");
    const done = await tx.loan.updateMany({
      where: { id, organizationId: ctx.organizationId, status: { in: ["DEMANDE", "VALIDE"] } },
      data: { status: "REFUSE", decisionNote: `${CANCEL_NOTE}.` },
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
      } else if (!isTeacher(ctx)) return fail(NOT_ALLOWED, "forbidden");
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

/* ------------------------------ Enseignant : besoins de cours ------------------------------ */

export async function declareNeedAction(input: unknown): Promise<ActionResult<{ warning: string | null; required: number; available: number }>> {
  const ctx = await getContext();
  if (!isTeacher(ctx) && !isManager(ctx)) return fail("Seuls les enseignants déclarent un besoin de cours.", "forbidden");
  const raw = (input ?? {}) as Record<string, unknown>;
  const sessionId = asString(raw.sessionId, 64);
  const categoryId = asString(raw.categoryId, 64);
  const quantity = typeof raw.quantity === "number" ? raw.quantity : Number(raw.quantity);
  const deadline = asDate(raw.deadline);
  const instruction = asString(raw.instruction, 1000);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return fail("La quantité par étudiant doit être un entier entre 1 et 20.", "invalid");
  if (!deadline) return fail("La date limite d’emprunt est obligatoire.", "invalid");

  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ warning: string | null; required: number; available: number }>> => {
    const now = new Date();
    const session = await tx.session.findFirst({
      where: { id: sessionId, organizationId: ctx.organizationId, ...(isManager(ctx) ? {} : { teachers: { some: { teacherId: ctx.userId } } }) },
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

    const key = needKey(sessionId, categoryId);
    const value = { sessionId, categoryId, quantity, deadline: deadline.toISOString(), instruction, declaredById: ctx.userId, declaredAt: now.toISOString() };
    const existed = await tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, key }, select: { id: true } });
    await tx.organizationSetting.upsert({
      where: { scopeId_key: { scopeId: ctx.organizationId, key } },
      create: { organizationId: ctx.organizationId, scopeId: ctx.organizationId, key, value },
      update: { value },
    });
    await audit(tx, ctx, existed ? "need.update" : "need.declare", "Session", sessionId, { categoryId, quantity, deadline: deadline.toISOString() });
    await notifyUsers(tx, ctx.organizationId, studentIds, {
      title: `Matériel à emprunter pour « ${session.course.title} »`,
      body: `${cat.name}, ${quantity} par étudiant, avant le ${formatDateTime(deadline, TZ)}.`,
      link: `/materiel/emprunter?besoin=${sessionId}.${categoryId}`,
    });
    let warning: string | null = null;
    if (!f.enough) {
      warning = `Stock insuffisant pour ${studentIds.length} étudiant(s) : ${f.available} exemplaire(s) en service pour ${f.required} demandé(s). Le gestionnaire est prévenu.`;
      await notifyUsers(tx, ctx.organizationId, await managerIds(tx, ctx.organizationId), {
        title: "Stock insuffisant pour un besoin de cours",
        body: `${cat.name} pour « ${session.course.title} » : ${f.available} disponible(s), ${f.required} demandé(s).`,
        link: "/materiel/gestion",
      });
    }
    return { ok: true, warning, required: f.required, available: f.available };
  });
  if (result.ok) refresh();
  return result;
}

export async function removeNeedAction(sessionId: unknown, categoryId: unknown): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isTeacher(ctx) && !isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const sid = asString(sessionId, 64);
  const cid = asString(categoryId, 64);
  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const key = needKey(sid, cid);
    const row = await tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, key }, select: { id: true, value: true } });
    if (!row) return fail("Ce besoin n’existe plus.", "notfound");
    const author = (row.value as { declaredById?: unknown } | null)?.declaredById;
    if (author !== ctx.userId && !isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
    await tx.organizationSetting.delete({ where: { id: row.id } });
    await audit(tx, ctx, "need.remove", "Session", sid, { categoryId: cid });
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

/** Relance en un clic des étudiants du groupe qui n'ont pas encore emprunté pour la séance. */
export async function remindStudentsAction(sessionId: unknown, categoryId: unknown): Promise<ActionResult<{ reminded: number }>> {
  const ctx = await getContext();
  if (!isTeacher(ctx) && !isManager(ctx)) return fail(NOT_ALLOWED, "forbidden");
  const sid = asString(sessionId, 64);
  const cid = asString(categoryId, 64);
  const result = await inTenant(ctx, async (tx): Promise<ActionResult<{ reminded: number }>> => {
    const session = await tx.session.findFirst({
      where: { id: sid, organizationId: ctx.organizationId, ...(isManager(ctx) ? {} : { teachers: { some: { teacherId: ctx.userId } } }) },
      select: { id: true, startsAt: true, course: { select: { title: true } }, groups: { select: { groupId: true } } },
    });
    if (!session) return fail("Séance introuvable.", "notfound");
    const need = await tx.organizationSetting.findFirst({ where: { organizationId: ctx.organizationId, key: needKey(sid, cid) }, select: { id: true } });
    if (!need) return fail("Aucun besoin déclaré pour cette séance.", "notfound");
    const members = await tx.enrollmentGroup.findMany({
      where: { organizationId: ctx.organizationId, groupId: { in: session.groups.map((g) => g.groupId) }, enrollment: { status: "INSCRIT" } },
      select: { enrollment: { select: { studentId: true } } },
    });
    const studentIds = [...new Set(members.map((m) => m.enrollment.studentId))];
    const done = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, sessionId: sid, borrowerId: { in: studentIds }, NOT: { status: "REFUSE" } },
      select: { borrowerId: true },
    });
    const doneIds = new Set(done.map((d) => d.borrowerId));
    const todo = studentIds.filter((s) => !doneIds.has(s));
    await notifyUsers(tx, ctx.organizationId, todo, {
      title: `Rappel : matériel à emprunter pour « ${session.course.title} »`,
      link: `/materiel/emprunter?besoin=${sid}.${cid}`,
    });
    await audit(tx, ctx, "need.remind", "Session", sid, { categoryId: cid, reminded: todo.length });
    return { ok: true, reminded: todo.length };
  });
  if (result.ok) refresh();
  return result;
}
