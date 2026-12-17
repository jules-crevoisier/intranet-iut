import "server-only";
import type { Prisma, TenantTx } from "@nexus/db";
import { inTenant, type ServerContext } from "@/server/context";
import { isManager, sessionScope } from "./access";
import { dayAvailability, type BusySpan, type DayAvailability } from "./availability";
import { toNeed, type Need } from "./needs";
import { placeOf, ROOM_SELECT, type Place } from "./place";
import {
  ACTIVE_STATUSES,
  busyInterval,
  effectiveStatus,
  firstPossibleStart,
  isFree,
  itemType,
  parseWindows,
  suggestAroundSession,
  type CategoryRule,
  type Closure,
} from "./rules";
import { isOperable } from "./states";
import { DEFAULT_TZ, addDaysKey, dateKeyToUtc, formatDateTime, zonedParts } from "./tz";

export const TZ = DEFAULT_TZ;
const DAY = 86_400_000;

export interface ItemInfo {
  id: string;
  categoryId: string;
  label: string;
  inventoryNumber: string;
  note: string | null;
  condition: string;
  status: string;
  accessories: string[];
  operable: boolean;
}

export interface CategoryInfo {
  id: string;
  name: string;
  description: string | null;
  photoUrl: string | null;
  /** Familles avec lesquelles ces articles s'empruntent obligatoirement (vide : empruntables seuls). */
  companionCategoryIds: string[];
  departmentId: string | null;
  /** Lieu de retrait de la famille (salle et/ou précision). */
  place: Place;
  rule: CategoryRule | null;
  items: ItemInfo[];
}

export interface Span extends BusySpan {
  loanId: string;
  status: string;
}

export async function loadBlockedItemIds(tx: TenantTx, organizationId: string): Promise<Set<string>> {
  const rows = await tx.equipmentIncident.findMany({
    where: { organizationId, status: { in: ["OUVERT", "EN_REPARATION"] }, kind: { in: ["PANNE", "PERTE", "VOL"] } },
    select: { itemId: true },
  });
  return new Set(rows.map((r) => r.itemId));
}

/** Familles visibles pour l'utilisateur (département autorisé), règles de prêt et exemplaires. */
export async function loadCatalog(tx: TenantTx, ctx: ServerContext): Promise<CategoryInfo[]> {
  const blocked = await loadBlockedItemIds(tx, ctx.organizationId);
  const cats = await tx.equipmentCategory.findMany({
    where: {
      organizationId: ctx.organizationId,
      ...(isManager(ctx) ? {} : { OR: [{ departmentId: null }, { departmentId: ctx.scopeId }] }),
    },
    include: { loanRule: true, pickupRoom: ROOM_SELECT, items: { orderBy: { inventoryNumber: "asc" } } },
    orderBy: { name: "asc" },
  });
  return cats.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    photoUrl: c.photoUrl,
    companionCategoryIds: c.companionCategoryIds,
    departmentId: c.departmentId,
    place: placeOf(c),
    rule: c.loanRule
      ? {
          categoryId: c.id,
          categoryName: c.name,
          maxDurationHours: c.loanRule.maxDurationHours,
          minNoticeHours: c.loanRule.minNoticeHours,
          windows: parseWindows(c.loanRule.allowedWindows),
          maxItemsPerLoan: c.loanRule.maxItemsPerLoan,
          maxItemsPerType: c.loanRule.maxItemsPerType,
          bookingUnit: c.loanRule.bookingUnit,
          requiresValidation: c.loanRule.requiresValidation,
        }
      : null,
    items: c.items.map((i) => ({
      id: i.id,
      categoryId: i.categoryId,
      label: i.label,
      inventoryNumber: i.inventoryNumber,
      note: i.note,
      condition: i.condition,
      status: i.status,
      accessories: i.accessories,
      operable: isOperable(i) && !blocked.has(i.id),
    })),
  }));
}

