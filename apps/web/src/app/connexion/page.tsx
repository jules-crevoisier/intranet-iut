import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { lireConfigSso, modeAuth } from "@/server/auth/config";
import { organisationCourante } from "@/server/context";
import { Brand } from "@/shell/Brand";
import { LoginForm } from "@/shell/LoginForm";
import { LinkButton } from "@/ui";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  return (
    <main id="contenu" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-5 py-12">
      <Brand />
      <Suspense fallback={<p className="text-fg-muted">Chargement…</p>}>
        <Corps searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Corps({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  await connection();
  const { erreur } = await searchParams;
  if (modeAuth() !== "sso") {
    return (
      <>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-[1.75rem]">Connexion</h1>
          <p className="text-fg-muted">
            Cette version de démonstration simule la connexion unique (SSO) de l’établissement. Aucun mot de passe n’est demandé et les données affichées sont fictives.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-5 md:p-6">
          <LoginForm />
        </div>
      </>
    );
  }
  const cfg = await lireConfigSso(await organisationCourante());
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[1.75rem]">Connexion</h1>
        <p className="text-fg-muted">Connectez-vous avec le compte de votre établissement. Nexus ne voit jamais votre mot de passe.</p>
      </div>
      {erreur ? (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger-fg">
          {erreur}
        </p>
      ) : null}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 md:p-6">
        {cfg.cas ? <LinkButton href="/api/auth/cas/login">Se connecter avec le CAS de l’établissement</LinkButton> : null}
        {cfg.oidc ? <LinkButton href="/api/auth/oidc/login" variant={cfg.cas ? "secondary" : "primary"}>Se connecter avec OpenID Connect</LinkButton> : null}
        {!cfg.cas && !cfg.oidc ? <p className="text-fg-muted">Aucune méthode de connexion n’est configurée. Contactez l’administrateur.</p> : null}
      </div>
    </>
  );
}
