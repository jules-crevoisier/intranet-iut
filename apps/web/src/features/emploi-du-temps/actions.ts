"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma, TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { detectConflicts, type Slot } from "./conflicts";
import { formatDayLong, formatInstant, formatRange, isValidYmd, parisParts, parisToInstant, parseTime, weekStart } from "./dates";
import { buildDraftInstance, buildGenerationInstance, fingerprint, loadSlots, placementTimes } from "./instance-builder";
import { bumpEpoch, canSubscribe, revokeFeed } from "./ics-links";
import type { IcsKind } from "./ics-token";
import { generationModes, generationProfiles } from "./labels";
import { canGenerate, isChief, isManager, loadConflictInputs, loadMoveThreshold, normalizeReport } from "./queries";
import { solver, SOLVER_UNAVAILABLE_MESSAGE, type Options } from "./solver-client";
import { compter } from "@/lib/pluriel";

export interface ActionResult {
  ok: boolean;
  message: string;
  /** Contrôle de règles détaillé (déplacement). */
  issues?: { rule: string; message: string; derogable: boolean }[];
}

const MANAGER_ONLY = "Cette action est réservée au responsable de l’emploi du temps.";

function fail(message: string, issues?: ActionResult["issues"]): ActionResult {
  return { ok: false, message, issues };
}

async function managerContext(): Promise<{ ctx: ServerContext } | { error: ActionResult }> {
  const ctx = await getContext();
  return isManager(ctx) ? { ctx } : { error: fail(MANAGER_ONLY) };
}

const GENERATOR_ONLY = "Cette action est réservée au responsable de l’emploi du temps et au chef de département.";

async function generatorContext(): Promise<{ ctx: ServerContext } | { error: ActionResult }> {
  const ctx = await getContext();
  return canGenerate(ctx) ? { ctx } : { error: fail(GENERATOR_ONLY) };
}

async function audit(tx: TenantTx, ctx: ServerContext, action: string, entityType: string, entityId: string | null, details?: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType, entityId, details: details ?? undefined } });
}

async function notify(tx: TenantTx, org: string, userIds: string[], n: { title: string; body: string; link: string }) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return 0;
  await tx.notification.createMany({ data: ids.map((userId) => ({ organizationId: org, userId, kind: "EMPLOI_DU_TEMPS" as const, title: n.title, body: n.body, link: n.link })) });
  return ids.length;
}

/** Enseignants et étudiants concernés par une séance. */
async function audienceOf(tx: TenantTx, org: string, sessionIds: string[]): Promise<string[]> {
  const [teachers, groups] = await Promise.all([
    tx.sessionTeacher.findMany({ where: { organizationId: org, sessionId: { in: sessionIds } }, select: { teacherId: true } }),
    tx.sessionGroup.findMany({ where: { organizationId: org, sessionId: { in: sessionIds } }, select: { groupId: true } }),
  ]);
  const students = await tx.enrollment.findMany({
    where: { organizationId: org, academicYear: { current: true }, groups: { some: { groupId: { in: groups.map((g) => g.groupId) } } } },
    select: { studentId: true },
  });
  return [...teachers.map((t) => t.teacherId), ...students.map((s) => s.studentId)];
}

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");

// ================================================================ Déplacement d'une séance

export interface MoveInput {
  sessionId: string;
  /** AAAA-MM-JJ */
  date: string;
  /** HH:MM */
  time: string;
  /** Identifiant de salle, ou vide pour aucune. */
  roomId: string;
  /** Version de la séance chargée dans l'éditeur (conflit d'édition). */
  version: string;
  reason?: string;
  derogationReason?: string;
}

interface MoveEvaluation {
  issues: NonNullable<ActionResult["issues"]>;
  start: Date;
  end: Date;
  session: NonNullable<Awaited<ReturnType<typeof loadSessionForMove>>>;
}

function loadSessionForMove(tx: TenantTx, org: string, id: string) {
  return tx.session.findFirst({
    where: { id, organizationId: org },
    include: {
      course: { select: { title: true } },
      room: { select: { name: true } },
      groups: { select: { groupId: true } },
      teachers: { select: { teacherId: true } },
      draft: { select: { id: true, status: true, periodId: true, period: { select: { startsOn: true, endsOn: true } } } },
    },
  });
}

async function evaluateMove(tx: TenantTx, ctx: ServerContext, input: MoveInput): Promise<MoveEvaluation | ActionResult> {
  if (!isValidYmd(input.date)) return fail("La date n’est pas valide (format attendu : jour/mois/année).");
  const minute = parseTime(input.time);
  if (minute == null) return fail("L’heure n’est pas valide (exemple : 10:00).");
  const session = await loadSessionForMove(tx, ctx.organizationId, input.sessionId);
  if (!session) return fail("Séance introuvable.");
  if (session.status === "ANNULEE") return fail("Une séance annulée ne peut pas être déplacée.");
  if (input.roomId) {
    const room = await tx.room.findFirst({ where: { id: input.roomId, organizationId: ctx.organizationId, active: true }, select: { id: true } });
    if (!room) return fail("Salle introuvable ou désactivée.");
  }

  const duration = session.endsAt.getTime() - session.startsAt.getTime();
  const start = parisToInstant(input.date, minute);
  const end = new Date(start.getTime() + duration);
  const issues: MoveEvaluation["issues"] = [];

  // Grille horaire du département et période de cours.
  const slots = await loadSlots(tx, ctx.organizationId, session.departmentId);
  const endMinute = parisParts(end);
  if (endMinute.ymd !== input.date) issues.push({ rule: "grille", derogable: false, message: "Séance à cheval sur deux jours : refusée. Règle : une séance tient dans une journée." });
  else if (!slots.some((s) => s.start === minute)) {
    issues.push({ rule: "grille", derogable: false, message: `Horaire hors grille : ${slots.map((s) => formatRange(s.start, s.end)).join(", ")} sont les créneaux du département.` });
  } else if (!slots.some((s) => s.end === endMinute.minute)) {
    issues.push({ rule: "grille", derogable: false, message: "La durée de la séance ne tombe pas sur la fin d’un créneau de la grille." });
  } else {
    // Pas de chevauchement de la pause (entre deux créneaux non contigus).
    const covered = slots.filter((s) => s.start >= minute && s.end <= endMinute.minute);
    for (let i = 1; i < covered.length; i++) {
      if (covered[i]!.start - covered[i - 1]!.end > 30) {
        issues.push({ rule: "grille", derogable: false, message: "Séance à cheval sur la pause : refusée. Règle : pas de séance sur la coupure du déjeuner." });
        break;
      }
    }
  }
  const period = session.draft?.period;
  if (period && (input.date < period.startsOn.toISOString().slice(0, 10) || input.date > period.endsOn.toISOString().slice(0, 10))) {
    issues.push({ rule: "periode", derogable: false, message: "La date est en dehors de la période de cours du semestre." });
  }

  const { context, others } = await loadConflictInputs(tx, {
    organizationId: ctx.organizationId,
    draftId: session.draftId,
    departmentId: session.departmentId,
    start,
    end,
  });
  const candidate: Slot = {
    id: session.id,
    label: session.course.title,
    start: start.getTime(),
    end: end.getTime(),
    roomId: input.roomId || null,
    teacherIds: session.teachers.map((t) => t.teacherId),
    groupIds: session.groups.map((g) => g.groupId),
  };
  for (const c of detectConflicts(candidate, others, context)) issues.push({ rule: c.rule, derogable: c.derogable, message: c.message });
  return { issues, start, end, session };
}