/** Plages occupées par élément sur [from, to]. */
export async function loadBusy(
  tx: TenantTx,
  organizationId: string,
  now: Date,
  from: Date,
  to: Date,
  itemIds?: string[],
): Promise<Map<string, Span[]>> {
  const rows = await tx.loanItem.findMany({
    where: {
      organizationId,
      ...(itemIds ? { itemId: { in: itemIds } } : {}),
      loan: {
        status: { in: [...ACTIVE_STATUSES] },
        plannedStart: { lt: to },
        OR: [{ plannedEnd: { gt: from } }, { status: { in: ["SORTI", "EN_RETARD"] } }],
      },
    },
    select: { itemId: true, loan: { select: { id: true, status: true, plannedStart: true, plannedEnd: true } } },
  });
  const map = new Map<string, Span[]>();
  for (const r of rows) {
    const iv = busyInterval(r.loan, now);
    const list = map.get(r.itemId) ?? [];
    list.push({ ...iv, pending: r.loan.status === "DEMANDE", loanId: r.loan.id, status: r.loan.status });
    map.set(r.itemId, list);
  }
  return map;
}

function dateOnlyKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Fermetures (fermeture, vacances, férié) applicables entre deux clés AAAA-MM-JJ. */
export async function loadClosures(tx: TenantTx, ctx: ServerContext, fromKey: string, toKey: string): Promise<Closure[]> {
  const rows = await tx.calendarEvent.findMany({
    where: {
      organizationId: ctx.organizationId,
      kind: { in: ["FERMETURE", "VACANCES", "FERIE"] },
      endsOn: { gte: new Date(`${fromKey}T00:00:00Z`) },
      startsOn: { lte: new Date(`${toKey}T00:00:00Z`) },
      groupId: null,
      OR: [{ scopeId: null }, { scopeId: ctx.scopeId }],
    },
    select: { title: true, kind: true, startsOn: true, endsOn: true },
    orderBy: { startsOn: "asc" },
  });
  return rows.map((r) => ({ title: r.title, kind: r.kind, startsOn: dateOnlyKey(r.startsOn), endsOn: dateOnlyKey(r.endsOn) }));
}

function normalize(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Date à partir de laquelle un exemplaire est de nouveau libre (enchaînement des plages occupées). */
function freeFrom(spans: Span[], now: Date): Date {
  let t = now;
  for (const s of [...spans].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    if (s.start <= t && s.end > t) t = s.end;
  }
  return t;
}

export interface CatalogueEntry {
  id: string;
  name: string;
  description: string | null;
  rule: CategoryRule | null;
  total: number;
  availableNow: number;
  availableOnDay: number | null;
  unavailableText: string | null;
  sampleItems: string[];
  photoUrl: string | null;
  /** Noms des familles avec lesquelles ces articles s'empruntent obligatoirement. */
  companions: string[];
}

export async function getCatalogue(ctx: ServerContext, f: { q?: string; categoryId?: string; day?: string }) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const all = await loadCatalog(tx, ctx);
    const todayKey = zonedParts(now, TZ).dateKey;
    const day = f.day && /^\d{4}-\d{2}-\d{2}$/.test(f.day) ? f.day : undefined;
    const horizon = new Date(now.getTime() + 75 * DAY);
    const busy = await loadBusy(tx, ctx.organizationId, now, now, day ? new Date(Math.max(horizon.getTime(), dateKeyToUtc(addDaysKey(day, 1), 0, TZ).getTime())) : horizon);
    const closures = day ? await loadClosures(tx, ctx, todayKey, day) : [];
    const q = f.q ? normalize(f.q.trim()) : "";

    const entries: CatalogueEntry[] = [];
    for (const c of all) {
      if (f.categoryId && c.id !== f.categoryId) continue;
      if (q) {
        const hay = normalize([c.name, c.description ?? "", ...c.items.flatMap((i) => [i.label, i.inventoryNumber, i.note ?? ""])].join(" "));
        if (!hay.includes(q)) continue;
      }
      const operable = c.items.filter((i) => i.operable);
      const free = operable.filter((i) => isFree(busy.get(i.id) ?? [], { start: now, end: new Date(now.getTime() + 1) }));
      let availableOnDay: number | null = null;
      if (day) {
        const a = dayAvailability(day, c.rule?.windows ?? [], closures, operable.map((i) => busy.get(i.id) ?? []), TZ);
        availableOnDay = a.free;
        if (a.free === 0) continue;
      }
      let unavailableText: string | null = null;
      if (free.length === 0) {
        if (operable.length === 0) unavailableText = "Indisponible : aucun exemplaire en service.";
        else {
          const back = new Date(Math.min(...operable.map((i) => freeFrom(busy.get(i.id) ?? [], now).getTime())));
          unavailableText = `Indisponible jusqu’au ${formatDateTime(back, TZ)}.`;
        }
      }
      entries.push({
        id: c.id,
        name: c.name,
        description: c.description,
        rule: c.rule,
        total: operable.length,
        availableNow: free.length,
        availableOnDay,
        unavailableText,
        sampleItems: c.items.slice(0, 3).map((i) => i.label),
        photoUrl: c.photoUrl,
        companions: c.companionCategoryIds.map((x) => all.find((o) => o.id === x)?.name).filter((n): n is string => !!n),
      });
    }
    return { entries, categories: all.map((c) => ({ id: c.id, label: c.name })), todayKey };
  });
}

