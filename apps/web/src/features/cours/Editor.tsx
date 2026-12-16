"use client";

import { Bold, Code, FileCode, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Package, CalendarClock, Table2 } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Toolbar } from "react-aria-components";
import { Button, LinkButton, RadioGroup, Select, TextArea, TextField } from "@/ui";
import { savePage } from "./actions";
import { visibilityLabels, type PageVisibility } from "./access";
import { MarkdownView } from "./MarkdownView";
import { checkPublishable } from "./markdown";

export interface EditorProps {
  spaceId: string;
  pageId: string;
  readHref: string;
  initial: { title: string; contentMd: string; published: boolean; visibility: PageVisibility; version: number };
}

type Edit = { value: string; from: number; to: number };

function wrap(value: string, a: number, b: number, before: string, after: string, placeholder: string): Edit {
  const sel = value.slice(a, b) || placeholder;
  const out = value.slice(0, a) + before + sel + after + value.slice(b);
  return { value: out, from: a + before.length, to: a + before.length + sel.length };
}

function prefixLines(value: string, a: number, b: number, make: (i: number) => string, placeholder: string): Edit {
  const start = value.lastIndexOf("\n", a - 1) + 1;
  const endIdx = value.indexOf("\n", b);
  const end = endIdx === -1 ? value.length : endIdx;
  const block = value.slice(start, end) || placeholder;
  const lines = block.split("\n").map((l, i) => make(i) + l);
  const text = lines.join("\n");
  return { value: value.slice(0, start) + text + value.slice(end), from: start, to: start + text.length };
}

function insertBlock(value: string, a: number, b: number, text: string, selectFrom: number, selectLen: number): Edit {
  const lead = a > 0 && value[a - 1] !== "\n" ? "\n\n" : a > 0 && value[a - 2] !== "\n" ? "\n" : "";
  const out = value.slice(0, a) + lead + text + value.slice(b);
  const from = a + lead.length + selectFrom;
  return { value: out, from, to: from + selectLen };
}

/** La zone d'aperçu défile : elle doit rester atteignable au clavier (région nommée, focus par propagation d'attributs). */
const scrollFocus = { tabIndex: 0 } as const;

const calloutOptions = [
  { id: "info", label: "Information" },
  { id: "attention", label: "Attention" },
  { id: "astuce", label: "Astuce" },
  { id: "exemple", label: "Exemple" },
];