/** Contrôle sans écriture : alimente le panneau de règles (région annoncée) pendant la saisie. */
export async function checkMoveAction(input: MoveInput): Promise<ActionResult> {
  const m = await managerContext();
  if ("error" in m) return m.error;
  const ev = await inTenant(m.ctx, (tx) => evaluateMove(tx, m.ctx, input));
  if ("ok" in ev) return ev;
  const dest = `${formatDayLong(parisParts(ev.start).ymd)}, ${formatRange(parisParts(ev.start).minute, parisParts(ev.end).minute)}`;
  if (!ev.issues.length) return { ok: true, message: `Aucune règle violée. « ${ev.session.course.title} » peut être placée : ${dest}.`, issues: [] };
  const blocking = ev.issues.filter((i) => !i.derogable).length;
  return {
    ok: false,
    message: `${ev.issues.length} règle${ev.issues.length > 1 ? "s" : ""} violée${ev.issues.length > 1 ? "s" : ""}${blocking ? "" : " (dérogation possible)"}.`,
    issues: ev.issues,
  };
}

type MoveSession = NonNullable<Awaited<ReturnType<typeof loadSessionForMove>>>;

/**
 * Contrôle du seuil : une séance publiée peut être déplacée librement tant que le nombre de séances déjà
 * déplacées dans ce planning reste sous le seuil. Au-delà, une validation du chef de département portant sur
 * ce déplacement précis (même horaire, même salle) est exigée ; sinon la demande lui est envoyée.
 */