export async function getFamily(ctx: ServerContext, id: string) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const cat = (await loadCatalog(tx, ctx)).find((c) => c.id === id);
    if (!cat) return null;
    const todayKey = zonedParts(now, TZ).dateKey;
    const DAYS = 21;
    const endKey = addDaysKey(todayKey, DAYS);
    const operable = cat.items.filter((i) => i.operable);
    const busy = await loadBusy(tx, ctx.organizationId, now, now, dateKeyToUtc(endKey, 0, TZ), cat.items.map((i) => i.id));
    const closures = await loadClosures(tx, ctx, todayKey, endKey);
    const days: DayAvailability[] = Array.from({ length: DAYS }, (_, i) => {
      const key = addDaysKey(todayKey, i);
      return dayAvailability(key, cat.rule?.windows ?? [], closures, operable.map((it) => busy.get(it.id) ?? []), TZ);
    });
    const incidents = await tx.equipmentIncident.findMany({
      where: { organizationId: ctx.organizationId, itemId: { in: cat.items.map((i) => i.id) }, status: { in: ["OUVERT", "EN_REPARATION"] } },
      select: { itemId: true, kind: true },
    });
    return { cat, days, incidents, place: cat.place, todayKey };
  });
}

/* ----------------------------- Assistant d'emprunt ----------------------------- */

export interface WizardItem {
  id: string;
  label: string;
  inventoryNumber: string;
  note: string | null;
  condition: string;
  accessories: string[];
  busy: { start: string; end: string; pending: boolean }[];
}

export interface WizardCategory {
  id: string;
  name: string;
  description: string | null;
  photoUrl: string | null;
  companionCategoryIds: string[];
  rule: CategoryRule;
  place: Place;
  items: WizardItem[];
}

export interface WizardData {
  nowIso: string;
  categories: WizardCategory[];
  closures: Closure[];
  overdueLoanId: string | null;
  need: { id: string; sessionId: string; label: string; quantity: number; deadline: string; sessionStart: string; instruction: string } | null;
  preselectedItemIds: string[];
  preset: { start: string; end: string } | null;
}

