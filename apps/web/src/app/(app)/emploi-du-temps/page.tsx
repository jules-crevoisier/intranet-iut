import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Emploi du temps" };

export default function Page() {
  assertModuleEnabled("emploi-du-temps");
  return <ModuleGate id="emploi-du-temps" />;
}
