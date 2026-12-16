import "server-only";
import type { ServerContext } from "@/server/context";

/** Gestionnaire du matériel (l'administrateur dispose des mêmes droits). */
export const isManager = (ctx: ServerContext) => ctx.role === "gestionnaire" || ctx.role === "administrateur";
export const isStudent = (ctx: ServerContext) => ctx.role === "etudiant";
/** Enseignant : déclare des besoins de cours pour ses séances, n'emprunte jamais. */
export const isTeacher = (ctx: ServerContext) => ctx.role === "enseignant";
/** Responsable de formation : déclare des besoins pour les séances de son département. */
export const isFormationLead = (ctx: ServerContext) => ctx.role === "responsable-formation";
/** Chef de département : suit les emprunts des séances de son département (lecture seule). */
export const isDeptHead = (ctx: ServerContext) => ctx.role === "chef-departement";

/** Peut déclarer, modifier ou supprimer un besoin de cours. */
export const canDeclareNeed = (ctx: ServerContext) => isTeacher(ctx) || isFormationLead(ctx);
/** Peut consulter le suivi des besoins et des emprunts d'une séance. */
export const canFollowNeeds = (ctx: ServerContext) => canDeclareNeed(ctx) || isDeptHead(ctx) || isManager(ctx);
/** Voit toutes les séances du département (et non seulement les siennes). */
export const seesDepartment = (ctx: ServerContext) => isFormationLead(ctx) || isDeptHead(ctx);

/** Filtre Prisma sur les séances visibles pour le suivi des besoins. */
export function sessionScope(ctx: ServerContext) {
  if (isManager(ctx)) return {};
  if (seesDepartment(ctx)) return { departmentId: ctx.scopeId };
  return { teachers: { some: { teacherId: ctx.userId } } };
}

export const NOT_ALLOWED = "Votre rôle ne permet pas cette action.";
