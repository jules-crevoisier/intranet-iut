"use server";

import { getContext, inTenant } from "@/server/context";

export interface ResultatRecherche {
  id: string;
  type: "personne" | "cours" | "salle";
  label: string;
  detail: string;
  href: string;
}

/** Recherche globale (palette Ctrl+K) : personnes (hors étudiants), cours et salles de l'établissement. */
export async function rechercherGlobal(requete: string): Promise<ResultatRecherche[]> {
  const q = String(requete ?? "").trim().slice(0, 60);
  if (q.length < 2) return [];
  const ctx = await getContext();
  const staff = ctx.dbRole !== "ETUDIANT";
  return inTenant(ctx, async (tx) => {
    const [personnes, cours, salles] = await Promise.all([
      staff
        ? tx.user.findMany({
            where: {
              organizationId: ctx.organizationId,
              active: true,
              memberships: { some: { role: { in: ["ENSEIGNANT", "VACATAIRE", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT", "RESPONSABLE_EDT"] } } },
              OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }],
            },
            select: { id: true, firstName: true, lastName: true },
            orderBy: { lastName: "asc" },
            take: 5,
          })
        : Promise.resolve([]),
      tx.course.findMany({
        where: { organizationId: ctx.organizationId, academicYear: { current: true }, OR: [{ title: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] },
        select: { id: true, code: true, title: true, space: { select: { id: true } } },
        orderBy: { code: "asc" },
        take: 5,
      }),
      tx.room.findMany({
        where: { organizationId: ctx.organizationId, OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] },
        select: { id: true, name: true, building: true },
        orderBy: { name: "asc" },
        take: 5,
      }),
    ]);
    return [
      ...personnes.map((p): ResultatRecherche => ({ id: p.id, type: "personne", label: `${p.firstName} ${p.lastName}`, detail: "Voir son emploi du temps", href: `/emploi-du-temps?enseignant=${p.id}&tous=1` })),
      ...cours.map((c): ResultatRecherche => ({ id: c.id, type: "cours", label: `${c.code} ${c.title}`, detail: c.space ? "Ouvrir le cours" : "Fiche de la matière", href: c.space ? `/cours/${c.space.id}` : `/previsionnel/matieres/${c.id}` })),
      ...salles.map((s): ResultatRecherche => ({ id: s.id, type: "salle", label: s.name, detail: s.building ?? "Salle", href: `/salles/${s.id}` })),
    ];
  });
}
