"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { CourseSpaceStatus, TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { countPages, ImportError, matchCourse, parseImport, type ImportFormat, type ImportPage } from "./bookstack";
import { uniqueSlug } from "./tree";
import { isId } from "./validation";

export interface ImportCourseOption {
  id: string;
  label: string;
  periodCode: string;
  yearLabel: string;
  /** Faux si l'espace de la matière contient déjà des pages : l'import les écraserait. */
  usable: boolean;
}

export interface ImportPreview {
  books: {
    key: string;
    title: string;
    shelf: string | null;
    periodCode: string | null;
    pageCount: number;
    chapterCount: number;
    /** Plan du livre (deux niveaux) pour relecture avant import. */
    outline: { title: string; children: string[] }[];
    suggestedCourseId: string | null;
  }[];
  courses: ImportCourseOption[];
  warnings: string[];
}

export type ImportResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

class Refusal extends Error {}

async function guard<T extends object>(fn: (ctx: ServerContext) => Promise<T>): Promise<ImportResult<T>> {
  try {
    const ctx = await getContext();
    // Spec 03 : l'import BookStack est réservé à l'administrateur de l'établissement.
    if (ctx.dbRole !== "ADMIN") throw new Refusal("L’import BookStack est réservé à l’administrateur de l’établissement.");
    return { ok: true, ...(await fn(ctx)) };
  } catch (e) {
    if (e instanceof Refusal || e instanceof ImportError) return { ok: false, error: e.message };
    console.error("[cours] import en échec", e);
    return { ok: false, error: "Une erreur est survenue pendant l’import. Rien n’a été enregistré." };
  }
}

/** Matières de l'année courante et des années à venir (jamais d'import dans une archive). */
async function loadCourses(ctx: ServerContext, tx: TenantTx) {
  const current = await tx.academicYear.findFirst({ where: { organizationId: ctx.organizationId, current: true }, select: { startsOn: true } });
  const rows = await tx.course.findMany({
    where: { organizationId: ctx.organizationId, ...(current ? { academicYear: { startsOn: { gte: current.startsOn } } } : {}) },
    orderBy: [{ code: "asc" }],
    take: 800,
    select: {
      id: true,
      code: true,
      title: true,
      academicYear: { select: { label: true, current: true, startsOn: true } },
      period: { select: { code: true } },
      program: { select: { name: true } },
      space: { select: { id: true, status: true, _count: { select: { pages: true } } } },
    },
  });
  return rows;
}

function outline(pages: ImportPage[]) {
  return pages.slice(0, 40).map((p) => ({ title: p.title, children: p.children.slice(0, 40).map((c) => c.title) }));
}

/** Aperçu : lit le texte, propose une matière par livre, n'écrit rien. */
export async function previewImport(input: { format: ImportFormat; text: string }): Promise<ImportResult<{ preview: ImportPreview }>> {
  return guard(async (ctx) => {
    if (input?.format !== "json" && input?.format !== "markdown") throw new Refusal("Format inconnu.");
    const parsed = parseImport(input.format, input.text);
    const rows = await inTenant(ctx, (tx) => loadCourses(ctx, tx));
    const courses: ImportCourseOption[] = rows.map((c) => ({
      id: c.id,
      label: `${c.code} ${c.title}, ${c.program.name}`,
      periodCode: c.period.code,
      yearLabel: c.academicYear.label,
      usable: (c.space?._count.pages ?? 0) === 0 && c.space?.status !== "ARCHIVEE",
    }));
    const usedIds = new Set<string>();
    const books = parsed.books.map((b) => {
      const candidates = rows.filter((c) => (c.space?._count.pages ?? 0) === 0 && !usedIds.has(c.id) && (!b.periodCode || c.period.code === b.periodCode));
      const hit = matchCourse(b.title, candidates);
      if (hit) usedIds.add(hit.id);
      return {
        key: b.key,
        title: b.title,
        shelf: b.shelf,
        periodCode: b.periodCode,
        pageCount: countPages(b.pages),
        chapterCount: b.pages.filter((p) => p.children.length > 0).length,
        outline: outline(b.pages),
        suggestedCourseId: hit?.id ?? null,
      };
    });
    return { preview: { books, courses, warnings: parsed.warnings } };
  });
}

