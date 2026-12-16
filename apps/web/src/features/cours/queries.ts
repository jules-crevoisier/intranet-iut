import "server-only";
import type { CourseSpaceStatus, Prisma, TenantTx } from "@nexus/db";
import { inTenant, type ServerContext } from "@/server/context";
import {
  canManage,
  canReadPage,
  canReadSpace,
  isLive,
  relation,
  type PageVisibility,
  type Relation,
  type VersionStatus,
  type Viewer,
} from "./access";
import { resolveSessionPage } from "./seance";
import { makeSnippet, type Snippet } from "./search";
import type { TreePage } from "./tree";

/* ------------------------------------------------------------------ */
/* Contexte de lecture                                                 */
/* ------------------------------------------------------------------ */

export interface CurrentYear {
  id: string;
  label: string;
  startsOn: Date;
}

export interface ViewerContext {
  viewer: Viewer;
  currentYear: CurrentYear | null;
}

async function loadViewer(ctx: ServerContext, tx: TenantTx): Promise<ViewerContext> {
  const organizationId = ctx.organizationId;
  const [year, staff, enrollments] = await Promise.all([
    tx.academicYear.findFirst({ where: { organizationId, current: true }, select: { id: true, label: true, startsOn: true } }),
    tx.courseStaff.findMany({ where: { organizationId, teacherId: ctx.userId }, select: { courseId: true, course: { select: { code: true } } } }),
    tx.enrollment.findMany({
      where: { organizationId, studentId: ctx.userId },
      select: { academicYearId: true, programId: true, program: { select: { departmentId: true } }, groups: { select: { groupId: true } } },
    }),
  ]);
  return {
    currentYear: year,
    viewer: {
      userId: ctx.userId,
      dbRole: ctx.dbRole,
      scopeId: ctx.scopeId,
      staffCourseIds: staff.map((s) => s.courseId),
      staffCodes: [...new Set(staff.map((s) => s.course.code))],
      enrollments: enrollments.map((e) => ({ academicYearId: e.academicYearId, programId: e.programId })),
      departmentIds: [...new Set([ctx.scopeId, ...enrollments.map((e) => e.program.departmentId)])],
      groupIds: [...new Set(enrollments.flatMap((e) => e.groups.map((g) => g.groupId)))],
    },
  };
}

/** Pages publiées dont la publication programmée est atteinte. */
function liveWhere(now: Date): Prisma.CoursePageWhereInput {
  return { published: true, OR: [{ publishAt: null }, { publishAt: { lte: now } }] };
}

const PILOT_ROLES = ["CHEF_DEPARTEMENT", "RESPONSABLE_FORMATION"];

/** Même règle que `canReadPage`, exprimée en filtre de base de données (recherche, récents). */
function pageAccessWhere(v: ViewerContext, now: Date): Prisma.CoursePageWhereInput {
  const { viewer } = v;
  const or: Prisma.CoursePageWhereInput[] = [];
  if (viewer.dbRole === "ENSEIGNANT" && viewer.staffCodes.length > 0) {
    or.push({ space: { course: { OR: [{ id: { in: viewer.staffCourseIds } }, { code: { in: viewer.staffCodes } }] } } });
  }
  if (PILOT_ROLES.includes(viewer.dbRole)) {
    or.push({ space: { course: { departmentId: viewer.scopeId } } });
  }
  const readable: CourseSpaceStatus[] = viewer.dbRole === "ETUDIANT" ? ["ACTIVE"] : ["ACTIVE", "ARCHIVEE"];
  const live = liveWhere(now);
  or.push({ AND: [live, { visibility: "ORGANISATION", space: { status: { in: readable } } }] });
  if (viewer.enrollments.length > 0) {
    or.push({
      AND: [
        live,
        {
          visibility: "INSCRITS",
          space: {
            status: { in: ["ACTIVE", "ARCHIVEE"] },
            course: { OR: viewer.enrollments.map((e) => ({ academicYearId: e.academicYearId, programId: e.programId })) },
          },
        },
      ],
    });
  }
  if (viewer.departmentIds.length > 0) {
    or.push({
      AND: [live, { visibility: "DEPARTEMENTS", space: { status: { in: readable } }, audiences: { some: { departmentId: { in: viewer.departmentIds } } } }],
    });
  }
  if (viewer.groupIds.length > 0) {
    or.push({ AND: [live, { visibility: "GROUPES", space: { status: { in: readable } }, audiences: { some: { groupId: { in: viewer.groupIds } } } }] });
  }
  return { OR: or };
}

