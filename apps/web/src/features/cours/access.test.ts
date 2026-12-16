import { describe, expect, it } from "vitest";
import { canManage, canReadPage, canReadSpace, isLive, publicationLabel, type CourseRef, type Viewer } from "./access";
import { resolveSessionPage } from "./seance";
import { makeSnippet } from "./search";
import { validateTitle } from "./validation";

const course: CourseRef = { id: "c1", code: "R1.01", departmentId: "d1", academicYearId: "y2026", programId: "p1" };
const oldCourse: CourseRef = { id: "c0", code: "R1.01", departmentId: "d1", academicYearId: "y2025", programId: "p1" };

const student: Viewer = { userId: "s", dbRole: "ETUDIANT", scopeId: "d1", staffCourseIds: [], staffCodes: [], enrollments: [{ academicYearId: "y2026", programId: "p1" }], departmentIds: ["d1"], groupIds: ["g1"] };
const otherStudent: Viewer = { ...student, enrollments: [{ academicYearId: "y2026", programId: "p2" }], departmentIds: ["d2"], groupIds: ["g9"] };
const teacher: Viewer = { userId: "t", dbRole: "ENSEIGNANT", scopeId: "d1", staffCourseIds: ["c1"], staffCodes: ["R1.01"], enrollments: [], departmentIds: ["d1"], groupIds: [] };
const outsider: Viewer = { ...teacher, userId: "t2", staffCourseIds: [], staffCodes: [] };
const chef: Viewer = { ...teacher, userId: "c", dbRole: "CHEF_DEPARTEMENT", staffCourseIds: [], staffCodes: [] };
const chefAutre: Viewer = { ...chef, scopeId: "d2", departmentIds: ["d2"] };
const secretariat: Viewer = { ...chef, userId: "sec", dbRole: "SECRETARIAT" };

describe("accès aux cours", () => {
  it("une publication programmée reste invisible des lecteurs jusqu'à sa date, pas de l'équipe", () => {
    const now = new Date("2026-10-01T10:00:00Z");
    const later = new Date("2026-10-15T08:00:00Z");
    const page = { published: true, visibility: "INSCRITS" as const, publishAt: later };
    expect(isLive(page, now)).toBe(false);
    expect(isLive(page, new Date("2026-10-16T00:00:00Z"))).toBe(true);
    expect(canReadPage(student, course, "ACTIVE", page, now)).toBe(false);
    expect(canReadPage(student, course, "ACTIVE", page, new Date("2026-10-16T00:00:00Z"))).toBe(true);
    expect(canReadPage(teacher, course, "ACTIVE", page, now)).toBe(true);
    expect(publicationLabel(page, now)).toBe("programmee");
    expect(publicationLabel({ published: false, publishAt: null }, now)).toBe("brouillon");
  });

  it("le public « départements » et « groupes » restreint la lecture", () => {
    const dep = { published: true, visibility: "DEPARTEMENTS" as const, audienceDepartmentIds: ["d1"] };
    expect(canReadPage(student, course, "ACTIVE", dep)).toBe(true);
    expect(canReadPage(otherStudent, course, "ACTIVE", dep)).toBe(false);
    const grp = { published: true, visibility: "GROUPES" as const, audienceGroupIds: ["g1"] };
    expect(canReadPage(student, course, "ACTIVE", grp)).toBe(true);
    expect(canReadPage(otherStudent, course, "ACTIVE", grp)).toBe(false);
    expect(canReadPage(student, course, "ACTIVE", { published: true, visibility: "GROUPES" })).toBe(false);
  });

  it("chef de département : lit les brouillons et édite dans son département seulement", () => {
    const draft = { published: false, visibility: "INSCRITS" as const };
    expect(canReadPage(chef, course, "ACTIVE", draft)).toBe(true);
    expect(canManage(chef, course, "ACTIVE")).toBe(true);
    expect(canManage(chef, course, "ARCHIVEE")).toBe(false);
    expect(canManage(chefAutre, course, "ACTIVE")).toBe(false);
    expect(canReadPage(chefAutre, course, "ACTIVE", draft)).toBe(false);
    expect(canReadSpace(chef, course, "A_VENIR")).toBe(true);
  });

  it("le secrétariat lit le publié ouvert à tous, sans éditer", () => {
    expect(canReadPage(secretariat, course, "ACTIVE", { published: true, visibility: "ORGANISATION" })).toBe(true);
    expect(canReadPage(secretariat, course, "ACTIVE", { published: false, visibility: "ORGANISATION" })).toBe(false);
    expect(canManage(secretariat, course, "ACTIVE")).toBe(false);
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
