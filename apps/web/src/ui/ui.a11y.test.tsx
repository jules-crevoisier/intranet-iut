import { parseDate } from "@internationalized/date";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Inbox, Settings } from "lucide-react";
import { describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "@/test/axe";
import {
  AppToastRegion,
  Button,
  Card,
  Checkbox,
  ComboBox,
  ConfirmDialog,
  DataTable,
  DatePicker,
  Dialog,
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
  Tabs,
  TextArea,
  TextField,
  Tooltip,
  showToast,
} from "@/ui";

const options = [
  { id: "a", label: "Amphi A" },
  { id: "b", label: "Salle 214" },
];

async function check(ui: React.ReactElement) {
  const { container } = render(ui);
  await expectNoA11yViolations(container);
  return container;
}

describe("accessibilité des composants (axe)", () => {
  it("Button et LinkButton, toutes variantes", async () => {
    await check(
      <div>
        <Button>Primaire</Button>
        <Button variant="secondary">Secondaire</Button>
        <Button variant="ghost">Discrète</Button>
        <Button variant="danger">Danger</Button>
        <Button isDisabled>Désactivé</Button>
        <LinkButton href="/">Lien bouton</LinkButton>
      </div>,
    );
  });

  it("IconButton avec libellé et infobulle", async () => {
    await check(<IconButton label="Paramètres" icon={<Settings aria-hidden />} />);
    expect(screen.getByRole("button", { name: "Paramètres" })).toBeInTheDocument();
  });

  it("Link", async () => {
    await check(<Link href="/design">Design</Link>);
  });

  it("TextField et TextArea", async () => {
    await check(
      <div>
        <TextField label="Intitulé" description="Aide" />
        <TextField label="Adresse" isInvalid errorMessage="Adresse invalide" />
        <TextArea label="Commentaire" />
      </div>,
    );
  });

  it("Select et ComboBox", async () => {
    await check(
      <div>
        <Select label="Salle" options={options} />
        <ComboBox label="Rechercher une salle" options={options} />
      </div>,
    );
  });

  it("Checkbox, Switch, RadioGroup", async () => {
    await check(
      <div>
        <Checkbox>Matériel fragile</Checkbox>
        <Switch>Notifications</Switch>
        <RadioGroup label="Retrait" options={[{ value: "a", label: "Bureau" }, { value: "b", label: "Salle" }]} />
      </div>,
    );
  });

  it("DatePicker", async () => {
    await check(<DatePicker label="Date de retour" defaultValue={parseDate("2026-02-12")} />);
  });

  it("Dialog ouvert", async () => {
    render(
      <Dialog title="Réserver" isOpen onOpenChange={() => {}}>
        <p>Contenu</p>
      </Dialog>,
    );
    expect(await screen.findByRole("dialog", { name: "Réserver" })).toBeInTheDocument();
    await expectNoA11yViolations(document.body);
  });

  it("ConfirmDialog ouvert, focus sur Annuler, confirme l'action", async () => {
    let confirmed = false;
    render(
      <ConfirmDialog isOpen onOpenChange={() => {}} title="Supprimer ?" description="Action définitive." confirmLabel="Supprimer" onConfirm={() => (confirmed = true)} />,
    );
    const dialog = await screen.findByRole("alertdialog", { name: "Supprimer ?" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    await expectNoA11yViolations(document.body);
    await userEvent.click(screen.getByRole("button", { name: "Supprimer" }));
    expect(confirmed).toBe(true);
  });

  it("Tabs", async () => {
    await check(
      <Tabs>
        <TabList aria-label="Affichage">
          <Tab id="a">Liste</Tab>
          <Tab id="b">Calendrier</Tab>
        </TabList>
        <TabPanel id="a">Liste</TabPanel>
        <TabPanel id="b">Calendrier</TabPanel>
      </Tabs>,
    );
  });

  it("DataTable triable avec sélection", async () => {
    const rows = [
      { id: "1", name: "Réseaux", hours: 12 },
      { id: "2", name: "Algorithmique", hours: 8 },
    ];
    const container = await check(
      <DataTable
        label="Prévisionnel"
        selectionMode="multiple"
        rows={rows}
        columns={[
          { id: "name", header: "Ressource", isRowHeader: true, sortValue: (r) => r.name, cell: (r) => r.name },
          { id: "hours", header: "Heures", align: "end", sortValue: (r) => r.hours, cell: (r) => r.hours },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("columnheader", { name: /Ressource/ }));
    const cells = container.querySelectorAll("tbody [role=rowheader]");
    expect(cells[0]).toHaveTextContent("Algorithmique");
    await expectNoA11yViolations(container);
  });

  it("Toast", async () => {
    render(<AppToastRegion />);
    showToast({ title: "Enregistré", description: "Réservation créée", tone: "success" }, 0);
    expect(await screen.findByText("Enregistré")).toBeInTheDocument();
    await expectNoA11yViolations(document.body);
  });

  it("StatusBadge porte un texte et une icône", async () => {
    const c = await check(<StatusBadge tone="danger">En retard</StatusBadge>);
    expect(c.querySelector("svg")).not.toBeNull();
    expect(c).toHaveTextContent("En retard");
  });

  it("EmptyState, Skeleton, Card, PageHeader, Breadcrumbs", async () => {
    await check(
      <main>
        <PageHeader
          title="Matériel"
          description="Réservations"
          breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Matériel", href: "/materiel" }]}
          actions={<Button>Réserver</Button>}
        />
        <Card title="Carte" headingLevel={2}>
          <SkeletonGroup>
            <Skeleton className="h-4 w-full" />
          </SkeletonGroup>
        </Card>
        <EmptyState icon={Inbox} title="Rien ici" description="Aucun élément." />
      </main>,
    );
  });

  it("Tooltip", async () => {
    await check(
      <Tooltip content="Aide">
        <Button>Cible</Button>
      </Tooltip>,
    );
  });
});