async function checkMoveThreshold(
  tx: TenantTx,
  ctx: ServerContext,
  m: { session: MoveSession; start: Date; end: Date; roomId: string | null; roomName: string | null; reason: string },
): Promise<{ ok: true; requestId: string | null } | { ok: false; message: string }> {
  const { session } = m;
  const org = ctx.organizationId;
  const threshold = await loadMoveThreshold(tx, org, session.departmentId);
  const moved = await tx.sessionChange.findMany({
    where: { organizationId: org, kind: { in: ["DEPLACEMENT", "CHANGEMENT_SALLE"] }, session: { draftId: session.draftId } },
    select: { sessionId: true },
    distinct: ["sessionId"],
  });
  const alreadyCounted = moved.some((c) => c.sessionId === session.id);
  if (alreadyCounted || moved.length + 1 <= threshold) return { ok: true, requestId: null };

  const startIso = m.start.toISOString();
  const approvals = await tx.auditLog.findMany({
    where: { organizationId: org, action: "session.move.validated", entityId: session.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  for (const a of approvals) {
    const d = (a.details ?? {}) as { requestId?: string; startsAt?: string; roomId?: string | null };
    if (d.startsAt !== startIso || (d.roomId ?? null) !== m.roomId || !d.requestId) continue;
    const used = await tx.auditLog.count({ where: { organizationId: org, action: "session.move", entityId: session.id, details: { path: ["validatedRequestId"], equals: d.requestId } } });
    if (!used) return { ok: true, requestId: d.requestId };
  }

  const open = await tx.auditLog.findMany({ where: { organizationId: org, action: "session.move.validation-requested", entityId: session.id }, orderBy: { createdAt: "desc" }, take: 5 });
  let pending = null as (typeof open)[number] | null;
  for (const r of open) {
    const d = (r.details ?? {}) as { startsAt?: string; roomId?: string | null };
    if (d.startsAt !== startIso || (d.roomId ?? null) !== m.roomId) continue;
    const answered = await tx.auditLog.count({ where: { organizationId: org, action: { in: ["session.move.validated", "session.move.refused", "session.move"] }, entityId: session.id, createdAt: { gte: r.createdAt } } });
    if (!answered) pending = r;
    break;
  }
  const explain = `${moved.length} séance${moved.length > 1 ? "s" : ""} déplacée${moved.length > 1 ? "s" : ""} depuis la publication, pour un seuil de ${threshold}`;
  if (pending) return { ok: false, message: `Déplacement en attente de la validation du chef de département (${explain}). Il a déjà été prévenu.` };

  const chefs = await tx.membership.findMany({ where: { organizationId: org, role: "CHEF_DEPARTEMENT", scopeId: session.departmentId }, select: { userId: true } });
  await tx.auditLog.create({
    data: {
      organizationId: org,
      actorId: ctx.userId,
      action: "session.move.validation-requested",
      entityType: "Session",
      entityId: session.id,
      details: { startsAt: startIso, endsAt: m.end.toISOString(), roomId: m.roomId, roomName: m.roomName, reason: m.reason, moved: moved.length, threshold },
    },
  });
  await notify(tx, org, chefs.map((c) => c.userId), {
    title: `Validation demandée : déplacement de « ${session.course.title} »`,
    body: `Le seuil de séances publiées déplacées est atteint (${explain}). Déplacement demandé vers ${formatInstant(m.start)}, salle ${m.roomName ?? "aucune"}. Motif : ${m.reason}.`,
    link: `/emploi-du-temps?semaine=${weekStart(parisParts(session.startsAt).ymd)}&seance=${session.id}`,
  });
  return { ok: false, message: `Déplacement refusé pour l’instant : au-delà du seuil (${explain}), le chef de département doit le valider. La demande lui a été envoyée${chefs.length ? "" : " (aucun chef de département n’est déclaré : contactez l’administrateur)"}. Vous pourrez refaire le même déplacement dès qu’il l’aura validé.` };
}

export async function moveSessionAction(input: MoveInput): Promise<ActionResult> {
  const m = await managerContext();
  if ("error" in m) return m.error;
  const { ctx } = m;

  const result = await inTenant(ctx, async (tx): Promise<ActionResult & { sessionDay?: string }> => {
    const ev = await evaluateMove(tx, ctx, input);
    if ("ok" in ev) return ev;
    const { session, start, end, issues } = ev;

    if (session.updatedAt.toISOString() !== input.version) {
      return fail("Cette séance a été modifiée par une autre personne depuis l’ouverture du panneau. Fermez-le et rouvrez la séance pour voir la version à jour.");
    }
    const blocking = issues.filter((i) => !i.derogable);
    if (blocking.length) return fail("Déplacement refusé : une règle essentielle est violée.", issues);
    const derogable = issues.filter((i) => i.derogable);
    const derogation = (input.derogationReason ?? "").trim();
    if (derogable.length && derogation.length < 5) return fail("Déplacement refusé : une dérogation motivée est nécessaire (motif d’au moins 5 caractères).", issues);

    const published = session.status === "PUBLIEE" && session.draft?.status === "PUBLIE";
    const reason = (input.reason ?? "").trim();
    if (published && reason.length < 3) return fail("Cette séance est publiée : indiquez le motif du changement (il sera communiqué aux personnes concernées).");

    const newRoom = input.roomId ? await tx.room.findFirst({ where: { id: input.roomId, organizationId: ctx.organizationId }, select: { name: true } }) : null;
    const timeChanged = start.getTime() !== session.startsAt.getTime();
    const roomChanged = (input.roomId || null) !== session.roomId;
    if (!timeChanged && !roomChanged) return fail("Rien à changer : la séance est déjà à cette date, à cette heure et dans cette salle.");

    // Au-delà du seuil de séances publiées déplacées, le chef de département doit valider le changement.
    let validatedRequestId: string | null = null;
    if (published && session.draft) {
      const gate = await checkMoveThreshold(tx, ctx, { session, start, end, roomId: input.roomId || null, roomName: newRoom?.name ?? null, reason });
      if (!gate.ok) return fail(gate.message);
      validatedRequestId = gate.requestId;
    }

    await tx.session.update({
      where: { id: session.id },
      data: {
        startsAt: start,
        endsAt: end,
        roomId: input.roomId || null,
        note: derogable.length ? [session.note, `Dérogation (${derogable.map((d) => d.rule).join(", ")}) : ${derogation}`].filter(Boolean).join(" | ") : undefined,
      },
    });

    // Rapport du brouillon : il doit être revérifié, et les dérogations y sont listées.
    if (session.draft) {
      const draft = await tx.timetableDraft.findUniqueOrThrow({ where: { id: session.draft.id }, select: { verificationReport: true } });
      const report = (draft.verificationReport && typeof draft.verificationReport === "object" && !Array.isArray(draft.verificationReport) ? draft.verificationReport : {}) as Record<string, unknown>;
      const derogations = Array.isArray(report.derogations) ? [...report.derogations] : [];
      for (const d of derogable) {
        derogations.push({ sessionId: session.id, label: session.course.title, rule: d.rule, reason: derogation, author: ctx.userId, at: new Date().toISOString() });
      }
      await tx.timetableDraft.update({ where: { id: session.draft.id }, data: { verificationReport: { ...report, stale: true, derogations } as Prisma.InputJsonValue } });
    }

    let notified = 0;
    if (published) {
      const before = { startsAt: session.startsAt.toISOString(), endsAt: session.endsAt.toISOString(), room: session.room?.name ?? null };
      const after = { startsAt: start.toISOString(), endsAt: end.toISOString(), room: newRoom?.name ?? null };
      const urgent = session.startsAt.getTime() - Date.now() < 24 * 3600_000 || start.getTime() - Date.now() < 24 * 3600_000;
      const change = await tx.sessionChange.create({
        data: {
          organizationId: ctx.organizationId,
          sessionId: session.id,
          kind: timeChanged ? "DEPLACEMENT" : "CHANGEMENT_SALLE",
          authorId: ctx.userId,
          reason,
          before,
          after,
        },
      });
      notified = await notify(tx, ctx.organizationId, await audienceOf(tx, ctx.organizationId, [session.id]), {
        title: `${urgent ? "Urgent : " : ""}${timeChanged ? "Séance déplacée" : "Salle changée"} : ${session.course.title}`,
        body: `Avant : ${formatInstant(session.startsAt)}, salle ${session.room?.name ?? "aucune"}. Après : ${formatInstant(start)}, salle ${newRoom?.name ?? "aucune"}. Motif : ${reason}.`,
        link: `/emploi-du-temps?semaine=${weekStart(parisParts(start).ymd)}`,
      });
      await tx.sessionChange.update({ where: { id: change.id }, data: { notifiedAt: new Date() } });
    }

    await audit(tx, ctx, "session.move", "Session", session.id, {
      draftId: session.draftId,
      published,
      from: session.startsAt.toISOString(),
      to: start.toISOString(),
      roomBefore: session.roomId,
      roomAfter: input.roomId || null,
      reason: reason || null,
      validatedRequestId,
      derogation: derogable.length ? { rules: derogable.map((d) => d.rule), reason: derogation } : null,
      notified,
    });
    return {
      ok: true,
      message: published
        ? `Séance déplacée. ${notified} personne${notified > 1 ? "s ont" : " a"} été notifiée${notified > 1 ? "s" : ""}.`
        : "Séance déplacée dans le brouillon. Relancez la vérification pour mettre le rapport à jour.",
    };
  });
  if (result.ok) {
    revalidatePath("/emploi-du-temps", "layout");
  }
  return result;
}

// ================================================================ Génération

interface LaunchParams {
  departmentId: string;
  periodId: string;
  mode: Options["mode"];
  profile: string;
  seconds: number;
  seed: number;
}

async function launchGeneration(ctx: ServerContext, p: LaunchParams): Promise<ActionResult & { draftId?: string }> {
  const busy = await inTenant(ctx, (tx) =>
    tx.timetableDraft.findFirst({ where: { organizationId: ctx.organizationId, status: { in: ["EN_ATTENTE", "EN_CALCUL"] } }, select: { version: true } }),
  );
  if (busy) return fail(`Une génération est déjà en cours (brouillon version ${busy.version}). Une seule génération à la fois par établissement : attendez sa fin ou annulez-la.`);

  const health = await solver.health();
  if (!health.ok) return fail(health.message);

  const options: Options = { mode: p.mode, temps_max_s: p.seconds, graine: p.seed, workers: 1 };
  const built = await inTenant(ctx, async (tx) => {
    const period = await tx.period.findFirst({ where: { id: p.periodId, organizationId: ctx.organizationId }, select: { academicYearId: true } });
    const dept = await tx.organization.findFirst({ where: { id: p.departmentId, organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { id: true } });
    if (!period || !dept) return null;
    return { ...(await buildGenerationInstance(tx, ctx.organizationId, { departmentId: p.departmentId, periodId: p.periodId, options })), academicYearId: period.academicYearId };
  });
  if (!built) return fail("Département ou semestre introuvable.");
  if (!built.instance.seances.length) {
    return fail("Aucune séance à placer. Vérifiez que les matières du semestre ont le statut « Validée » et que les groupes de TD et de TP existent.");
  }

  const job = await solver.createJob(built.instance);
  if (!job.ok) return fail(job.message);

  const draft = await inTenant(ctx, async (tx) => {
    const last = await tx.timetableDraft.aggregate({ where: { organizationId: ctx.organizationId, departmentId: p.departmentId, periodId: p.periodId }, _max: { version: true } });
    const created = await tx.timetableDraft.create({
      data: {
        organizationId: ctx.organizationId,
        departmentId: p.departmentId,
        academicYearId: built.academicYearId,
        periodId: p.periodId,
        version: (last._max.version ?? 0) + 1,
        seed: p.seed,
        solverVersion: health.data.version,
        status: "EN_CALCUL",
        createdById: ctx.userId,
        indicators: { job: { id: job.data.id, startedAt: new Date().toISOString(), params: { mode: p.mode, profile: p.profile, seconds: p.seconds, seed: p.seed } } },
        verificationReport: { fingerprint: fingerprint(built.instance), ignoredConstraints: built.ignored, source: "aucun" },
      },
    });
    await audit(tx, ctx, "timetable.generate", "TimetableDraft", created.id, {
      departmentId: p.departmentId,
      periodId: p.periodId,
      mode: p.mode,
      seconds: p.seconds,
      seed: p.seed,
      sessionsToPlace: built.instance.seances.length,
      job: job.data.id,
    });
    return created;
  });
  revalidatePath("/emploi-du-temps/brouillons");
  return { ok: true, message: "Génération lancée.", draftId: draft.id };
}

export async function launchGenerationAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await generatorContext();
  if ("error" in m) return m.error;
  const [departmentId, periodId] = str(fd, "scope").split("|");
  if (!departmentId || !periodId) return fail("Choisissez le département et le semestre à planifier.");
  const mode = str(fd, "mode");
  if (!generationModes.some((g) => g.id === mode)) return fail("Choisissez un mode de génération.");
  const profile = generationProfiles.find((g) => g.id === str(fd, "profile"));
  if (!profile) return fail("Choisissez un profil de génération.");
  let seconds = profile.seconds;
  const customMinutes = str(fd, "minutes");
  if (customMinutes) {
    const mins = Number(customMinutes);
    if (!Number.isInteger(mins) || mins < 1 || mins > 240) return fail("La limite de temps doit être comprise entre 1 minute et 4 heures (240 minutes).");
    seconds = mins * 60;
  }
  const seedRaw = str(fd, "seed");
  let seed = Math.floor(Math.random() * 1_000_000);
  if (seedRaw) {
    seed = Number(seedRaw);
    if (!Number.isInteger(seed) || seed < 0 || seed > 2_147_483_647) return fail("La graine doit être un entier positif (ou laissée vide pour un tirage aléatoire).");
  }
  const res = await launchGeneration(m.ctx, { departmentId, periodId, mode: mode as Options["mode"], profile: profile.id, seconds, seed });
  if (!res.ok || !res.draftId) return res;
  redirect(`/emploi-du-temps/brouillons/${res.draftId}`);
}

/** Rejoue un brouillon à l'identique : mêmes paramètres et même graine. */
export async function replayDraftAction(draftId: string): Promise<ActionResult> {
  const m = await generatorContext();
  if ("error" in m) return m.error;
  const draft = await inTenant(m.ctx, (tx) => tx.timetableDraft.findFirst({ where: { id: draftId, organizationId: m.ctx.organizationId } }));
  if (!draft) return fail("Brouillon introuvable.");
  const params = ((draft.indicators ?? {}) as { job?: { params?: { mode: string; profile: string; seconds: number; seed: number } } }).job?.params;
  if (!params) return fail("Ce brouillon n’a pas de paramètres enregistrés : il ne peut pas être rejoué à l’identique.");
  const res = await launchGeneration(m.ctx, { departmentId: draft.departmentId, periodId: draft.periodId, mode: params.mode as Options["mode"], profile: params.profile, seconds: params.seconds, seed: params.seed });
  if (!res.ok || !res.draftId) return res;
  redirect(`/emploi-du-temps/brouillons/${res.draftId}`);
}

export async function cancelGenerationAction(draftId: string): Promise<ActionResult> {
  const m = await generatorContext();
  if ("error" in m) return m.error;
  const { ctx } = m;
  const done = await inTenant(ctx, async (tx) => {
    const r = await tx.timetableDraft.updateMany({
      where: { id: draftId, organizationId: ctx.organizationId, status: { in: ["EN_ATTENTE", "EN_CALCUL"] } },
      data: { status: "ECHEC" },
    });
    if (r.count) {
      const d = await tx.timetableDraft.findUniqueOrThrow({ where: { id: draftId }, select: { indicators: true } });
      await tx.timetableDraft.update({ where: { id: draftId }, data: { indicators: { ...((d.indicators ?? {}) as object), failure: "Génération annulée. Le résultat éventuel du service de calcul est ignoré." } } });
      await audit(tx, ctx, "timetable.generate.cancel", "TimetableDraft", draftId);
    }
    return r.count;
  });
  revalidatePath("/emploi-du-temps/brouillons");
  return done ? { ok: true, message: "Génération annulée." } : fail("Cette génération est déjà terminée.");
}

/** Interroge le service de calcul et, si le calcul est terminé, enregistre séances, rapport et indicateurs. */
export async function refreshDraftAction(draftId: string): Promise<ActionResult & { status?: string }> {
  const m = await generatorContext();
  if ("error" in m) return m.error;
  const { ctx } = m;
  const draft = await inTenant(ctx, (tx) => tx.timetableDraft.findFirst({ where: { id: draftId, organizationId: ctx.organizationId } }));
  if (!draft) return fail("Brouillon introuvable.");
  if (!["EN_ATTENTE", "EN_CALCUL"].includes(draft.status)) return { ok: true, message: "Calcul terminé.", status: draft.status };

  const indicators = (draft.indicators ?? {}) as { job?: { id: string; params?: unknown }; [k: string]: unknown };
  const jobId = indicators.job?.id;
  if (!jobId) return fail("Aucun calcul n’est associé à ce brouillon.");
  const job = await solver.getJob(jobId);
  if (!job.ok) return { ...fail(job.message), status: draft.status };
  const state = job.data;

  const setStatus = (status: "EN_ATTENTE" | "EN_CALCUL") =>
    inTenant(ctx, (tx) => tx.timetableDraft.updateMany({ where: { id: draftId, status: { in: ["EN_ATTENTE", "EN_CALCUL"] } }, data: { status } }));

  if (state.statut === "en_attente" || state.statut === "en_cours") {
    await setStatus(state.statut === "en_attente" ? "EN_ATTENTE" : "EN_CALCUL");
    revalidatePath(`/emploi-du-temps/brouillons/${draftId}`);
    return { ok: true, message: state.statut === "en_attente" ? "Calcul en file d’attente au service." : "Calcul en cours.", status: state.statut };
  }

  const failDraft = async (failure: string, extraReport?: Record<string, unknown>) => {
    await inTenant(ctx, async (tx) => {
      const r = await tx.timetableDraft.updateMany({ where: { id: draftId, status: { in: ["EN_ATTENTE", "EN_CALCUL"] } }, data: { status: "ECHEC" } });
      if (!r.count) return;
      const d = await tx.timetableDraft.findUniqueOrThrow({ where: { id: draftId }, select: { indicators: true, verificationReport: true } });
      await tx.timetableDraft.update({
        where: { id: draftId },
        data: {
          indicators: { ...((d.indicators ?? {}) as object), failure } as Prisma.InputJsonValue,
          ...(extraReport ? { verificationReport: { ...((d.verificationReport ?? {}) as object), ...extraReport } as Prisma.InputJsonValue } : {}),
        },
      });
      await notify(tx, ctx.organizationId, [draft.createdById ?? ctx.userId], { title: "Génération de l’emploi du temps échouée", body: failure, link: `/emploi-du-temps/brouillons/${draftId}` });
      await audit(tx, ctx, "timetable.generate.fail", "TimetableDraft", draftId, { failure });
    });
    revalidatePath("/emploi-du-temps/brouillons");
    return { ok: false, message: failure, status: "ECHEC" } satisfies ActionResult & { status: string };
  };

  if (state.statut === "echec") return failDraft(`Erreur technique du service de calcul (incident ${state.id}). ${state.erreur ?? ""}`.trim());
  const res = state.resultat;
  if (!res || !res.solution) {
    if (res?.statut === "infaisable") {
      return failDraft(res.explication?.message ?? "Aucune solution n’existe avec les règles actuelles.", { explication: res.explication ?? null });
    }
    if (res?.statut === "temps_ecoule") {
      // Temps épuisé sans solution ni preuve d'infaisabilité : distinct de « infaisable ».
      const conseil = "Le temps est écoulé sans solution ni preuve d’infaisabilité : augmentez la limite de temps (120 s par défaut) ou assouplissez une règle, puis relancez.";
      return failDraft(res.message ? `${res.message} ${conseil}` : conseil);
    }
    return failDraft("Aucune solution trouvée dans le temps imparti. Augmentez la limite de temps ou assouplissez une règle.", res?.explication ? { explication: res.explication } : undefined);
  }
  const solution = res.solution;
  const params = (indicators.job?.params ?? {}) as { mode?: Options["mode"]; seconds?: number; seed?: number };

  // Enregistrement des séances (une seule fois : le premier appel qui change le statut gagne).
  const saved = await inTenant(ctx, async (tx) => {
    const claim = await tx.timetableDraft.updateMany({ where: { id: draftId, status: { in: ["EN_ATTENTE", "EN_CALCUL"] } }, data: { status: "CALCULE" } });
    if (!claim.count) return { skipped: true as const };
    const built = await buildGenerationInstance(tx, ctx.organizationId, {
      departmentId: draft.departmentId,
      periodId: draft.periodId,
      options: { mode: params.mode ?? "pondere", temps_max_s: params.seconds ?? 120, graine: draft.seed, workers: 1 },
    });
    const rows: Prisma.SessionCreateManyInput[] = [];
    const groupRows: Prisma.SessionGroupCreateManyInput[] = [];
    const teacherRows: Prisma.SessionTeacherCreateManyInput[] = [];
    const unplaced: { id: string; label: string }[] = [];
    const placed = new Set<string>();
    for (const p of solution.placements) {
      const meta = built.meta.get(p.seance);
      const times = meta ? placementTimes(built.common, p, meta.duree) : null;
      if (!meta || !times) continue;
      placed.add(p.seance);
      const id = randomUUID();
      rows.push({ id, organizationId: ctx.organizationId, departmentId: draft.departmentId, draftId, courseId: meta.courseId, kind: meta.kind as never, status: "BROUILLON", startsAt: times.start, endsAt: times.end, roomId: p.salle ?? null });
      groupRows.push({ organizationId: ctx.organizationId, sessionId: id, groupId: meta.groupId });
      if (meta.teacherId) teacherRows.push({ organizationId: ctx.organizationId, sessionId: id, teacherId: meta.teacherId });
    }
    for (const [id, meta] of built.meta) if (!placed.has(id)) unplaced.push({ id, label: `${meta.kind}, groupe ${meta.groupId}` });
    await tx.session.createMany({ data: rows });
    await tx.sessionGroup.createMany({ data: groupRows });
    await tx.sessionTeacher.createMany({ data: teacherRows });
    const d = await tx.timetableDraft.findUniqueOrThrow({ where: { id: draftId }, select: { indicators: true, verificationReport: true } });
    await tx.timetableDraft.update({
      where: { id: draftId },
      data: {
        indicators: { ...((d.indicators ?? {}) as object), statutCalcul: res.statut, tempsCalculS: res.stats.temps_s, criteres: res.criteres.length } as Prisma.InputJsonValue,
        verificationReport: { ...((d.verificationReport ?? {}) as object), nonPlacees: unplaced, source: "aucun" } as Prisma.InputJsonValue,
      },
    });
    await audit(tx, ctx, "timetable.generate.done", "TimetableDraft", draftId, { placed: rows.length, unplaced: unplaced.length, statut: res.statut });
    return { skipped: false as const, placed: rows.length };
  });
  if (saved.skipped) return { ok: true, message: "Calcul déjà enregistré.", status: "CALCULE" };

  const verification = await verifyInternal(ctx, draftId);
  await inTenant(ctx, (tx) => notify(tx, ctx.organizationId, [draft.createdById ?? ctx.userId], { title: "Génération de l’emploi du temps terminée", body: `Brouillon version ${draft.version} : ${saved.placed} séances placées.`, link: `/emploi-du-temps/brouillons/${draftId}` }));
  revalidatePath("/emploi-du-temps/brouillons");
  revalidatePath(`/emploi-du-temps/brouillons/${draftId}`);
  return { ok: true, message: `Calcul terminé : ${saved.placed} séances placées.${verification.ok ? "" : ` ${verification.message}`}`, status: verification.status ?? "CALCULE" };
}

// ================================================================ Vérification

async function verifyInternal(ctx: ServerContext, draftId: string): Promise<ActionResult & { status?: string }> {
  const built = await inTenant(ctx, (tx) => buildDraftInstance(tx, ctx.organizationId, draftId));
  const res = await solver.verify(built.instance, built.solution);
  if (!res.ok) return fail(res.message);
  const r = res.data;
  // Les messages du service citent des identifiants de séance : on les remplace par l'intitulé.
  const humanize = (text: string) => [...built.labels].reduce((t, [id, label]) => t.split(id).join(`« ${label} »`), text);
  const offGrid = built.offGrid.map((o) => ({ regle: "grille", message: `Séance hors grille horaire, non transmise au contrôle : ${o.label}`, seances: [o.id] }));
  const status = await inTenant(ctx, async (tx) => {
    const d = await tx.timetableDraft.findUniqueOrThrow({ where: { id: draftId }, select: { status: true, verificationReport: true, indicators: true } });
    const previous = normalizeReport(d.verificationReport);
    const regles = r.regles.map((x) => ({ ...x }));
    if (offGrid.length) regles.push({ regle: "grille", libelle: "Séances sur la grille horaire du département", nature: "dure", verifiee: built.solution.placements.length + offGrid.length, violations: offGrid.length });
    const violations = [...r.violations.map((v) => ({ ...v, message: humanize(v.message) })), ...offGrid];
    const conforme = r.conforme && offGrid.length === 0;
    const report = {
      source: "solveur",
      conforme,
      regles,
      violations,
      criteres: r.criteres,
      nonPlacees: [...r.seances_non_placees.map((id) => ({ id, label: built.labels.get(id) ?? id })), ...previous.nonPlacees.filter((n) => !built.labels.has(n.id))],
      derogations: previous.derogations,
      ignoredConstraints: [...new Set([...previous.ignoredConstraints, ...built.ignored])],
      fingerprint: fingerprint(built.instance),
      verifiedAt: new Date().toISOString(),
      stale: false,
      explication: previous.explication,
    };
    let next = d.status;
    if (d.status === "CALCULE" || d.status === "VERIFIE") next = conforme ? "VERIFIE" : "CALCULE";
    await tx.timetableDraft.update({
      where: { id: draftId },
      data: {
        status: next,
        verificationReport: report as unknown as Prisma.InputJsonValue,
        indicators: { ...((d.indicators ?? {}) as object), ...r.indicateurs } as Prisma.InputJsonValue,
      },
    });
    await audit(tx, ctx, "timetable.verify", "TimetableDraft", draftId, { conforme, violations: violations.length, offGrid: offGrid.length });
    return next;
  });
  return { ok: true, message: "Rapport de vérification à jour.", status };
}

export async function verifyDraftAction(draftId: string): Promise<ActionResult> {
  const m = await managerContext();
  if ("error" in m) return m.error;
  const res = await verifyInternal(m.ctx, draftId).catch((e: unknown) => fail(e instanceof Error ? e.message : SOLVER_UNAVAILABLE_MESSAGE));
  revalidatePath(`/emploi-du-temps/brouillons/${draftId}`);
  revalidatePath("/emploi-du-temps/brouillons");
  return res;
}

// ================================================================ État d'un brouillon

export async function rejectDraftAction(draftId: string): Promise<ActionResult> {
  const m = await managerContext();
  if ("error" in m) return m.error;
  const { ctx } = m;
  const n = await inTenant(ctx, async (tx) => {
    const r = await tx.timetableDraft.updateMany({ where: { id: draftId, organizationId: ctx.organizationId, status: { in: ["CALCULE", "VERIFIE", "ECHEC"] } }, data: { status: "ARCHIVE" } });
    if (r.count) await audit(tx, ctx, "timetable.reject", "TimetableDraft", draftId);
    return r.count;
  });
  revalidatePath("/emploi-du-temps/brouillons");
  return n ? { ok: true, message: "Brouillon rejeté (archivé)." } : fail("Ce brouillon ne peut pas être rejeté dans son état actuel (un planning publié s’archive en publiant le suivant).");
}

// ================================================================ Publication

/** Le chef de département déclaré sur ce département (rôle réel, pas un contournement). */
async function isChiefOf(tx: TenantTx, ctx: ServerContext, departmentId: string): Promise<boolean> {
  if (!isChief(ctx)) return false;
  const m = await tx.membership.findFirst({ where: { organizationId: ctx.organizationId, userId: ctx.userId, role: "CHEF_DEPARTEMENT", scopeId: departmentId }, select: { id: true } });
  return m != null;
}

export async function validateFirstPublicationAction(draftId: string): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isChief(ctx)) return fail("Seul le chef de département valide la première publication d’un semestre.");
  const res = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const d = await tx.timetableDraft.findFirst({ where: { id: draftId, organizationId: ctx.organizationId }, select: { id: true, departmentId: true, periodId: true, status: true, version: true } });
    if (!d) return fail("Brouillon introuvable.");
    if (!(await isChiefOf(tx, ctx, d.departmentId))) return fail("Vous n’êtes pas chef de ce département.");
    if (!["CALCULE", "VERIFIE"].includes(d.status)) return fail("Seul un brouillon calculé peut être validé avant publication.");
    const previous = await tx.timetableDraft.count({ where: { organizationId: ctx.organizationId, departmentId: d.departmentId, periodId: d.periodId, publishedAt: { not: null } } });
    if (previous > 0) return fail("Ce semestre a déjà été publié : cette validation n’est plus nécessaire.");
    await audit(tx, ctx, "timetable.publish.validated", "TimetableDraft", draftId);
    const edt = await tx.membership.findMany({ where: { organizationId: ctx.organizationId, role: "RESPONSABLE_EDT", scopeId: d.departmentId }, select: { userId: true } });
    await notify(tx, ctx.organizationId, edt.map((m) => m.userId), {
      title: "Première publication validée",
      body: `Le chef de département a validé la première publication du brouillon version ${d.version}. Vous pouvez le publier.`,
      link: `/emploi-du-temps/brouillons/${draftId}`,
    });
    return { ok: true, message: "Première publication validée. Le responsable de l’emploi du temps peut maintenant publier." };
  });
  revalidatePath(`/emploi-du-temps/brouillons/${draftId}`);
  return res;
}

