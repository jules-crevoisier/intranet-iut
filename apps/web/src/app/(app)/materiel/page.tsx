import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Matériel" };

export default function Page() {
  assertModuleEnabled("materiel");
  return <ModuleGate id="materiel" />;
}
