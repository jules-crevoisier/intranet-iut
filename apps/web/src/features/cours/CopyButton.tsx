"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/ui";

/** Copie un bloc de code dans le presse-papiers ; l'état est annoncé par un texte, pas seulement par l'icône. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setFailed(false);
    } catch {
      setFailed(true);
      setCopied(false);
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 2500);
  }

  return (
    <>
      <Button variant="secondary" onPress={copy} aria-label={label} className="min-h-11 px-3 md:min-h-8 md:text-sm">
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? "Copié" : "Copier"}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Code copié dans le presse-papiers." : failed ? "La copie a échoué. Sélectionnez le code à la main." : ""}
      </span>
    </>
  );
}
