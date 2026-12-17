import { Card, Link } from "@/ui";
import type { SeancesCours } from "./seances-cours";

const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", minute: "2-digit" });
const court = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });
const h = (d: Date) => heure.format(d).replace(":", " h ").replace(" h 00", " h");
const nb = (x: number) => (Math.round(x * 10) / 10).toLocaleString("fr-FR");

/** Avancement d'un cours pour l'enseignant : heures faites et restantes, frise des semaines, prochaines séances. */
export function SeancesCoursCard({ data }: { data: SeancesCours }) {
  const titre = data.miennes ? "Mes séances" : "Séances du cours";
  if (data.totalHeures === 0) {
    return (
      <Card title={titre}>
        <p className="text-fg-muted">Aucune séance publiée dans l’emploi du temps pour ce cours.</p>
      </Card>
    );
  }
  const restantes = Math.max(0, data.totalHeures - data.faitesHeures);
  const pct = Math.round((data.faitesHeures / data.totalHeures) * 100);
  return (
    <Card title={titre}>
      <div className="flex flex-col gap-2">
        <p>
          <span className="text-2xl font-bold">{nb(restantes)} h</span> <span className="text-fg-muted">restantes sur {nb(data.totalHeures)} h</span>
        </p>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-chip">
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-sm text-fg-muted">{nb(data.faitesHeures)} h déjà faites ({pct} %).</p>
      </div>

      {data.semaines.length > 1 ? (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold">Semaine par semaine</h3>
          <ol className="flex flex-wrap gap-1" aria-label="Séances par semaine">
            {data.semaines.map((s) => {
              const date = court.format(new Date(`${s.lundi}T00:00:00Z`));
              const etat = s.courante ? "cette semaine" : s.passee ? "passée" : "à venir";
              return (
                <li
                  key={s.lundi}
                  title={`Semaine du ${date} : ${s.seances} séance${s.seances > 1 ? "s" : ""}, ${etat}`}
                  className={`grid h-7 min-w-7 place-items-center rounded-[6px] px-1 text-xs tabular-nums ${
                    s.courante ? "border-2 border-accent font-semibold" : s.passee ? "bg-accent-soft text-accent-soft-fg" : "bg-chip text-fg-muted"
                  }`}
                >
                  <span className="sr-only">Semaine du {date}, {etat} : </span>
                  {s.seances || <span aria-hidden>·</span>}
                  {s.seances ? <span className="sr-only"> séance{s.seances > 1 ? "s" : ""}</span> : <span className="sr-only">aucune séance</span>}
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-fg-muted">Chiffre : nombre de séances. Fond coloré : semaine passée ; contour : semaine en cours.</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">Prochaines séances</h3>
        {data.prochaines.length === 0 ? (
          <p className="text-fg-muted">Toutes les séances sont passées.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.prochaines.map((s) => (
              <li key={s.id} className="flex flex-col py-2">
                <Link href={`/cours/seance/${s.id}`} variant="quiet" className="font-medium first-letter:uppercase">
                  {jour.format(s.startsAt)}, {h(s.startsAt)} à {h(s.endsAt)}
                </Link>
                <span className="text-sm text-fg-muted">
                  {s.kind}
                  {s.salle ? ` · salle ${s.salle}` : ""}
                  {s.groupes.length ? ` · ${s.groupes.join(", ")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