export async function getWizardData(ctx: ServerContext, opts: { needId?: string; categoryId?: string }): Promise<WizardData> {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const todayKey = zonedParts(now, TZ).dateKey;
    const horizon = new Date(now.getTime() + 100 * DAY);
    const catalog = (await loadCatalog(tx, ctx)).filter((c) => c.rule && c.items.some((i) => i.operable));
    const busy = await loadBusy(tx, ctx.organizationId, now, now, horizon);
    const closures = await loadClosures(tx, ctx, todayKey, addDaysKey(todayKey, 100));

    const late = await tx.loan.findFirst({
      where: {
        organizationId: ctx.organizationId,
        borrowerId: ctx.userId,
        OR: [{ status: "EN_RETARD" }, { status: "SORTI", plannedEnd: { lt: now } }],
      },
      select: { id: true },
    });

    // Les appareils d'abord, les accessoires qui les accompagnent ensuite.
    catalog.sort((a, b) => Number(a.companionCategoryIds.length > 0) - Number(b.companionCategoryIds.length > 0));
    const categories: WizardCategory[] = catalog.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      photoUrl: c.photoUrl,
      companionCategoryIds: c.companionCategoryIds,
      rule: c.rule as CategoryRule,
      place: c.place,
      items: c.items
        .filter((i) => i.operable)
        .map((i) => ({
          id: i.id,
          label: i.label,
          inventoryNumber: i.inventoryNumber,
          note: i.note,
          condition: i.condition,
          accessories: i.accessories,
          busy: (busy.get(i.id) ?? []).map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString(), pending: b.pending })),
        })),
    }));

    let need: WizardData["need"] = null;
    let preset: WizardData["preset"] = null;
    let preselected: string[] = [];
    const myGroups = opts.needId
      ? await tx.enrollmentGroup.findMany({
          where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId, status: "INSCRIT" } },
          select: { groupId: true },
        })
      : [];
    const needRow = opts.needId
      ? await tx.courseEquipmentNeed.findFirst({
          where: {
            id: opts.needId,
            organizationId: ctx.organizationId,
            // Un étudiant ne voit que les besoins des séances de ses groupes.
            session: {
              status: { not: "ANNULEE" },
              groups: { some: { groupId: { in: myGroups.map((g) => g.groupId) } } },
            },
          },
          include: { session: { select: { id: true, startsAt: true, endsAt: true, course: { select: { title: true } } } } },
        })
      : null;
    if (needRow) {
      const n = toNeed(needRow);
      const cat = categories.find((c) => c.id === n.categoryId);
      const session = needRow.session;
      if (cat) {
        need = {
          id: n.id,
          sessionId: session.id,
          label: `${cat.name} pour « ${session.course.title} »`,
          quantity: n.quantity,
          deadline: n.deadline,
          sessionStart: session.startsAt.toISOString(),
          instruction: n.instruction,
        };
        const slot = suggestAroundSession({ sessionStart: session.startsAt, sessionEnd: session.endsAt, now, rules: [cat.rule], closures, tz: TZ });
        const pickFrom = (free: typeof cat.items) => {
          const perType = new Map<string, number>();
          const out: string[] = [];
          for (const it of free) {
            if (out.length >= Math.min(n.quantity, cat.rule.maxItemsPerLoan)) break;
            const t = itemType(it.label);
            if (cat.rule.maxItemsPerType !== null && (perType.get(t) ?? 0) >= cat.rule.maxItemsPerType) continue;
            perType.set(t, (perType.get(t) ?? 0) + 1);
            out.push(it.id);
          }
          return out;
        };
        if (slot) {
          preset = { start: slot.start.toISOString(), end: slot.end.toISOString() };
          preselected = pickFrom(cat.items.filter((it) => isFree(it.busy.map((b) => ({ start: new Date(b.start), end: new Date(b.end) })), slot)));
        } else {
          const first = firstPossibleStart(now, [cat.rule], closures, TZ);
          if (first) preset = { start: first.toISOString(), end: new Date(first.getTime() + 3_600_000).toISOString() };
        }
      }
    } else if (opts.categoryId) {
      const cat = categories.find((c) => c.id === opts.categoryId);
      if (cat) {
        const first = firstPossibleStart(now, [cat.rule], closures, TZ);
        if (first) preset = { start: first.toISOString(), end: new Date(first.getTime() + 2 * 3_600_000).toISOString() };
      }
    }

    return { nowIso: now.toISOString(), categories, closures, overdueLoanId: late?.id ?? null, need, preselectedItemIds: preselected, preset };
  });
}

/* ----------------------------- Emprunts ----------------------------- */

const loanInclude = {
  items: { include: { item: { select: { id: true, label: true, inventoryNumber: true, accessories: true, category: { select: { id: true, name: true } } } } } },
  borrower: { select: { firstName: true, lastName: true } },
  session: { select: { id: true, startsAt: true, endsAt: true, course: { select: { title: true } } } },
  pickupRoom: ROOM_SELECT,
} as const;

export async function getMyLoans(ctx: ServerContext) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const loans = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, borrowerId: ctx.userId },
      include: loanInclude,
      orderBy: { plannedStart: "desc" },
    });
    const rows = loans.map((l) => ({ ...l, effective: effectiveStatus(l.status, l.plannedEnd, now), place: placeOf(l) }));
    const enCours = rows.filter((l) => l.effective === "SORTI" || l.effective === "EN_RETARD");
    const aVenir = rows.filter((l) => l.effective === "DEMANDE" || l.effective === "VALIDE").reverse();
    const historique = rows.filter((l) => l.effective === "RENDU" || l.effective === "REFUSE" || l.effective === "ANNULE");
    return { enCours, aVenir, historique, open: enCours.length + aVenir.length, now };
  });
}

