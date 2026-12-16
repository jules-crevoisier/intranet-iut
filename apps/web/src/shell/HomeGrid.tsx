"use client";

import { Eye, EyeOff, GripVertical, LayoutDashboard, Move, RotateCcw } from "lucide-react";
import { Button as AriaButton, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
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

const zoneClass: Record<Zone, string> = {
  gauche: "flex min-w-0 flex-col gap-6 max-lg:order-last",
  centre: "flex min-w-0 flex-col gap-6",
  droite: "flex min-w-0 flex-col gap-6",
};

/** Accueil modulaire : trois colonnes de blocs que chaque personne réarrange (glisser-déposer ou boutons), masque et réaffiche. */
export function HomeGrid({ layout: initial, titles, nodes, profile, heading, appel }: HomeGridProps) {
  const router = useRouter();
  const [layout, setLayout] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<{ zone: Zone; index: number } | null>(null);
  const [, start] = useTransition();
  const zoneRefs = useRef<Partial<Record<Zone, HTMLDivElement | null>>>({});

  function commit(next: HomeLayout, message: string, refresh = false) {
    setLayout(next);
    setStatus(message);
    start(async () => {
      const r = await saveHomeLayout(next);
      if (!r.ok) showToast({ title: "Disposition non enregistrée", description: r.message, tone: "danger" });
      else if (refresh) router.refresh();
    });
  }

  const where = (key: string) => {
    const z = zoneOf(layout, key);
    return z ? `${zoneLabels[z].toLowerCase()}, position ${layout.zones[z].indexOf(key) + 1} sur ${layout.zones[z].length}` : "";
  };

  function indexFromPointer(zone: Zone, y: number, key: string | null) {
    const el = zoneRefs.current[zone];
    const items = el ? [...el.querySelectorAll<HTMLElement>("[data-block-key]")].filter((n) => n.dataset.blockKey !== key) : [];
    const i = items.findIndex((n) => {
      const r = n.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    return i === -1 ? items.length : i;
  }

  function onDrop(zone: Zone, e: DragEvent) {
    e.preventDefault();
    const key = drag ?? e.dataTransfer.getData("text/plain");
    const index = indexFromPointer(zone, e.clientY, key);
    setDrag(null);
    setOver(null);
    if (!key || !titles[key]) return;
    commit(moveBlock(layout, key, zone, index), `« ${titles[key]} » déplacé : ${zoneLabels[zone].toLowerCase()}, position ${index + 1}.`);
  }

  function zoneView(zone: Zone) {
    const list = layout.zones[zone];
    const hint = over?.zone === zone ? over.index : null;
    if (!editing && list.length === 0) return null;
    return (
      <div
        key={zone}
        ref={(el) => {
          zoneRefs.current[zone] = el;
        }}
        className={`${zoneClass[zone]} ${editing ? "min-h-24 rounded-lg" : ""} ${editing && over?.zone === zone ? "outline outline-2 outline-offset-4 outline-accent" : ""}`}
        onDragOver={(e) => {
          if (!drag) return;
          e.preventDefault();
          setOver({ zone, index: indexFromPointer(zone, e.clientY, drag) });
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o?.zone === zone ? null : o));
        }}
        onDrop={(e) => onDrop(zone, e)}
        {...(editing ? { role: "group", "aria-label": zoneLabels[zone] } : {})}
      >
        {editing && list.length === 0 ? (
          <p className="rounded-lg border-2 border-dashed border-border p-6 text-center text-fg-muted">Déposez un bloc ici, ou utilisez les flèches d’un bloc pour le déplacer dans cette colonne.</p>
        ) : null}
        {list.map((key, i) => (
          <div
            key={key}
            data-block-key={key}
            {...(editing
              ? {
                  draggable: true,
                  onDragStart: (e: DragEvent) => {
                    e.dataTransfer.setData("text/plain", key);
                    e.dataTransfer.effectAllowed = "move";
                    setDrag(key);
                  },
                  onDragEnd: () => {
                    setDrag(null);
                    setOver(null);
                  },
                }
              : {})}
            className={`relative flex min-w-0 flex-col gap-2 ${editing ? "cursor-grab rounded-lg border-2 border-dashed border-border p-2 pt-6 active:cursor-grabbing" : ""} ${editing && drag === key ? "opacity-40" : ""}`}
          >
            {hint === i && drag ? <div aria-hidden className="h-1.5 rounded-full bg-accent" /> : null}
            {editing ? (
              <div className="absolute -top-4 right-3 z-10 flex items-center gap-0.5 rounded-md border border-border bg-surface px-1">
                <GripVertical aria-hidden className="size-4 text-fg-muted" />
                <MenuTrigger>
                  <AriaButton
                    aria-label={`Déplacer « ${titles[key]} »`}
                    className="inline-flex size-9 items-center justify-center rounded-md text-fg-muted outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-accent data-[hovered]:bg-chip md:size-7"
                  >
                    <Move aria-hidden className="size-4" />
                  </AriaButton>
                  <Popover placement="bottom end" offset={4} className="z-50 min-w-56 rounded-[10px] border border-border bg-surface p-1 data-[entering]:animate-[ui-pop-in_120ms_ease-out]">
                    <Menu
                      aria-label={`Déplacer « ${titles[key]} »`}
                      className="outline-none"
                      onAction={(k) => {
                        const t = titles[key];
                        if (k === "haut") commit(shiftBlock(layout, key, -1), `« ${t} » monté : ${where(key)}.`);
                        else if (k === "bas") commit(shiftBlock(layout, key, 1), `« ${t} » descendu : ${where(key)}.`);
                        else commit(moveBlock(layout, key, k as Zone), `« ${t} » déplacé : ${zoneLabels[k as Zone].toLowerCase()}.`);
                      }}
                      disabledKeys={[...(i === 0 ? ["haut"] : []), ...(i === list.length - 1 ? ["bas"] : []), zone]}
                    >
                      {[
                        { id: "haut", label: "Monter" },
                        { id: "bas", label: "Descendre" },
                        ...ZONES.map((z) => ({ id: z, label: `Vers la ${zoneLabels[z].toLowerCase()}` })),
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
                <IconButton label={`Masquer « ${titles[key]} »`} icon={<EyeOff aria-hidden />} onPress={() => commit(hideBlock(layout, key), `« ${titles[key]} » masqué.`)} />
              </div>
            ) : null}
            <div className={editing ? "pointer-events-none select-none" : undefined} {...(editing ? { inert: true } : {})}>
              {nodes[key] ?? <div className="h-40 animate-pulse rounded-lg bg-chip" />}
            </div>
          </div>
        ))}
        {hint !== null && drag && hint >= list.filter((k) => k !== drag).length ? <div aria-hidden className="h-1.5 rounded-full bg-accent" /> : null}
      </div>
    );
  }

  return (
    <div className="nx-home grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[16.5rem_minmax(0,1fr)] xl:grid-cols-[17.5rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col self-start overflow-hidden rounded-lg border border-border bg-surface max-lg:order-last [&_section]:rounded-none [&_section]:border-0 [&_section]:bg-transparent [&_[data-card]]:rounded-none [&_[data-card]]:border-0 [&_[data-card]]:bg-transparent">
        {profile}
        {zoneView("gauche")}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          {heading}
          <Button variant={editing ? "primary" : "secondary"} onPress={() => setEditing((v) => !v)} aria-pressed={editing}>
            <LayoutDashboard aria-hidden />
            {editing ? "Terminer" : "Personnaliser l’accueil"}
          </Button>
        </div>
        {appel}
        <p role="status" aria-live="polite" className="sr-only">
          {status}
        </p>
      {editing ? (
        <section aria-labelledby="edition-accueil" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <h2 id="edition-accueil" className="text-base font-semibold">
            Organiser mon accueil
          </h2>
          <p className="text-fg-muted">
            Glissez un bloc n’importe où pour le déplacer, ou utilisez son bouton « Déplacer ». Masquez ce qui ne vous sert pas : par exemple « À la une » pour garder « Prochains rendus » en haut. Vos choix sont enregistrés pour votre compte.
          </p>
          {layout.hidden.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="font-medium">Blocs masqués</h3>
              <ul className="flex flex-wrap gap-2">
                {layout.hidden.map((key) => (
                  <li key={key}>
                    <Button variant="secondary" onPress={() => commit(moveBlock(layout, key, "centre"), `« ${titles[key]} » affiché dans la colonne centrale.`, true)}>
                      <Eye aria-hidden />
                      Afficher « {titles[key]} »
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-fg-muted">Aucun bloc masqué.</p>
          )}
          <div>
            <Button
              variant="ghost"
              onPress={() =>
                start(async () => {
                  const r = await resetHomeLayout();
                  showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
                  if (r.ok) router.refresh();
                })
              }
            >
              <RotateCcw aria-hidden />
              Rétablir la disposition par défaut
            </Button>
          </div>
        </section>
      ) : null}
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">{ZONES.filter((z) => z !== "gauche").map((z) => zoneView(z))}</div>
      </div>
    </div>
  );
}
