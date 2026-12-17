"use client";

import { useActionState, useState } from "react";
import { Play } from "lucide-react";
import { Button, Select, soumettre, TextField } from "@/ui";
import { launchGenerationAction, type ActionResult } from "./actions";
import { generationModes, generationProfiles } from "./labels";

export function GenerationForm({ scopes, serviceReady }: { scopes: { id: string; label: string }[]; serviceReady: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(launchGenerationAction, null);
  const [scope, setScope] = useState(scopes[0]?.id ?? "");
  const [mode, setMode] = useState<string>(generationModes[0].id);
  const [profile, setProfile] = useState<string>(generationProfiles[1].id);
  const [minutes, setMinutes] = useState("");
  const [seed, setSeed] = useState("");

  return (
    <form onSubmit={soumettre(action)} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select label="Département et semestre à planifier" name="scope" selectedKey={scope} onSelectionChange={(k) => setScope(String(k))} options={scopes} isRequired />
        <Select label="Mode de génération" name="mode" selectedKey={mode} onSelectionChange={(k) => setMode(String(k))} options={generationModes.map((m) => ({ id: m.id, label: m.label }))} isRequired />
        <Select label="Profil" name="profile" selectedKey={profile} onSelectionChange={(k) => setProfile(String(k))} options={generationProfiles.map((p) => ({ id: p.id, label: p.label }))} isRequired />
        <TextField label="Limite de temps personnalisée, en minutes" name="minutes" inputMode="numeric" value={minutes} onChange={setMinutes} description="Facultatif, de 1 à 240. Remplace la durée du profil." />
        <TextField label="Graine" name="seed" inputMode="numeric" value={seed} onChange={setSeed} description="Facultatif. Laissée vide, elle est tirée au hasard et toujours enregistrée : le brouillon reste rejouable." />
      </div>
      {!serviceReady ? (
        <p role="status" className="font-medium text-warning-fg">
          Le service de calcul ne répond pas actuellement : le lancement échouera tant qu’il est indisponible.
        </p>
      ) : null}
      {state && !state.ok ? (
        <p role="alert" className="font-medium text-danger-fg">
          {state.message}
        </p>
      ) : null}
      <div>
        <Button type="submit" isDisabled={pending || !scope}>
          <Play aria-hidden /> {pending ? "Lancement…" : "Lancer la génération"}
        </Button>
      </div>
      <p className="text-fg-muted">Le résultat est toujours un nouveau brouillon : il ne modifie jamais l’emploi du temps publié. Une seule génération peut tourner à la fois.</p>
    </form>
  );
}