/** Nombre d'emprunts actifs (en cours + à venir) : source unique du compteur d'accueil. */
export async function countMyOpenLoans(ctx: ServerContext): Promise<number> {
  return inTenant(ctx, (tx) =>
    tx.loan.count({ where: { organizationId: ctx.organizationId, borrowerId: ctx.userId, status: { in: ["DEMANDE", "VALIDE", "SORTI", "EN_RETARD"] } } }),
  );
}

export async function getLoan(ctx: ServerContext, id: string) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const loan = await tx.loan.findFirst({
      where: { id, organizationId: ctx.organizationId, ...(isManager(ctx) ? {} : { borrowerId: ctx.userId }) },
      include: { ...loanInclude, validatedBy: { select: { firstName: true, lastName: true } }, incidents: { select: { id: true, kind: true, status: true, description: true, itemId: true } } },
    });
    if (!loan) return null;
    const history = await tx.auditLog.findMany({
      where: { organizationId: ctx.organizationId, entityType: "Loan", entityId: id },
      include: { actor: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "asc" },
    });
    return {
      loan,
      history,
      place: placeOf(loan),
      effective: effectiveStatus(loan.status, loan.plannedEnd, now),
      withReserves: loan.items.some((i) => i.returnCondition === "DEGRADE" || i.returnCondition === "HORS_SERVICE"),
      now,
    };
  });
}

/* ----------------------------- Besoins de cours ----------------------------- */

export interface NeedRow extends Need {
  categoryName: string;
  sessionTitle: string;
  sessionStart: Date | null;
  sessionCancelled: boolean;
}

async function loadNeeds(tx: TenantTx, ctx: ServerContext, where: Prisma.CourseEquipmentNeedWhereInput): Promise<NeedRow[]> {
  const rows = await tx.courseEquipmentNeed.findMany({
    where: { organizationId: ctx.organizationId, ...where },
    include: {
      category: { select: { name: true } },
      session: { select: { startsAt: true, status: true, course: { select: { title: true } } } },
    },
    orderBy: { deadline: "asc" },
  });
  return rows.map((r) => ({
    ...toNeed(r),
    categoryName: r.category.name,
    sessionTitle: r.session.course.title,
    sessionStart: r.session.startsAt,
    sessionCancelled: r.session.status === "ANNULEE",
  }));
}

/** Besoins des séances à venir des groupes de l'étudiant. */
export async function getStudentNeeds(ctx: ServerContext) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const groups = await tx.enrollmentGroup.findMany({
      where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId, status: "INSCRIT" } },
      select: { groupId: true },
    });
    const needs = await loadNeeds(tx, ctx, {
      session: { status: "PUBLIEE", startsAt: { gte: now }, groups: { some: { groupId: { in: groups.map((g) => g.groupId) } } } },
    });
    const mine = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, borrowerId: ctx.userId, needId: { in: needs.map((n) => n.id) }, status: { notIn: ["REFUSE", "ANNULE"] } },
      select: { needId: true },
    });
    const done = new Set(mine.map((m) => m.needId));
    return needs.map((n) => ({ ...n, alreadyBorrowed: done.has(n.id) })).sort((a, b) => (a.sessionStart?.getTime() ?? 0) - (b.sessionStart?.getTime() ?? 0));
  });
}

