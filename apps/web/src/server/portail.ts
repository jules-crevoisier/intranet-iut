import "server-only";
import type { Role as DbRole } from "@nexus/db";
import { chaineVersRacine } from "@/features/administration/modules-etat";
import { libellesTypePeriode } from "@/features/administration/calendrier";
import { parisParts } from "@/features/emploi-du-temps/dates";
import { estExterne, extrait, libelleDatePublication, libellePeriode } from "@/features/portail/format";
import { inTenant, type ServerContext } from "./context";

/**
 * Données du portail : annonces, accès rapides, agenda de l'établissement et identité.
 * Toutes les requêtes passent par `inTenant` et filtrent sur l'organisation.
 */

export interface AnnouncementLine {
  id: string;
  title: string;
  /** ~180 caractères max, coupé au mot. */
  excerpt: string;
  body: string;
  author: string;
  /** ISO. */
  publishedAt: string;
  /** « 12 décembre » ou « aujourd’hui » / « hier ». */
  dateLabel: string;
  pinned: boolean;
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  authorLabel: string;
  publishedAt: Date;
  pinned: boolean;
}

function toLine(r: AnnouncementRow, now: Date): AnnouncementLine {
  return {
    id: r.id,
    title: r.title,
    excerpt: extrait(r.body),
    body: r.body,
    author: r.authorLabel,
    publishedAt: r.publishedAt.toISOString(),
    dateLabel: libelleDatePublication(r.publishedAt, now),
    pinned: r.pinned,
  };
}

/** Nœuds de l'établissement qui concernent l'utilisateur : son nœud de rattachement et ses ancêtres. */
async function chaineDuPerimetre(tx: Parameters<Parameters<typeof inTenant>[1]>[0], ctx: ServerContext): Promise<string[]> {
  const orgs = await tx.organization.findMany({ where: { organizationId: ctx.organizationId }, select: { id: true, parentId: true } });
  return chaineVersRacine(ctx.scopeId, new Map(orgs.map((o) => [o.id, o.parentId])));
}

/** Annonces visibles par le rôle (audience vide = tout le monde), publiées, non expirées, dans le périmètre. */
function visibles(ctx: ServerContext, chaine: string[], now: Date) {
  const role: DbRole = ctx.dbRole;
  return {
    organizationId: ctx.organizationId,
    publishedAt: { lte: now },
    AND: [
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      { OR: [{ audience: { isEmpty: true } }, { audience: { has: role } }] },
      { OR: [{ scopeId: null }, { scopeId: { in: chaine } }] },
    ],
  };
}

const ordre = [{ pinned: "desc" as const }, { publishedAt: "desc" as const }];

export async function loadAnnouncements(ctx: ServerContext, limit = 5): Promise<{ rows: AnnouncementLine[]; total: number }> {
  const now = new Date();
  return inTenant(ctx, async (tx) => {
    const where = visibles(ctx, await chaineDuPerimetre(tx, ctx), now);
    const [rows, total] = await Promise.all([tx.announcement.findMany({ where, orderBy: ordre, take: limit }), tx.announcement.count({ where })]);
    return { rows: rows.map((r) => toLine(r, now)), total };
  });
}

/** Page de la liste complète (pagination simple par décalage). */
export async function loadAnnouncementsPage(ctx: ServerContext, page: number, parPage: number): Promise<{ rows: AnnouncementLine[]; total: number }> {
  const now = new Date();
  return inTenant(ctx, async (tx) => {
    const where = visibles(ctx, await chaineDuPerimetre(tx, ctx), now);
    const [rows, total] = await Promise.all([
      tx.announcement.findMany({ where, orderBy: ordre, skip: Math.max(0, page - 1) * parPage, take: parPage }),
      tx.announcement.count({ where }),
    ]);
    return { rows: rows.map((r) => toLine(r, now)), total };
  });
}

export async function loadAnnouncement(ctx: ServerContext, id: string): Promise<AnnouncementLine | null> {
  const now = new Date();
  return inTenant(ctx, async (tx) => {
    const where = { ...visibles(ctx, await chaineDuPerimetre(tx, ctx), now), id };
    const r = await tx.announcement.findFirst({ where });
    return r ? toLine(r, now) : null;
  });
}

// ---------------------------------------------------------------- Liens rapides

export interface QuickLinkLine {
  id: string;
  label: string;
  url: string;
  description: string | null;
  external: boolean;
}

export async function loadQuickLinks(ctx: ServerContext): Promise<QuickLinkLine[]> {
  return inTenant(ctx, async (tx) => {
    const rows = await tx.quickLink.findMany({
      where: { organizationId: ctx.organizationId, OR: [{ audience: { isEmpty: true } }, { audience: { has: ctx.dbRole } }] },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    return rows.map((r) => ({ id: r.id, label: r.label, url: r.url, description: r.description, external: estExterne(r.url) }));
  });
}

// ---------------------------------------------------------------- Agenda

export interface CampusEventLine {
  id: string;
  title: string;
  /** « Vacances », « Examens »… */
  kindLabel: string;
  /** « du 19 décembre au 4 janvier » ou « 11 novembre ». */
  dateLabel: string;
  ongoing: boolean;
}

/** Évènements du calendrier de l'établissement en cours ou à venir (hors semaines propres à un groupe). */
export async function loadCampusAgenda(ctx: ServerContext, limit = 5): Promise<CampusEventLine[]> {
  const now = new Date();
  const ymd = parisParts(now).ymd;
  const aujourdhui = new Date(`${ymd}T00:00:00Z`);
  return inTenant(ctx, async (tx) => {
    const chaine = await chaineDuPerimetre(tx, ctx);
    const rows = await tx.calendarEvent.findMany({
      where: {
        organizationId: ctx.organizationId,
        groupId: null,
        endsOn: { gte: aujourdhui },
        OR: [{ scopeId: null }, { scopeId: { in: chaine } }],
      },
      orderBy: [{ startsOn: "asc" }, { endsOn: "asc" }],
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      kindLabel: libellesTypePeriode[r.kind] ?? "Autre",
      dateLabel: libellePeriode(r.startsOn, r.endsOn, now),
      ongoing: r.startsOn <= aujourdhui,
    }));
  });
}

// ---------------------------------------------------------------- Identité

export async function loadIdentity(ctx: ServerContext): Promise<{ name: string; shortName: string; unit: string | null }> {
  return inTenant(ctx, async (tx) => {
    const [etablissement, scope] = await Promise.all([
      tx.organization.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.organizationId }, select: { name: true, code: true } }),
      tx.organization.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.scopeId }, select: { name: true, kind: true } }),
    ]);
    return {
      name: etablissement?.name ?? "Établissement",
      shortName: etablissement?.code ?? "",
      unit: scope?.kind === "DEPARTEMENT" ? scope.name : null,
    };
  });
}
