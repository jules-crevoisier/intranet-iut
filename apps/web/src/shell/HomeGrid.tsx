"use client";

import { Eye, EyeOff, GripVertical, LayoutDashboard, RotateCcw } from "lucide-react";
import { Button as AriaButton, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Button, IconButton, showToast } from "@/ui";
import { resetHomeLayout, saveHomeLayout } from "./home-actions";
import { hideBlock, moveBlock, shiftBlock, zoneLabels, zoneOf, ZONES, type HomeLayout, type Zone } from "./home-layout";

interface HomeGridProps {
  layout: HomeLayout;
  /** Titres de tous les blocs disponibles. */
  titles: Record<string, string>;
  /** Contenu rendu côté serveur, uniquement pour les blocs visibles. */
  nodes: Record<string, ReactNode>;
  profile: ReactNode;
  heading: ReactNode;
  /** Bouton d'appel de la séance en cours (enseignant), au-dessus des blocs. */
  appel?: ReactNode;
}

/** Glissement en cours : bloc saisi, décalage du pointeur dans le bloc, taille du fantôme. */
interface DragState {
  key: string;
  dx: number;
  dy: number;
  width: number;
  height: number;
  x: number;
  y: number;
  /** Disposition au moment de la saisie, rétablie si la personne annule (Échap). */
  before: HomeLayout;
}

const SEUIL_DEPART = 5;

/**
 * Accueil modulaire : trois colonnes de blocs que chaque personne réarrange.
 * Glisser un bloc : il suit le pointeur, sa place est réservée et les blocs voisins s'écartent en direct.
 * Au clavier : bouton « Déplacer » de chaque bloc (monter, descendre, changer de colonne).
 */
