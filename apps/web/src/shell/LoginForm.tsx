"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Form } from "react-aria-components";
import { demoUsers } from "@/lib/demo-users";
import { setRole, useRole } from "@/lib/session";
import { roleLabels, roles, type Role } from "@/modules/registry";
import { Button } from "@/ui/Button";
import { RadioGroup } from "@/ui/RadioGroup";

/** Connexion de démonstration : simule le retour du SSO de l'établissement. */
export function LoginForm() {
  const router = useRouter();
  const current = useRole();
  const [chosen, setChosen] = useState<Role | null>(null);
  const value = chosen ?? current;

  return (
    <Form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        setRole(value);
        router.push("/");
      }}
    >
      <RadioGroup
        label="Se connecter en tant que"
        description="Chaque rôle change la navigation et le tableau de bord."
        value={value}
        onChange={(v) => setChosen(v as Role)}
        options={roles.map((r) => ({ value: r, label: roleLabels[r], description: demoUsers[r].detail }))}
      />
      <Button type="submit">Continuer avec le SSO de l’établissement</Button>
    </Form>
  );
}
