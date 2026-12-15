import { notFound } from "next/navigation";
import { getModule, type ModuleId } from "./registry";

/** À appeler dans la page d'un module : un module désactivé répond 404. */
export function assertModuleEnabled(id: ModuleId) {
  if (!getModule(id).enabled) notFound();
}