export async function getTeacherSessions(ctx: ServerContext) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const sessions = await tx.session.findMany({
      where: { organizationId: ctx.organizationId, status: "PUBLIEE", startsAt: { gte: now }, ...sessionScope(ctx) },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        kind: true,
        course: { select: { title: true, code: true } },
        room: { select: { name: true } },
        groups: { select: { group: { select: { name: true } } } },
      },
      orderBy: { startsAt: "asc" },
      take: 40,
    });
    const needs = await loadNeeds(tx, ctx, { session: sessionScope(ctx) });
    const orphans = needs.filter((n) => n.sessionCancelled && n.declaredById === ctx.userId);
    const familles = (await loadCatalog(tx, ctx))
      .filter((c) => c.rule)
      .map((c) => ({ id: c.id, name: c.name, total: c.items.filter((i) => i.operable).length }));
    // Matériel déjà réservé par l'enseignant pour chacune de ses séances (prêts « pour la séance »).
    const reservations = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, borrowerId: ctx.userId, sessionId: { in: sessions.map((x) => x.id) }, status: { notIn: ["REFUSE", "ANNULE"] } },
      select: { id: true, sessionId: true, items: { select: { item: { select: { category: { select: { name: true } } } } } } },
    });
    const reserveParSeance = new Map<string, { loanId: string; resume: string }[]>();
    for (const r of reservations) {
      if (!r.sessionId) continue;
      const parFamille = new Map<string, number>();
      for (const it of r.items) parFamille.set(it.item.category.name, (parFamille.get(it.item.category.name) ?? 0) + 1);
      const resume = [...parFamille].map(([n, q]) => `${q} × ${n}`).join(", ");
      reserveParSeance.set(r.sessionId, [...(reserveParSeance.get(r.sessionId) ?? []), { loanId: r.id, resume }]);
    }
    return { sessions, needs, orphans, familles, reserveParSeance };
  });
}

