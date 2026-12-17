import { inTenant, type ServerContext } from "@/server/context";

export interface SeancesCours {
  /** Séances de l'enseignant connecté seulement (sinon toutes les séances publiées du cours). */
  miennes: boolean;
  totalHeures: number;
  faitesHeures: number;
  prochaines: { id: string; kind: string; startsAt: Date; endsAt: Date; salle: string | null; groupes: string[] }[];
  /** Une case par semaine, du début à la fin des séances : nombre de séances et si la semaine est passée. */
  semaines: { lundi: string; seances: number; passee: boolean; courante: boolean }[];
}

const heures = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000;

/** Lundi (AAAA-MM-JJ, heure de Paris) de la semaine d'un instant. */
function lundiDe(d: Date): string {
  const ymd = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const t = new Date(`${ymd}T12:00:00Z`);
  const jour = (t.getUTCDay() + 6) % 7;
  return new Date(t.getTime() - jour * 86_400_000).toISOString().slice(0, 10);
}

/** Séances publiées d'un cours : avancement en heures, prochaines séances et frise par semaine. */
export async function chargerSeancesCours(ctx: ServerContext, courseId: string, mesSeances: boolean, maintenant = new Date()): Promise<SeancesCours> {
  const seances = await inTenant(ctx, (tx) =>
    tx.session.findMany({
      where: {
        organizationId: ctx.organizationId,
        courseId,
        // Planning en service : séances publiées hors brouillon, ou issues du brouillon publié.
        status: "PUBLIEE",
        OR: [{ draftId: null }, { draft: { status: "PUBLIE" } }],
        ...(mesSeances ? { teachers: { some: { teacherId: ctx.userId } } } : {}),
      },
      orderBy: { startsAt: "asc" },
      select: { id: true, kind: true, startsAt: true, endsAt: true, room: { select: { code: true } }, groups: { select: { group: { select: { name: true } } } } },
    }),
  );
  const totalHeures = seances.reduce((n, s) => n + heures(s.startsAt, s.endsAt), 0);
  const faitesHeures = seances.filter((s) => s.endsAt <= maintenant).reduce((n, s) => n + heures(s.startsAt, s.endsAt), 0);
  const prochaines = seances
    .filter((s) => s.endsAt > maintenant)
    .slice(0, 3)
    .map((s) => ({ id: s.id, kind: s.kind, startsAt: s.startsAt, endsAt: s.endsAt, salle: s.room?.code ?? null, groupes: s.groups.map((g) => g.group.name) }));

  const semaines: SeancesCours["semaines"] = [];
  if (seances.length) {
    const parSemaine = new Map<string, number>();
    for (const s of seances) parSemaine.set(lundiDe(s.startsAt), (parSemaine.get(lundiDe(s.startsAt)) ?? 0) + 1);
    const courante = lundiDe(maintenant);
    let t = Date.parse(`${lundiDe(seances[0]!.startsAt)}T12:00:00Z`);
    const fin = Date.parse(`${lundiDe(seances[seances.length - 1]!.startsAt)}T12:00:00Z`);
    while (t <= fin && semaines.length < 60) {
      const lundi = new Date(t).toISOString().slice(0, 10);
      semaines.push({ lundi, seances: parSemaine.get(lundi) ?? 0, passee: lundi < courante, courante: lundi === courante });
      t += 7 * 86_400_000;
    }
  }
  return { miennes: mesSeances, totalHeures, faitesHeures, prochaines, semaines };
}
