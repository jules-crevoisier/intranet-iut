import "server-only";
import type { Prisma, TenantTx } from "@nexus/db";
import { inTenant, type ServerContext } from "@/server/context";
import {
  canManage,
  canReadPage,
  canReadSpace,
  relation,
  versionStatus,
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
    tx.enrollment.findMany({ where: { organizationId, studentId: ctx.userId }, select: { academicYearId: true, programId: true } }),
  ]);
  return {
    currentYear: year,
    viewer: {
      userId: ctx.userId,
      dbRole: ctx.dbRole,
      staffCourseIds: staff.map((s) => s.courseId),
      staffCodes: [...new Set(staff.map((s) => s.course.code))],
      enrollments,
    },
  };
}

/** Même règle que `canReadPage`, exprimée en filtre de base de données (recherche, récents). */
function pageAccessWhere(v: ViewerContext): Prisma.CoursePageWhereInput {
  const { viewer, currentYear } = v;
  const or: Prisma.CoursePageWhereInput[] = [];
  if (viewer.dbRole === "ENSEIGNANT" && viewer.staffCodes.length > 0) {
    or.push({ space: { course: { OR: [{ id: { in: viewer.staffCourseIds } }, { code: { in: viewer.staffCodes } }] } } });
  }
  const notFuture: Prisma.CourseWhereInput = currentYear ? { academicYear: { startsOn: { lte: currentYear.startsOn } } } : {};
  const orgYear: Prisma.CourseWhereInput =
    viewer.dbRole === "ETUDIANT" && currentYear ? { academicYearId: currentYear.id } : notFuture;
  or.push({ published: true, visibility: "ORGANISATION", space: { course: orgYear } });
  if (viewer.enrollments.length > 0) {
    or.push({
      published: true,
      visibility: "INSCRITS",
      space: { course: { OR: viewer.enrollments.map((e) => ({ academicYearId: e.academicYearId, programId: e.programId })) } },
    });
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
}

export interface SearchHit {
  id: string;
  spaceId: string;
  title: string;
  courseLabel: string;
  yearLabel: string;
  published: boolean;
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
            space: { select: { id: true, pages: { select: { published: true, visibility: true } } } },
          },
        });
        const mapped = rows.map((c): MyCourse => {
          const pages = c.space?.pages ?? [];
          const readable = pages.filter((p) => (isTeacher ? true : p.published && (p.visibility === "ORGANISATION" || (p.visibility === "INSCRITS" && ctx.dbRole === "ETUDIANT"))));
          return {
            courseId: c.id,
            code: c.code,
            title: c.title,
            programName: c.program.name,
            periodCode: c.period.code,
            spaceId: c.space?.id ?? null,
            publishedCount: readable.filter((p) => p.published).length,
            draftCount: isTeacher ? pages.filter((p) => !p.published).length : 0,
            isTeam: viewer.staffCourseIds.includes(c.id),
          };
        });
        courses = mapped.filter((c) => c.spaceId !== null || ctx.dbRole === "ETUDIANT");
        withoutSpace = isTeacher ? mapped.filter((c) => c.spaceId === null) : [];
        if (ctx.dbRole !== "ETUDIANT" && !isTeacher) courses = mapped.filter((c) => c.spaceId !== null);
      }
    }

    const access = pageAccessWhere(vc);
    const activeOnly: Prisma.CoursePageWhereInput = currentYear ? { space: { course: { academicYearId: currentYear.id } } } : {};
    const select = {
      id: true,
      spaceId: true,
      title: true,
      updatedAt: true,
      published: true,
      space: { select: { course: { select: { code: true, title: true, academicYear: { select: { label: true } } } } } },
    } satisfies Prisma.CoursePageSelect;

    const recentRows = await tx.coursePage.findMany({
      where: { organizationId, AND: [access, activeOnly, { published: true }] },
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
    });

    let drafts: RecentPage[] = [];
    if (isTeacher && viewer.staffCourseIds.length > 0) {
      const draftRows = await tx.coursePage.findMany({
        where: { organizationId, published: false, space: { courseId: { in: viewer.staffCourseIds } } },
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
  visibility: PageVisibility;
  version: number;
  updatedAt: Date;
}

export interface SpaceView {
  space: { id: string; title: string };
  course: { id: string; code: string; title: string; programName: string; periodCode: string; yearLabel: string; academicYearId: string; programId: string };
  status: VersionStatus;
  relation: Relation;
  canManage: boolean;
  pages: PageRow[];
  staff: { name: string; lead: boolean }[];
  archives: { spaceId: string; yearLabel: string; status: VersionStatus }[];
  /** Matières de même code d'une année plus récente, cibles possibles d'une duplication. */
  targets: { courseId: string; yearLabel: string; hasContent: boolean }[];
  activeSpaceId: string | null;
  currentYearLabel: string | null;
}

export type SpaceResult = { kind: "ok"; data: SpaceView; vc: ViewerContext } | { kind: "denied" } | { kind: "missing" };

async function loadSpace(ctx: ServerContext, tx: TenantTx, spaceId: string): Promise<SpaceResult> {
  const organizationId = ctx.organizationId;
  const vc = await loadViewer(ctx, tx);
  const space = await tx.courseSpace.findFirst({
    where: { id: spaceId, organizationId },
    select: {
      id: true,
      title: true,
      course: {
        select: {
          id: true,
          code: true,
          title: true,
          academicYearId: true,
          programId: true,
          departmentId: true,
          academicYear: { select: { label: true, startsOn: true } },
          program: { select: { name: true } },
          period: { select: { code: true } },
          staff: { select: { lead: true, teacher: { select: { firstName: true, lastName: true } } } },
        },
      },
      pages: {
        orderBy: [{ position: "asc" }, { title: "asc" }],
        select: { id: true, parentId: true, position: true, title: true, slug: true, published: true, visibility: true, version: true, updatedAt: true },
      },
    },
  });
  if (!space) return { kind: "missing" };
  const c = space.course;
  if (!vc.currentYear) return { kind: "denied" };
  const status = versionStatus(c.academicYear.startsOn, vc.currentYear.startsOn);
  const ref = { id: c.id, code: c.code, academicYearId: c.academicYearId, programId: c.programId };
  if (!canReadSpace(vc.viewer, ref, status)) return { kind: "denied" };

  const pages = space.pages.filter((p) => canReadPage(vc.viewer, ref, status, p));

  const sameCode = await tx.course.findMany({
    where: { organizationId, code: c.code, departmentId: c.departmentId, id: { not: c.id } },
    select: {
      id: true,
      academicYearId: true,
      programId: true,
      code: true,
      academicYear: { select: { label: true, startsOn: true } },
      space: { select: { id: true, _count: { select: { pages: true } } } },
    },
    orderBy: { academicYear: { startsOn: "desc" } },
  });
  const archives: SpaceView["archives"] = [];
  const targets: SpaceView["targets"] = [];
  let activeSpaceId: string | null = status === "ACTIVE" ? space.id : null;
  for (const o of sameCode) {
    const st = versionStatus(o.academicYear.startsOn, vc.currentYear.startsOn);
    if (st === "ACTIVE" && o.space) activeSpaceId = o.space.id;
    if (o.space && canReadSpace(vc.viewer, o, st)) archives.push({ spaceId: o.space.id, yearLabel: o.academicYear.label, status: st });
    if (o.academicYear.startsOn > c.academicYear.startsOn) {
      targets.push({ courseId: o.id, yearLabel: o.academicYear.label, hasContent: (o.space?._count.pages ?? 0) > 0 });
    }
  }
  archives.sort((a, b) => b.yearLabel.localeCompare(a.yearLabel));

  return {
    kind: "ok",
    vc,
    data: {
      space: { id: space.id, title: space.title },
      course: {
        id: c.id,
        code: c.code,
        title: c.title,
        programName: c.program.name,
        periodCode: c.period.code,
        yearLabel: c.academicYear.label,
        academicYearId: c.academicYearId,
        programId: c.programId,
      },
      status,
      relation: relation(vc.viewer, ref),
      canManage: canManage(vc.viewer, ref, status),
      pages: pages.map((p) => ({ ...p, visibility: p.visibility })),
      staff: c.staff
        .map((s) => ({ name: `${s.teacher.firstName} ${s.teacher.lastName}`, lead: s.lead }))
        .sort((a, b) => Number(b.lead) - Number(a.lead) || a.name.localeCompare(b.name, "fr")),
      archives,
      targets,
      activeSpaceId,
      currentYearLabel: vc.currentYear.label,
    },
  };
}

export function getSpace(ctx: ServerContext, spaceId: string): Promise<SpaceResult> {
  return inTenant(ctx, (tx) => loadSpace(ctx, tx, spaceId));
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export interface PageDetail {
  id: string;
  title: string;
  contentMd: string;
  published: boolean;
  visibility: PageVisibility;
  version: number;
  updatedAt: Date;
  authorName: string | null;
  attachments: { id: string; fileName: string; sizeBytes: number }[];
}

export type PageResult =
  | { kind: "ok"; space: SpaceView; page: PageDetail }
  | { kind: "denied" }
  | { kind: "missing" };

export function getPage(ctx: ServerContext, spaceId: string, pageId: string): Promise<PageResult> {
  return inTenant(ctx, async (tx) => {
    const res = await loadSpace(ctx, tx, spaceId);
    if (res.kind !== "ok") return res;
    if (!res.data.pages.some((p) => p.id === pageId)) {
      // Existe-t-elle ? Si oui, l'accès est refusé sans révéler le titre.
      const exists = await tx.coursePage.findFirst({ where: { id: pageId, spaceId, organizationId: ctx.organizationId }, select: { id: true } });
      return exists ? { kind: "denied" } : { kind: "missing" };
    }
    const page = await tx.coursePage.findFirst({
      where: { id: pageId, spaceId, organizationId: ctx.organizationId },
      select: {
        id: true,
        title: true,
        contentMd: true,
        published: true,
        visibility: true,
        version: true,
        updatedAt: true,
        author: { select: { firstName: true, lastName: true } },
        attachments: { select: { id: true, fileName: true, sizeBytes: true }, orderBy: { fileName: "asc" } },
      },
    });
    if (!page) return { kind: "missing" };
    return {
      kind: "ok",
      space: res.data,
      page: {
        id: page.id,
        title: page.title,
        contentMd: page.contentMd,
        published: page.published,
        visibility: page.visibility,
        version: page.version,
        updatedAt: page.updatedAt,
        authorName: page.author ? `${page.author.firstName} ${page.author.lastName}` : null,
        attachments: page.attachments,
      },
    };
  });
}

/* ------------------------------------------------------------------ */
/* Cours du jour (depuis une séance)                                   */
/* ------------------------------------------------------------------ */

export interface SessionDay {
  session: { id: string; kind: string; startsAt: Date; endsAt: Date; title: string | null; position: number | null };
  courseLabel: string;
  space: SpaceView | null;
  page: PageDetail | null;
  /** Page choisie par l'enseignant (paramètre) plutôt que déduite de la progression. */
  pageFromParam: boolean;
  prevSessionId: string | null;
  nextSessionId: string | null;
}

export type SessionDayResult = { kind: "ok"; data: SessionDay } | { kind: "denied" } | { kind: "missing" };

export function getSessionDay(ctx: ServerContext, sessionId: string, pageParam: string | null): Promise<SessionDayResult> {
  return inTenant(ctx, async (tx) => {
    const organizationId = ctx.organizationId;
    const s = await tx.session.findFirst({
      where: { id: sessionId, organizationId, status: { not: "ANNULEE" } },
      select: {
        id: true,
        kind: true,
        startsAt: true,
        endsAt: true,
        progressionItemId: true,
        courseId: true,
        course: { select: { code: true, title: true, space: { select: { id: true } } } },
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
      courseLabel: `${s.course.code} ${s.course.title}`,
      prevSessionId: prev?.id ?? null,
      nextSessionId: next?.id ?? null,
    };
    if (!s.course.space) return { kind: "ok", data: { ...base, space: null, page: null, pageFromParam: false } };

    const res = await loadSpace(ctx, tx, s.course.space.id);
    if (res.kind !== "ok") return { kind: res.kind };
    let pageId: string | null = null;
    let fromParam = false;
    if (pageParam && res.data.pages.some((p) => p.id === pageParam)) {
      pageId = pageParam;
      fromParam = true;
    } else {
      const contents = await tx.coursePage.findMany({
        where: { organizationId, spaceId: s.course.space.id, id: { in: res.data.pages.map((p) => p.id) } },
        select: { id: true, title: true, contentMd: true },
      });
      pageId = resolveSessionPage(contents, item)?.id ?? null;
    }
    if (!pageId) return { kind: "ok", data: { ...base, space: res.data, page: null, pageFromParam: false } };
    const detail = await tx.coursePage.findFirst({
      where: { id: pageId, organizationId },
      select: {
        id: true,
        title: true,
        contentMd: true,
        published: true,
        visibility: true,
        version: true,
        updatedAt: true,
        author: { select: { firstName: true, lastName: true } },
        attachments: { select: { id: true, fileName: true, sizeBytes: true } },
      },
    });
    const page: PageDetail | null = detail
      ? {
          id: detail.id,
          title: detail.title,
          contentMd: detail.contentMd,
          published: detail.published,
          visibility: detail.visibility,
          version: detail.version,
          updatedAt: detail.updatedAt,
          authorName: detail.author ? `${detail.author.firstName} ${detail.author.lastName}` : null,
          attachments: detail.attachments,
        }
      : null;
    return { kind: "ok", data: { ...base, space: res.data, page, pageFromParam: fromParam } };
  });
}
