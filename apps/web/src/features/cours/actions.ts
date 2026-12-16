"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { CourseSpaceStatus, TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import type { PageVisibility } from "./access";
import { planDuplication, type SourcePage } from "./duplication";
import { checkPublishable } from "./markdown";
import { changedPages, moveToParent, moveWithinParent, uniqueSlug, type TreePage } from "./tree";
import { CONTENT_MAX, isDuplicationMode, isId, isVisibility, needsAudience, parsePublishAt, sameTitle, validateTitle } from "./validation";

export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string; issues?: string[] };

/** Erreur attendue (droits, validation) : son message est montré tel quel à l'utilisateur. */
class ActionError extends Error {
  constructor(
    message: string,
    readonly issues?: string[],
  ) {
    super(message);
  }
}

async function run<T extends object>(fn: (ctx: ServerContext) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const ctx = await getContext();
    const value = await fn(ctx);
    return { ok: true, ...value };
  } catch (e) {
    if (e instanceof ActionError) return { ok: false, error: e.message, issues: e.issues };
    console.error("[cours] action en échec", e);
    return { ok: false, error: "Une erreur est survenue. Réessayez dans un instant." };
  }
}

const PILOT_ROLES = ["CHEF_DEPARTEMENT", "RESPONSABLE_FORMATION"];

/** Rôles qui créent et éditent des cours : intervenants et pilotage (responsable de formation, chef de département). */
function requireEditorRole(ctx: ServerContext) {
  if (ctx.dbRole !== "ENSEIGNANT" && !PILOT_ROLES.includes(ctx.dbRole)) {
    throw new ActionError("Seuls l’équipe de la matière, le responsable de formation et le chef de département peuvent modifier un cours.");
  }
}

/**
 * Matière modifiable : intervenant de la matière, ou pilotage (responsable de formation, chef de département)
 * du département de la matière ; version non archivée selon CourseSpace.status (COU-CA-14).
 */
async function authorizeCourse(ctx: ServerContext, tx: TenantTx, courseId: string) {
  requireEditorRole(ctx);
  const organizationId = ctx.organizationId;
  const course = await tx.course.findFirst({
    where: { id: courseId, organizationId },
    select: {
      id: true,
      code: true,
      departmentId: true,
      academicYearId: true,
      academicYear: { select: { startsOn: true, label: true, current: true } },
      space: { select: { id: true, status: true } },
    },
  });
  if (!course) throw new ActionError("Cette matière est introuvable.");
  if (ctx.dbRole === "ENSEIGNANT") {
    const staff = await tx.courseStaff.findFirst({ where: { organizationId, courseId, teacherId: ctx.userId }, select: { id: true } });
    if (!staff) throw new ActionError("Vous ne faites pas partie de l’équipe de cette matière.");
  } else if (course.departmentId !== ctx.scopeId) {
    throw new ActionError("Cette matière dépend d’un autre département.");
  }
  const status: CourseSpaceStatus | null = course.space?.status ?? null;
  if (status === "ARCHIVEE") {
    throw new ActionError(`La version ${course.academicYear.label} est archivée : elle n’est plus modifiable. Dupliquez-la vers l’année en cours.`);
  }
  return { course, status };
}

/** Statut d'un nouvel espace : actif si l'année est la courante, à venir si elle commence plus tard. */
async function statusForYear(ctx: ServerContext, tx: TenantTx, year: { current: boolean; startsOn: Date }): Promise<CourseSpaceStatus> {
  if (year.current) return "ACTIVE";
  const current = await tx.academicYear.findFirst({ where: { organizationId: ctx.organizationId, current: true }, select: { startsOn: true } });
  if (current && year.startsOn <= current.startsOn) throw new ActionError("Cette matière appartient à une année passée : on ne crée pas d’espace dans une archive.");
  return "A_VENIR";
}

async function audit(ctx: ServerContext, tx: TenantTx, action: string, entityType: string, entityId: string, details: Record<string, string | number | boolean | null>) {
  await tx.auditLog.create({
    data: { organizationId: ctx.organizationId, actorId: ctx.userId, action, entityType, entityId, details },
  });
}