function flatten(pages: ImportPage[]): { page: ImportPage; parent: ImportPage | null }[] {
  const out: { page: ImportPage; parent: ImportPage | null }[] = [];
  const walk = (list: ImportPage[], parent: ImportPage | null) => {
    for (const p of list) {
      out.push({ page: p, parent });
      walk(p.children, p);
    }
  };
  walk(pages, null);
  return out;
}

/** Import : une transaction pour tout le lot ; en cas d'erreur, rien n'est écrit. Pages en brouillon, visibles de l'équipe seulement. */
export async function runImport(input: {
  format: ImportFormat;
  text: string;
  /** Matière choisie pour chaque livre (clé du livre → identifiant de matière) ; un livre sans choix est ignoré. */
  mapping: Record<string, string | null>;
}): Promise<ImportResult<{ spaces: { spaceId: string; title: string; pageCount: number }[] }>> {
  return guard(async (ctx) => {
    if (input?.format !== "json" && input?.format !== "markdown") throw new Refusal("Format inconnu.");
    const parsed = parseImport(input.format, input.text);
    const chosen = parsed.books.flatMap((b) => {
      const courseId = input.mapping?.[b.key];
      return typeof courseId === "string" && courseId ? [{ book: b, courseId }] : [];
    });
    if (chosen.length === 0) throw new Refusal("Choisissez une matière pour au moins un livre.");
    if (!chosen.every((c) => isId(c.courseId))) throw new Refusal("Matière invalide.");
    if (new Set(chosen.map((c) => c.courseId)).size !== chosen.length) throw new Refusal("Deux livres ne peuvent pas aller dans la même matière.");

    const organizationId = ctx.organizationId;
    const spaces = await inTenant(ctx, async (tx) => {
      const allowed = new Map((await loadCourses(ctx, tx)).map((c) => [c.id, c]));
      const done: { spaceId: string; title: string; pageCount: number }[] = [];
      for (const { book, courseId } of chosen) {
        const course = allowed.get(courseId);
        if (!course) throw new Refusal(`« ${book.title} » : matière introuvable ou appartenant à une année archivée.`);
        if ((course.space?._count.pages ?? 0) > 0) throw new Refusal(`« ${book.title} » : la matière ${course.code} contient déjà des pages, l’import les écraserait.`);
        if (course.space?.status === "ARCHIVEE") throw new Refusal(`La version ${course.academicYear.label} de ${course.code} est archivée.`);

        const status: CourseSpaceStatus = course.academicYear.current ? "ACTIVE" : "A_VENIR";
        const spaceId = course.space?.id ?? (await tx.courseSpace.create({ data: { organizationId, courseId, title: course.title, status }, select: { id: true } })).id;

        const flat = flatten(book.pages);
        const ids = new Map(flat.map((f) => [f.page, randomUUID()]));
        const takenByParent = new Map<string | null, string[]>();
        const position = new Map<string | null, number>();
        const data = flat.map(({ page, parent }) => {
          const parentId = parent ? ids.get(parent)! : null;
          const taken = takenByParent.get(parentId) ?? [];
          const slug = uniqueSlug(page.title, taken);
          takenByParent.set(parentId, [...taken, slug]);
          const pos = position.get(parentId) ?? 0;
          position.set(parentId, pos + 1);
          const contentMd = page.contentMd || `## ${page.title}\n\n`;
          return { id: ids.get(page)!, organizationId, spaceId, parentId, slug, title: page.title, position: pos, contentMd, version: 1, published: false, visibility: "INSCRITS" as const, authorId: ctx.userId };
        });
        await tx.coursePage.createMany({ data });
        await tx.coursePageVersion.createMany({
          data: data.map((d) => ({ organizationId, pageId: d.id, version: 1, title: d.title, contentMd: d.contentMd, authorId: ctx.userId })),
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorId: ctx.userId,
            action: "coursespace.import",
            entityType: "CourseSpace",
            entityId: spaceId,
            details: { source: "bookstack", format: input.format, book: book.title, shelf: book.shelf, courseId, pageCount: data.length },
          },
        });
        done.push({ spaceId, title: `${course.code} ${course.title}`, pageCount: data.length });
      }
      return done;
    });
    revalidatePath("/cours");
    return { spaces };
  });
}
