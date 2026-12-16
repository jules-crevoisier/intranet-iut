import { startTransition, useEffect, useRef, type FormEvent } from "react";

/**
 * Envoie un formulaire à une action `useActionState` SANS le réinitialiser.
 * Avec `<form action={…}>`, React vide tous les champs une fois l'action terminée, même quand le serveur
 * renvoie des erreurs : la personne perdrait sa saisie. Ici le formulaire reste tel quel, et le bouton
 * qui a déclenché l'envoi est transmis (valeur d'un bouton « confirmer » par exemple).
 */
export function soumettre(action: (donnees: FormData) => void) {
  return (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const declencheur = (ev.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const donnees = new FormData(ev.currentTarget, declencheur);
    startTransition(() => action(donnees));
  };
}

/**
 * Même chose, avec en plus la remise à zéro du formulaire quand l'action réussit (nouvelle saisie possible).
 * Usage : `<form onSubmit={useFormulaire(action, etat?.ok)}>`.
 */
export function useFormulaire(action: (donnees: FormData) => void, reussi: boolean | undefined) {
  const formulaire = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (reussi) formulaire.current?.reset();
  }, [reussi]);
  return (ev: FormEvent<HTMLFormElement>) => {
    formulaire.current = ev.currentTarget;
    soumettre(action)(ev);
  };
}
