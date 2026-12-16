import { notFound } from "next/navigation";
import { getModule, type ModuleId } from "./registry";

/**
 * À appeler dans la page d'un module : un module désactivé dans le registre répond 404.
 * Synchrone, il ne lit pas la base. L'activation réelle (OrganizationModule) est appliquée pour toutes
 * les pages par `ModuleRouteGuard` (layout de l'application) ; une page qui veut la vérifier elle-même
 * appelle `await assertModuleActive(id)` (src/server/guard.ts).
 */
export function assertModuleEnabled(id: ModuleId) {
  if (!getModule(id).enabled) notFound();
}
