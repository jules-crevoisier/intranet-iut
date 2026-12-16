"use client";

import {
  Bold,
  CalendarClock,
  Code,
  Columns2,
  Eye,
  FileCode,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Package,
  PenLine,
  Quote,
  Settings2,
  Table2,
  TriangleAlert,
  CircleCheck,
} from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { Toolbar } from "react-aria-components";
import { Button, Checkbox, Dialog, DialogTrigger, IconButton, LinkButton, RadioGroup, Select, TextField, cn } from "@/ui";
import { savePage } from "./actions";
import { visibilityLabels, type PageVisibility } from "./access";
import type { AudienceOptions } from "./queries";
import { MarkdownView } from "./MarkdownView";
import { checkPublishable } from "./markdown";
import {
  codeBlock,
  codeLanguages,
  continueList,
  diffEdit,
  insertBlock,
  outline,
  prefixLines,
  setHeading,
  stats,
  table,
  wrap,
  type Edit,
} from "./editor-ops";

export interface EditorProps {
  spaceId: string;
  pageId: string;
  readHref: string;
  initial: {
    title: string;
    contentMd: string;
    published: boolean;
    visibility: PageVisibility;
    version: number;
    /** « AAAA-MM-JJThh:mm » à l'heure de Paris, ou chaîne vide. */
    publishAt: string;
    audienceDepartmentIds: string[];
    audienceGroupIds: string[];
  };
  audienceOptions: AudienceOptions;
}

/** La zone d'aperçu défile : elle doit rester atteignable au clavier. */
const scrollFocus = { tabIndex: 0 } as const;

const calloutOptions = [
  { id: "info", label: "Information" },
  { id: "attention", label: "Attention" },
  { id: "astuce", label: "Astuce" },
  { id: "exemple", label: "Exemple" },
];

type ViewMode = "ecrire" | "apercu" | "cote";
type Insert = "lien" | "image" | "code" | "tableau" | null;

interface Backup {
  title: string;
  content: string;
  version: number;
  at: number;
}

const backupKey = (pageId: string) => `nexus:cours:brouillon:${pageId}`;

function ToolGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5 border-r border-border pr-1.5 last:border-r-0 last:pr-0">
      {children}
    </div>
  );
}

