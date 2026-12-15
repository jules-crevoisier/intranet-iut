import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Cours" };

export default function Page() {
  assertModuleEnabled("cours");
  return <ModuleGate id="cours" />;
}
