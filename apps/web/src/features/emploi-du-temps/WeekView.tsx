"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, List, MapPin, Users } from "lucide-react";
import { Button, LinkButton, StatusBadge } from "@/ui";
import { addDays, formatDayLong, formatDayShort, formatRange, formatWeekday, parisParts, weekStart } from "./dates";
import { layoutLanes } from "./layout";
import { kindShort, roomLabel } from "./labels";
import { sessionTintOf } from "@/ui/sessionColors";
import { SessionDetail, type DetailLinks, type EditorConfig } from "./SessionDetail";
import { sessionAccessibleName, stateLabels, type DayInfo, type SessionView } from "./types";

export interface WeekViewProps {
  basePath: string;
  /** Paramètres d'URL à conserver (filtres), sans « semaine » ni « vue ». */
  params: Record<string, string>;
  monday: string;
  view: "grille" | "liste";
  sessions: SessionView[];
  days: DayInfo[];
  links: DetailLinks;
  editor?: EditorConfig;
  /** Chef de département : peut valider les déplacements au-delà du seuil. */
  validator?: boolean;
  /** Séance à ouvrir à l'arrivée (lien entrant `?seance=`). */
  initialOpenId?: string;
  /** Titre de la semaine, affiché à gauche de la barre d'outils. */
  heading?: ReactNode;
  /** Outils supplémentaires (filtres, ajout de séance) placés dans la barre d'outils. */
  extra?: ReactNode;
  /** Bascule Jour / Semaine / Mois, placée dans la barre. */
  vueSwitch?: ReactNode;
  /** Message discret affiché à la place de la grille quand la semaine est vide. */
  emptyState?: ReactNode;
}


function href(base: string, params: Record<string, string>, extra: Record<string, string>) {
  const q = new URLSearchParams({ ...params, ...extra });
  return `${base}?${q.toString()}`;
}

