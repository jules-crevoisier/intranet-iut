import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Prévisionnel" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return <ModuleGate id="previsionnel" />;
}
