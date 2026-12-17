import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard, DashboardSkeleton } from "@/shell/Dashboard";

export const metadata: Metadata = { title: "Ma journée" };

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