export function HomeGrid({ layout: initial, titles, nodes, profile, heading, appel }: HomeGridProps) {
  const router = useRouter();
  const [layout, setLayout] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState("");
  const [drag, setDrag] = useState<DragState | null>(null);
  const [, start] = useTransition();
  const zoneRefs = useRef<Partial<Record<Zone, HTMLDivElement | null>>>({});
  const blockRefs = useRef(new Map<string, HTMLDivElement>());
  /** Positions mesurées juste avant un réarrangement : servent à animer le déplacement des voisins. */
  const avant = useRef<Map<string, DOMRect> | null>(null);
  const layoutRef = useRef(layout);
  useLayoutEffect(() => {
    layoutRef.current = layout;
  }, [layout]);
  // Disposition renvoyée par le serveur (après « Afficher » un bloc masqué) : elle remplace l'état local.
  const [recu, setRecu] = useState(initial);
  if (recu !== initial) {
    setRecu(initial);
    setLayout(initial);
  }

  const save = useCallback(
    (next: HomeLayout, message: string, refresh = false) => {
      setStatus(message);
      start(async () => {
        const r = await saveHomeLayout(next);
        if (!r.ok) showToast({ title: "Disposition non enregistrée", description: r.message, tone: "danger" });
        else if (refresh) router.refresh();
      });
    },
    [router],
  );

  function mesurer() {
    const m = new Map<string, DOMRect>();
    for (const [k, el] of blockRefs.current) m.set(k, el.getBoundingClientRect());
    avant.current = m;
  }

  /** Change la disposition en animant les blocs qui bougent (technique FLIP). */
  const arranger = useCallback((next: HomeLayout) => {
    mesurer();
    setLayout(next);
  }, []);

  function commit(next: HomeLayout, message: string, refresh = false) {
    arranger(next);
    save(next, message, refresh);
  }

  useLayoutEffect(() => {
    const prev = avant.current;
    if (!prev) return;
    avant.current = null;
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const [k, el] of blockRefs.current) {
      const a = prev.get(k);
      if (!a || reduit) continue;
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    }
  }, [layout]);

  const where = (l: HomeLayout, key: string) => {
    const z = zoneOf(l, key);
    return z ? `${zoneLabels[z].toLowerCase()}, position ${l.zones[z].indexOf(key) + 1} sur ${l.zones[z].length}` : "";
  };

  /** Colonne et position visées par le pointeur. */
  function cible(x: number, y: number, key: string): { zone: Zone; index: number } | null {
    let best: { zone: Zone; d: number } | null = null;
    for (const z of ZONES) {
      const el = zoneRefs.current[z];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      // Distance horizontale à la colonne (0 si le pointeur est dedans) : la colonne la plus proche gagne.
      const d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (!best || d < best.d) best = { zone: z, d };
    }
    if (!best) return null;
    const autres = layoutRef.current.zones[best.zone].filter((k) => k !== key);
    let index = autres.length;
    for (let i = 0; i < autres.length; i++) {
      const el = blockRefs.current.get(autres[i]);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    return { zone: best.zone, index };
  }

  // Suivi du pointeur pendant le glissement (sur la fenêtre, pour ne pas perdre le bloc en sortant d'une colonne).
  useEffect(() => {
    if (!drag) return;
    let raf = 0;
    let dernier = { x: drag.x, y: drag.y };
    const deplacer = () => {
      raf = 0;
      const { x, y } = dernier;
      // Défilement automatique près des bords de la fenêtre.
      const marge = 80;
      if (y < marge) window.scrollBy(0, -Math.ceil((marge - y) / 4));
      else if (y > window.innerHeight - marge) window.scrollBy(0, Math.ceil((y - (window.innerHeight - marge)) / 4));
      const c = cible(x, y, drag.key);
      if (!c) return;
      const l = layoutRef.current;
      const z = zoneOf(l, drag.key);
      const i = z ? l.zones[z].indexOf(drag.key) : -1;
      if (z !== c.zone || i !== c.index) arranger(moveBlock(l, drag.key, c.zone, c.index));
    };
    const move = (e: PointerEvent) => {
      dernier = { x: e.clientX, y: e.clientY };
      setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
      if (!raf) raf = requestAnimationFrame(deplacer);
    };
    const fin = () => {
      const l = layoutRef.current;
      setDrag(null);
      const titre = titles[drag.key];
      save(l, `« ${titre} » déposé : ${where(l, drag.key)}.`);
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setDrag(null);
      arranger(drag.before);
      setStatus("Déplacement annulé.");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", fin, { once: true });
    window.addEventListener("pointercancel", fin, { once: true });
    window.addEventListener("keydown", touche);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", fin);
      window.removeEventListener("pointercancel", fin);
      window.removeEventListener("keydown", touche);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    // drag.key change seulement au début d'un glissement ; x et y sont lus via « dernier ».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.key]);

  /**
   * Saisie d'un bloc. À la souris, tout le bloc se saisit ; au doigt, seulement la poignée (le reste du bloc fait défiler la page).
   * Le glissement ne démarre qu'après quelques pixels, pour laisser les boutons du bloc répondre à un simple clic.
   */
  function saisir(key: string, e: ReactPointerEvent<HTMLElement>, depuisPoignee: boolean) {
    if (!editing || e.button !== 0) return;
    if (e.pointerType !== "mouse" && !depuisPoignee) return;
    if ((e.target as HTMLElement).closest("[data-no-drag]")) return;
    const el = blockRefs.current.get(key);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const departer = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < SEUIL_DEPART) return;
      nettoyer();
      setDrag({ key, dx: x0 - r.left, dy: y0 - r.top, width: r.width, height: r.height, x: ev.clientX, y: ev.clientY, before: layoutRef.current });
    };
    const nettoyer = () => {
      window.removeEventListener("pointermove", departer);
      window.removeEventListener("pointerup", nettoyer);
    };
    window.addEventListener("pointermove", departer);
    window.addEventListener("pointerup", nettoyer, { once: true });
    if (depuisPoignee) e.preventDefault();
  }

  function outils(key: string, zone: Zone, i: number, total: number) {
    const etroit = zone === "gauche";
    const t = titles[key];
    return (
      <div data-no-drag className="flex min-h-11 items-center gap-1 px-2 pb-1 md:min-h-9">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{t}</span>
        <MenuTrigger>
          <AriaButton
            aria-label={`Déplacer « ${t} »`}
            onPointerDown={(e) => saisir(key, e as unknown as ReactPointerEvent<HTMLElement>, true)}
            className="inline-flex h-11 min-w-11 touch-none items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-fg outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent data-[hovered]:bg-surface-hover md:h-8 md:min-w-8 cursor-grab active:cursor-grabbing"
          >
            <GripVertical aria-hidden className="size-4 text-fg-muted" />
            <span className={etroit ? "sr-only" : "max-md:sr-only"}>Déplacer</span>
          </AriaButton>
          <Popover placement="bottom end" offset={4} className="z-50 min-w-56 rounded-[10px] border border-border bg-surface p-1 data-[entering]:animate-[ui-pop-in_120ms_ease-out]">
            <Menu
              aria-label={`Déplacer « ${t} »`}
              className="outline-none"
              onAction={(k) => {
                let next: HomeLayout;
                if (k === "haut") next = shiftBlock(layout, key, -1);
                else if (k === "bas") next = shiftBlock(layout, key, 1);
                else next = moveBlock(layout, key, k as Zone, 0);
                commit(next, `« ${t} » : ${where(next, key)}.`);
              }}
              disabledKeys={[...(i === 0 ? ["haut"] : []), ...(i === total - 1 ? ["bas"] : []), zone]}
            >
              {[
                { id: "haut", label: "Monter" },
                { id: "bas", label: "Descendre" },
                ...ZONES.map((z) => ({ id: z, label: `En haut de la ${zoneLabels[z].toLowerCase()}` })),
              ].map((m) => (
                <MenuItem
                  key={m.id}
                  id={m.id}
                  textValue={m.label}
                  className={({ isFocused, isDisabled }) => `flex min-h-9 cursor-pointer items-center rounded-md px-2.5 text-base outline-none ${isFocused ? "bg-surface-hover" : ""} ${isDisabled ? "cursor-default opacity-50" : ""}`}
                >
                  {m.label}
                </MenuItem>
              ))}
            </Menu>
          </Popover>
        </MenuTrigger>
        <IconButton label={`Masquer « ${t} »`} icon={<EyeOff aria-hidden />} onPress={() => commit(hideBlock(layout, key), `« ${t} » masqué.`)} />
      </div>
    );
  }

  function zoneView(zone: Zone) {
    const list = layout.zones[zone];
    if (!editing && list.length === 0) return null;
    return (
      <div
        key={zone}
        ref={(el) => {
          zoneRefs.current[zone] = el;
        }}
        className={`flex min-w-0 flex-col gap-6 ${editing ? "min-h-32" : ""}`}
        {...(editing ? { role: "group", "aria-label": zoneLabels[zone] } : {})}
      >
        {editing && list.length === 0 ? (
          <p className="grid min-h-32 place-items-center rounded-lg border-2 border-dashed border-border p-6 text-center text-fg-muted">
            Glissez un bloc ici
          </p>
        ) : null}
        {list.map((key, i) => {
          const saisi = drag?.key === key;
          return (
            <div
              key={key}
              ref={(el) => {
                if (el) blockRefs.current.set(key, el);
                else blockRefs.current.delete(key);
              }}
              data-block-key={key}
              onPointerDown={editing ? (e) => saisir(key, e, false) : undefined}
              className={`relative min-w-0 ${editing ? "cursor-grab rounded-lg" : ""}`}
              style={saisi ? { height: drag.height } : undefined}
            >
              {saisi ? (
                // Place réservée : le bloc saisi suit le pointeur, son emplacement reste visible ici.
                <div aria-hidden className="h-full rounded-lg border-2 border-dashed border-accent bg-accent-soft" />
              ) : (
                <>
                  {editing ? (
                    // Mode personnalisation : la barre du bloc (titre, Déplacer, Masquer) est au-dessus de son contenu, sans le recouvrir.
                    <div className="rounded-[20px] bg-surface-muted p-1.5 pt-1">
                      {outils(key, zone, i, list.length)}
                      <div className="pointer-events-none select-none" inert>
                        {nodes[key] ?? <div className="h-40 animate-pulse rounded-lg bg-chip" />}
                      </div>
                    </div>
                  ) : (
                    nodes[key] ?? <div className="h-40 animate-pulse rounded-lg bg-chip" />
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="nx-home grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[16.5rem_minmax(0,1fr)] xl:grid-cols-[17.5rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col self-start overflow-hidden rounded-lg border border-border bg-surface max-lg:order-last [&_section]:rounded-none [&_section]:border-0 [&_section]:bg-transparent [&_[data-card]]:rounded-none [&_[data-card]]:border-0 [&_[data-card]]:bg-transparent">
        {profile}
        <div className={editing ? "p-2" : undefined}>{zoneView("gauche")}</div>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          {heading}
          <Button variant={editing ? "primary" : "secondary"} onPress={() => setEditing((v) => !v)} aria-pressed={editing}>
            <LayoutDashboard aria-hidden />
            {editing ? "Terminer" : "Personnaliser l’accueil"}
          </Button>
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {status}
        </p>
        {editing ? (
          <section aria-label="Organiser mon accueil" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-surface px-5 py-3">
            <p className="text-fg">Glissez les blocs pour les réorganiser.</p>
            {layout.hidden.length > 0 ? (
              <ul aria-label="Blocs masqués" className="flex flex-wrap gap-2">
                {layout.hidden.map((key) => (
                  <li key={key}>
                    <Button variant="secondary" onPress={() => commit(moveBlock(layout, key, "centre", 0), `« ${titles[key]} » affiché en haut de la colonne centrale.`, true)}>
                      <Eye aria-hidden />
                      {titles[key]}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <Button
              variant="ghost"
             
              className="ml-auto"
              onPress={() =>
                start(async () => {
                  const r = await resetHomeLayout();
                  showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
                  if (r.ok) router.refresh();
                })
              }
            >
              <RotateCcw aria-hidden />
              Disposition par défaut
            </Button>
          </section>
        ) : null}
        {appel}
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">{ZONES.filter((z) => z !== "gauche").map((z) => zoneView(z))}</div>
      </div>
      {drag ? (
        // Fantôme : copie du bloc saisi qui suit le pointeur.
        <div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-50 rotate-[0.6deg] opacity-95"
          style={{ width: drag.width, transform: `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)` }}
        >
          <div className="rounded-lg ring-2 ring-accent">{nodes[drag.key]}</div>
        </div>
      ) : null}
    </div>
  );
}
