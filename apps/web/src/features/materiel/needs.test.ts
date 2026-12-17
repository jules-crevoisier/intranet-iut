import { describe, expect, it } from "vitest";
import { feasibility, needLink, toNeed } from "./needs";

describe("besoins de cours", () => {
  it("convertit une ligne CourseEquipmentNeed", () => {
    const d = new Date("2027-01-10T08:00:00Z");
    const n = toNeed({ id: "n1", sessionId: "s1", categoryId: "c9", quantityPerStudent: 2, deadline: d, instruction: null, declaredById: "u", createdAt: d });
    expect(n).toMatchObject({ id: "n1", quantity: 2, instruction: "", deadline: d.toISOString() });
  });
  it("construit le lien d'emprunt", () => {
    expect(needLink("n1")).toBe("/materiel/emprunter?besoin=n1");
  });
  it("calcule la faisabilité", () => {
    expect(feasibility(10, 12, 1)).toEqual({ required: 12, available: 10, enough: false, shortage: 2 });
    expect(feasibility(30, 12, 2).enough).toBe(true);
  });
});