export function Editor({ spaceId, pageId, readHref, initial, audienceOptions }: EditorProps) {
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.contentMd);
  const [published, setPublished] = useState(initial.published);
  const [visibility, setVisibility] = useState<PageVisibility>(initial.visibility);
  const [version, setVersion] = useState(initial.version);
  const [publishAt, setPublishAt] = useState(initial.publishAt);
  const [depIds, setDepIds] = useState<string[]>(initial.audienceDepartmentIds);
  const [grpIds, setGrpIds] = useState<string[]>(initial.audienceGroupIds);
  const snapshot = () => JSON.stringify({ title, content, published, visibility, publishAt, dep: [...depIds].sort().join(), grp: [...grpIds].sort().join() });
  const [saved, setSaved] = useState(() =>
    JSON.stringify({
      title: initial.title,
      content: initial.contentMd,
      published: initial.published,
      visibility: initial.visibility,
      publishAt: initial.publishAt,
      dep: [...initial.audienceDepartmentIds].sort().join(),
      grp: [...initial.audienceGroupIds].sort().join(),
    }),
  );
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<ViewMode>("cote");
  const [insert, setInsert] = useState<Insert>(null);
  const [calloutKey, setCalloutKey] = useState<string | null>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [savedAt, setSavedAt] = useState<string>("");

  const [pendingSel, setPendingSel] = useState<{ from: number; to: number; value: string } | null>(null);
  const [insertSel, setInsertSel] = useState<{ a: number; b: number; n: number }>({ a: 0, b: 0, n: 0 });
  const deferred = useDeferredValue(content);
  const problems = useMemo(() => checkPublishable(deferred), [deferred]);
  const plan = useMemo(() => outline(deferred), [deferred]);
  const counts = useMemo(() => stats(deferred), [deferred]);

  const dirty = snapshot() !== saved;

  // Copie de secours locale : survit à un onglet fermé ou à une coupure réseau.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(backupKey(pageId));
      if (!raw) return;
      const b = JSON.parse(raw) as Backup;
      // Lecture d'un stockage du navigateur, impossible au rendu serveur : l'effet est le bon endroit.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (b.version === initial.version && (b.content !== initial.contentMd || b.title !== initial.title)) setBackup(b);
      else localStorage.removeItem(backupKey(pageId));
    } catch {
      /* stockage indisponible : pas de copie de secours */
    }
  }, [pageId, initial.version, initial.contentMd, initial.title]);

  useEffect(() => {
    if (!dirty) return;
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(backupKey(pageId), JSON.stringify({ title, content, version, at: Date.now() } satisfies Backup));
      } catch {
        /* quota ou mode privé : ignoré */
      }
    }, 800);
    return () => window.clearTimeout(id);
  }, [dirty, title, content, version, pageId]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    if (!pendingSel || pendingSel.value !== content) return;
    const t = document.getElementById("editeur-contenu") as HTMLTextAreaElement | null;
    if (t) {
      t.focus();
      t.setSelectionRange(pendingSel.from, pendingSel.to);
    }
  }, [content, pendingSel]);

  const ta = () => document.getElementById("editeur-contenu") as HTMLTextAreaElement | null;
  const sel = () => {
    const t = ta();
    return { a: t?.selectionStart ?? content.length, b: t?.selectionEnd ?? content.length };
  };

  /** Applique une édition en passant par le navigateur : l'annulation (Ctrl+Z) continue de fonctionner. */
  function applyEdit(next: Edit, message: string) {
    const t = ta();
    if (!t) return;
    const d = diffEdit(t.value, next.value);
    t.focus();
    t.setSelectionRange(d.from, d.to);
    let ok = false;
    try {
      ok = d.text ? document.execCommand("insertText", false, d.text) : document.execCommand("delete");
    } catch {
      ok = false;
    }
    if (!ok || t.value !== next.value) {
      setPendingSel({ from: next.from, to: next.to, value: next.value });
      setContent(next.value);
    } else {
      t.setSelectionRange(next.from, next.to);
    }
    if (mode === "apercu") setMode("cote");
    setStatus(message);
  }

  function run(fn: (value: string, a: number, b: number) => Edit, message: string) {
    const { a, b } = sel();
    applyEdit(fn(content, a, b), message);
  }

  function save() {
    setError(null);
    setIssues([]);
    start(async () => {
      const res = await savePage({
        spaceId,
        pageId,
        title,
        contentMd: content,
        published,
        visibility,
        publishAt: published && publishAt ? publishAt : null,
        audienceDepartmentIds: visibility === "DEPARTEMENTS" ? depIds : [],
        audienceGroupIds: visibility === "GROUPES" ? grpIds : [],
        expectedVersion: version,
      });
      if (res.ok) {
        setSaved(snapshot());
        setVersion(res.version);
        setSavedAt(new Date(res.savedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }));
        setStatus(`Enregistré (version ${res.version}).`);
        setBackup(null);
        try {
          localStorage.removeItem(backupKey(pageId));
        } catch {
          /* ignoré */
        }
      } else {
        setError(res.error);
        setIssues(res.issues ?? []);
        setStatus("");
      }
    });
  }

  function jumpTo(offset: number, text: string) {
    const t = ta();
    if (!t) return;
    if (mode === "apercu") setMode("cote");
    requestAnimationFrame(() => {
      const tt = ta();
      if (!tt) return;
      tt.focus();
      tt.setSelectionRange(offset, offset + text.length + 3);
      const line = content.slice(0, offset).split("\n").length - 1;
      const lh = parseFloat(getComputedStyle(tt).lineHeight) || 24;
      tt.scrollTop = Math.max(0, line * lh - tt.clientHeight / 3);
    });
  }

  function openInsert(kind: Exclude<Insert, null>) {
    setInsertSel((p) => ({ ...sel(), n: p.n + 1 }));
    setInsert(kind);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
      return;
    }
    if (!(e.target instanceof HTMLTextAreaElement)) return;
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      run((v, a, b) => wrap(v, a, b, "**", "**", "texte en gras"), "Gras.");
    } else if (mod && e.key.toLowerCase() === "i") {
      e.preventDefault();
      run((v, a, b) => wrap(v, a, b, "*", "*", "texte en italique"), "Italique.");
    } else if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openInsert("lien");
    } else if (e.key === "Enter" && !e.shiftKey && !mod && !e.altKey) {
      const t = e.target;
      if (t.selectionStart !== t.selectionEnd) return;
      const next = continueList(content, t.selectionStart);
      if (next) {
        e.preventDefault();
        applyEdit(next, "");
      }
    }
  }

  const bullet = /^\s*[-*] /;
  const numbered = /^\s*\d+\. /;
  const quote = /^> /;

  const tools: { group: string; items: { label: string; icon: ReactNode; onPress: () => void }[] }[] = [
    {
      group: "Titres",
      items: [
        { label: "Titre de section", icon: <Heading2 aria-hidden />, onPress: () => run((v, a, b) => setHeading(v, a, b, 2), "Titre de section.") },
        { label: "Sous-titre", icon: <Heading3 aria-hidden />, onPress: () => run((v, a, b) => setHeading(v, a, b, 3), "Sous-titre.") },
      ],
    },
    {
      group: "Texte",
      items: [
        { label: "Gras (Ctrl+B)", icon: <Bold aria-hidden />, onPress: () => run((v, a, b) => wrap(v, a, b, "**", "**", "texte en gras"), "Gras.") },
        { label: "Italique (Ctrl+I)", icon: <Italic aria-hidden />, onPress: () => run((v, a, b) => wrap(v, a, b, "*", "*", "texte en italique"), "Italique.") },
        { label: "Code dans le texte", icon: <Code aria-hidden />, onPress: () => run((v, a, b) => wrap(v, a, b, "`", "`", "code"), "Code dans le texte.") },
        { label: "Lien (Ctrl+K)", icon: <Link2 aria-hidden />, onPress: () => openInsert("lien") },
      ],
    },
    {
      group: "Listes et citation",
      items: [
        { label: "Liste à puces", icon: <List aria-hidden />, onPress: () => run((v, a, b) => prefixLines(v, a, b, () => "- ", "élément", bullet), "Liste à puces.") },
        { label: "Liste numérotée", icon: <ListOrdered aria-hidden />, onPress: () => run((v, a, b) => prefixLines(v, a, b, (i) => `${i + 1}. `, "élément", numbered), "Liste numérotée.") },
        { label: "Citation", icon: <Quote aria-hidden />, onPress: () => run((v, a, b) => prefixLines(v, a, b, () => "> ", "citation", quote), "Citation.") },
      ],
    },
    {
      group: "Insertions",
      items: [
        { label: "Image", icon: <ImagePlus aria-hidden />, onPress: () => openInsert("image") },
        { label: "Bloc de code", icon: <FileCode aria-hidden />, onPress: () => openInsert("code") },
        { label: "Tableau", icon: <Table2 aria-hidden />, onPress: () => openInsert("tableau") },
        { label: "Matériel à emprunter", icon: <Package aria-hidden />, onPress: () => run((v, a, b) => insertBlock(v, a, b, ":::materiel Caméra de reportage | Caméras\n", 12, 19), "Bloc matériel : indiquez le libellé, puis la famille après la barre verticale.") },
        { label: "Repère de séance", icon: <CalendarClock aria-hidden />, onPress: () => run((v, a, b) => insertBlock(v, a, b, ":::seance 1\n", 10, 1), "Repère de séance : le lien se confirme sur l’écran Cours du jour de la séance.") },
      ],
    },
  ];

  const audience = visibility === "DEPARTEMENTS" ? audienceOptions.departments : visibility === "GROUPES" ? audienceOptions.groups : [];
  const showEditor = mode !== "apercu";
  const showPreview = mode !== "ecrire";

  return (
    <div role="presentation" className="flex flex-col gap-4" onKeyDown={onKeyDown}>
      {backup ? (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-muted p-4">
          <p className="mr-auto">
            Une copie non enregistrée de cette page existe sur cet appareil ({new Date(backup.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}).
          </p>
          <Button
            variant="secondary"
            onPress={() => {
              setTitle(backup.title);
              setContent(backup.content);
              setBackup(null);
              setStatus("Copie restaurée : pensez à enregistrer.");
            }}
          >
            Restaurer la copie
          </Button>
          <Button
            variant="ghost"
            onPress={() => {
              setBackup(null);
              try {
                localStorage.removeItem(backupKey(pageId));
              } catch {
                /* ignoré */
              }
            }}
          >
            Ignorer
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Titre de la page" value={title} onChange={setTitle} isRequired className="min-w-64 flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <DialogTrigger>
            <Button variant="secondary">
              <Settings2 aria-hidden />
              Paramètres de la page
            </Button>
            <Dialog title="Paramètres de la page" description="Qui voit cette page, et quand." size="lg">
              {({ close }) => (
              <div className="flex flex-col gap-5">
                <RadioGroup
                  label="Publication"
                  value={published ? "publie" : "brouillon"}
                  onChange={(v) => setPublished(v === "publie")}
                  options={[
                    { value: "brouillon", label: "Brouillon", description: "Visible de l’équipe de la matière seulement" },
                    { value: "publie", label: "Publié" },
                  ]}
                />
                {published ? (
                  <TextField
                    label="Publier à partir du (facultatif)"
                    description="Date et heure de Paris. Vide : visible dès l’enregistrement."
                    type="datetime-local"
                    value={publishAt}
                    onChange={setPublishAt}
                  />
                ) : null}
                <Select
                  label="Visible par"
                  options={(Object.keys(visibilityLabels) as PageVisibility[]).map((k) => ({ id: k, label: visibilityLabels[k] }))}
                  selectedKey={visibility}
                  onSelectionChange={(k) => setVisibility(k as PageVisibility)}
                />
                {visibility === "DEPARTEMENTS" || visibility === "GROUPES" ? (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-1 font-medium">{visibility === "DEPARTEMENTS" ? "Départements destinataires" : "Groupes destinataires"}</legend>
                    {audience.length === 0 ? (
                      <p className="text-fg-muted">Aucun choix disponible pour cette matière.</p>
                    ) : (
                      audience.map((o) => {
                        const ids = visibility === "DEPARTEMENTS" ? depIds : grpIds;
                        const set = visibility === "DEPARTEMENTS" ? setDepIds : setGrpIds;
                        return (
                          <Checkbox key={o.id} isSelected={ids.includes(o.id)} onChange={(on) => set(on ? [...ids, o.id] : ids.filter((i) => i !== o.id))}>
                            {o.name}
                          </Checkbox>
                        );
                      })
                    )}
                    <p className="text-sm text-fg-muted">L’équipe de la matière voit toujours la page.</p>
                  </fieldset>
                ) : null}
                <div>
                  <Button onPress={close}>Terminer</Button>
                </div>
              </div>
              )}
            </Dialog>
          </DialogTrigger>
          <LinkButton href={readHref} variant="secondary">
            Voir la page
          </LinkButton>
          <Button onPress={save} isPending={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
      <p className="-mt-2 flex flex-wrap items-center gap-x-3 text-sm text-fg-muted">
        <span className="font-medium text-fg">{published ? (publishAt ? `Publié le ${publishAt.replace("T", " à ")}` : "Publié") : "Brouillon"}</span>
        <span>Visible par : {visibilityLabels[visibility].toLowerCase()}</span>
        <span role="status" aria-live="polite">
          {dirty ? "Modifications non enregistrées" : savedAt ? `Enregistré à ${savedAt}` : "À jour"}
          {status && !dirty ? "" : ""}
        </span>
      </p>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-1.5">
        <Toolbar aria-label="Mise en forme du texte" className="flex flex-1 flex-wrap items-center gap-1.5">
          {tools.map((g) => (
            <ToolGroup key={g.group} label={g.group}>
              {g.items.map((t) => (
                <IconButton key={t.label} label={t.label} icon={t.icon} onPress={t.onPress} />
              ))}
            </ToolGroup>
          ))}
          <div className="ml-1 w-44">
            <Select
              label="Encadré"
              aria-label="Insérer un encadré"
              options={calloutOptions}
              selectedKey={calloutKey}
              placeholder="Encadré…"
              onSelectionChange={(k) => {
                const kind = k as string;
                const lab = calloutOptions.find((o) => o.id === kind)!.label;
                run((v, a, b) => insertBlock(v, a, b, `:::${kind} ${lab}\n${v.slice(a, b) || "Votre texte."}\n:::\n`, kind.length + lab.length + 5, (v.slice(a, b) || "Votre texte.").length), `Encadré ${lab}.`);
                setCalloutKey(null);
              }}
            />
          </div>
        </Toolbar>
        <div role="group" aria-label="Affichage" className="flex items-center gap-1 rounded-md bg-chip p-1">
          {(
            [
              ["ecrire", "Écrire", PenLine],
              ["cote", "Côte à côte", Columns2],
              ["apercu", "Aperçu", Eye],
            ] as const
          ).map(([id, label, Icon]) => (
            <Button key={id} variant={mode === id ? "primary" : "ghost"} aria-pressed={mode === id} onPress={() => setMode(id)} className={cn("min-h-9 px-3", id === "cote" && "max-lg:hidden")}>
              <Icon aria-hidden />
              <span className={id === "cote" ? "max-xl:sr-only" : "max-sm:sr-only"}>{label}</span>
            </Button>
          ))}
        </div>
      </div>
      <p className="text-sm text-fg-muted">
        Raccourcis : Ctrl+B gras, Ctrl+I italique, Ctrl+K lien, Ctrl+S enregistrer. Entrée prolonge une liste. Syntaxe Markdown ; le HTML saisi est affiché comme du texte.
      </p>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
        <div className={cn("grid min-w-0 gap-4", mode === "cote" && "lg:grid-cols-2")}>
          {showEditor ? (
            <div className="min-w-0">
              <EditorArea value={content} onChange={setContent} />
            </div>
          ) : null}
          {showPreview ? (
            <section aria-labelledby="apercu" className={cn("flex min-w-0 flex-col gap-2", mode === "cote" && "max-lg:hidden")}>
              <h2 id="apercu" className="text-sm font-medium">
                Aperçu tel que le verront les lecteurs
              </h2>
              <div className="min-h-64 rounded-md border border-border bg-surface p-5 lg:max-h-[42rem] lg:overflow-y-auto" role="region" aria-labelledby="apercu" {...scrollFocus}>
                {deferred.trim() ? <MarkdownView source={deferred} /> : <p className="text-fg-muted">L’aperçu apparaît ici dès que vous écrivez.</p>}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-4" aria-label="Plan et contrôles">
          <section aria-labelledby="plan" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
            <h2 id="plan" className="flex items-center gap-2 text-base font-semibold">
              <ListTree aria-hidden className="size-4" />
              Plan de la page
            </h2>
            {plan.length === 0 ? (
              <p className="text-fg-muted">Les titres de section apparaîtront ici.</p>
            ) : (
              <ul className="flex flex-col">
                {plan.map((p, i) => (
                  <li key={i} style={{ paddingLeft: `${(p.level - 1) * 0.75}rem` }}>
                    <button type="button" onClick={() => jumpTo(p.offset, p.text)} className="min-h-9 w-full cursor-pointer rounded-md px-2 text-left text-[0.9375rem] hover:bg-chip/70 focus-visible:outline-2 focus-visible:outline-accent">
                      {p.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-sm text-fg-muted">
              {counts.words} mot{counts.words > 1 ? "s" : ""} · environ {counts.minutes} min de lecture
            </p>
          </section>

          <section aria-labelledby="controle" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
            <h2 id="controle" className="flex items-center gap-2 text-base font-semibold">
              {problems.length === 0 ? <CircleCheck aria-hidden className="size-4 text-success-fg" /> : <TriangleAlert aria-hidden className="size-4 text-warning-fg" />}
              Accessibilité
            </h2>
            {problems.length === 0 ? (
              <p className="text-fg-muted">Aucun problème : images décrites, titres continus, tableaux avec en-tête.</p>
            ) : (
              <>
                <p className="text-fg-muted">
                  {problems.length} point{problems.length > 1 ? "s" : ""} à corriger avant de publier. L’enregistrement en brouillon reste possible.
                </p>
                <ul className="list-disc pl-5">
                  {problems.map((p, i) => (
                    <li key={i}>{p.message}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </aside>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-danger bg-danger-soft p-4 text-danger-fg">
          <p className="font-semibold">{error}</p>
          {issues.length > 0 ? (
            <ul className="mt-2 list-disc pl-6">
              {issues.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <InsertDialogs
        key={insertSel.n}
        kind={insert}
        onClose={() => setInsert(null)}
        selected={content.slice(insertSel.a, insertSel.b)}
        onInsert={(fn, message) => {
          applyEdit(fn(content, insertSel.a, insertSel.b), message);
          setInsert(null);
        }}
      />
    </div>
  );
}

function EditorArea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="editeur-contenu" className="text-sm font-medium">
        Contenu en Markdown
      </label>
      <textarea
        id="editeur-contenu"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck
        lang="fr"
        className="min-h-[28rem] w-full resize-y rounded-md border border-[#a8a8a8] bg-surface p-4 font-mono text-[0.9375rem] leading-relaxed text-fg outline-none hover:border-[#707070] focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent lg:h-[42rem]"
      />
    </div>
  );
}

function InsertDialogs({
  kind,
  onClose,
  selected,
  onInsert,
}: {
  kind: Insert;
  onClose: () => void;
  selected: string;
  onInsert: (fn: (value: string, a: number, b: number) => Edit, message: string) => void;
}) {
  const [linkText, setLinkText] = useState(selected);
  const [url, setUrl] = useState("https://");
  const [alt, setAlt] = useState("");
  const [lang, setLang] = useState("");
  const [cols, setCols] = useState("3");
  const [rows, setRows] = useState("2");
  const [err, setErr] = useState<string | null>(null);

  const validUrl = (u: string) => /^(https?:\/\/|\/|mailto:)\S+$/i.test(u.trim()) && u.trim() !== "https://";

  function submit() {
    if (kind === "lien") {
      if (!validUrl(url)) return setErr("Saisissez une adresse complète, par exemple https://exemple.fr.");
      const t = linkText.trim() || url.trim();
      onInsert((v, a, b) => ({ value: v.slice(0, a) + `[${t}](${url.trim()})` + v.slice(b), from: a + 1, to: a + 1 + t.length }), "Lien inséré.");
    } else if (kind === "image") {
      if (!validUrl(url)) return setErr("Saisissez l’adresse de l’image.");
      if (alt.trim().length < 3) return setErr("Le texte alternatif est obligatoire : décrivez l’image en une phrase.");
      onInsert((v, a, b) => insertBlock(v, a, b, `![${alt.trim()}](${url.trim()})\n`, 2, alt.trim().length), "Image insérée.");
    } else if (kind === "code") {
      onInsert((v, a, b) => codeBlock(v, a, b, lang), "Bloc de code inséré.");
    } else if (kind === "tableau") {
      const c = Number(cols);
      const r = Number(rows);
      if (!Number.isInteger(c) || c < 2 || c > 8 || !Number.isInteger(r) || r < 1 || r > 20) return setErr("Entre 2 et 8 colonnes, entre 1 et 20 lignes.");
      onInsert((v, a, b) => table(v, a, b, c, r), "Tableau inséré.");
    }
  }

  const titles = { lien: "Insérer un lien", image: "Insérer une image", code: "Insérer un bloc de code", tableau: "Insérer un tableau" } as const;
  return (
    <Dialog title={kind ? titles[kind] : ""} isOpen={kind !== null} onOpenChange={(o) => !o && onClose()}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {kind === "lien" ? (
          <>
            <TextField label="Texte du lien" value={linkText} onChange={setLinkText} />
            <TextField label="Adresse" value={url} onChange={setUrl} type="url" isRequired autoFocus />
          </>
        ) : null}
        {kind === "image" ? (
          <>
            <TextField label="Adresse de l’image" value={url} onChange={setUrl} type="url" isRequired autoFocus />
            <TextField label="Texte alternatif" description="Décrit l’image pour les personnes qui ne la voient pas." value={alt} onChange={setAlt} isRequired />
          </>
        ) : null}
        {kind === "code" ? <Select label="Langage" options={codeLanguages} selectedKey={lang} onSelectionChange={(k) => setLang(String(k))} /> : null}
        {kind === "tableau" ? (
          <div className="grid grid-cols-2 gap-4">
            <TextField label="Colonnes" type="number" inputMode="numeric" value={cols} onChange={setCols} isRequired />
            <TextField label="Lignes (hors en-tête)" type="number" inputMode="numeric" value={rows} onChange={setRows} isRequired />
          </div>
        ) : null}
        {err ? (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger-fg">
            {err}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit">Insérer</Button>
          <Button type="button" variant="secondary" onPress={onClose}>
            Annuler
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
