import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { ModuleGate } from "@/shell/ModuleGate";

export const metadata: Metadata = { title: "Administration" };

export default function Page() {
  assertModuleEnabled("administration");
  return <ModuleGate id="administration" />;
}
