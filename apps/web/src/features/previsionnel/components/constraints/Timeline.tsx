import type { TimelineEvent } from "../../server/constraints";
import { formatDateTime } from "./ConstraintBits";

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) return <p className="text-fg-muted">Aucune étape enregistrée pour l’instant.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {events.map((e, i) => (
        <li key={i} className="flex flex-col gap-0.5 rounded-lg border border-border bg-surface p-3">
          <p className="font-medium">{e.label}</p>
          <p className="text-sm text-fg-muted">
            <time dateTime={e.at}>{formatDateTime(e.at)}</time>
            {e.actor ? `, par ${e.actor}` : ""}
          </p>
          {e.detail ? <p>Motif : {e.detail}</p> : null}
        </li>
      ))}
    </ol>
  );
}