/** Décision du chef de département sur un déplacement de séance publiée au-delà du seuil. */
async function decideMove(sessionId: string, requestId: string, approve: boolean): Promise<ActionResult> {
  const ctx = await getContext();
  if (!isChief(ctx)) return fail("Seul le chef de département valide un déplacement au-delà du seuil.");
  const res = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const session = await tx.session.findFirst({ where: { id: sessionId, organizationId: ctx.organizationId }, select: { id: true, departmentId: true, startsAt: true, course: { select: { title: true } } } });
    if (!session) return fail("Séance introuvable.");
    if (!(await isChiefOf(tx, ctx, session.departmentId))) return fail("Vous n’êtes pas chef du département de cette séance.");
    const request = await tx.auditLog.findFirst({ where: { id: requestId, organizationId: ctx.organizationId, action: "session.move.validation-requested", entityId: sessionId } });
    if (!request) return fail("Demande de validation introuvable.");
    const answered = await tx.auditLog.count({ where: { organizationId: ctx.organizationId, action: { in: ["session.move.validated", "session.move.refused", "session.move"] }, entityId: sessionId, createdAt: { gte: request.createdAt } } });
    if (answered) return fail("Cette demande a déjà reçu une réponse.");
    const d = (request.details ?? {}) as { startsAt?: string; roomId?: string | null; roomName?: string | null };
    await audit(tx, ctx, approve ? "session.move.validated" : "session.move.refused", "Session", sessionId, { requestId, startsAt: d.startsAt ?? null, roomId: d.roomId ?? null });
    if (request.actorId) {
      await notify(tx, ctx.organizationId, [request.actorId], {
        title: `${approve ? "Déplacement validé" : "Déplacement refusé"} : ${session.course.title}`,
        body: approve ? "Le chef de département a validé le déplacement : vous pouvez le refaire dans l’éditeur." : "Le chef de département a refusé ce déplacement.",
        link: `/emploi-du-temps?semaine=${weekStart(parisParts(session.startsAt).ymd)}&seance=${sessionId}`,
      });
    }
    return { ok: true, message: approve ? "Déplacement validé. Le responsable de l’emploi du temps en est informé et peut l’appliquer." : "Déplacement refusé. Le responsable de l’emploi du temps en est informé." };
  });
  revalidatePath("/emploi-du-temps", "layout");
  return res;
}

