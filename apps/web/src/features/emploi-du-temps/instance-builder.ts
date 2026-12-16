import "server-only";
import { createHash } from "node:crypto";
import type { TenantTx } from "@nexus/db";
import { addDays, formatClock, formatTime, parisParts, parisToInstant, weekdayOf, weekStart } from "./dates";
import type { Contrainte, Instance, Options, Placement, Seance, Solution } from "./solver-client";

/** Entrée par défaut quand l'établissement n'a pas défini de créneaux (OrganizationSetting « timeSlots »). */
const DEFAULT_SLOTS = [
  { label: "M1", start: 480, end: 570 },
  { label: "M2", start: 585, end: 675 },
  { label: "M3", start: 690, end: 780 },
  { label: "A1", start: 840, end: 930 },
  { label: "A2", start: 945, end: 1035 },
];
const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];
const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

export type Slot = { label: string; start: number; end: number };

interface Common {
  slots: Slot[];
  weeks: { numero: number; lundi: string }[];
  groups: { id: string; name: string; parentId: string | null; kind: string; programId: string; headcount: number }[];
  rooms: { id: string; name: string; capacity: number; type: string; equipment: string[]; accessiblePmr: boolean }[];
  closedDays: { date: string; motif: string }[];
  enterprise: { groupId: string; dates: string[] }[];
  period: { code: string; startsOn: string; endsOn: string };
}

export async function loadSlots(tx: TenantTx, org: string, departmentId: string): Promise<Slot[]> {
  const setting = await tx.organizationSetting.findFirst({ where: { organizationId: org, key: "timeSlots", scopeId: { in: [departmentId, org] } }, orderBy: { createdAt: "desc" } });
  return readSlots(setting?.value);
}

function readSlots(value: unknown): Slot[] {
  if (!Array.isArray(value)) return DEFAULT_SLOTS;
  const out = value
    .map((v) => v as Partial<Slot>)
    .filter((v): v is Slot => typeof v?.start === "number" && typeof v?.end === "number" && typeof v?.label === "string")
    .sort((a, b) => a.start - b.start);
  return out.length ? out : DEFAULT_SLOTS;
}

async function loadCommon(tx: TenantTx, org: string, departmentId: string, periodId: string): Promise<Common> {
  const period = await tx.period.findFirst({ where: { id: periodId, organizationId: org } });
  if (!period) throw new Error("Semestre introuvable.");
  const [setting, groups, counts, roomLinks, events] = await Promise.all([
    tx.organizationSetting.findFirst({ where: { organizationId: org, key: "timeSlots", scopeId: { in: [departmentId, org] } }, orderBy: { createdAt: "desc" } }),
    tx.group.findMany({ where: { organizationId: org, departmentId, academicYearId: period.academicYearId } }),
    tx.enrollmentGroup.groupBy({ by: ["groupId"], where: { organizationId: org }, _count: { _all: true } }),
    tx.roomDepartment.findMany({ where: { organizationId: org, departmentId }, select: { roomId: true } }),
    tx.calendarEvent.findMany({ where: { organizationId: org, academicYearId: period.academicYearId } }),
  ]);
  const roomIds = roomLinks.map((r) => r.roomId);
  const rooms = await tx.room.findMany({ where: { organizationId: org, active: true, ...(roomIds.length ? { id: { in: roomIds } } : {}) }, orderBy: { code: "asc" } });
  const count = new Map(counts.map((c) => [c.groupId, c._count._all]));
  const startsOn = dateOnly(period.startsOn);
  const endsOn = dateOnly(period.endsOn);
  const weeks: Common["weeks"] = [];
  for (let m = weekStart(startsOn), i = 1; m <= endsOn; m = addDays(m, 7), i++) weeks.push({ numero: i, lundi: m });

  const closedDays: Common["closedDays"] = [];
  const enterprise: Common["enterprise"] = [];
  for (const ev of events) {
    const from = dateOnly(ev.startsOn);
    const to = dateOnly(ev.endsOn);
    const dates: string[] = [];
    for (let d = from; d <= to && dates.length < 400; d = addDays(d, 1)) dates.push(d);
    if (ev.kind === "SEMAINE_ENTREPRISE") {
      if (ev.groupId) enterprise.push({ groupId: ev.groupId, dates });
    } else if (ev.blocksSessions && !ev.groupId) {
      for (const d of dates) closedDays.push({ date: d, motif: ev.title });
    }
  }
  return {
    slots: readSlots(setting?.value),
    weeks,
    groups: groups.map((g) => ({ id: g.id, name: g.name, parentId: g.parentId, kind: g.kind, programId: g.programId, headcount: count.get(g.id) ?? 0 })),
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, capacity: r.capacity, type: r.type, equipment: r.equipment, accessiblePmr: r.accessiblePmr })),
    closedDays,
    enterprise,
    period: { code: period.code, startsOn, endsOn },
  };
}

