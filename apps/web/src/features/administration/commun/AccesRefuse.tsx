import { Lock } from "lucide-react";
import { EmptyState, LinkButton } from "@/ui";

export function AccesRefuse({ detail }: { detail?: string }) {
  return (
    <EmptyState
      icon={Lock}
      title="Accès non autorisé pour votre rôle"
      description={detail ?? "Cette page est réservée à d’autres rôles. Changez de rôle de démonstration ou retournez à votre journée."}
      action={<LinkButton href="/">Retour à Ma journée</LinkButton>}
    />
  );
}