function refresh(spaceId: string, pageId?: string) {
  revalidatePath("/cours");
  revalidatePath(`/cours/${spaceId}`);
  if (pageId) {
    revalidatePath(`/cours/${spaceId}/${pageId}`);
    revalidatePath(`/cours/${spaceId}/${pageId}/editer`);
  }
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

export interface SavePageInput {
  spaceId: string;
  pageId: string;
  title: string;
  contentMd: string;
  published: boolean;
  visibility: PageVisibility;
  /** Publication programmée (« AAAA-MM-JJThh:mm », heure de Paris) ou null : la page ne devient visible qu'à cette date. */
  publishAt: string | null;
  /** Public quand la visibilité est « départements » ou « groupes ». */
  audienceDepartmentIds: string[];
  audienceGroupIds: string[];
  /** Version que l'éditeur a chargée : détecte une modification concurrente. */
  expectedVersion: number;
}

export async function savePage(input: SavePageInput): Promise<ActionResult<{ version: number; savedAt: string }>> {
  return run(async (ctx) => {
    if (!isId(input?.spaceId) || !isId(input?.pageId)) throw new ActionError("Page introuvable.");
    const title = validateTitle(input.title);
    if (!title.ok) throw new ActionError(title.error);
    if (typeof input.contentMd !== "string" || input.contentMd.length > CONTENT_MAX) {
      throw new ActionError(`Le contenu ne peut pas dépasser ${CONTENT_MAX.toLocaleString("fr-FR")} caractères.`);
    }
    if (typeof input.published !== "boolean" || !isVisibility(input.visibility)) throw new ActionError("Paramètres de publication invalides.");
    const when = parsePublishAt(input.publishAt);
    if (!when.ok) throw new ActionError(when.error);
    if (when.value && !input.published) throw new ActionError("Une date de publication programmée suppose que la page soit marquée « Publié ».");
    const publishAt = input.published ? when.value : null;
    const depIds = input.visibility === "DEPARTEMENTS" ? [...new Set(input.audienceDepartmentIds ?? [])] : [];
    const grpIds = input.visibility === "GROUPES" ? [...new Set(input.audienceGroupIds ?? [])] : [];
    if (![...depIds, ...grpIds].every(isId)) throw new ActionError("Public invalide.");
    if (needsAudience(input.visibility) && depIds.length + grpIds.length === 0) {
      throw new ActionError(input.visibility === "DEPARTEMENTS" ? "Choisissez au moins un département." : "Choisissez au moins un groupe.");
    }

    return inTenant(ctx, async (tx) => {
      const page = await tx.coursePage.findFirst({
        where: { id: input.pageId, spaceId: input.spaceId, organizationId: ctx.organizationId },
        select: { id: true, parentId: true, title: true, version: true, published: true, publishAt: true, visibility: true, space: { select: { courseId: true } } },
      });
      if (!page) throw new ActionError("Cette page est introuvable.");
      await authorizeCourse(ctx, tx, page.space.courseId);

      if (page.version !== input.expectedVersion) {
        throw new ActionError(
          `Cette page a été modifiée entre-temps (version ${page.version}). Copiez votre texte, rechargez la page, puis reportez vos changements.`,
        );
      }
      if (!sameTitle(page.title, title.value)) {
        const siblings = await tx.coursePage.findMany({
          where: { spaceId: input.spaceId, parentId: page.parentId, id: { not: page.id }, organizationId: ctx.organizationId },
          select: { title: true },
        });
        if (siblings.some((s) => sameTitle(s.title, title.value))) {
          throw new ActionError("Une page de même titre existe déjà à cet endroit.");
        }
      }
      if (input.published) {
        const issues = checkPublishable(input.contentMd);
        if (issues.length > 0) {
          throw new ActionError("Publication refusée : corrigez d’abord les points d’accessibilité signalés.", issues.map((i) => i.message));
        }
        if (input.contentMd.trim() === "") throw new ActionError("Une page vide ne peut pas être publiée.");
      }

      if (depIds.length > 0) {
        const n = await tx.organization.count({ where: { id: { in: depIds }, organizationId: ctx.organizationId, kind: "DEPARTEMENT" } });
        if (n !== depIds.length) throw new ActionError("Un des départements choisis est introuvable.");
      }
      if (grpIds.length > 0) {
        const n = await tx.group.count({ where: { id: { in: grpIds }, organizationId: ctx.organizationId } });
        if (n !== grpIds.length) throw new ActionError("Un des groupes choisis est introuvable.");
      }

      const version = page.version + 1;
      const updated = await tx.coursePage.update({
        where: { id: page.id },
        data: { title: title.value, contentMd: input.contentMd, published: input.published, publishAt, visibility: input.visibility, version, authorId: ctx.userId },
        select: { updatedAt: true },
      });
      await tx.coursePageAudience.deleteMany({ where: { pageId: page.id, organizationId: ctx.organizationId } });
      if (depIds.length + grpIds.length > 0) {
        await tx.coursePageAudience.createMany({
          data: [
            ...depIds.map((departmentId) => ({ organizationId: ctx.organizationId, pageId: page.id, departmentId })),
            ...grpIds.map((groupId) => ({ organizationId: ctx.organizationId, pageId: page.id, groupId })),
          ],
        });
      }
      await tx.coursePageVersion.create({
        data: { organizationId: ctx.organizationId, pageId: page.id, version, title: title.value, contentMd: input.contentMd, authorId: ctx.userId },
      });
      const scheduleChanged = (publishAt?.getTime() ?? null) !== (page.publishAt?.getTime() ?? null);
      const verb =
        input.published !== page.published
          ? input.published
            ? publishAt
              ? "coursepage.schedule"
              : "coursepage.publish"
            : "coursepage.unpublish"
          : scheduleChanged
            ? "coursepage.schedule"
            : input.visibility !== page.visibility
              ? "coursepage.visibility"
              : "coursepage.update";
      await audit(ctx, tx, verb, "CoursePage", page.id, {
        version,
        published: input.published,
        visibility: input.visibility,
        publishAt: publishAt?.toISOString() ?? null,
        audienceCount: depIds.length + grpIds.length,
        previousPublished: page.published,
        previousVisibility: page.visibility,
      });
      refresh(input.spaceId, page.id);
      return { version, savedAt: updated.updatedAt.toISOString() };
    });
  });
}

export async function createPage(input: { spaceId: string; parentId: string | null; title: string }): Promise<ActionResult<{ pageId: string }>> {
  return run(async (ctx) => {
    if (!isId(input?.spaceId) || (input.parentId !== null && !isId(input.parentId))) throw new ActionError("Espace de cours introuvable.");
    const title = validateTitle(input.title);
    if (!title.ok) throw new ActionError(title.error);
    return inTenant(ctx, async (tx) => {
      const space = await tx.courseSpace.findFirst({ where: { id: input.spaceId, organizationId: ctx.organizationId }, select: { courseId: true } });
      if (!space) throw new ActionError("Espace de cours introuvable.");
      await authorizeCourse(ctx, tx, space.courseId);
      if (input.parentId) {
        const parent = await tx.coursePage.findFirst({ where: { id: input.parentId, spaceId: input.spaceId, organizationId: ctx.organizationId }, select: { id: true } });
        if (!parent) throw new ActionError("La page parente est introuvable.");
      }
      const siblings = await tx.coursePage.findMany({
        where: { spaceId: input.spaceId, parentId: input.parentId, organizationId: ctx.organizationId },
        select: { title: true, slug: true, position: true },
      });
      if (siblings.some((s) => sameTitle(s.title, title.value))) throw new ActionError("Une page de même titre existe déjà à cet endroit.");
      const page = await tx.coursePage.create({
        data: {
          organizationId: ctx.organizationId,
          spaceId: input.spaceId,
          parentId: input.parentId,
          slug: uniqueSlug(title.value, siblings.map((s) => s.slug)),
          title: title.value,
          position: siblings.reduce((m, s) => Math.max(m, s.position + 1), 0),
          contentMd: `## ${title.value}\n\n`,
          published: false,
          visibility: "INSCRITS",
          authorId: ctx.userId,
        },
        select: { id: true },
      });
      await tx.coursePageVersion.create({
        data: { organizationId: ctx.organizationId, pageId: page.id, version: 1, title: title.value, contentMd: `## ${title.value}\n\n`, authorId: ctx.userId },
      });
      await audit(ctx, tx, "coursepage.create", "CoursePage", page.id, { spaceId: input.spaceId, parentId: input.parentId });
      refresh(input.spaceId);
      return { pageId: page.id };
    });
  });
}

export type MoveInput = { spaceId: string; pageId: string } & ({ move: "up" | "down" } | { move: "parent"; parentId: string | null });

/** Réordonnancement du sommaire : Monter, Descendre, Déplacer vers (sans glisser-déposer). */
export async function movePage(input: MoveInput): Promise<ActionResult> {
  return run(async (ctx) => {
    if (!isId(input?.spaceId) || !isId(input?.pageId)) throw new ActionError("Page introuvable.");
    return inTenant(ctx, async (tx) => {
      const space = await tx.courseSpace.findFirst({ where: { id: input.spaceId, organizationId: ctx.organizationId }, select: { courseId: true } });
      if (!space) throw new ActionError("Espace de cours introuvable.");
      await authorizeCourse(ctx, tx, space.courseId);
      const rows = await tx.coursePage.findMany({
        where: { spaceId: input.spaceId, organizationId: ctx.organizationId },
        select: { id: true, parentId: true, position: true, title: true, slug: true },
      });
      const pages: (TreePage & { slug: string })[] = rows;
      let after: (TreePage & { slug: string })[] | null;
      if (input.move !== "parent") after = moveWithinParent(pages, input.pageId, input.move === "up" ? -1 : 1);
      else {
        if (input.parentId !== null && !isId(input.parentId)) throw new ActionError("Destination invalide.");
        after = moveToParent(pages, input.pageId, input.parentId);
        if (after) {
          const moved = after.find((p) => p.id === input.pageId)!;
          const clash = after.some((p) => p.id !== moved.id && p.parentId === moved.parentId && sameTitle(p.title, moved.title));
          if (clash) throw new ActionError("Une page de même titre existe déjà à cette destination.");
        }
      }
      if (!after) throw new ActionError("Ce déplacement n’est pas possible.");
      for (const p of changedPages(pages, after)) {
        const moved = p.id === input.pageId && p.parentId !== pages.find((o) => o.id === p.id)!.parentId;
        const taken = after.filter((o) => o.parentId === p.parentId && o.id !== p.id).map((o) => o.slug);
        await tx.coursePage.update({
          where: { id: p.id },
          data: { position: p.position, parentId: p.parentId, ...(moved ? { slug: uniqueSlug(p.title, taken) } : {}) },
        });
      }
      await audit(ctx, tx, "coursepage.move", "CoursePage", input.pageId, {
        move: input.move,
        parentId: input.move === "parent" ? input.parentId : null,
      });
      refresh(input.spaceId, input.pageId);
      return {};
    });
  });
}

export async function deletePage(input: { spaceId: string; pageId: string }): Promise<ActionResult> {
  return run(async (ctx) => {
    if (!isId(input?.spaceId) || !isId(input?.pageId)) throw new ActionError("Page introuvable.");
    return inTenant(ctx, async (tx) => {
      const page = await tx.coursePage.findFirst({
        where: { id: input.pageId, spaceId: input.spaceId, organizationId: ctx.organizationId },
        select: { id: true, title: true, space: { select: { courseId: true } }, _count: { select: { children: true } } },
      });
      if (!page) throw new ActionError("Cette page est introuvable.");
      await authorizeCourse(ctx, tx, page.space.courseId);
      if (page._count.children > 0) throw new ActionError("Cette page contient des sous-pages : déplacez-les ou supprimez-les d’abord.");
      await tx.coursePage.delete({ where: { id: page.id } });
      await audit(ctx, tx, "coursepage.delete", "CoursePage", page.id, { title: page.title, spaceId: input.spaceId });
      refresh(input.spaceId);
      return {};
    });
  });
}

/* ------------------------------------------------------------------ */
/* Espaces et versions                                                 */
/* ------------------------------------------------------------------ */

export async function createSpace(input: { courseId: string }): Promise<ActionResult<{ spaceId: string }>> {
  return run(async (ctx) => {
    if (!isId(input?.courseId)) throw new ActionError("Matière introuvable.");
    return inTenant(ctx, async (tx) => {
      await authorizeCourse(ctx, tx, input.courseId);
      const course = await tx.course.findFirst({
        where: { id: input.courseId, organizationId: ctx.organizationId },
        select: { title: true, academicYear: { select: { current: true, startsOn: true } }, space: { select: { id: true } } },
      });
      if (!course) throw new ActionError("Matière introuvable.");
      if (course.space) return { spaceId: course.space.id };
      const status = await statusForYear(ctx, tx, course.academicYear);
      const space = await tx.courseSpace.create({
        data: { organizationId: ctx.organizationId, courseId: input.courseId, title: course.title, status },
        select: { id: true },
      });
      await audit(ctx, tx, "coursespace.create", "CourseSpace", space.id, { courseId: input.courseId, status });
      refresh(space.id);
      return { spaceId: space.id };
    });
  });
}

/**
 * Duplique un espace vers la même matière d'une année plus récente (COU-CA-03) :
 * nouvelles pages en brouillon, source inchangée, pièces jointes non copiées.
 */
export async function duplicateSpace(input: { sourceSpaceId: string; targetCourseId: string; mode: string }): Promise<ActionResult<{ spaceId: string; pageCount: number }>> {
  return run(async (ctx) => {
    if (!isId(input?.sourceSpaceId) || !isId(input?.targetCourseId)) throw new ActionError("Matière introuvable.");
    if (!isDuplicationMode(input.mode)) throw new ActionError("Périmètre de duplication invalide.");
    const mode = input.mode;
    requireEditorRole(ctx);
    return inTenant(ctx, async (tx) => {
      const organizationId = ctx.organizationId;
      const source = await tx.courseSpace.findFirst({
        where: { id: input.sourceSpaceId, organizationId },
        select: {
          id: true,
          course: { select: { id: true, code: true, departmentId: true, academicYear: { select: { startsOn: true, label: true } } } },
          pages: {
            select: {
              id: true,
              parentId: true,
              position: true,
              title: true,
              slug: true,
              contentMd: true,
              visibility: true,
              published: true,
              audiences: { select: { departmentId: true } },
            },
          },
        },
      });
      if (!source) throw new ActionError("L’espace source est introuvable.");
      const target = await tx.course.findFirst({
        where: { id: input.targetCourseId, organizationId },
        select: {
          id: true,
          code: true,
          departmentId: true,
          title: true,
          academicYear: { select: { startsOn: true, label: true, current: true } },
          space: { select: { id: true, status: true, _count: { select: { pages: true } } } },
        },
      });
      if (!target) throw new ActionError("La matière de destination est introuvable.");
      if (target.code !== source.course.code || target.departmentId !== source.course.departmentId) {
        throw new ActionError("La destination doit être la même matière, pour une autre année.");
      }
      if (target.academicYear.startsOn <= source.course.academicYear.startsOn) {
        throw new ActionError("La destination doit être une année plus récente que la source.");
      }
      if (ctx.dbRole === "ENSEIGNANT") {
        const team = await tx.courseStaff.findFirst({
          where: { organizationId, teacherId: ctx.userId, courseId: { in: [source.course.id, target.id] } },
          select: { id: true },
        });
        if (!team) throw new ActionError("Vous ne faites pas partie de l’équipe de cette matière.");
      } else if (source.course.departmentId !== ctx.scopeId) {
        throw new ActionError("Cette matière dépend d’un autre département.");
      }
      if (target.space?.status === "ARCHIVEE") throw new ActionError("L’année de destination est archivée.");
      if (target.space && target.space._count.pages > 0) {
        throw new ActionError(`L’année ${target.academicYear.label} contient déjà des pages : la duplication écraserait du contenu.`);
      }
      if (source.pages.length === 0) throw new ActionError("L’espace source est vide : il n’y a rien à dupliquer.");

      const plan = planDuplication(source.pages as SourcePage[], mode);
      // La nouvelle version garde la trace de son origine (sourceSpaceId) ; à venir tant que l'année n'est pas courante.
      const status = await statusForYear(ctx, tx, target.academicYear);
      const spaceId = target.space
        ? (await tx.courseSpace.update({ where: { id: target.space.id }, data: { sourceSpaceId: source.id }, select: { id: true } })).id
        : (await tx.courseSpace.create({ data: { organizationId, courseId: target.id, title: target.title, status, sourceSpaceId: source.id }, select: { id: true } })).id;

      const ids = new Map(plan.map((p) => [p.tempId, randomUUID()]));
      await tx.coursePage.createMany({
        data: plan.map((p) => ({
          id: ids.get(p.tempId)!,
          organizationId,
          spaceId,
          parentId: p.parentTempId ? ids.get(p.parentTempId)! : null,
          slug: p.slug,
          title: p.title,
          position: p.position,
          contentMd: p.contentMd,
          version: 1,
          published: false,
          visibility: p.visibility,
          authorId: ctx.userId,
        })),
      });
      await tx.coursePageVersion.createMany({
        data: plan.map((p) => ({ organizationId, pageId: ids.get(p.tempId)!, version: 1, title: p.title, contentMd: p.contentMd, authorId: ctx.userId })),
      });
      // Les départements du public sont repris ; les groupes, propres à l'année, ne le sont pas (voir planDuplication).
      const depBySource = new Map(source.pages.map((p) => [p.id, p.audiences.flatMap((a) => (a.departmentId ? [a.departmentId] : []))]));
      const audienceRows = plan.flatMap((p) =>
        p.visibility === "DEPARTEMENTS"
          ? (depBySource.get(p.sourceId) ?? []).map((departmentId) => ({ organizationId, pageId: ids.get(p.tempId)!, departmentId }))
          : [],
      );
      if (audienceRows.length > 0) await tx.coursePageAudience.createMany({ data: audienceRows });
      await audit(ctx, tx, "coursespace.duplicate", "CourseSpace", spaceId, {
        sourceSpaceId: source.id,
        targetCourseId: target.id,
        mode,
        pageCount: plan.length,
      });
      refresh(spaceId);
      refresh(source.id);
      return { spaceId, pageCount: plan.length };
    });
  });
}

/* ------------------------------------------------------------------ */
/* Cycle de vie d'une version                                          */
/* ------------------------------------------------------------------ */

/**
 * Change le statut d'une version : une version à venir devient active (la version active de la même matière
 * passe alors en archives), ou la version active est archivée.
 */
export async function changeSpaceStatus(input: { spaceId: string; to: string }): Promise<ActionResult<{ status: CourseSpaceStatus }>> {
  return run(async (ctx) => {
    if (!isId(input?.spaceId)) throw new ActionError("Espace de cours introuvable.");
    if (input.to !== "ACTIVE" && input.to !== "ARCHIVEE") throw new ActionError("Statut invalide.");
    const to: CourseSpaceStatus = input.to;
    return inTenant(ctx, async (tx) => {
      const organizationId = ctx.organizationId;
      const space = await tx.courseSpace.findFirst({
        where: { id: input.spaceId, organizationId },
        select: { id: true, status: true, courseId: true, course: { select: { code: true, departmentId: true } } },
      });
      if (!space) throw new ActionError("Espace de cours introuvable.");
      await authorizeCourse(ctx, tx, space.courseId);
      if (to === "ACTIVE") {
        if (space.status !== "A_VENIR") throw new ActionError("Seule une version à venir peut être activée.");
        const previous = await tx.courseSpace.findMany({
          where: { organizationId, status: "ACTIVE", id: { not: space.id }, course: { code: space.course.code, departmentId: space.course.departmentId } },
          select: { id: true },
        });
        if (previous.length > 0) {
          await tx.courseSpace.updateMany({ where: { id: { in: previous.map((p) => p.id) }, organizationId }, data: { status: "ARCHIVEE", archivedAt: new Date() } });
        }
        await tx.courseSpace.update({ where: { id: space.id }, data: { status: "ACTIVE", archivedAt: null } });
      } else {
        if (space.status !== "ACTIVE") throw new ActionError("Seule la version active peut être archivée.");
        await tx.courseSpace.update({ where: { id: space.id }, data: { status: "ARCHIVEE", archivedAt: new Date() } });
      }
      await audit(ctx, tx, to === "ACTIVE" ? "coursespace.activate" : "coursespace.archive", "CourseSpace", space.id, { from: space.status, to });
      refresh(space.id);
      return { status: to };
    });
  });
}

/* ------------------------------------------------------------------ */
/* Séance : page de cours associée                                     */
/* ------------------------------------------------------------------ */

/** Associe (ou dissocie, avec pageId = null) la page de cours d'une séance : champ Session.coursePageId. */
export async function linkSessionPage(input: { sessionId: string; pageId: string | null }): Promise<ActionResult> {
  return run(async (ctx) => {
    if (!isId(input?.sessionId) || (input.pageId !== null && !isId(input.pageId))) throw new ActionError("Séance introuvable.");
    return inTenant(ctx, async (tx) => {
      const organizationId = ctx.organizationId;
      const session = await tx.session.findFirst({ where: { id: input.sessionId, organizationId }, select: { id: true, courseId: true, coursePageId: true } });
      if (!session) throw new ActionError("Séance introuvable.");
      const { course } = await authorizeCourse(ctx, tx, session.courseId);
      if (!course.space) throw new ActionError("Cette matière n’a pas encore d’espace de cours.");
      if (input.pageId) {
        const page = await tx.coursePage.findFirst({ where: { id: input.pageId, organizationId, spaceId: course.space.id }, select: { id: true } });
        if (!page) throw new ActionError("Cette page n’appartient pas au cours de la séance.");
      }
      await tx.session.update({ where: { id: session.id }, data: { coursePageId: input.pageId } });
      await audit(ctx, tx, "session.coursepage", "Session", session.id, { coursePageId: input.pageId, previous: session.coursePageId });
      revalidatePath(`/cours/seance/${session.id}`);
      return {};
    });
  });
}


/* ------------------------------------------------------------------ */
/* Fichiers joints                                                     */
/* ------------------------------------------------------------------ */

const FICHIER_MAX = 8 * 1024 * 1024;

/** Joint un fichier (8 Mo au plus) à une page de cours. Le fichier est stocké en base et téléchargeable depuis la page. */
export async function joindreFichier(formData: FormData): Promise<ActionResult> {
  return run(async (ctx) => {
    const spaceId = String(formData.get("spaceId") ?? "");
    const pageId = String(formData.get("pageId") ?? "");
    const file = formData.get("fichier");
    if (!isId(spaceId) || !isId(pageId)) throw new ActionError("Page introuvable.");
    if (!(file instanceof File) || file.size === 0) throw new ActionError("Choisissez un fichier.");
    if (file.size > FICHIER_MAX) throw new ActionError("Ce fichier dépasse 8 Mo.");
    const name = file.name.replace(/[\\/\r\n]/g, "_").slice(0, 160) || "fichier";
    const bytes = Buffer.from(await file.arrayBuffer());
    await inTenant(ctx, async (tx) => {
      const page = await tx.coursePage.findFirst({ where: { id: pageId, spaceId, organizationId: ctx.organizationId }, select: { id: true, space: { select: { courseId: true } } } });
      if (!page) throw new ActionError("Page introuvable.");
      await authorizeCourse(ctx, tx, page.space.courseId);
      const created = await tx.attachment.create({
        data: { organizationId: ctx.organizationId, spaceId, pageId, fileName: name, mimeType: file.type || "application/octet-stream", sizeBytes: file.size, storageKey: "db", data: bytes, uploadedById: ctx.userId },
        select: { id: true },
      });
      await audit(ctx, tx, "attachment.create", "Attachment", created.id, { spaceId, pageId, sizeBytes: file.size });
    });
    refresh(spaceId, pageId);
    return {};
  });
}

/** Retire un fichier joint. */
export async function retirerFichier(input: { spaceId: string; pageId: string; attachmentId: string }): Promise<ActionResult> {
  return run(async (ctx) => {
    if (!isId(input?.spaceId) || !isId(input.pageId) || !isId(input.attachmentId)) throw new ActionError("Fichier introuvable.");
    await inTenant(ctx, async (tx) => {
      const att = await tx.attachment.findFirst({ where: { id: input.attachmentId, pageId: input.pageId, spaceId: input.spaceId, organizationId: ctx.organizationId }, select: { id: true, space: { select: { courseId: true } } } });
      if (!att) throw new ActionError("Fichier introuvable.");
      await authorizeCourse(ctx, tx, att.space.courseId);
      await tx.attachment.deleteMany({ where: { id: att.id, organizationId: ctx.organizationId } });
      await audit(ctx, tx, "attachment.delete", "Attachment", att.id, { spaceId: input.spaceId, pageId: input.pageId });
    });
    refresh(input.spaceId, input.pageId);
    return {};
  });
}


/* ------------------------------------------------------------------ */
/* Import d'un document                                                */
/* ------------------------------------------------------------------ */

const GOOGLE_DOC = /^https:\/\/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]{10,})/;

