import axe from "axe-core";
import { expect } from "vitest";

/** Lance axe-core sur un conteneur et échoue avec le détail des violations. */
export async function expectNoA11yViolations(container: Element) {
  const results = await axe.run(container, {
    // jsdom ne calcule pas les couleurs : le contraste est vérifié en e2e.
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  const message = results.violations
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(" | ")})`)
    .join("\n");
  expect(results.violations, message).toEqual([]);
}