/* ------------------------------------------------------------------ */
/* Accueil                                                             */
/* ------------------------------------------------------------------ */

export interface MyCourse {
  courseId: string;
  code: string;
  title: string;
  programName: string;
  periodCode: string;
  spaceId: string | null;
  spaceStatus: CourseSpaceStatus | null;
  publishedCount: number;
  draftCount: number;
  isTeam: boolean;
}

export interface RecentPage {
  id: string;
  spaceId: string;
  title: string;
  courseLabel: string;
  updatedAt: Date;
  published: boolean;
  /** Publication programmée, si elle n'est pas encore atteinte. */
  scheduledFor: Date | null;
}

export interface SearchHit {
  id: string;
  spaceId: string;
  title: string;
  courseLabel: string;
  yearLabel: string;
  published: boolean;
  scheduledFor: Date | null;
  snippet: Snippet | null;
}

export interface HomeData {
  role: ServerContext["role"];
  isTeacher: boolean;
  periodCode: string | null;
  yearLabel: string | null;
  courses: MyCourse[];
  /** Matières de l'enseignant sans espace de cours (création possible). */
  withoutSpace: MyCourse[];
  recent: RecentPage[];
  drafts: RecentPage[];
  query: string;
  includeArchives: boolean;
  hits: SearchHit[] | null;
}

function pickPeriod<T extends { startsOn: Date; endsOn: Date }>(periods: T[], today: Date): T | null {
  if (periods.length === 0) return null;
  const sorted = [...periods].sort((a, b) => a.startsOn.getTime() - b.startsOn.getTime());
  const inside = sorted.find((p) => p.startsOn <= today && today <= p.endsOn);
  if (inside) return inside;
  const past = sorted.filter((p) => p.endsOn < today);
  return past[past.length - 1] ?? sorted[0]!;
}

