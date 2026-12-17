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
  category: string;
  tags: string[];
  /** Nombre de personnes que l'annonce intéresse, et si c'est le cas de la personne connectée. */
  interested: number;
  interestedByMe: boolean;
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  authorLabel: string;
  publishedAt: Date;
  pinned: boolean;
  category: string;
  tags: string[] | null;
  interests?: { userId: string }[];
}

function toLine(r: AnnouncementRow, now: Date, me?: string): AnnouncementLine {
  return {
    id: r.id,
    title: r.title,
    excerpt: extrait(r.body),
    body: r.body,
    author: r.authorLabel,
    publishedAt: r.publishedAt.toISOString(),
    dateLabel: libelleDatePublication(r.publishedAt, now),
    pinned: r.pinned,
    category: r.category,
    tags: r.tags ?? [],
    interested: r.interests?.length ?? 0,
    interestedByMe: !!me && !!r.interests?.some((i) => i.userId === me),
  };
}

/** Nœuds de l'établissement qui concernent l'utilisateur : son nœud de rattachement et ses ancêtres. */
async function chaineDuPerimetre(tx: Parameters<Parameters<typeof inTenant>[1]>[0], ctx: ServerContext): Promise<string[]> {
  const orgs = await tx.organization.findMany({ where: { organizationId: ctx.organizationId }, select: { id: true, parentId: true } });
  return chaineVersRacine(ctx.scopeId, new Map(orgs.map((o) => [o.id, o.parentId])));
}

/** Groupes (et leurs groupes parents) auxquels l'étudiant est inscrit. */
async function groupesDe(tx: Parameters<Parameters<typeof inTenant>[1]>[0], ctx: ServerContext): Promise<string[]> {
  if (ctx.dbRole !== "ETUDIANT") return [];
  const lignes = await tx.enrollmentGroup.findMany({ where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId } }, select: { group: { select: { id: true, parentId: true } } } });
  const ids = new Set<string>();
  for (const l of lignes) {
    ids.add(l.group.id);
    if (l.group.parentId) ids.add(l.group.parentId);
  }
  return [...ids];
}

/** Annonces visibles par le rôle (audience vide = tout le monde), publiées, non expirées, dans le périmètre. */
function visibles(ctx: ServerContext, chaine: string[], now: Date, mesGroupes: string[]) {
  const role: DbRole = ctx.dbRole;
  return {
    organizationId: ctx.organizationId,
    publishedAt: { lte: now },
    AND: [
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      { OR: [{ audience: { isEmpty: true } }, { audience: { has: role } }] },
      { OR: [{ scopeId: null }, { scopeId: { in: chaine } }] },
      // Ciblage par groupe : seuls les étudiants inscrits au groupe la voient (le personnel garde la vue d'ensemble).
      ...(role === "ETUDIANT" ? [{ OR: [{ groupIds: { isEmpty: true } }, { groupIds: { hasSome: mesGroupes } }] }] : []),
    ],
  };
}

const ordre = [{ pinned: "desc" as const }, { publishedAt: "desc" as const }];
const avecInterets = { interests: { select: { userId: true } } } as const;

export const CLE_MOTS_CLES_SUIVIS = "actualites.tags";

/** Mots-clés que la personne suit (préférence enregistrée pour son compte). */
export async function loadFollowedTags(ctx: ServerContext): Promise<string[]> {
  const row = await inTenant(ctx, (tx) => tx.userPreference.findUnique({ where: { userId_key: { userId: ctx.userId, key: CLE_MOTS_CLES_SUIVIS } }, select: { value: true } }));
  return Array.isArray(row?.value) ? (row.value as unknown[]).filter((t): t is string => typeof t === "string") : [];
}

export interface FiltreAnnonces {
  categorie?: string;
  tag?: string;
  /** Seulement les annonces portant un mot-clé suivi. */
  suivis?: boolean;
}

export async function loadAnnouncements(ctx: ServerContext, limit = 5): Promise<{ rows: AnnouncementLine[]; total: number }> {
  const now = new Date();
  return inTenant(ctx, async (tx) => {
    const where = visibles(ctx, await chaineDuPerimetre(tx, ctx), now, await groupesDe(tx, ctx));
    const [rows, total] = await Promise.all([tx.announcement.findMany({ where, orderBy: ordre, take: limit, include: avecInterets }), tx.announcement.count({ where })]);
    return { rows: rows.map((r) => toLine(r, now, ctx.userId)), total };
  });
}

/** Page de la liste complète (pagination simple par décalage), éventuellement filtrée par catégorie ou mot-clé. */
export async function loadAnnouncementsPage(ctx: ServerContext, page: number, parPage: number, filtre: FiltreAnnonces = {}): Promise<{ rows: AnnouncementLine[]; total: number; suivis: string[] }> {
  const now = new Date();
  const suivis = await loadFollowedTags(ctx);
  return inTenant(ctx, async (tx) => {
    const base = visibles(ctx, await chaineDuPerimetre(tx, ctx), now, await groupesDe(tx, ctx));
    const where = {
      ...base,
      AND: [
        ...base.AND,
        ...(filtre.categorie ? [{ category: filtre.categorie }] : []),
        ...(filtre.tag ? [{ tags: { has: filtre.tag } }] : []),
        ...(filtre.suivis ? [{ tags: { hasSome: suivis.length ? suivis : ["__aucun__"] } }] : []),
      ],
    };
    const [rows, total] = await Promise.all([
      tx.announcement.findMany({ where, orderBy: ordre, skip: Math.max(0, page - 1) * parPage, take: parPage, include: avecInterets }),
      tx.announcement.count({ where }),
    ]);
    return { rows: rows.map((r) => toLine(r, now, ctx.userId)), total, suivis };
  });
}

export async function loadAnnouncement(ctx: ServerContext, id: string): Promise<AnnouncementLine | null> {
  const now = new Date();
  return inTenant(ctx, async (tx) => {
    const where = { ...visibles(ctx, await chaineDuPerimetre(tx, ctx), now, await groupesDe(tx, ctx)), id };
    const r = await tx.announcement.findFirst({ where, include: avecInterets });
    return r ? toLine(r, now, ctx.userId) : null;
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
