import { Lock, SearchX } from "lucide-react";
import { EmptyState, LinkButton } from "@/ui";

/** Accès refusé : aucun titre ni détail n'est révélé (COU-CA-06). */
export function Denied() {
  return (
    <>
    <h1 className="sr-only">Cours : accès refusé</h1>
    <EmptyState
      icon={Lock}
      title="Droits insuffisants"
      description="Vous n’avez pas accès à ce contenu. Si vous pensez que c’est une erreur, contactez l’équipe pédagogique de la matière."
      action={<LinkButton href="/cours">Retour aux cours</LinkButton>}
    />
    </>
  );
}

export function Missing({ what = "Cette page" }: { what?: string }) {
  return (
    <>
    <h1 className="sr-only">Cours : contenu introuvable</h1>
    <EmptyState
      icon={SearchX}
      title={`${what} est introuvable`}
      description="Elle a pu être supprimée ou déplacée."
      action={<LinkButton href="/cours">Retour aux cours</LinkButton>}
    />
    </>
  );
}
