import "server-only";
import { notFound } from "next/navigation";
import { assertModuleEnabled } from "@/modules/guard";
import type { ModuleId } from "@/modules/registry";
import { getEnabledModuleIds } from "./modules";

/** Vérifie le registre puis l'activation en base (héritage du nœud parent compris) ; 404 sinon. */
export async function assertModuleActive(id: ModuleId): Promise<void> {
  assertModuleEnabled(id);
  if (!(await getEnabledModuleIds()).includes(id)) notFound();
}
