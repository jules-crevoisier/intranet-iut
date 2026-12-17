import { Battery, Camera, Glasses, Lightbulb, Mic, Package, Tablet, Video, type LucideIcon } from "lucide-react";
import { cn } from "@/ui/cn";

/** Pictogramme et teinte par type de matériel, quand la famille n'a pas de photo : on reconnaît l'objet sans connaître son nom. */
const MOTIFS: { test: RegExp; icon: LucideIcon; tint: string }[] = [
  { test: /cam[ée]ra|appareil photo|hybride|reflex/i, icon: Camera, tint: "bg-tint-sky text-tint-sky-fg" },
  { test: /tr[ée]pied|stabilisa|vid[ée]o/i, icon: Video, tint: "bg-tint-violet text-tint-violet-fg" },
  { test: /micro|enregistreur|audio|son/i, icon: Mic, tint: "bg-tint-rose text-tint-rose-fg" },
  { test: /[ée]clairage|lumi[èe]re|led|projecteur/i, icon: Lightbulb, tint: "bg-tint-sand text-tint-sand-fg" },
  { test: /casque|vr|r[ée]alit[ée]/i, icon: Glasses, tint: "bg-tint-teal text-tint-teal-fg" },
  { test: /tablette|ipad/i, icon: Tablet, tint: "bg-tint-mint text-tint-mint-fg" },
  { test: /batterie|accessoire|carte sd|c[âa]ble|chargeur/i, icon: Battery, tint: "bg-tint-coral text-tint-coral-fg" },
];

export function motifFamille(nom: string) {
  return MOTIFS.find((m) => m.test.test(nom)) ?? { icon: Package, tint: "bg-chip text-fg-muted" };
}

/** Vignette d'une famille ou d'un article : la photo si elle existe, sinon le pictogramme du type de matériel. */
export function FamilyVisual({ name, photoUrl, size = "md", className }: { name: string; photoUrl?: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "size-20" : size === "sm" ? "size-10" : "size-14";
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt="" loading="lazy" className={cn(box, "shrink-0 rounded-lg object-cover", className)} />;
  }
  const { icon: Icon, tint } = motifFamille(name);
  return (
    <span aria-hidden className={cn(box, "grid shrink-0 place-items-center rounded-lg", tint, className)}>
      <Icon className={size === "lg" ? "size-9" : size === "sm" ? "size-5" : "size-7"} strokeWidth={1.6} />
    </span>
  );
}