export async function validateMoveAction(sessionId: string, requestId: string) {
  return decideMove(sessionId, requestId, true);
}
export async function refuseMoveAction(sessionId: string, requestId: string) {
  return decideMove(sessionId, requestId, false);
}

export async function publishDraftAction(draftId: string, acknowledged: boolean): Promise<ActionResult> {
  const m = await managerContext();
  if ("error" in m) return m.error;
  const { ctx } = m;
  if (!acknowledged) return fail("Cochez l’attestation de lecture du rapport de vérification pour publier.");

  const result = await inTenant(ctx, async (tx): Promise<ActionResult> => {
    const draft = await tx.timetableDraft.findFirst({ where: { id: draftId, organizationId: ctx.organizationId } });
    if (!draft) return fail("Brouillon introuvable.");
    if (draft.status === "PUBLIE") return fail("Ce brouillon est déjà publié.");
    if (!["CALCULE", "VERIFIE"].includes(draft.status)) return fail("Seul un brouillon calculé et vérifié peut être publié.");
    const report = normalizeReport(draft.verificationReport);
    if (report.conforme == null) return fail("Ce brouillon n’a pas de rapport de vérification : lancez la vérification avant de publier.");
    if (report.stale) return fail("Le brouillon a été modifié depuis la dernière vérification : relancez la vérification avant de publier.");
    if (!report.conforme) {
      const list = report.violations.slice(0, 5).map((v) => v.message).join(" ; ");
      return fail(`Publication refusée : ${compter(report.hardViolations || report.violations.length, "règle dure violée", "règles dures violées")}.${list ? ` ${list}` : ""}`);
    }

    // Première publication du semestre : validation du chef de département.
    const previous = await tx.timetableDraft.count({ where: { organizationId: ctx.organizationId, departmentId: draft.departmentId, periodId: draft.periodId, publishedAt: { not: null } } });
    if (previous === 0) {
      const approved = await tx.auditLog.findFirst({ where: { organizationId: ctx.organizationId, action: "timetable.publish.validated", entityId: draftId }, select: { id: true } });
      if (!approved) {
        const chefs = await tx.membership.findMany({ where: { organizationId: ctx.organizationId, role: "CHEF_DEPARTEMENT", scopeId: draft.departmentId }, select: { userId: true } });
        await notify(tx, ctx.organizationId, chefs.map((c) => c.userId), {
          title: "Validation demandée : première publication de l’emploi du temps",
          body: `Le responsable demande la validation du brouillon version ${draft.version} avant la première publication du semestre.`,
          link: `/emploi-du-temps/brouillons/${draftId}`,
        });
        await audit(tx, ctx, "timetable.publish.validation-requested", "TimetableDraft", draftId, { chefs: chefs.length });
        return fail(`Publication refusée : la première publication d’un semestre doit être validée par le chef de département. La demande lui a été envoyée${chefs.length ? "" : " (aucun chef de département n’est déclaré : contactez l’administrateur)"}.`);
      }
    }

    const claim = await tx.timetableDraft.updateMany({ where: { id: draftId, status: { in: ["CALCULE", "VERIFIE"] } }, data: { status: "PUBLIE", publishedAt: new Date() } });
    if (!claim.count) return fail("Publication en cours par une autre personne. Rechargez la page.");
    await tx.timetableDraft.updateMany({
      where: { organizationId: ctx.organizationId, departmentId: draft.departmentId, periodId: draft.periodId, status: "PUBLIE", id: { not: draftId } },
      data: { status: "ARCHIVE" },
    });
    const sessions = await tx.session.updateMany({ where: { draftId, organizationId: ctx.organizationId, status: "BROUILLON" }, data: { status: "PUBLIEE" } });
    const ids = (await tx.session.findMany({ where: { draftId, organizationId: ctx.organizationId }, select: { id: true } })).map((s) => s.id);
    const notified = await notify(tx, ctx.organizationId, await audienceOf(tx, ctx.organizationId, ids), {
      title: "Emploi du temps publié",
      body: `Le planning du semestre est publié (${sessions.count} séances).`,
      link: "/emploi-du-temps",
    });
    await audit(tx, ctx, "timetable.publish", "TimetableDraft", draftId, { sessions: sessions.count, derogations: report.derogations.length, notified, fingerprint: report.fingerprint });
    return { ok: true, message: `Emploi du temps publié : ${sessions.count} séances, ${notified} personnes notifiées.` };
  });
  if (result.ok) revalidatePath("/emploi-du-temps", "layout");
  return result;
}

