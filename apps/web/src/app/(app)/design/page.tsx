import type { Metadata } from "next";
import { DesignShowcase } from "@/shell/DesignShowcase";

export const metadata: Metadata = { title: "Design system" };

export default function DesignPage() {
  return <DesignShowcase />;
}