function baseInstance(c: Common, nom: string, options: Options): Instance {
  const ids = new Set(c.groups.map((g) => g.id));
  return {
    nom,
    grille: {
      jours: DAY_NAMES,
      creneaux: c.slots.map((s, i) => ({ id: `${s.label || `C${i + 1}`}`, debut: formatClock(s.start), fin: formatClock(s.end) })),
      // Coupure déjeuner : entre le dernier créneau du matin (fin avant 13 h 30) et le premier de l'après-midi.
      coupures: c.slots.flatMap((s, i) => (c.slots[i + 1] && s.end <= 810 && c.slots[i + 1]!.start >= 810 ? [i] : [])),
    },
    calendrier: {
      semaines: c.weeks.map((w) => ({ numero: w.numero, lundi: w.lundi, libelle: `Semaine ${w.numero} du semestre` })),
      jours_fermes: c.closedDays.map((d) => ({ date: d.date, motif: d.motif })),
    },
    enseignants: [],
    groupes: c.groups.map((g) => ({
      id: g.id,
      libelle: g.name,
      parent: g.parentId && ids.has(g.parentId) ? g.parentId : null,
      effectif: g.headcount,
      niveau: g.kind.toLowerCase(),
    })),
    salles: c.rooms.map((r) => ({ id: r.id, libelle: r.name, capacite: Math.max(1, r.capacity), type: r.type, equipements: r.equipment, accessible: r.accessiblePmr })),
    seances: [],
    contraintes: [{ type: "non_chevauchement", id: "non-chevauchement", libelle: "Un enseignant, un groupe et une salle à un seul endroit à la fois", severite: "dure" }],
    options,
  };
}

/** Créneaux de la grille touchés par une plage horaire (minutes depuis minuit). */
function slotsOverlapping(slots: Slot[], start: number | null, end: number | null): number[] {
  if (start == null || end == null) return slots.map((_, i) => i);
  return slots.flatMap((s, i) => (s.start < end && start < s.end ? [i] : []));
}

/** Contraintes d'enseignants acceptées uniquement (EDT-CA-05) ; les autres sont listées comme non prises en compte. */
async function teacherConstraints(tx: TenantTx, org: string, departmentId: string, periodId: string, c: Common): Promise<{ list: Contrainte[]; ignored: string[] }> {
  const rows = await tx.teacherConstraint.findMany({
    where: { organizationId: org, departmentId, OR: [{ periodId }, { periodId: null }] },
    include: { teacher: { select: { firstName: true, lastName: true } } },
  });
  const list: Contrainte[] = [];
  const ignored: string[] = [];
  const slotMinutes = Math.max(1, c.slots[0] ? c.slots[0].end - c.slots[0].start : 90);
  for (const r of rows) {
    const who = fullName(r.teacher);
    const accepted = r.status === "ACCEPTEE_DURE" || r.status === "ACCEPTEE_PREFERENCE";
    if (!accepted) {
      if (r.status === "SOUMISE" || r.status === "BROUILLON") ignored.push(`${who} : contrainte « ${r.kind} » non décidée, non prise en compte`);
      continue;
    }
    const severite = r.status === "ACCEPTEE_DURE" ? "dure" : "souple";
    const poids = severite === "dure" ? 1 : Math.max(1, r.weight) * 10;
    const cible = { genre: "enseignant" as const, ids: [r.teacherId] };
    if (r.kind === "MAX_HEURES_JOUR" && r.value != null) {
      list.push({ type: "plafond_journalier", id: `ec-${r.id}`, libelle: `${who} : au plus ${r.value} h par jour`, severite, poids, cible, max_creneaux: Math.max(0, Math.floor((r.value * 60) / slotMinutes)) });
    } else if (r.kind === "INDISPONIBILITE" || r.kind === "PAS_DE_COURS_TARDIF") {
      const creneaux = slotsOverlapping(c.slots, r.startMinute, r.endMinute);
      const jours = r.weekdays.length ? r.weekdays.filter((d) => d <= DAY_NAMES.length).map((d) => d - 1) : null;
      const dates: string[] = [];
      if (r.recurrence === "PONCTUELLE" && r.startsOn) {
        const to = r.endsOn ? dateOnly(r.endsOn) : dateOnly(r.startsOn);
        for (let d = dateOnly(r.startsOn); d <= to && dates.length < 60; d = addDays(d, 1)) dates.push(d);
      }
      list.push({
        type: "indisponibilite",
        id: `ec-${r.id}`,
        libelle: `${who} : indisponible${r.startMinute != null ? ` de ${formatTime(r.startMinute)} à ${formatTime(r.endMinute ?? r.startMinute)}` : ""}`,
        severite,
        poids,
        cible,
        plages: [dates.length ? { dates, creneaux } : { jours, creneaux }],
      });
    } else {
      ignored.push(`${who} : contrainte « ${r.kind} » acceptée mais non traduite en règle du solveur`);
    }
  }
  return { list, ignored };
}

