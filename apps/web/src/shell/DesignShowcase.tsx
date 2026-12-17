"use client";

import { parseDate } from "@internationalized/date";
import { Inbox, Plus, Settings, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Selection } from "react-aria-components";
import { designRows, type DemoRow } from "@/mocks/data";
import { useRole } from "@/lib/session";
import { getModule } from "@/modules/registry";
import { ModuleGate } from "./ModuleGate";
import { setThemePreference, themeLabels, useThemePreference, type ThemePreference } from "@/lib/theme";
import {
  Breadcrumbs,
  Button,
  Card,
  Checkbox,
  ComboBox,
  ConfirmDialog,
  DataTable,
  DatePicker,
  Dialog,
  DialogTrigger,
  EmptyState,
  IconButton,
  Link,
  LinkButton,
  PageHeader,
  RadioGroup,
  Select,
  Skeleton,
  SkeletonGroup,
  StatusBadge,
  Switch,
  Tab,
  TabList,
  TabPanel,
  SectionNav,
  Tabs,
  TextArea,
  TextField,
  Tooltip,
  showToast,
  type DataColumn,
  type Tone,
} from "@/ui";

const swatches = [
  ["bg", "Fond de page"],
  ["surface", "Surface"],
  ["surface-muted", "Surface atténuée"],
  ["border", "Bordure"],
  ["border-input", "Bordure de champ"],
  ["fg", "Texte"],
  ["fg-muted", "Texte secondaire"],
  ["fg-subtle", "Texte discret"],
  ["accent", "Accent"],
  ["accent-soft", "Accent doux"],
  ["success-soft", "Succès"],
  ["warning-soft", "Attention"],
  ["danger-soft", "Danger"],
] as const;

const spaces = [1, 2, 3, 4, 6, 8, 12] as const;

const rooms = [
  { id: "a", label: "Amphi A" },
  { id: "214", label: "Salle 214" },
  { id: "info3", label: "Salle info 3" },
  { id: "projet", label: "Salle projet" },
];

