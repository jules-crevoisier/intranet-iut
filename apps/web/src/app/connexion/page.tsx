import type { Metadata } from "next";
import { Brand } from "@/shell/Brand";
import { LoginForm } from "@/shell/LoginForm";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <main id="contenu" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-5 py-12">
      <Brand />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[1.75rem]">Connexion</h1>
        <p className="text-fg-muted">
          Cette version de démonstration simule la connexion unique (SSO) de l’établissement. Aucun mot de passe n’est demandé et les données affichées sont fictives.
        </p>
      </div>
      <div className="rounded-lg border border-border bg-surface p-5 md:p-6">
        <LoginForm />
      </div>
    </main>
  );
}