// ================================================================ Flux ICS

const icsKinds: readonly string[] = ["personne", "groupe", "salle", "departement"];

async function canManageFeed(kind: IcsKind, id: string, tx: TenantTx, ctx: ServerContext): Promise<boolean> {
  if (!icsKinds.includes(kind) || !id) return false;
  const own = ctx.role === "etudiant"
    ? (await tx.enrollmentGroup.findMany({ where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId, academicYear: { current: true } } }, select: { groupId: true } })).map((g) => g.groupId)
    : [];
  return canSubscribe(ctx, kind, id, own);
}

export async function regenerateIcsTokenAction(kind: IcsKind, id: string): Promise<ActionResult> {
  const ctx = await getContext();
  const res = await inTenant(ctx, async (tx) => {
    if (!(await canManageFeed(kind, id, tx, ctx))) return fail("Vous ne pouvez pas gérer ce flux.");
    await bumpEpoch(tx, ctx.organizationId, kind, id);
    await audit(tx, ctx, "ics.regenerate", kind, id);
    return { ok: true, message: "Nouveau lien créé. L’ancien lien ne fonctionne plus : mettez à jour votre application de calendrier." } as ActionResult;
  });
  revalidatePath("/emploi-du-temps/diffusion");
  return res;
}

export async function revokeIcsFeedAction(kind: IcsKind, id: string): Promise<ActionResult> {
  const ctx = await getContext();
  const res = await inTenant(ctx, async (tx) => {
    if (!(await canManageFeed(kind, id, tx, ctx))) return fail("Vous ne pouvez pas gérer ce flux.");
    await revokeFeed(tx, ctx.organizationId, kind, id, ctx.userId);
    await audit(tx, ctx, "ics.revoke", kind, id);
    return { ok: true, message: "Calendrier désactivé : plus aucun lien ne fonctionne. Créez un nouveau lien pour le réactiver." } as ActionResult;
  });
  revalidatePath("/emploi-du-temps/diffusion");
  return res;
}
