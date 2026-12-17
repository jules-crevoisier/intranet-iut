"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import {
  Autocomplete,
  Dialog,
  Header,
  Input,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Modal,
  ModalOverlay,
  SearchField,
  useFilter,
} from "react-aria-components";
import { setRole, useRole } from "@/lib/session";
import { setThemePreference, themeLabels, type ThemePreference } from "@/lib/theme";
import { getNavigationModules, roleLabels, roles } from "@/modules/registry";
import { LayoutDashboard } from "lucide-react";
import { rechercherGlobal, type ResultatRecherche } from "@/server/recherche";
import { useEnabledModules } from "./EnabledModules";

export interface CommandPaletteProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Ouvre la palette avec Ctrl+K (ou Cmd+K). */
export function useCommandPaletteShortcut(toggle: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
}

const itemClass = ({ isFocused }: { isFocused: boolean }) =>
  `flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-base outline-none md:min-h-10 ${isFocused ? "bg-surface-hover" : ""}`;

const sectionHeader = "px-3 pb-1 pt-3 text-sm font-medium text-fg-subtle";

function Entry({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-3">
      {icon}
      <span>{children}</span>
    </span>
  );
}

/** La liste des pages dépend des modules activés en base : lecture sous Suspense, sans bloquer la barre supérieure. */
export function CommandPalette(props: CommandPaletteProps) {
  return (
    <Suspense fallback={null}>
      <Palette {...props} />
    </Suspense>
  );
}

function Palette({ isOpen, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const role = useRole();
  const enabled = useEnabledModules();
  const { contains } = useFilter({ sensitivity: "base" });
  const pages = getNavigationModules(role, enabled);
  const [saisie, setSaisie] = useState("");
  const [trouves, setTrouves] = useState<ResultatRecherche[]>([]);

  // Personnes, cours et salles : recherche côté serveur, après une courte pause de frappe.
  useEffect(() => {
    if (saisie.trim().length < 2) return;
    let annule = false;
    const t = setTimeout(() => {
      rechercherGlobal(saisie)
        .then((r) => !annule && setTrouves(r))
        .catch(() => !annule && setTrouves([]));
    }, 250);
    return () => {
      annule = true;
      clearTimeout(t);
    };
  }, [saisie]);

  const go = (path: string) => {
    onOpenChange(false);
    router.push(path);
  };

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="fixed inset-0 z-50 flex items-start justify-center bg-overlay p-3 pt-[10vh] data-[entering]:animate-[ui-fade-in_120ms_ease-out]"
    >
      <Modal className="w-full max-w-xl overflow-hidden rounded-lg border border-border bg-surface data-[entering]:animate-[ui-pop-in_140ms_ease-out]">
        <Dialog aria-label="Recherche globale" className="flex max-h-[70dvh] flex-col outline-none">
          <Autocomplete filter={contains} inputValue={saisie} onInputChange={setSaisie}>
            <SearchField aria-label="Rechercher une page, une personne, un cours, une salle ou une action" autoFocus className="group flex items-center gap-3 px-4 py-2">
              <Search aria-hidden className="size-4 shrink-0 text-fg-subtle" />
              <Input
                placeholder="Page, personne, cours, salle…"
                className="min-h-11 w-full bg-transparent text-base text-fg outline-none placeholder:text-fg-subtle [&::-webkit-search-cancel-button]:hidden"
              />
            </SearchField>
            <ListBox
              aria-label="Résultats"
              className="min-h-0 flex-1 overflow-y-auto p-2 outline-none"
              renderEmptyState={() => <p className="px-3 py-6 text-center text-fg-subtle">Aucun résultat pour cette recherche.</p>}
              onAction={(key) => {
                const k = String(key);
                if (k.startsWith("page:") || k.startsWith("lien:")) go(k.slice(k.indexOf(":") + 1));
                else if (k.startsWith("role:")) {
                  setRole(k.slice(5) as (typeof roles)[number]);
                  onOpenChange(false);
                } else if (k.startsWith("theme:")) {
                  setThemePreference(k.slice(6) as ThemePreference);
                  onOpenChange(false);
                }
              }}
            >
              <ListBoxSection>
                <Header className={sectionHeader}>Pages</Header>
                <ListBoxItem id="page:/" textValue="Ma journée" className={itemClass}>
                  <Entry icon={<LayoutDashboard aria-hidden className="size-4 text-fg-subtle" />}>Ma journée</Entry>
                </ListBoxItem>
                {pages.map((m) => (
                  <ListBoxItem key={m.id} id={`page:${m.entree ?? m.route}`} textValue={m.label} className={itemClass}>
                    <Entry icon={<m.icon aria-hidden className="size-4 text-fg-subtle" />}>{m.label}</Entry>
                  </ListBoxItem>
                ))}
              </ListBoxSection>
              {(["personne", "cours", "salle"] as const).map((type) => {
                const items = saisie.trim().length < 2 ? [] : trouves.filter((r) => r.type === type);
                if (items.length === 0) return null;
                return (
                  <ListBoxSection key={type}>
                    <Header className={sectionHeader}>{type === "personne" ? "Personnes" : type === "cours" ? "Cours" : "Salles"}</Header>
                    {items.map((r) => (
                      <ListBoxItem key={`${type}:${r.id}`} id={`lien:${r.href}`} textValue={r.label} className={itemClass}>
                        <Entry>{r.label}</Entry>
                        <span className="text-sm text-fg-subtle">{r.detail}</span>
                      </ListBoxItem>
                    ))}
                  </ListBoxSection>
                );
              })}
              <ListBoxSection>
                <Header className={sectionHeader}>Thème</Header>
                {(Object.keys(themeLabels) as ThemePreference[]).map((t) => (
                  <ListBoxItem key={t} id={`theme:${t}`} textValue={`Thème ${themeLabels[t]}`} className={itemClass}>
                    Thème : {themeLabels[t].toLowerCase()}
                  </ListBoxItem>
                ))}
              </ListBoxSection>
              <ListBoxSection>
                <Header className={sectionHeader}>Rôle de démonstration</Header>
                {roles.map((r) => (
                  <ListBoxItem key={r} id={`role:${r}`} textValue={`Basculer en ${roleLabels[r]}`} className={itemClass}>
                    Basculer en {roleLabels[r].toLowerCase()}
                  </ListBoxItem>
                ))}
              </ListBoxSection>
            </ListBox>
          </Autocomplete>
          <p className="flex items-center gap-2 px-4 py-2.5 text-sm text-fg-subtle">
            <CornerDownLeft aria-hidden className="size-3.5" />
            Entrée pour ouvrir, Échap pour fermer
          </p>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
