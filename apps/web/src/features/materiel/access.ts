import "server-only";
import type { ServerContext } from "@/server/context";

/** Gestionnaire du matériel (l'administrateur dispose des mêmes droits). */
export const isManager = (ctx: ServerContext) => ctx.role === "gestionnaire" || ctx.role === "administrateur";
export const isStudent = (ctx: ServerContext) => ctx.role === "etudiant";
/** Enseignant : déclare des besoins de cours, n'emprunte jamais. */
export const isTeacher = (ctx: ServerContext) => ctx.role === "enseignant" || ctx.role === "responsable-edt";

export const NOT_ALLOWED = "Votre rôle ne permet pas cette action.";