const columns: DataColumn<DemoRow>[] = [
  { id: "resource", header: "Ressource", isRowHeader: true, sortValue: (r) => r.resource, cell: (r) => <span className="font-medium">{r.resource}</span> },
  { id: "group", header: "Groupe", sortValue: (r) => r.group, cell: (r) => r.group },
  { id: "hours", header: "Heures", align: "end", sortValue: (r) => r.hours, cell: (r) => r.hours },
  {
    id: "state",
    header: "État",
    sortValue: (r) => r.state,
    cell: (r) => {
      const tone: Tone = r.state === "Validé" ? "success" : r.state === "En retard" ? "danger" : "warning";
      return <StatusBadge tone={tone}>{r.state}</StatusBadge>;
    },
  },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Catalogue réservé à l'administrateur : les autres rôles voient l'écran « module non disponible ». */
export function DesignShowcase() {
  const role = useRole();
  if (!getModule("design").roles.includes(role)) return <ModuleGate id="design" />;
  return <DesignShowcaseContent />;
}

function DesignShowcaseContent() {
  const theme = useThemePreference();
  const [selected, setSelected] = useState<Selection>(new Set(["d2"]));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notify, setNotify] = useState(true);

  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title="Design system"
        description="Jetons et composants de l’interface. Tout ce qui est interactif est construit sur React Aria et se pilote au clavier."
        breadcrumbs={[
          { label: "Ma journée", href: "/" },
          { label: "Design system", href: "/design" },
        ]}
        actions={
          <RadioGroup
            aria-label="Thème"
            label="Thème"
            orientation="horizontal"
            value={theme}
            onChange={(v) => setThemePreference(v as ThemePreference)}
            options={(Object.keys(themeLabels) as ThemePreference[]).map((t) => ({ value: t, label: themeLabels[t] }))}
            className="[&>div]:flex-row [&>div]:flex-wrap [&>div]:gap-x-5 [&>div]:gap-y-2"
          />
        }
      />

      <Section id="jetons" title="Couleurs et espacements">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {swatches.map(([token, label]) => (
            <li key={token} className="flex items-center gap-3">
              <span aria-hidden className="size-10 shrink-0 rounded-md border border-border" style={{ background: `var(--${token})` }} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{label}</span>
                <code className="truncate text-sm text-fg-subtle">--{token}</code>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-end gap-4">
          {spaces.map((s) => (
            <div key={s} className="flex flex-col items-start gap-2">
              <span aria-hidden className="rounded-sm bg-accent-soft" style={{ width: s * 4, height: s * 4 }} />
              <span className="text-sm text-fg-subtle">{s * 4} px</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="typo" title="Typographie">
        <Card>
          <div className="flex flex-col gap-3">
            <p className="text-[1.75rem] font-semibold leading-tight tracking-tight">Titre de page, 28 px</p>
            <p className="text-xl font-semibold tracking-tight">Titre de section, 20 px</p>
            <p className="text-lg font-semibold">Titre de carte, 18 px</p>
            <p>Texte courant en 16 px, interligne généreux. IBM Plex Sans, police sans serif à chasse régulière, pour tout le produit.</p>
            <p className="text-fg-muted">Texte secondaire, 16 px, contraste renforcé.</p>
            <p className="text-sm text-fg-subtle">Aide et métadonnées, 14 px.</p>
          </div>
        </Card>
      </Section>

      <Section id="boutons" title="Boutons et liens">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Enregistrer</Button>
          <Button variant="secondary">Annuler</Button>
          <Button variant="ghost">Plus tard</Button>
          <Button variant="danger">Supprimer</Button>
          <Button isDisabled>Indisponible</Button>
          <Button>
            <Plus aria-hidden /> Nouvelle réservation
          </Button>
          <IconButton label="Paramètres" icon={<Settings aria-hidden />} />
          <IconButton label="Supprimer la ligne" icon={<Trash2 aria-hidden />} variant="secondary" />
          <LinkButton href="/">Bouton lien</LinkButton>
        </div>
        <p>
          Un <Link href="/design">lien dans un texte</Link> reste souligné, et un <Link href="/design" variant="quiet">lien discret</Link> se souligne au survol.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Tooltip content="Ouvre les paramètres du module">
            <Button variant="secondary">Survolez ou focalisez-moi</Button>
          </Tooltip>
        </div>
      </Section>

      <Section id="champs" title="Champs de formulaire">
        <div className="grid gap-6 md:grid-cols-2">
          <TextField label="Intitulé de la réservation" description="Visible par le gestionnaire." placeholder="Ex. TP de réseaux" />
          <TextField label="Adresse du département" isRequired isInvalid errorMessage="Saisissez une adresse valide." defaultValue="invalide" />
          <Select label="Salle" options={rooms} placeholder="Choisir une salle" />
          <ComboBox label="Rechercher une salle" options={rooms} placeholder="Tapez pour filtrer" />
          <DatePicker label="Date de retour" defaultValue={parseDate("2026-02-12")} description="Format jj/mm/aaaa." />
          <TextArea label="Commentaire" description="Facultatif." />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <Checkbox defaultSelected description="Vous recevrez un message la veille.">Me rappeler le retour</Checkbox>
            <Checkbox>Matériel fragile</Checkbox>
            <Switch isSelected={notify} onChange={setNotify} description="Avertir lors d’un changement de salle.">
              Notifications de l’emploi du temps
            </Switch>
          </div>
          <RadioGroup
            label="Mode de retrait"
            defaultValue="bureau"
            options={[
              { value: "bureau", label: "Au bureau de la logistique", description: "Du lundi au vendredi, 8:00 à 17:00." },
              { value: "salle", label: "Livré en salle" },
            ]}
          />
        </div>
      </Section>

      <Section id="tableau" title="Tableau triable avec sélection">
        <DataTable<DemoRow>
          label="Prévisionnel d’exemple"
          columns={columns}
          rows={designRows}
          selectionMode="multiple"
          selectedKeys={selected}
          onSelectionChange={setSelected}
          defaultSort={{ column: "resource", direction: "ascending" }}
        />
        <p className="text-fg-muted" aria-live="polite">
          {selected === "all" ? "Toutes les lignes sont sélectionnées." : `${selected.size} ligne${selected.size > 1 ? "s" : ""} sélectionnée${selected.size > 1 ? "s" : ""}.`}
        </p>
      </Section>

      <Section id="etats" title="États, badges et chargement">
        <div className="flex flex-wrap gap-3">
          <StatusBadge tone="success">Validé</StatusBadge>
          <StatusBadge tone="warning">À valider</StatusBadge>
          <StatusBadge tone="danger">En retard</StatusBadge>
          <StatusBadge tone="info">En cours</StatusBadge>
          <StatusBadge tone="neutral">Brouillon</StatusBadge>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Chargement" headingLevel={3}>
            <SkeletonGroup label="Chargement de la liste" className="flex flex-col gap-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-4/5" />
            </SkeletonGroup>
          </Card>
          <Card title="État vide" headingLevel={3}>
            <EmptyState headingLevel={3} icon={Inbox} title="Aucune demande en attente" description="Les nouvelles demandes de réservation apparaîtront ici." className="py-6" />
          </Card>
        </div>
      </Section>

      <Section id="navigation" title="Navigation de module, onglets et fil d’Ariane">
        <Breadcrumbs
          items={[
            { label: "Ma journée", href: "/" },
            { label: "Matériel", href: "/materiel" },
            { label: "Réservation", href: "/design#navigation" },
          ]}
        />
        <SectionNav
          label="Exemple de sections de module"
          items={[
            { href: "/design#navigation", label: "Vue d’ensemble", current: true },
            { href: "/design#boutons", label: "Réservations" },
            { href: "/design#etats", label: "Planning d’occupation" },
            { href: "/design#retours", label: "Besoins de cours" },
          ]}
        />
        <Tabs defaultSelectedKey="liste">
          <TabList aria-label="Affichage">
            <Tab id="liste">Liste</Tab>
            <Tab id="calendrier">Calendrier</Tab>
            <Tab id="historique">Historique</Tab>
          </TabList>
          <TabPanel id="liste">Les réservations sont affichées sous forme de liste.</TabPanel>
          <TabPanel id="calendrier">Les réservations sont placées sur un calendrier.</TabPanel>
          <TabPanel id="historique">Les prêts terminés des trois derniers mois.</TabPanel>
        </Tabs>
      </Section>

      <Section id="retours" title="Dialogues et notifications">
        <div className="flex flex-wrap items-center gap-3">
          <DialogTrigger>
            <Button variant="secondary">Ouvrir un dialogue</Button>
            <Dialog title="Réserver du matériel" description="Choisissez une période et le matériel souhaité.">
              {({ close }) => (
                <div className="flex flex-col gap-4">
                  <TextField label="Matériel" placeholder="Ex. Vidéoprojecteur" />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onPress={close}>Annuler</Button>
                    <Button onPress={close}>Réserver</Button>
                  </div>
                </div>
              )}
            </Dialog>
          </DialogTrigger>
          <Button variant="danger" onPress={() => setConfirmOpen(true)}>
            Supprimer une réservation
          </Button>
          <ConfirmDialog
            isOpen={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Supprimer cette réservation ?"
            description="Le matériel redeviendra disponible immédiatement. Cette action est définitive."
            confirmLabel="Supprimer la réservation"
            onConfirm={() => showToast({ title: "Réservation supprimée", tone: "success" })}
          />
          <Button variant="secondary" onPress={() => showToast({ title: "Réservation enregistrée", description: "Retrait prévu demain à 8:00.", tone: "success" })}>
            Afficher une notification
          </Button>
          <Button variant="secondary" onPress={() => showToast({ title: "Salle indisponible", description: "Choisissez un autre créneau.", tone: "danger" })}>
            Notification d’erreur
          </Button>
        </div>
      </Section>
    </div>
  );
}