export function Editor({ spaceId, pageId, readHref, initial }: EditorProps) {
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.contentMd);
  const [published, setPublished] = useState(initial.published);
  const [visibility, setVisibility] = useState<PageVisibility>(initial.visibility);
  const [version, setVersion] = useState(initial.version);
  const [saved, setSaved] = useState({ title: initial.title, content: initial.contentMd, published: initial.published, visibility: initial.visibility });
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [calloutKey, setCalloutKey] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const selection = useRef<{ from: number; to: number } | null>(null);
  const deferred = useDeferredValue(content);
  const problems = useMemo(() => checkPublishable(deferred), [deferred]);

  const dirty = title !== saved.title || content !== saved.content || published !== saved.published || visibility !== saved.visibility;

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    if (!selection.current) return;
    const ta = wrapRef.current?.querySelector("textarea");
    if (ta) {
      ta.focus();
      ta.setSelectionRange(selection.current.from, selection.current.to);
    }
    selection.current = null;
  }, [content]);

  function apply(fn: (value: string, a: number, b: number) => Edit, message: string) {
    const ta = wrapRef.current?.querySelector("textarea");
    const a = ta?.selectionStart ?? content.length;
    const b = ta?.selectionEnd ?? content.length;
    const edit = fn(content, a, b);
    selection.current = { from: edit.from, to: edit.to };
    setContent(edit.value);
    setStatus(message);
  }

  function save() {
    setError(null);
    setIssues([]);
    start(async () => {
      const res = await savePage({ spaceId, pageId, title, contentMd: content, published, visibility, expectedVersion: version });
      if (res.ok) {
        setSaved({ title, content, published, visibility });
        setVersion(res.version);
        setStatus(`Enregistré à ${new Date(res.savedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} (version ${res.version}).`);
      } else {
        setError(res.error);
        setIssues(res.issues ?? []);
        setStatus("");
      }
    });
  }

  const tools: { label: string; icon: React.ReactNode; edit: (value: string, a: number, b: number) => Edit; message: string }[] = [
    { label: "Titre de section", icon: <Heading2 aria-hidden />, edit: (v, a, b) => prefixLines(v, a, b, () => "## ", "Titre de section"), message: "Titre de section inséré." },
    { label: "Sous-titre", icon: <Heading3 aria-hidden />, edit: (v, a, b) => prefixLines(v, a, b, () => "### ", "Sous-titre"), message: "Sous-titre inséré." },
    { label: "Gras", icon: <Bold aria-hidden />, edit: (v, a, b) => wrap(v, a, b, "**", "**", "texte en gras"), message: "Texte mis en gras." },
    { label: "Italique", icon: <Italic aria-hidden />, edit: (v, a, b) => wrap(v, a, b, "*", "*", "texte en italique"), message: "Texte mis en italique." },
    { label: "Code dans le texte", icon: <Code aria-hidden />, edit: (v, a, b) => wrap(v, a, b, "`", "`", "code"), message: "Code inséré." },
    { label: "Bloc de code", icon: <FileCode aria-hidden />, edit: (v, a, b) => insertBlock(v, a, b, "```js\n" + (v.slice(a, b) || "// votre code") + "\n```\n", 6, (v.slice(a, b) || "// votre code").length), message: "Bloc de code inséré." },
    { label: "Lien", icon: <Link2 aria-hidden />, edit: (v, a, b) => { const e = wrap(v, a, b, "[", "](https://)", "texte du lien"); return e; }, message: "Lien inséré : complétez l’adresse." },
    { label: "Image", icon: <ImagePlus aria-hidden />, edit: (v, a, b) => insertBlock(v, a, b, "![Décrivez l’image en une phrase](https://adresse-de-l-image)\n", 2, 30), message: "Image insérée : le texte alternatif est obligatoire." },
    { label: "Liste à puces", icon: <List aria-hidden />, edit: (v, a, b) => prefixLines(v, a, b, () => "- ", "élément"), message: "Liste à puces insérée." },
    { label: "Liste numérotée", icon: <ListOrdered aria-hidden />, edit: (v, a, b) => prefixLines(v, a, b, (i) => `${i + 1}. `, "élément"), message: "Liste numérotée insérée." },
    { label: "Tableau", icon: <Table2 aria-hidden />, edit: (v, a, b) => insertBlock(v, a, b, "| Colonne 1 | Colonne 2 |\n| --- | --- |\n| Valeur | Valeur |\n", 2, 9), message: "Tableau inséré." },
    { label: "Matériel à emprunter", icon: <Package aria-hidden />, edit: (v, a, b) => insertBlock(v, a, b, ":::materiel Caméra de reportage | Caméras\n", 12, 19), message: "Bloc matériel inséré : indiquez le libellé, puis la famille après la barre verticale." },
    { label: "Lier à une séance", icon: <CalendarClock aria-hidden />, edit: (v, a, b) => insertBlock(v, a, b, ":::seance 1\n", 10, 1), message: "Lien de séance inséré : remplacez le numéro par le rang de la séance dans la progression." },
  ];

  return (
    <div role="presentation" className="flex flex-col gap-6" onKeyDown={(e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    }}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <TextField label="Titre de la page" description="3 à 150 caractères." value={title} onChange={setTitle} isRequired />
        <Select
          label="Visible par"
          options={(Object.keys(visibilityLabels) as PageVisibility[]).map((k) => ({ id: k, label: visibilityLabels[k] }))}
          selectedKey={visibility}
          onSelectionChange={(k) => setVisibility(k as PageVisibility)}
        />
        <RadioGroup
          label="Publication"
          value={published ? "publie" : "brouillon"}
          onChange={(v) => setPublished(v === "publie")}
          options={[
            { value: "brouillon", label: "Brouillon", description: "Visible de l’équipe seulement" },
            { value: "publie", label: "Publié" },
          ]}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Toolbar aria-label="Mise en forme du texte" className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
          {tools.map((t) => (
            <Button key={t.label} variant="ghost" onPress={() => apply(t.edit, t.message)} aria-label={t.label} className="min-h-11 px-3 md:min-h-9 md:px-2.5">
              {t.icon}
            </Button>
          ))}
        </Toolbar>
        <p className="text-sm text-fg-muted">
          Les boutons se parcourent aux flèches. Raccourci : Ctrl+S pour enregistrer. Syntaxe Markdown ; le HTML saisi est affiché comme du texte.
        </p>
        <div className="max-w-xs">
          <Select
            label="Insérer un encadré"
            options={calloutOptions}
            selectedKey={calloutKey}
            placeholder="Choisir le type"
            onSelectionChange={(k) => {
              const kind = k as string;
              const lab = calloutOptions.find((o) => o.id === kind)!.label;
              apply((v, a, b) => insertBlock(v, a, b, `:::${kind} ${lab}\n${v.slice(a, b) || "Votre texte."}\n:::\n`, kind.length + lab.length + 5, (v.slice(a, b) || "Votre texte.").length), `Encadré ${lab} inséré.`);
              setCalloutKey(null);
            }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div ref={wrapRef} className="flex min-w-0 flex-col gap-2">
          <TextArea label="Contenu en Markdown" rows={22} value={content} onChange={setContent} className="[&_textarea]:font-mono [&_textarea]:text-[0.9375rem]" />
        </div>
        <section aria-labelledby="apercu" className="flex min-w-0 flex-col gap-2">
          <h2 id="apercu" className="text-sm font-medium">
            Aperçu tel que le verront les lecteurs
          </h2>
          <div className="min-h-64 rounded-md border border-border bg-surface p-4 lg:max-h-[38rem] lg:overflow-y-auto" role="region" aria-labelledby="apercu" {...scrollFocus}>
            {deferred.trim() ? <MarkdownView source={deferred} /> : <p className="text-fg-muted">L’aperçu apparaît ici dès que vous écrivez.</p>}
          </div>
        </section>
      </div>

      <section aria-labelledby="controle" className="flex flex-col gap-2">
        <h2 id="controle" className="text-base font-semibold">
          Contrôle d’accessibilité
        </h2>
        {problems.length === 0 ? (
          <p className="text-fg-muted">Aucun problème détecté : images décrites, titres continus, tableaux avec en-tête.</p>
        ) : (
          <>
            <p className="text-fg-muted">
              {problems.length} point{problems.length > 1 ? "s" : ""} à corriger. La publication est refusée tant qu’ils subsistent ; l’enregistrement en brouillon reste possible.
            </p>
            <ul className="list-disc pl-6">
              {problems.map((p, i) => (
                <li key={i}>{p.message}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button onPress={save} isPending={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        <LinkButton href={readHref} variant="secondary">
          Voir la page
        </LinkButton>
        <p role="status" aria-live="polite" className="text-sm text-fg-muted">
          {dirty && !status ? "Modifications non enregistrées." : status}
        </p>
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
    </div>
  );
}