/** Vue semaine : grille et liste par jour d'égale fonction ; la liste est seule affichée sur mobile. */
export function WeekView({ basePath, params, monday, view, sessions, days, links, editor, validator, initialOpenId, heading, extra, vueSwitch, emptyState }: WeekViewProps) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const open = sessions.find((s) => s.id === openId) ?? null;

  const weekHref = useCallback((ymd: string, v = view) => href(basePath, params, { semaine: ymd, vue: v }), [basePath, params, view]);

  // Raccourcis : Alt + flèches pour changer de semaine, T pour aujourd'hui.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select, [role=dialog], [role=listbox]") || t.isContentEditable)) return;
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        router.push(weekHref(addDays(monday, -7)));
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        router.push(weekHref(addDays(monday, 7)));
      } else if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "t" || e.key === "T")) {
        e.preventDefault();
        router.push(weekHref(weekStart(parisParts(new Date()).ymd)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, weekHref, monday]);

  const byDay = useMemo(() => {
    const map = new Map<string, SessionView[]>();
    for (const d of days) map.set(d.ymd, []);
    for (const s of sessions) map.get(s.ymd)?.push(s);
    for (const list of map.values()) list.sort((a, b) => a.startMinute - b.startMinute || a.courseTitle.localeCompare(b.courseTitle, "fr"));
    return map;
  }, [sessions, days]);

  // Jours affichés : lundi à vendredi, plus samedi et dimanche s'ils ont des séances.
  const shownDays = days.filter((d, i) => i < 5 || (byDay.get(d.ymd)?.length ?? 0) > 0);
  const todayLabel = "Aujourd’hui";

  const tabbable = focusId && sessions.some((s) => s.id === focusId) ? focusId : sessions[0]?.id;

  const move = (from: SessionView, key: string): SessionView | null => {
    const sameDay = byDay.get(from.ymd) ?? [];
    const idx = sameDay.findIndex((s) => s.id === from.id);
    if (key === "ArrowDown") return sameDay[idx + 1] ?? null;
    if (key === "ArrowUp") return sameDay[idx - 1] ?? null;
    if (key === "Home") return sameDay[0] ?? null;
    if (key === "End") return sameDay[sameDay.length - 1] ?? null;
    const dir = key === "ArrowRight" ? 1 : -1;
    const di = shownDays.findIndex((d) => d.ymd === from.ymd);
    for (let i = di + dir; i >= 0 && i < shownDays.length; i += dir) {
      const list = byDay.get(shownDays[i]!.ymd) ?? [];
      if (list.length) return list.reduce((best, s) => (Math.abs(s.startMinute - from.startMinute) < Math.abs(best.startMinute - from.startMinute) ? s : best));
    }
    return null;
  };

  const onGridKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-session-id]")?.dataset.sessionId;
    if (!id || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key) || e.altKey) return;
    const current = sessions.find((s) => s.id === id);
    if (!current) return;
    e.preventDefault();
    const next = move(current, e.key);
    if (next) {
      setFocusId(next.id);
      buttons.current.get(next.id)?.focus();
    }
  };

  const minStart = Math.min(480, ...sessions.map((s) => Math.floor(s.startMinute / 60) * 60));
  // Jusqu'à 19 h au moins : une séance qui finit à 18 h 30 reste entièrement lisible en bas de la grille.
  const maxEnd = Math.max(1140, ...sessions.map((s) => Math.ceil(s.endMinute / 60) * 60));
  const hours = Array.from({ length: (maxEnd - minStart) / 60 + 1 }, (_, i) => minStart + i * 60);
  // La grille occupe la hauteur restante de l'écran : toute la journée est visible sans défiler. Les positions sont en pourcentage.
  const total = maxEnd - minStart;
  const pct = (minute: number) => `${((minute - minStart) / total) * 100}%`;
  const height = "clamp(520px, calc(100dvh - 250px), 880px)";

  const maxLanes = Math.max(1, ...shownDays.flatMap((d) => layoutLanes(byDay.get(d.ymd) ?? []).map((x) => x.lanes)));
  const gridMinWidth = `${Math.max(44, 3.5 + shownDays.length * maxLanes * 7.5)}rem`;

  const close = () => {
    const id = openId;
    setOpenId(null);
    if (id) window.setTimeout(() => buttons.current.get(id)?.focus(), 0);
  };

  const vide = sessions.length === 0 && !!emptyState;
  const gridCls = vide ? "hidden" : view === "grille" ? "hidden md:block" : "hidden";
  const listCls = vide ? "hidden" : view === "grille" ? "md:hidden" : "";

  return (
    <div className="flex flex-col gap-3">
      {/* Une seule barre, comme dans la vue Mois et la vue Jour : la période à gauche, la navigation, la vue et les filtres à droite. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2" role="toolbar" aria-label="Navigation dans les semaines">
        {heading}
        <div className="flex flex-wrap items-center gap-2 md:ml-auto">
          <span className="flex items-center">
            <LinkButton variant="ghost" href={weekHref(addDays(monday, -7))} aria-label="Semaine précédente">
              <ChevronLeft aria-hidden />
            </LinkButton>
            <Button variant="ghost" onPress={() => router.push(weekHref(weekStart(parisParts(new Date()).ymd)))}>
              {todayLabel}
            </Button>
            <LinkButton variant="ghost" href={weekHref(addDays(monday, 7))} aria-label="Semaine suivante">
              <ChevronRight aria-hidden />
            </LinkButton>
          </span>
          {vueSwitch}
          {extra}
          <div className="hidden items-center gap-0.5 rounded-[12px] bg-chip p-1 md:flex" role="group" aria-label="Mode d’affichage">
            <LinkButton
              variant="ghost"
              href={weekHref(monday, "grille")}
              aria-current={view === "grille" ? "true" : undefined}
              aria-label="Grille"
              className={`min-h-9 rounded-[8px] ${view === "grille" ? "bg-surface text-fg" : "text-fg-muted"}`}
            >
              <CalendarDays aria-hidden />
            </LinkButton>
            <LinkButton
              variant="ghost"
              href={weekHref(monday, "liste")}
              aria-current={view === "liste" ? "true" : undefined}
              aria-label="Liste par jour"
              className={`min-h-9 rounded-[8px] ${view === "liste" ? "bg-surface text-fg" : "text-fg-muted"}`}
            >
              <List aria-hidden />
            </LinkButton>
          </div>
        </div>
      </div>
      {vide ? emptyState : null}
      {/* Grille (écran large) */}
      <div className={gridCls}>
        <div className="overflow-x-auto rounded-lg border border-border bg-surface pb-3">
          <div
            role="group"
            aria-label={`Grille de la semaine du ${formatDayLong(monday)}`}
            className="grid"
            style={{ minWidth: gridMinWidth, gridTemplateColumns: `3.5rem repeat(${shownDays.length}, minmax(0, 1fr))` }}
          >
            <div aria-hidden />
            {shownDays.map((d) => (
              <div key={d.ymd} className="border-l border-border px-2 py-1.5 text-center">
                <p className="font-bold">
                  {formatWeekday(d.ymd)}
                  {d.ymd === parisParts(new Date()).ymd ? <span className="ml-1.5 rounded-md bg-accent px-2 py-0.5 text-xs font-bold text-accent-fg">Aujourd’hui</span> : null}
                </p>
                <p className="text-sm text-fg-muted">{formatDayShort(d.ymd)}</p>
                {d.notices.map((n) => (
                  <p key={n} className="mt-1 rounded-sm bg-surface-muted px-1.5 py-0.5 text-xs text-fg-muted">
                    {n}
                  </p>
                ))}
              </div>
            ))}
            <div aria-hidden className="relative border-t border-border" style={{ height }}>
              <div className="absolute inset-x-0 bottom-3 top-3">
                {hours.map((h) => (
                  <span key={h} className="absolute right-2 -translate-y-1/2 text-xs font-medium text-fg-muted" style={{ top: pct(h) }}>
                    {h / 60} h
                  </span>
                ))}
              </div>
            </div>
            {shownDays.map((d) => (
              <div key={d.ymd} className="relative border-l border-t border-border" style={{ height }}>
                <div className="absolute inset-x-0 bottom-3 top-3">
                {hours.map((h) => (
                  <div key={h} aria-hidden className="absolute inset-x-0 border-t border-border/70" style={{ top: pct(h) }} />
                ))}
                {hours.filter((h) => h < maxEnd).map((h) => (
                  <div key={`m${h}`} aria-hidden className="absolute inset-x-0 border-t border-dashed border-border/40" style={{ top: pct(h + 30) }} />
                ))}
                {layoutLanes(byDay.get(d.ymd) ?? []).map(({ item: s, lane, lanes }) => (
                  <button
                    key={s.id}
                    type="button"
                    ref={(el) => {
                      if (el) buttons.current.set(s.id, el);
                      else buttons.current.delete(s.id);
                    }}
                    data-session-id={s.id}
                    tabIndex={s.id === tabbable ? 0 : -1}
                    aria-label={sessionAccessibleName(s)}
                    aria-haspopup="dialog"
                    onKeyDown={onGridKey}
                    onFocus={() => setFocusId(s.id)}
                    onClick={() => setOpenId(s.id)}
                    className={`absolute flex min-h-6 flex-col overflow-hidden rounded-md border px-1.5 py-1 text-left text-sm leading-tight outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent hover:brightness-95 data-[open=true]:outline-2 data-[open=true]:outline-accent ${sessionTintOf(s.kind)} ${
                      s.cancelled ? "border-2 border-dashed border-danger-fg" : "border-transparent"
                    }`}
                    style={{
                      top: `calc(${pct(s.startMinute)} + 1px)`,
                      height: `calc(${((s.endMinute - s.startMinute) / total) * 100}% - 2px)`,
                      minHeight: 28,
                      left: `calc(${(lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`,
                    }}
                  >
                    <span className={`shrink-0 truncate font-bold text-fg ${s.cancelled ? "line-through" : ""}`}>
                      <span className="font-bold">{kindShort[s.kind] ?? s.kind}</span> {s.courseTitle}
                    </span>
                    <span className="shrink-0 truncate font-semibold tabular-nums">
                      {formatRange(s.startMinute, s.endMinute)}
                      {s.room ? ` · ${roomLabel(s.room.name)}` : ""}
                    </span>
                    {s.teachers.length ? <span className="shrink-0 truncate text-fg-muted">{s.teachers.map((t) => t.name).join(", ")}</span> : null}
                    {stateLabels(s).map((st) => (
                      <span key={st} className="font-medium text-danger-fg">
                        {st}
                      </span>
                    ))}
                  </button>
                ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Liste par jour : alternative équivalente, seule vue sur mobile */}
      <div className={listCls}>
        <ol className="flex flex-col gap-5">
          {shownDays.map((d) => {
            const list = byDay.get(d.ymd) ?? [];
            const id = `jour-${d.ymd}`;
            return (
              <li key={d.ymd}>
                <section aria-labelledby={id} className="flex flex-col gap-2">
                  <h3 id={id} className="text-lg font-semibold first-letter:uppercase">
                    {formatDayLong(d.ymd)}
                  </h3>
                  {d.notices.map((n) => (
                    <p key={n} className="text-fg-muted">
                      {n}
                    </p>
                  ))}
                  {list.length === 0 ? (
                    <p className="text-fg-muted">Aucune séance ce jour.</p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {list.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            data-list-id={s.id}
                            aria-label={sessionAccessibleName(s)}
                            aria-haspopup="dialog"
                            onClick={() => setOpenId(s.id)}
                            className={`flex min-h-11 w-full flex-col gap-1 rounded-lg border bg-surface p-3 text-left outline-offset-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent ${
                              s.cancelled ? "border-2 border-dashed border-danger-fg" : "border-border"
                            }`}
                          >
                            <span className="flex flex-wrap items-baseline gap-x-3">
                              <span className="font-semibold tabular-nums">{formatRange(s.startMinute, s.endMinute)}</span>
                              <span className={`font-semibold ${s.cancelled ? "line-through" : ""}`}>
                                {kindShort[s.kind] ?? s.kind}, {s.courseTitle}
                              </span>
                            </span>
                            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fg-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin aria-hidden className="size-4" />
                                {s.room ? roomLabel(s.room.name) : "Sans salle"}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Users aria-hidden className="size-4" />
                                {[...s.groups.map((g) => g.name), ...s.teachers.map((t) => t.name)].join(", ") || "Sans groupe"}
                              </span>
                            </span>
                            {stateLabels(s).length ? (
                              <span className="flex flex-wrap gap-2">
                                {stateLabels(s).map((st) => (
                                  <StatusBadge key={st} tone={st === "Annulée" ? "danger" : st === "Brouillon" ? "neutral" : "warning"}>
                                    {st}
                                  </StatusBadge>
                                ))}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </li>
            );
          })}
        </ol>
      </div>

      {open ? <SessionDetail session={open} links={links} editor={editor} validator={validator} onClose={close} /> : null}
    </div>
  );
}
