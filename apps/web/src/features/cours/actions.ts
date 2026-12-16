"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { versionStatus, type PageVisibility } from "./access";
import { planDuplication, type SourcePage } from "./duplication";
import { checkPublishable } from "./markdown";
import { changedPages, moveToParent, moveWithinParent, uniqueSlug, type TreePage } from "./tree";
import { CONTENT_MAX, isDuplicationMode, isId, isVisibility, sameTitle, validateTitle } from "./validation";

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

function requireTeacher(ctx: ServerContext) {
  if (ctx.dbRole !== "ENSEIGNANT") throw new ActionError("Seuls les enseignants de la matière peuvent modifier un cours.");
}

/** Matière modifiable : intervenant de la matière, version non archivée (COU-CA-14). */
async function authorizeCourse(ctx: ServerContext, tx: TenantTx, courseId: string) {
  requireTeacher(ctx);
  const organizationId = ctx.organizationId;
  const [course, year, staff] = await Promise.all([
    tx.course.findFirst({
      where: { id: courseId, organizationId },
      select: { id: true, code: true, departmentId: true, academicYearId: true, academicYear: { select: { startsOn: true, label: true } } },
    }),
    tx.academicYear.findFirst({ where: { organizationId, current: true }, select: { startsOn: true } }),
    tx.courseStaff.findFirst({ where: { organizationId, courseId, teacherId: ctx.userId }, select: { id: true } }),
  ]);
  if (!course) throw new ActionError("Cette matière est introuvable.");
  if (!staff) throw new ActionError("Vous ne faites pas partie de l’équipe de cette matière.");
  if (!year) throw new ActionError("Aucune année universitaire courante n’est définie.");
  const status = versionStatus(course.academicYear.startsOn, year.startsOn);
  if (status === "ARCHIVEE") {
    throw new ActionError(`La version ${course.academicYear.label} est archivée : elle n’est plus modifiable. Dupliquez-la vers l’année en cours.`);
  }
  return { course, status };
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

    return inTenant(ctx, async (tx) => {
      const page = await tx.coursePage.findFirst({
        where: { id: input.pageId, spaceId: input.spaceId, organizationId: ctx.organizationId },
        select: { id: true, parentId: true, title: true, version: true, published: true, visibility: true, space: { select: { courseId: true } } },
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

      const version = page.version + 1;
      const updated = await tx.coursePage.update({
        where: { id: page.id },
        data: { title: title.value, contentMd: input.contentMd, published: input.published, visibility: input.visibility, version, authorId: ctx.userId },
        select: { updatedAt: true },
      });
      await tx.coursePageVersion.create({
        data: { organizationId: ctx.organizationId, pageId: page.id, version, title: title.value, contentMd: input.contentMd, authorId: ctx.userId },
      });
      const verb = input.published !== page.published ? (input.published ? "coursepage.publish" : "coursepage.unpublish") : input.visibility !== page.visibility ? "coursepage.visibility" : "coursepage.update";
      await audit(ctx, tx, verb, "CoursePage", page.id, {
        version,
        published: input.published,
        visibility: input.visibility,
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
      const course = await tx.course.findFirst({ where: { id: input.courseId, organizationId: ctx.organizationId }, select: { title: true, space: { select: { id: true } } } });
      if (!course) throw new ActionError("Matière introuvable.");
      if (course.space) return { spaceId: course.space.id };
      const space = await tx.courseSpace.create({
        data: { organizationId: ctx.organizationId, courseId: input.courseId, title: course.title },
        select: { id: true },
      });
      await audit(ctx, tx, "coursespace.create", "CourseSpace", space.id, { courseId: input.courseId });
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
    requireTeacher(ctx);
    return inTenant(ctx, async (tx) => {
      const organizationId = ctx.organizationId;
      const source = await tx.courseSpace.findFirst({
        where: { id: input.sourceSpaceId, organizationId },
        select: {
          id: true,
          course: { select: { id: true, code: true, departmentId: true, academicYear: { select: { startsOn: true, label: true } } } },
          pages: { select: { id: true, parentId: true, position: true, title: true, slug: true, contentMd: true, visibility: true, published: true } },
        },
      });
      if (!source) throw new ActionError("L’espace source est introuvable.");
      const target = await tx.course.findFirst({
        where: { id: input.targetCourseId, organizationId },
        select: { id: true, code: true, departmentId: true, title: true, academicYear: { select: { startsOn: true, label: true } }, space: { select: { id: true, _count: { select: { pages: true } } } } },
      });
      if (!target) throw new ActionError("La matière de destination est introuvable.");
      if (target.code !== source.course.code || target.departmentId !== source.course.departmentId) {
        throw new ActionError("La destination doit être la même matière, pour une autre année.");
      }
      if (target.academicYear.startsOn <= source.course.academicYear.startsOn) {
        throw new ActionError("La destination doit être une année plus récente que la source.");
      }
      const team = await tx.courseStaff.findFirst({
        where: { organizationId, teacherId: ctx.userId, courseId: { in: [source.course.id, target.id] } },
        select: { id: true },
      });
      if (!team) throw new ActionError("Vous ne faites pas partie de l’équipe de cette matière.");
      if (target.space && target.space._count.pages > 0) {
        throw new ActionError(`L’année ${target.academicYear.label} contient déjà des pages : la duplication écraserait du contenu.`);
      }
      if (source.pages.length === 0) throw new ActionError("L’espace source est vide : il n’y a rien à dupliquer.");

      const plan = planDuplication(source.pages as SourcePage[], mode);
      const spaceId =
        target.space?.id ??
        (await tx.courseSpace.create({ data: { organizationId, courseId: target.id, title: target.title }, select: { id: true } })).id;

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
