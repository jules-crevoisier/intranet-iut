import type { Metadata } from "next";
import { Dashboard } from "@/shell/Dashboard";

export const metadata: Metadata = { title: "Ma journée" };

export default function HomePage() {
  return <Dashboard />;
}
