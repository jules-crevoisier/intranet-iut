import { describe, expect, it } from "vitest";
import { feasibility, needIdOf, needKey, parseNeed, parseNeedId } from "./needs";

describe("besoin de cours", () => {
  it("construit et relit l'identifiant", () => {
    const id = needIdOf({ sessionId: "s1", categoryId: "c9" });
    expect(id).toBe("s1.c9");
    expect(parseNeedId(id)).toEqual({ sessionId: "s1", categoryId: "c9" });
    expect(parseNeedId("sans-point")).toBeNull();
    expect(needKey("s1", "c9")).toBe("materiel.besoin.s1.c9");
  });
  it("rejette un besoin mal formé", () => {
    expect(parseNeed({ sessionId: "s", categoryId: "c", quantity: 0, deadline: "2027-01-01T00:00:00Z", declaredById: "u" })).toBeNull();
    expect(parseNeed(null)).toBeNull();
    expect(parseNeed({ sessionId: "s", categoryId: "c", quantity: 2, deadline: "2027-01-01T00:00:00Z", declaredById: "u" })?.quantity).toBe(2);
  });
  it("compare le stock à la demande", () => {
    expect(feasibility(22, 30, 1)).toEqual({ required: 30, available: 22, enough: false, shortage: 8 });
    expect(feasibility(40, 30, 1).enough).toBe(true);
  });
});
