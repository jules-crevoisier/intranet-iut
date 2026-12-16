import { withOrganization } from "@nexus/db";
import { buildIcs, type IcsEvent } from "@/features/emploi-du-temps/ics";
import { findFeed, icsSecret } from "@/features/emploi-du-temps/ics-links";
import { verifyToken } from "@/features/emploi-du-temps/ics-token";
import { kindShort } from "@/features/emploi-du-temps/labels";

const text = (status: number, body: string) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });

/**
 * Flux ICS d'une personne, d'un groupe, d'une salle ou d'un département. L'adresse est secrète (jeton signé) et révocable :
 * régénérer le jeton incrémente sa génération, l'ancien lien répond alors 410 (comme un flux désactivé).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const payload = verifyToken(decodeURIComponent(jeton).replace(/\.ics$/i, ""), icsSecret());
  if (!payload) return text(404, "Lien de calendrier inconnu.");

  const result = await withOrganization(payload.o, async (tx) => {
    const org = payload.o;
    const feed = await findFeed(tx, org, payload.k, payload.i);
    if (!feed) return { missing: true as const };
    if (feed.revokedAt || feed.epoch !== payload.e) return { revoked: true as const };
    await tx.icsFeed.update({ where: { id: feed.id }, data: { lastUsedAt: new Date() } });

    let name = "Emploi du temps";
    let where: Record<string, unknown> = {};
    if (payload.k === "personne") {
      const user = await tx.user.findFirst({ where: { id: payload.i, organizationId: org }, select: { firstName: true, lastName: true } });
      if (!user) return { missing: true as const };
      const own = await tx.enrollmentGroup.findMany({ where: { organizationId: org, enrollment: { studentId: payload.i, academicYear: { current: true } } }, select: { groupId: true } });
      name = `Emploi du temps de ${user.firstName} ${user.lastName}`;
      where = { OR: [{ teachers: { some: { teacherId: payload.i } } }, ...(own.length ? [{ groups: { some: { groupId: { in: own.map((g) => g.groupId) } } } }] : [])] };
    } else if (payload.k === "groupe") {
      const groups = await tx.group.findMany({ where: { organizationId: org }, select: { id: true, name: true, parentId: true } });
      const target = groups.find((g) => g.id === payload.i);
      if (!target) return { missing: true as const };
      const ids = new Set([target.id]);
      for (let cur = target.parentId; cur && !ids.has(cur); cur = groups.find((g) => g.id === cur)?.parentId ?? null) ids.add(cur);
      name = `Emploi du temps du groupe ${target.name}`;
      where = { groups: { some: { groupId: { in: [...ids] } } } };
    } else if (payload.k === "departement") {
      const dept = await tx.organization.findFirst({ where: { id: payload.i, organizationId: org, kind: "DEPARTEMENT" }, select: { name: true } });
      if (!dept) return { missing: true as const };
      name = `Emploi du temps du département ${dept.name}`;
      where = { departmentId: payload.i };
    } else {
      const room = await tx.room.findFirst({ where: { id: payload.i, organizationId: org }, select: { name: true } });
      if (!room) return { missing: true as const };
      name = `Occupation de la salle ${room.name}`;
      where = { roomId: payload.i };
    }

    const sessions = await tx.session.findMany({
      where: { organizationId: org, status: { in: ["PUBLIEE", "ANNULEE"] }, OR: [{ draftId: null }, { draft: { status: "PUBLIE" } }], AND: [where] },
      include: {
        course: { select: { title: true } },
        room: { select: { name: true, building: true } },
        groups: { include: { group: { select: { name: true } } } },
        teachers: { include: { teacher: { select: { firstName: true, lastName: true } } } },
        _count: { select: { changes: true } },
      },
      orderBy: { startsAt: "asc" },
      take: 3000,
    });
    const events: IcsEvent[] = sessions.map((s) => {
      const cancelled = s.status === "ANNULEE";
      return {
        uid: `${s.id}@nexus-edt`,
        start: s.startsAt,
        end: s.endsAt,
        summary: `${cancelled ? "Annulée : " : ""}${kindShort[s.kind] ?? s.kind} ${s.course.title}`,
        description: [
          s.groups.length ? `Groupes : ${s.groups.map((g) => g.group.name).join(", ")}` : "",
          s.teachers.length ? `Enseignants : ${s.teachers.map((t) => `${t.teacher.firstName} ${t.teacher.lastName}`).join(", ")}` : "",
          cancelled ? "Séance annulée." : "",
        ]
          .filter(Boolean)
          .join("\n"),
        location: s.room ? `${s.room.name}${s.room.building ? ` (bâtiment ${s.room.building})` : ""}` : undefined,
        status: cancelled ? "CANCELLED" : "CONFIRMED",
        sequence: s._count.changes,
        lastModified: s.updatedAt,
      };
    });
    return { name, events };
  }).catch(() => null);

  if (!result) return text(503, "Le calendrier est momentanément indisponible.");
  if ("revoked" in result) return text(410, "Ce lien de calendrier a été révoqué. Générez-en un nouveau depuis Emploi du temps, Abonnement au calendrier.");
  if ("missing" in result) return text(404, "Lien de calendrier inconnu.");

  return new Response(buildIcs({ name: result.name, events: result.events, now: new Date() }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="emploi-du-temps.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
