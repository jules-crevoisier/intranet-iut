import type { ReactNode } from "react";
import { AdminNav } from "@/features/administration/AdminNav";

export default function AdministrationLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-20 lg:self-start">
        <AdminNav />
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
