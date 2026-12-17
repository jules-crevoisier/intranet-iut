import type { ServiceRow } from "../components/ServicesTable";
import type { TeacherService } from "../server/courses";

export function toRows(services: TeacherService[]): ServiceRow[] {
  return services.map((s) => ({ id: s.teacherId, name: s.name, code: s.code, statusLabel: s.statusLabel, due: s.due, total: s.summary.totalHetd, balance: s.summary.balance, label: s.summary.label, state: s.summary.state, provisional: s.provisionalLines }));
}
