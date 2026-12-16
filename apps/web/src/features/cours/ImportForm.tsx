"use client";

import { useState, useTransition } from "react";
import { Button, EmptyState, LinkButton, RadioGroup, Select, StatusBadge, TextArea } from "@/ui";
import { CheckCircle2 } from "lucide-react";
import { previewImport, runImport, type ImportPreview } from "./import";
import { IMPORT_MAX_CHARS, type ImportFormat } from "./bookstack";

const NONE = "__aucune__";

export function ImportForm() {
  const [format, setFormat] = useState<ImportFormat>("json");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ spaceId: string; title: string; pageCount: number }[] | null>(null);
  const [pending, start] = useTransition();

  function analyse() {
    setError(null);
    setDone(null);
    start(async () => {
      const res = await previewImport({ format, text });
      if (!res.ok) {
        setPreview(null);
        setError(res.error);
        return;
      }
      setPreview(res.preview);
      setMapping(Object.fromEntries(res.preview.books.map((b) => [b.key, b.suggestedCourseId ?? NONE])));
    });
  }

  function importNow() {
    setError(null);
    start(async () => {
      const res = await runImport({ format, text, mapping: Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k, v === NONE ? null : v])) });
      if (res.ok) {
        setDone(res.spaces);
        setPreview(null);
        setText("");
      } else setError(res.error);
    });
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState icon={CheckCircle2} headingLevel={2} title="Import terminé" description="Toutes les pages sont en brouillon : relisez-les puis publiez-les depuis l’éditeur." className="py-6" />
        <ul className="flex flex-col gap-2">
          {done.map((d) => (
            <li key={d.spaceId}>
              <LinkButton href={`/cours/${d.spaceId}`}>
                {d.title} : {d.pageCount} page{d.pageCount > 1 ? "s" : ""}
              </LinkButton>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const chosen = preview ? Object.values(mapping).filter((v) => v !== NONE) : [];
  const duplicates = new Set(chosen).size !== chosen.length;

  return (
    <div className="flex flex-col gap-6">
      <RadioGroup
        label="Format du contenu collé"
        value={format}
        onChange={(v) => {
          setFormat(v as ImportFormat);
          setPreview(null);
        }}
        options={[
          { value: "json", label: "Export JSON de BookStack", description: "Un livre (clé « contents ») ou une étagère (clé « books »)." },
          { value: "markdown", label: "Markdown", description: "Ligne « Étagère : S3 », « # » pour le livre, « ## » pour un chapitre ou une page, « ### » pour une page de chapitre ; titres du contenu à partir de « #### »." },
        ]}
      />
      <TextArea
        label="Contenu à importer"
        description={`Jusqu’à ${IMPORT_MAX_CHARS.toLocaleString("fr-FR")} caractères. Rien n’est enregistré avant la confirmation.`}
        rows={12}
        value={text}
        onChange={(v) => {
          setText(v);
          setPreview(null);
        }}
        className="[&_textarea]:font-mono [&_textarea]:text-[0.9375rem]"
      />
      <div>
        <Button onPress={analyse} isPending={pending && !preview} isDisabled={text.trim() === ""}>
          Voir l’aperçu
        </Button>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-danger bg-danger-soft p-4 font-medium text-danger-fg">
          {error}
        </p>
      ) : null}

      {preview ? (
        <section aria-labelledby="apercu-import" className="flex flex-col gap-4">
          <h2 id="apercu-import" className="text-lg font-semibold">
            Aperçu de l’import
          </h2>
          {preview.warnings.length > 0 ? (
            <div role="note" className="rounded-lg border border-border bg-surface-muted p-4">
              <p className="font-semibold">À savoir avant d’importer</p>
              <ul className="mt-1 list-disc pl-6">
                {preview.warnings.slice(0, 12).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <ul className="flex flex-col gap-4">
            {preview.books.map((b) => {
              const options = [
                { id: NONE, label: "Ne pas importer ce livre" },
                ...[...preview.courses]
                  .sort((x, y) => Number(y.periodCode === b.periodCode) - Number(x.periodCode === b.periodCode) || x.label.localeCompare(y.label, "fr"))
                  .map((c) => ({ id: c.id, label: `${c.label} (${c.periodCode}, ${c.yearLabel})${c.usable ? "" : " : déjà du contenu"}` })),
              ];
              const disabled = preview.courses.filter((c) => !c.usable).map((c) => c.id);
              return (
                <li key={b.key} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{b.title}</h3>
                    {b.shelf ? <StatusBadge tone="neutral">Étagère : {b.shelf}</StatusBadge> : null}
                    {b.periodCode ? <StatusBadge tone="info">Semestre {b.periodCode}</StatusBadge> : null}
                  </div>
                  <p className="text-sm text-fg-muted">
                    {b.pageCount} page{b.pageCount > 1 ? "s" : ""} au total, dont {b.chapterCount} chapitre{b.chapterCount > 1 ? "s" : ""}.
                  </p>
                  <details>
                    <summary className="min-h-6 cursor-pointer font-medium">Plan du livre</summary>
                    <ol className="mt-2 flex flex-col gap-1 pl-5">
                      {b.outline.map((p, i) => (
                        <li key={i} className="list-decimal">
                          {p.title}
                          {p.children.length > 0 ? (
                            <ul className="list-disc pl-5 text-fg-muted">
                              {p.children.map((c, j) => (
                                <li key={j}>{c}</li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </details>
                  <div className="max-w-xl">
                    <Select
                      label="Matière de destination"
                      description={b.suggestedCourseId ? "Proposée d’après le code de la matière dans le titre du livre." : "Aucune correspondance trouvée : choisissez la matière."}
                      options={options}
                      selectedKey={mapping[b.key] ?? NONE}
                      disabledKeys={disabled}
                      onSelectionChange={(k) => setMapping((m) => ({ ...m, [b.key]: k as string }))}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {duplicates ? (
            <p role="alert" className="font-medium text-danger-fg">
              Deux livres ont la même matière de destination.
            </p>
          ) : null}
          <p className="max-w-prose text-sm text-fg-muted">
            Les pages sont créées en brouillon, visibles de l’équipe seulement. Les fichiers joints et les commentaires ne sont pas importés.
          </p>
          <div>
            <Button onPress={importNow} isPending={pending} isDisabled={chosen.length === 0 || duplicates}>
              {pending ? "Import en cours…" : `Importer ${chosen.length} livre${chosen.length > 1 ? "s" : ""}`}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