/** Indisponibilité des groupes en semaine d'entreprise (alternance). */
function enterpriseConstraints(c: Common): Contrainte[] {
  const children = new Map<string, string[]>();
  for (const g of c.groups) if (g.parentId) children.set(g.parentId, [...(children.get(g.parentId) ?? []), g.id]);
  return c.enterprise.map((e, i) => {
    const ids: string[] = [];
    const stack = [e.groupId];
    while (stack.length) {
      const id = stack.pop()!;
      ids.push(id);
      stack.push(...(children.get(id) ?? []));
    }
    return { type: "indisponibilite", id: `entreprise-${i + 1}`, libelle: "Semaine en entreprise", severite: "dure", cible: { genre: "groupe", ids }, plages: [{ dates: e.dates }] };
  });
}

export function fingerprint(instance: Instance): string {
  return createHash("sha256").update(JSON.stringify(instance)).digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------- Génération

export interface SeanceMeta {
  courseId: string;
  kind: string;
  groupId: string;
  teacherId: string | null;
  duree: number;
}

export interface GenerationInstance {
  instance: Instance;
  meta: Map<string, SeanceMeta>;
  ignored: string[];
  common: Common;
}

export async function buildGenerationInstance(
  tx: TenantTx,
  org: string,
  args: { departmentId: string; periodId: string; options: Options },
): Promise<GenerationInstance> {
  const c = await loadCommon(tx, org, args.departmentId, args.periodId);
  const instance = baseInstance(c, `Département ${args.departmentId}, semestre ${c.period.code}`, args.options);
  const courses = await tx.course.findMany({
    where: { organizationId: org, departmentId: args.departmentId, periodId: args.periodId, status: "VALIDE" },
    include: { staff: true, requirements: true },
    orderBy: { code: "asc" },
  });
  const slotMinutes = Math.max(1, c.slots[0] ? c.slots[0].end - c.slots[0].start : 90);
  const meta = new Map<string, SeanceMeta>();
  const seances: Seance[] = [];
  const teacherIds = new Set<string>();
  for (const course of courses) {
    const duree = Math.max(1, Math.min(c.slots.length, Math.ceil(course.sessionMinutes / slotMinutes)));
    const groupsOfProgram = c.groups.filter((g) => g.programId === course.programId);
    const plan: { kind: "CM" | "TD" | "TP"; hours: number; groups: typeof groupsOfProgram }[] = [
      { kind: "CM", hours: course.hoursCm, groups: groupsOfProgram.filter((g) => g.kind === "PROMOTION") },
      { kind: "TD", hours: course.hoursTd, groups: groupsOfProgram.filter((g) => g.kind === "TD") },
      { kind: "TP", hours: course.hoursTp, groups: groupsOfProgram.filter((g) => g.kind === "TP") },
    ];
    for (const { kind, hours, groups } of plan) {
      if (hours <= 0) continue;
      const count = Math.min(20, Math.max(1, Math.round((hours * 60) / course.sessionMinutes)));
      const staff = course.staff.filter((s) => (kind === "CM" ? s.hoursCm : kind === "TD" ? s.hoursTd : s.hoursTp) > 0);
      const pool = staff.length ? staff : course.staff.filter((s) => s.lead);
      const req = course.requirements.find((r) => r.sessionKind === kind);
      groups.forEach((g, gi) => {
        const teacher = pool.length ? pool[gi % pool.length]!.teacherId : null;
        if (teacher) teacherIds.add(teacher);
        for (let n = 1; n <= count; n++) {
          const id = `${course.id}|${kind}|${g.id}|${n}`;
          meta.set(id, { courseId: course.id, kind, groupId: g.id, teacherId: teacher, duree });
          seances.push({
            id,
            matiere: course.code,
            type: kind,
            duree,
            groupes: [g.id],
            enseignants: teacher ? [teacher] : [],
            progression: { suite: `${course.id}|${kind}|${g.id}`, rang: n },
            numero: n,
            salle: { sans_salle: false, type: req?.roomType ?? null, equipements: req?.equipment ?? [], accessible: false },
          });
        }
      });
    }
  }
  const users = await tx.user.findMany({ where: { organizationId: org, id: { in: [...teacherIds] } }, select: { id: true, firstName: true, lastName: true } });
  instance.enseignants = users.map((u) => ({ id: u.id, libelle: fullName(u) }));
  instance.seances = seances;
  const tc = await teacherConstraints(tx, org, args.departmentId, args.periodId, c);
  instance.contraintes.push(...tc.list, ...enterpriseConstraints(c));
  return { instance, meta, ignored: tc.ignored, common: c };
}

/** Instants de début et de fin d'un placement du service. */
export function placementTimes(c: Pick<Common, "slots" | "weeks">, p: Placement, duree: number): { start: Date; end: Date } | null {
  const week = c.weeks.find((w) => w.numero === p.semaine);
  const first = c.slots[p.creneau];
  const last = c.slots[p.creneau + duree - 1];
  if (!week || !first || !last) return null;
  const ymd = addDays(week.lundi, p.jour);
  return { start: parisToInstant(ymd, first.start), end: parisToInstant(ymd, last.end) };
}

// ---------------------------------------------------------------- Vérification d'un brouillon existant

export interface DraftInstance {
  instance: Instance;
  solution: Solution;
  /** Séances qui ne tombent pas sur la grille (heure, jour ou semaine hors grille) : elles ne sont pas transmises. */
  offGrid: { id: string; label: string }[];
  labels: Map<string, string>;
  ignored: string[];
}

export async function buildDraftInstance(tx: TenantTx, org: string, draftId: string): Promise<DraftInstance> {
  const draft = await tx.timetableDraft.findFirst({ where: { id: draftId, organizationId: org } });
  if (!draft) throw new Error("Brouillon introuvable.");
  const c = await loadCommon(tx, org, draft.departmentId, draft.periodId);
  const instance = baseInstance(c, `Brouillon version ${draft.version}`, { mode: "pondere", temps_max_s: 30, graine: draft.seed, workers: 1 });
  const sessions = await tx.session.findMany({
    where: { organizationId: org, draftId, status: { not: "ANNULEE" } },
    include: { course: { select: { code: true, title: true } }, groups: { select: { groupId: true } }, teachers: { select: { teacherId: true } } },
    orderBy: { startsAt: "asc" },
  });
  const seances: Seance[] = [];
  const placements: Placement[] = [];
  const offGrid: DraftInstance["offGrid"] = [];
  const labels = new Map<string, string>();
  const teacherIds = new Set<string>();
  for (const s of sessions) {
    const label = `${s.course.title}, ${s.kind}`;
    labels.set(s.id, label);
    const a = parisParts(s.startsAt);
    const b = parisParts(s.endsAt);
    const monday = weekStart(a.ymd);
    const week = c.weeks.find((w) => w.lundi === monday);
    const jour = weekdayOf(a.ymd) - 1;
    const first = c.slots.findIndex((x) => x.start === a.minute);
    const last = c.slots.findIndex((x) => x.end === b.minute);
    if (!week || jour >= DAY_NAMES.length || first < 0 || last < first || a.ymd !== b.ymd) {
      offGrid.push({ id: s.id, label: `${label} (${a.ymd}, ${formatTime(a.minute)})` });
      continue;
    }
    const duree = last - first + 1;
    s.teachers.forEach((t) => teacherIds.add(t.teacherId));
    seances.push({
      id: s.id,
      matiere: s.course.code,
      type: s.kind,
      duree,
      groupes: s.groups.map((g) => g.groupId),
      enseignants: s.teachers.map((t) => t.teacherId),
      salle: s.roomId ? { sans_salle: false, equipements: [], accessible: false, salles_autorisees: null } : { sans_salle: true, equipements: [], accessible: false },
    });
    placements.push({ seance: s.id, semaine: week.numero, jour, creneau: first, salle: s.roomId });
  }
  const users = await tx.user.findMany({ where: { organizationId: org, id: { in: [...teacherIds] } }, select: { id: true, firstName: true, lastName: true } });
  instance.enseignants = users.map((u) => ({ id: u.id, libelle: fullName(u) }));
  instance.seances = seances;
  const tc = await teacherConstraints(tx, org, draft.departmentId, draft.periodId, c);
  instance.contraintes.push(...tc.list, ...enterpriseConstraints(c));
  return { instance, solution: { placements }, offGrid, labels, ignored: tc.ignored };
}