export function getHome(ctx: ServerContext, query: string, includeArchives: boolean): Promise<HomeData> {
  return inTenant(ctx, async (tx) => {
    const organizationId = ctx.organizationId;
    const vc = await loadViewer(ctx, tx);
    const { viewer, currentYear } = vc;
    const today = new Date();
    const isTeacher = ctx.dbRole === "ENSEIGNANT";
    const isPilot = PILOT_ROLES.includes(ctx.dbRole);

    let periodCode: string | null = null;
    let courses: MyCourse[] = [];
    let withoutSpace: MyCourse[] = [];

    if (currentYear) {
      const periods = await tx.period.findMany({ where: { organizationId, academicYearId: currentYear.id } });
      const period = pickPeriod(periods, today);
      periodCode = period?.code ?? null;
      if (period) {
        const where: Prisma.CourseWhereInput = { organizationId, academicYearId: currentYear.id, periodId: period.id, status: { not: "HORS_SERVICE" } };
        if (isTeacher) where.id = { in: viewer.staffCourseIds };
        else if (isPilot) where.departmentId = ctx.scopeId;
        else if (ctx.dbRole === "ETUDIANT") {
          where.programId = { in: viewer.enrollments.filter((e) => e.academicYearId === currentYear.id).map((e) => e.programId) };
        }
        const rows = await tx.course.findMany({
          where,
          orderBy: { code: "asc" },
          take: 60,
          select: {
            id: true,
            code: true,
            title: true,
            program: { select: { name: true } },
            period: { select: { code: true } },
            space: { select: { id: true, status: true, pages: { select: { published: true, publishAt: true, visibility: true } } } },
          },
        });
        const mapped = rows.map((c): MyCourse => {
          const pages = c.space?.pages ?? [];
          const team = isTeacher || isPilot;
          const readable = pages.filter((p) =>
            team ? true : isLive(p, today) && (p.visibility === "ORGANISATION" || (p.visibility === "INSCRITS" && ctx.dbRole === "ETUDIANT")),
          );
          return {
            courseId: c.id,
            code: c.code,
            title: c.title,
            programName: c.program.name,
            periodCode: c.period.code,
            spaceId: c.space?.id ?? null,
            spaceStatus: c.space?.status ?? null,
            publishedCount: readable.filter((p) => isLive(p, today)).length,
            draftCount: team ? pages.filter((p) => !isLive(p, today)).length : 0,
            isTeam: viewer.staffCourseIds.includes(c.id),
          };
        });
        // Les non-membres de l'équipe ne voient jamais une version à venir.
        const visible = mapped.filter((c) => c.spaceStatus !== "A_VENIR" || isTeacher || isPilot);
        courses = visible.filter((c) => c.spaceId !== null || ctx.dbRole === "ETUDIANT");
        withoutSpace = isTeacher ? mapped.filter((c) => c.spaceId === null) : [];
        if (ctx.dbRole !== "ETUDIANT" && !isTeacher) courses = visible.filter((c) => c.spaceId !== null);
      }
    }

    const access = pageAccessWhere(vc, today);
    const activeOnly: Prisma.CoursePageWhereInput = { space: { status: "ACTIVE" } };
    const select = {
      id: true,
      spaceId: true,
      title: true,
      updatedAt: true,
      published: true,
      publishAt: true,
      space: { select: { course: { select: { code: true, title: true, academicYear: { select: { label: true } } } } } },
    } satisfies Prisma.CoursePageSelect;

    const recentRows = await tx.coursePage.findMany({
      where: { organizationId, AND: [access, activeOnly, liveWhere(today)] },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select,
    });
    const toRecent = (r: (typeof recentRows)[number]): RecentPage => ({
      id: r.id,
      spaceId: r.spaceId,
      title: r.title,
      courseLabel: `${r.space.course.code} ${r.space.course.title}`,
      updatedAt: r.updatedAt,
      published: r.published,
      scheduledFor: r.published && r.publishAt && r.publishAt > today ? r.publishAt : null,
    });

    let drafts: RecentPage[] = [];
    if (isTeacher && viewer.staffCourseIds.length > 0) {
      const draftRows = await tx.coursePage.findMany({
        where: {
          organizationId,
          OR: [{ published: false }, { published: true, publishAt: { gt: today } }],
          space: { courseId: { in: viewer.staffCourseIds } },
        },
        orderBy: { updatedAt: "desc" },
        take: 6,
        select,
      });
      drafts = draftRows.map(toRecent);
    }

    let hits: SearchHit[] | null = null;
    const q = query.trim().slice(0, 100);
    if (q.length >= 2) {
      const rows = await tx.coursePage.findMany({
        where: {
          organizationId,
          AND: [
            access,
            includeArchives ? {} : activeOnly,
            { OR: [{ title: { contains: q, mode: "insensitive" } }, { contentMd: { contains: q, mode: "insensitive" } }] },
          ],
        },
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: { ...select, contentMd: true },
      });
      hits = rows.map((r) => ({
        id: r.id,
        spaceId: r.spaceId,
        title: r.title,
        courseLabel: `${r.space.course.code} ${r.space.course.title}`,
        yearLabel: r.space.course.academicYear.label,
        published: r.published,
        scheduledFor: r.published && r.publishAt && r.publishAt > today ? r.publishAt : null,
        snippet: makeSnippet(r.contentMd, q),
      }));
    }

    return {
      role: ctx.role,
      isTeacher,
      periodCode,
      yearLabel: currentYear?.label ?? null,
      courses,
      withoutSpace,
      recent: recentRows.map(toRecent),
      drafts,
      query: q,
      includeArchives,
      hits,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Espace de cours                                                     */
/* ------------------------------------------------------------------ */

export interface PageRow extends TreePage {
  slug: string;
  published: boolean;
  /** Date de publication programmée (la page n'est visible des lecteurs qu'à partir de cette date). */
  publishAt: Date | null;
  /** Publiée et date atteinte : visible des lecteurs autorisés. */
  live: boolean;
  visibility: PageVisibility;
  version: number;
  updatedAt: Date;
}

export interface SpaceView {
  space: { id: string; title: string; sourceSpaceId: string | null };
  course: {
    id: string;
    code: string;
    title: string;
    programName: string;
    periodCode: string;
    yearLabel: string;
    academicYearId: string;
    programId: string;
    departmentId: string;
  };
  status: VersionStatus;
  relation: Relation;
  canManage: boolean;
  pages: PageRow[];
  staff: { name: string; lead: boolean }[];
  archives: { spaceId: string; yearLabel: string; status: VersionStatus }[];
  /** Espace dont celui-ci est la duplication (champ sourceSpaceId). */
  source: { spaceId: string; yearLabel: string } | null;
  /** Espaces créés par duplication de celui-ci. */
  copies: { spaceId: string; yearLabel: string; status: VersionStatus }[];
  /** Matières de même code d'une année plus récente, cibles possibles d'une duplication. */
  targets: { courseId: string; yearLabel: string; hasContent: boolean }[];
  activeSpaceId: string | null;
  currentYearLabel: string | null;
}

export type SpaceResult = { kind: "ok"; data: SpaceView; vc: ViewerContext } | { kind: "denied" } | { kind: "missing" };

async function loadSpace(ctx: ServerContext, tx: TenantTx, spaceId: string): Promise<SpaceResult> {
  const organizationId = ctx.organizationId;
  const now = new Date();
  const vc = await loadViewer(ctx, tx);
  const space = await tx.courseSpace.findFirst({
    where: { id: spaceId, organizationId },
    select: {
      id: true,
      title: true,
      status: true,
      sourceSpaceId: true,
      course: {
        select: {
          id: true,
          code: true,
          title: true,
          academicYearId: true,
          programId: true,
          departmentId: true,
          academicYear: { select: { label: true } },
          program: { select: { name: true } },
          period: { select: { code: true } },
          staff: { select: { lead: true, teacher: { select: { firstName: true, lastName: true } } } },
        },
      },
      pages: {
        orderBy: [{ position: "asc" }, { title: "asc" }],
        select: {
          id: true,
          parentId: true,
          position: true,
          title: true,
          slug: true,
          published: true,
          publishAt: true,
          visibility: true,
          version: true,
          updatedAt: true,
          audiences: { select: { departmentId: true, groupId: true } },
        },
      },
    },
  });
  if (!space) return { kind: "missing" };
  const c = space.course;
  const status: VersionStatus = space.status;
  const ref = { id: c.id, code: c.code, departmentId: c.departmentId, academicYearId: c.academicYearId, programId: c.programId };
  if (!canReadSpace(vc.viewer, ref, status)) return { kind: "denied" };

  const pages: PageRow[] = space.pages
    .filter((p) =>
      canReadPage(
        vc.viewer,
        ref,
        status,
        {
          published: p.published,
          publishAt: p.publishAt,
          visibility: p.visibility,
          audienceDepartmentIds: p.audiences.flatMap((a) => (a.departmentId ? [a.departmentId] : [])),
          audienceGroupIds: p.audiences.flatMap((a) => (a.groupId ? [a.groupId] : [])),
        },
        now,
      ),
    )
    .map((p) => ({
      id: p.id,
      parentId: p.parentId,
      position: p.position,
      title: p.title,
      slug: p.slug,
      published: p.published,
      publishAt: p.publishAt,
      live: isLive(p, now),
      visibility: p.visibility,
      version: p.version,
      updatedAt: p.updatedAt,
    }));

  const sameCode = await tx.course.findMany({
    where: { organizationId, code: c.code, departmentId: c.departmentId, id: { not: c.id } },
    select: {
      id: true,
      academicYearId: true,
      programId: true,
      code: true,
      departmentId: true,
      academicYear: { select: { label: true, startsOn: true } },
      space: { select: { id: true, status: true, sourceSpaceId: true, _count: { select: { pages: true } } } },
    },
    orderBy: { academicYear: { startsOn: "desc" } },
  });
  const thisStart = await tx.academicYear.findFirst({ where: { id: c.academicYearId, organizationId }, select: { startsOn: true } });
  const archives: SpaceView["archives"] = [];
  const copies: SpaceView["copies"] = [];
  const targets: SpaceView["targets"] = [];
  let source: SpaceView["source"] = null;
  let activeSpaceId: string | null = status === "ACTIVE" ? space.id : null;
  for (const o of sameCode) {
    const st = o.space?.status;
    if (st === "ACTIVE" && o.space) activeSpaceId = o.space.id;
    if (o.space && st && canReadSpace(vc.viewer, o, st)) {
      archives.push({ spaceId: o.space.id, yearLabel: o.academicYear.label, status: st });
      if (o.space.sourceSpaceId === space.id) copies.push({ spaceId: o.space.id, yearLabel: o.academicYear.label, status: st });
      if (o.space.id === space.sourceSpaceId) source = { spaceId: o.space.id, yearLabel: o.academicYear.label };
    }
    if (thisStart && o.academicYear.startsOn > thisStart.startsOn) {
      targets.push({ courseId: o.id, yearLabel: o.academicYear.label, hasContent: (o.space?._count.pages ?? 0) > 0 });
    }
  }
  archives.sort((a, b) => b.yearLabel.localeCompare(a.yearLabel));

  return {
    kind: "ok",
    vc,
    data: {
      space: { id: space.id, title: space.title, sourceSpaceId: space.sourceSpaceId },
      course: {
        id: c.id,
        code: c.code,
        title: c.title,
        programName: c.program.name,
        periodCode: c.period.code,
        yearLabel: c.academicYear.label,
        academicYearId: c.academicYearId,
        programId: c.programId,
        departmentId: c.departmentId,
      },
      status,
      relation: relation(vc.viewer, ref),
      canManage: canManage(vc.viewer, ref, status),
      pages,
      staff: c.staff
        .map((s) => ({ name: `${s.teacher.firstName} ${s.teacher.lastName}`, lead: s.lead }))
        .sort((a, b) => Number(b.lead) - Number(a.lead) || a.name.localeCompare(b.name, "fr")),
      archives,
      source,
      copies,
      targets,
      activeSpaceId,
      currentYearLabel: vc.currentYear?.label ?? null,
    },
  };
}

export function getSpace(ctx: ServerContext, spaceId: string): Promise<SpaceResult> {
  return inTenant(ctx, (tx) => loadSpace(ctx, tx, spaceId));
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export interface AudienceOptions {
  departments: { id: string; name: string }[];
  groups: { id: string; name: string }[];
}

export interface PageDetail {
  id: string;
  title: string;
  contentMd: string;
  published: boolean;
  publishAt: Date | null;
  live: boolean;
  visibility: PageVisibility;
  /** Public choisi quand la visibilité est « départements » ou « groupes ». */
  audienceDepartmentIds: string[];
  audienceGroupIds: string[];
  version: number;
  updatedAt: Date;
  authorName: string | null;
  attachments: { id: string; fileName: string; sizeBytes: number }[];
  /** Séances qui renvoient vers cette page (Session.coursePageId). */
  sessions: { id: string; kind: string; startsAt: Date }[];
}

export type PageResult =
  | { kind: "ok"; space: SpaceView; page: PageDetail; audienceOptions: AudienceOptions | null }
  | { kind: "denied" }
  | { kind: "missing" };

async function loadPageDetail(ctx: ServerContext, tx: TenantTx, pageId: string, now: Date): Promise<PageDetail | null> {
  const page = await tx.coursePage.findFirst({
    where: { id: pageId, organizationId: ctx.organizationId },
    select: {
      id: true,
      title: true,
      contentMd: true,
      published: true,
      publishAt: true,
      visibility: true,
      version: true,
      updatedAt: true,
      author: { select: { firstName: true, lastName: true } },
      attachments: { select: { id: true, fileName: true, sizeBytes: true }, orderBy: { fileName: "asc" } },
      audiences: { select: { departmentId: true, groupId: true } },
      sessions: { where: { status: "PUBLIEE" }, orderBy: { startsAt: "asc" }, take: 20, select: { id: true, kind: true, startsAt: true } },
    },
  });
  if (!page) return null;
  return {
    id: page.id,
    title: page.title,
    contentMd: page.contentMd,
    published: page.published,
    publishAt: page.publishAt,
    live: isLive(page, now),
    visibility: page.visibility,
    audienceDepartmentIds: page.audiences.flatMap((a) => (a.departmentId ? [a.departmentId] : [])),
    audienceGroupIds: page.audiences.flatMap((a) => (a.groupId ? [a.groupId] : [])),
    version: page.version,
    updatedAt: page.updatedAt,
    authorName: page.author ? `${page.author.firstName} ${page.author.lastName}` : null,
    attachments: page.attachments,
    sessions: page.sessions,
  };
}

async function loadAudienceOptions(ctx: ServerContext, tx: TenantTx, space: SpaceView): Promise<AudienceOptions> {
  const organizationId = ctx.organizationId;
  const [departments, groups] = await Promise.all([
    tx.organization.findMany({ where: { organizationId, kind: "DEPARTEMENT", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    tx.group.findMany({
      where: { organizationId, academicYearId: space.course.academicYearId, departmentId: space.course.departmentId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return { departments, groups };
}

export function getPage(ctx: ServerContext, spaceId: string, pageId: string): Promise<PageResult> {
  return inTenant(ctx, async (tx) => {
    const res = await loadSpace(ctx, tx, spaceId);
    if (res.kind !== "ok") return res;
    if (!res.data.pages.some((p) => p.id === pageId)) {
      // Existe-t-elle ? Si oui, l'accès est refusé sans révéler le titre.
      const exists = await tx.coursePage.findFirst({ where: { id: pageId, spaceId, organizationId: ctx.organizationId }, select: { id: true } });
      return exists ? { kind: "denied" } : { kind: "missing" };
    }
    const page = await loadPageDetail(ctx, tx, pageId, new Date());
    if (!page) return { kind: "missing" };
    const audienceOptions = res.data.canManage ? await loadAudienceOptions(ctx, tx, res.data) : null;
    return { kind: "ok", space: res.data, page, audienceOptions };
  });
}

/* ------------------------------------------------------------------ */
/* Cours du jour (depuis une séance)                                   */
/* ------------------------------------------------------------------ */

export interface SessionDay {
  session: { id: string; kind: string; startsAt: Date; endsAt: Date; title: string | null; position: number | null };
  courseId: string;
  courseLabel: string;
  room: { id: string; name: string } | null;
  /** Besoins en matériel déclarés pour la séance (lien vers /materiel/emprunter?besoin=). */
  needs: { id: string; categoryName: string; deadline: Date }[];
  space: SpaceView | null;
  page: PageDetail | null;
  /** D'où vient la page affichée : lien enregistré sur la séance, ou page choisie dans l'adresse (?page=). */
  pageSource: "lien" | "parametre" | null;
  /** Page enregistrée sur la séance (Session.coursePageId), même si une autre est affichée. */
  linkedPageId: string | null;
  /** Page déduite de la directive « :::seance N » ou du titre : simple proposition pour l'équipe. */
  suggestion: { id: string; title: string } | null;
  prevSessionId: string | null;
  nextSessionId: string | null;
}

export type SessionDayResult = { kind: "ok"; data: SessionDay } | { kind: "denied" } | { kind: "missing" };

export function getSessionDay(ctx: ServerContext, sessionId: string, pageParam: string | null): Promise<SessionDayResult> {
  return inTenant(ctx, async (tx) => {
    const organizationId = ctx.organizationId;
    const now = new Date();
    const s = await tx.session.findFirst({
      where: { id: sessionId, organizationId, status: { in: ["BROUILLON", "PUBLIEE"] } },
      select: {
        id: true,
        kind: true,
        status: true,
        startsAt: true,
        endsAt: true,
        progressionItemId: true,
        coursePageId: true,
        courseId: true,
        course: { select: { code: true, title: true, space: { select: { id: true } } } },
        room: { select: { id: true, name: true } },
        equipmentNeeds: { orderBy: { deadline: "asc" }, select: { id: true, deadline: true, category: { select: { name: true } } } },
      },
    });
    if (!s) return { kind: "missing" };
    const item = s.progressionItemId
      ? await tx.progressionItem.findFirst({ where: { id: s.progressionItemId, organizationId }, select: { title: true, position: true } })
      : null;
    const [prev, next] = await Promise.all([
      tx.session.findFirst({
        where: { organizationId, courseId: s.courseId, status: "PUBLIEE", startsAt: { lt: s.startsAt } },
        orderBy: { startsAt: "desc" },
        select: { id: true },
      }),
      tx.session.findFirst({
        where: { organizationId, courseId: s.courseId, status: "PUBLIEE", startsAt: { gt: s.startsAt } },
        orderBy: { startsAt: "asc" },
        select: { id: true },
      }),
    ]);
    const base = {
      session: { id: s.id, kind: s.kind, startsAt: s.startsAt, endsAt: s.endsAt, title: item?.title ?? null, position: item?.position ?? null },
      courseId: s.courseId,
      courseLabel: `${s.course.code} ${s.course.title}`,
      room: s.room,
      needs: s.equipmentNeeds.map((n) => ({ id: n.id, categoryName: n.category.name, deadline: n.deadline })),
      linkedPageId: s.coursePageId,
      prevSessionId: prev?.id ?? null,
      nextSessionId: next?.id ?? null,
    };
    const empty = { space: null, page: null, pageSource: null, suggestion: null };
    if (!s.course.space) {
      // Séance de brouillon : réservée à ceux qui gèrent l'emploi du temps, pas aux lecteurs de cours.
      if (s.status !== "PUBLIEE" && ctx.dbRole !== "ENSEIGNANT") return { kind: "denied" };
      return { kind: "ok", data: { ...base, ...empty } };
    }

    const res = await loadSpace(ctx, tx, s.course.space.id);
    if (res.kind !== "ok") return { kind: res.kind };
    if (s.status !== "PUBLIEE" && !res.data.canManage) return { kind: "denied" };
    const readable = new Set(res.data.pages.map((p) => p.id));
    let pageId: string | null = null;
    let pageSource: SessionDay["pageSource"] = null;
    if (pageParam && readable.has(pageParam)) {
      pageId = pageParam;
      pageSource = "parametre";
    } else if (s.coursePageId && readable.has(s.coursePageId)) {
      pageId = s.coursePageId;
      pageSource = "lien";
    }

    let suggestion: SessionDay["suggestion"] = null;
    if (res.data.canManage && !s.coursePageId) {
      const contents = await tx.coursePage.findMany({
        where: { organizationId, spaceId: s.course.space.id, id: { in: res.data.pages.map((p) => p.id) } },
        select: { id: true, title: true, contentMd: true },
      });
      const hit = resolveSessionPage(contents, item);
      suggestion = hit ? { id: hit.id, title: hit.title } : null;
    }
    const page = pageId ? await loadPageDetail(ctx, tx, pageId, now) : null;
    return { kind: "ok", data: { ...base, space: res.data, page, pageSource: page ? pageSource : null, suggestion } };
  });
}
