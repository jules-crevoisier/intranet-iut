import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return <ModuleGate id="scolarite" />;
}
