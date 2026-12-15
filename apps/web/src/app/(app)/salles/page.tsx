import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Salles" };

export default function Page() {
  assertModuleEnabled("salles");
  return <ModuleGate id="salles" />;
}