function titreDepuis(md: string, repli: string): string {
  const h = /^#{1,3}\s+(.+)$/m.exec(md);
  const brut = (h?.[1] ?? repli).replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
  return brut.length >= 3 ? brut.slice(0, 150) : "Document importé";
}

/** Crée une page brouillon à partir d'un fichier Word (.docx), PDF, Markdown ou texte, ou d'un Google Doc partagé par lien. */
export async function importerDocument(formData: FormData): Promise<ActionResult<{ pageId: string }>> {
  return run(async (ctx) => {
    const spaceId = String(formData.get("spaceId") ?? "");
    const lien = String(formData.get("lien") ?? "").trim();
    const file = formData.get("fichier");
    if (!isId(spaceId)) throw new ActionError("Espace de cours introuvable.");
    let contentMd = "";
    let repli = "Document importé";
    if (lien) {
      const m = GOOGLE_DOC.exec(lien);
      if (!m) throw new ActionError("L’adresse doit être celle d’un Google Doc (docs.google.com/document/d/…).");
      const res = await fetch(`https://docs.google.com/document/d/${m[1]}/export?format=md`, { redirect: "follow", signal: AbortSignal.timeout(15_000) });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || type.includes("text/html")) throw new ActionError("Ce Google Doc n’est pas accessible : partagez-le avec « Toute personne disposant du lien », ou importez-le en fichier Word.");
      contentMd = await res.text();
    } else if (file instanceof File && file.size > 0) {
      if (file.size > FICHIER_MAX) throw new ActionError("Ce fichier dépasse 8 Mo.");
      const nom = file.name.toLowerCase();
      repli = file.name.replace(/\.[^.]+$/, "");
      const bytes = Buffer.from(await file.arrayBuffer());
      try {
        if (nom.endsWith(".docx")) {
          const mammoth = (await import("mammoth")) as unknown as { convertToMarkdown: (i: { buffer: Buffer }) => Promise<{ value: string }> };
          contentMd = (await mammoth.convertToMarkdown({ buffer: bytes })).value.replace(/\\([.!()#+-])/g, "$1");
        } else if (nom.endsWith(".pdf")) {
          const pdf = (await import("pdf-parse/lib/pdf-parse.js")).default;
          const texte = (await pdf(bytes)).text;
          contentMd = texte.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
        } else if (nom.endsWith(".md") || nom.endsWith(".txt") || nom.endsWith(".markdown")) {
          contentMd = bytes.toString("utf8");
        } else {
          throw new ActionError("Formats acceptés : Word (.docx), PDF, Markdown (.md) ou texte (.txt). Un Google Doc s’importe par son lien, ou en fichier Word.");
        }
      } catch (e) {
        if (e instanceof ActionError) throw e;
        throw new ActionError("Ce fichier n’a pas pu être lu. Vérifiez qu’il n’est pas protégé ni abîmé.");
      }
    } else {
      throw new ActionError("Choisissez un fichier ou collez le lien d’un Google Doc.");
    }
    contentMd = contentMd.replace(/\r\n/g, "\n").trim();
    if (!contentMd) throw new ActionError("Aucun texte n’a été trouvé dans ce document (un PDF scanné n’est pas lisible).");
    if (contentMd.length > CONTENT_MAX) contentMd = contentMd.slice(0, CONTENT_MAX);
    const title = titreDepuis(contentMd, repli);
    const pageId = await inTenant(ctx, async (tx) => {
      const space = await tx.courseSpace.findFirst({ where: { id: spaceId, organizationId: ctx.organizationId }, select: { courseId: true } });
      if (!space) throw new ActionError("Espace de cours introuvable.");
      await authorizeCourse(ctx, tx, space.courseId);
      const siblings = await tx.coursePage.findMany({ where: { spaceId, parentId: null, organizationId: ctx.organizationId }, select: { title: true, slug: true, position: true } });
      let finalTitle = title;
      for (let n = 2; siblings.some((s) => sameTitle(s.title, finalTitle)); n++) finalTitle = `${title} (${n})`.slice(0, 150);
      const page = await tx.coursePage.create({
        data: {
          organizationId: ctx.organizationId,
          spaceId,
          parentId: null,
          slug: uniqueSlug(finalTitle, siblings.map((s) => s.slug)),
          title: finalTitle,
          position: siblings.reduce((m, s) => Math.max(m, s.position + 1), 0),
          contentMd,
          published: false,
          visibility: "INSCRITS",
          authorId: ctx.userId,
        },
        select: { id: true },
      });
      await tx.coursePageVersion.create({ data: { organizationId: ctx.organizationId, pageId: page.id, version: 1, title: finalTitle, contentMd, authorId: ctx.userId } });
      await audit(ctx, tx, "coursepage.import", "CoursePage", page.id, { spaceId, source: lien ? "google-docs" : "fichier" });
      return page.id;
    });
    refresh(spaceId);
    return { pageId };
  });
}
