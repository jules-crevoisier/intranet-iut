import { describe, expect, it } from "vitest";
import { estTypeDocument, libelleDocument, lireContenu, numeroDocument } from "./documents";

describe("documents officiels", () => {
  it("numérote avec préfixe, année et rang sur quatre chiffres", () => {
    expect(numeroDocument("ATTESTATION_SCOLARITE", 2026, 7)).toBe("ATT-2026-0007");
    expect(numeroDocument("RELEVE_NOTES", 2026, 12345)).toBe("REL-2026-12345");
    expect(numeroDocument("RELEVE_NOTES", 2026, 0)).toBe("REL-2026-0001");
  });
  it("reconnaît les types et leurs libellés", () => {
    expect(estTypeDocument("RELEVE_NOTES")).toBe(true);
    expect(estTypeDocument("AUTRE")).toBe(false);
    expect(libelleDocument("ATTESTATION_SCOLARITE")).toBe("Attestation de scolarité");
  });
  it("relit un contenu figé valide et refuse le reste", () => {
    expect(lireContenu({ type: "ATTESTATION_SCOLARITE", etudiant: "A B", formation: "MMI", anneeUniversitaire: "2026-2027", regime: "FI" })?.type).toBe("ATTESTATION_SCOLARITE");
    expect(lireContenu({ type: "RELEVE_NOTES", etudiant: "A B", lignes: [] })?.type).toBe("RELEVE_NOTES");
    expect(lireContenu({ type: "RELEVE_NOTES", etudiant: "A B" })).toBeNull();
    expect(lireContenu(null)).toBeNull();
  });
});