export async function getSessionForNeed(ctx: ServerContext, sessionId: string) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const session = await tx.session.findFirst({
      where: {
        id: sessionId,
        organizationId: ctx.organizationId,
        ...sessionScope(ctx),
      },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        status: true,
        roomId: true,
        course: { select: { title: true, code: true } },
        room: { select: { name: true } },
        groups: { select: { groupId: true, group: { select: { name: true } } } },
      },
    });
    if (!session) return null;
    const groupIds = session.groups.map((g) => g.groupId);
    const members = await tx.enrollmentGroup.findMany({
      where: { organizationId: ctx.organizationId, groupId: { in: groupIds }, enrollment: { status: "INSCRIT" } },
      select: { enrollment: { select: { student: { select: { id: true, firstName: true, lastName: true } } } } },
    });
    const students = [...new Map(members.map((m) => [m.enrollment.student.id, m.enrollment.student])).values()].sort((a, b) =>
      `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, "fr"),
    );
    const needs = await loadNeeds(tx, ctx, { sessionId });
    const catalog = await loadCatalog(tx, ctx);
    const loans = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, sessionId, borrowerId: { in: students.map((s) => s.id) } },
      select: { id: true, borrowerId: true, needId: true, status: true, plannedEnd: true, items: { select: { item: { select: { categoryId: true } } } } },
    });
    return { session, students, needs, catalog, loans, now, isFuture: session.startsAt > now };
  });
}

/* ----------------------------- Gestionnaire ----------------------------- */

export async function syncOverdue(ctx: ServerContext): Promise<number> {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const late = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, status: "SORTI", plannedEnd: { lt: now } },
      select: { id: true, borrowerId: true },
    });
    if (late.length === 0) return 0;
    const managers = await tx.membership.findMany({
      where: { organizationId: ctx.organizationId, role: { in: ["GESTIONNAIRE", "ADMIN"] } },
      select: { userId: true },
      distinct: ["userId"],
    });
    await tx.loan.updateMany({ where: { id: { in: late.map((l) => l.id) }, organizationId: ctx.organizationId }, data: { status: "EN_RETARD" } });
    await tx.auditLog.createMany({
      data: late.map((l) => ({ organizationId: ctx.organizationId, actorId: null, action: "loan.overdue", entityType: "Loan", entityId: l.id, details: { auto: true } })),
    });
    await tx.notification.createMany({
      data: late.flatMap((l) => [
        { organizationId: ctx.organizationId, userId: l.borrowerId, kind: "PRET_MATERIEL" as const, title: "Votre emprunt est en retard", body: "Rapportez le matériel dès que possible.", link: `/materiel/emprunts/${l.id}` },
        ...managers.map((m) => ({ organizationId: ctx.organizationId, userId: m.userId, kind: "PRET_MATERIEL" as const, title: "Un emprunt est en retard", body: null, link: `/materiel/emprunts/${l.id}` })),
      ]),
    });
    return late.length;
  });
}

export async function getQueue(ctx: ServerContext) {
  await syncOverdue(ctx);
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const todayKey = zonedParts(now, TZ).dateKey;
    const endOfToday = dateKeyToUtc(addDaysKey(todayKey, 1), 0, TZ);
    const active = await tx.loan.findMany({
      where: { organizationId: ctx.organizationId, status: { in: ["DEMANDE", "VALIDE", "SORTI", "EN_RETARD"] } },
      include: loanInclude,
      orderBy: { plannedStart: "asc" },
    });
    const rows = active.map((l) => ({ ...l, effective: effectiveStatus(l.status, l.plannedEnd, now) }));

    const toValidate = rows.filter((l) => l.status === "DEMANDE");
    const conflicts = new Map<string, string[]>();
    for (const a of toValidate) {
      for (const b of rows) {
        if (a.id === b.id) continue;
        const shared = a.items.some((ai) => b.items.some((bi) => bi.itemId === ai.itemId));
        if (shared && a.plannedStart < b.plannedEnd && b.plannedStart < a.plannedEnd) {
          conflicts.set(a.id, [...(conflicts.get(a.id) ?? []), b.id]);
        }
      }
    }
    const toHandOut = rows.filter((l) => l.status === "VALIDE" && l.plannedStart < endOfToday);
    const upcoming = rows.filter((l) => l.status === "VALIDE" && l.plannedStart >= endOfToday);
    const expectedReturns = rows.filter((l) => l.effective === "SORTI").sort((a, b) => a.plannedEnd.getTime() - b.plannedEnd.getTime());
    const late = rows.filter((l) => l.effective === "EN_RETARD").sort((a, b) => a.plannedEnd.getTime() - b.plannedEnd.getTime());

    const incidents = await tx.equipmentIncident.findMany({
      where: { organizationId: ctx.organizationId, status: { in: ["OUVERT", "EN_REPARATION"] } },
      include: {
        item: { select: { id: true, label: true, inventoryNumber: true, category: { select: { name: true } } } },
        reportedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    const itemIds = incidents.map((i) => i.itemId);
    const impacted = itemIds.length
      ? await tx.loanItem.findMany({
          where: { organizationId: ctx.organizationId, itemId: { in: itemIds }, loan: { status: { in: ["DEMANDE", "VALIDE"] }, plannedEnd: { gt: now } } },
          select: { itemId: true, loan: { select: { id: true, plannedStart: true, borrower: { select: { firstName: true, lastName: true } } } } },
        })
      : [];
    return { toValidate, conflicts, toHandOut, upcoming, expectedReturns, late, incidents, impacted, now, endOfToday };
  });
}

export async function findLoanByCode(ctx: ServerContext, code: string) {
  const clean = code.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (clean.length < 4) return null;
  return inTenant(ctx, (tx) =>
    tx.loan.findFirst({
      where: { organizationId: ctx.organizationId, id: { endsWith: clean } },
      include: loanInclude,
    }),
  );
}

export async function getInventory(ctx: ServerContext) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const cats = await loadCatalog(tx, ctx);
    const incidents = await tx.equipmentIncident.findMany({
      where: { organizationId: ctx.organizationId },
      include: { item: { select: { label: true, inventoryNumber: true } }, reportedBy: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    const out = await tx.loanItem.findMany({
      where: { organizationId: ctx.organizationId, loan: { status: { in: ["SORTI", "EN_RETARD"] } } },
      select: { itemId: true, loan: { select: { id: true, plannedEnd: true, borrower: { select: { firstName: true, lastName: true } } } } },
    });
    return { cats, incidents, out: new Map(out.map((o) => [o.itemId, o.loan])), now };
  });
}

export async function getPlanning(ctx: ServerContext) {
  return inTenant(ctx, async (tx) => {
    const now = new Date();
    const from = new Date(now.getTime() - 7 * DAY);
    const to = new Date(now.getTime() + 30 * DAY);
    const cats = await loadCatalog(tx, ctx);
    const rows = await tx.loanItem.findMany({
      where: {
        organizationId: ctx.organizationId,
        loan: { status: { in: [...ACTIVE_STATUSES] }, plannedStart: { lt: to }, plannedEnd: { gt: from } },
      },
      select: {
        itemId: true,
        loan: { select: { id: true, status: true, plannedStart: true, plannedEnd: true, borrower: { select: { firstName: true, lastName: true } } } },
      },
    });
    const byItem = new Map<string, typeof rows>();
    for (const r of rows) byItem.set(r.itemId, [...(byItem.get(r.itemId) ?? []), r]);
    return { cats, byItem, now };
  });
}
