import { describe, expect, it } from "vitest";
import { canManage, canReadPage, canReadSpace, versionStatus, type CourseRef, type Viewer } from "./access";
import { resolveSessionPage } from "./seance";
import { makeSnippet } from "./search";
import { validateTitle } from "./validation";

const course: CourseRef = { id: "c1", code: "R1.01", academicYearId: "y2026", programId: "p1" };
const oldCourse: CourseRef = { id: "c0", code: "R1.01", academicYearId: "y2025", programId: "p1" };

const student: Viewer = { userId: "s", dbRole: "ETUDIANT", staffCourseIds: [], staffCodes: [], enrollments: [{ academicYearId: "y2026", programId: "p1" }] };
const otherStudent: Viewer = { ...student, enrollments: [{ academicYearId: "y2026", programId: "p2" }] };
const teacher: Viewer = { userId: "t", dbRole: "ENSEIGNANT", staffCourseIds: ["c1"], staffCodes: ["R1.01"], enrollments: [] };
const outsider: Viewer = { userId: "t2", dbRole: "ENSEIGNANT", staffCourseIds: [], staffCodes: [], enrollments: [] };

describe("accès aux cours", () => {
  it("déduit le statut de version de l'année", () => {
    const now = new Date("2026-09-01");
    expect(versionStatus(new Date("2026-09-01"), now)).toBe("ACTIVE");
    expect(versionStatus(new Date("2025-09-01"), now)).toBe("ARCHIVEE");
    expect(versionStatus(new Date("2027-09-01"), now)).toBe("A_VENIR");
  });

  it("l'étudiant ne lit que le publié de sa promotion, jamais un brouillon ni le contenu de l'équipe", () => {
    expect(canReadPage(student, course, "ACTIVE", { published: true, visibility: "INSCRITS" })).toBe(true);
    expect(canReadPage(student, course, "ACTIVE", { published: false, visibility: "INSCRITS" })).toBe(false);
    expect(canReadPage(student, course, "ACTIVE", { published: true, visibility: "ENSEIGNANTS" })).toBe(false);
    expect(canReadPage(otherStudent, course, "ACTIVE", { published: true, visibility: "INSCRITS" })).toBe(false);
    expect(canReadPage(otherStudent, course, "ACTIVE", { published: true, visibility: "ORGANISATION" })).toBe(true);
  });

  it("une version à venir est invisible des étudiants, visible de l'équipe", () => {
    expect(canReadSpace(student, course, "A_VENIR")).toBe(false);
    expect(canReadSpace(teacher, course, "A_VENIR")).toBe(true);
  });

  it("une archive n'est lisible que des étudiants de l'année concernée", () => {
    expect(canReadSpace(student, oldCourse, "ARCHIVEE")).toBe(false);
    const redoublant: Viewer = { ...student, enrollments: [...student.enrollments, { academicYearId: "y2025", programId: "p1" }] };
    expect(canReadSpace(redoublant, oldCourse, "ARCHIVEE")).toBe(true);
    expect(canReadSpace(teacher, oldCourse, "ARCHIVEE")).toBe(true);
  });

  it("seule l'équipe de la matière édite, jamais une version archivée (COU-CA-14)", () => {
    expect(canManage(teacher, course, "ACTIVE")).toBe(true);
    expect(canManage(teacher, course, "ARCHIVEE")).toBe(false);
    expect(canManage(outsider, course, "ACTIVE")).toBe(false);
    expect(canManage(student, course, "ACTIVE")).toBe(false);
    expect(canReadPage(outsider, course, "ACTIVE", { published: false, visibility: "INSCRITS" })).toBe(false);
  });
});

describe("séance, recherche et validation", () => {
  const pages = [
    { id: "p1", title: "Séance sur les balises", contentMd: "..." },
    { id: "p2", title: "Autre", contentMd: "Intro\n:::seance 4\nSuite" },
  ];
  it("relie une séance à sa page par directive puis par titre, sinon rien", () => {
    expect(resolveSessionPage(pages, { position: 4, title: "xxx" })?.id).toBe("p2");
    expect(resolveSessionPage(pages, { position: 9, title: "Seance sur les balises" })?.id).toBe("p1");
    expect(resolveSessionPage(pages, { position: 9, title: "Inconnue" })).toBeNull();
    expect(resolveSessionPage(pages, null)).toBeNull();
  });

  it("produit un extrait avec le passage trouvé séparé pour le gras", () => {
    const s = makeSnippet("# Titre\n\nLe **flexbox** simplifie la mise en page.", "FLEXBOX")!;
    expect(s.match.toLowerCase()).toBe("flexbox");
    expect(makeSnippet("rien", "zzz")).toBeNull();
  });

  it("valide les titres de 3 à 150 caractères", () => {
    expect(validateTitle("ab").ok).toBe(false);
    expect(validateTitle("  Un   titre  ")).toEqual({ ok: true, value: "Un titre" });
    expect(validateTitle("x".repeat(151)).ok).toBe(false);
    expect(validateTitle(42).ok).toBe(false);
  });
});
