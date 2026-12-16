import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

const pages = [
  { path: "/", name: "journee", role: "enseignant" },
  { path: "/", name: "journee-etudiant", role: "etudiant" },
  { path: "/", name: "journee-responsable-edt", role: "responsable-edt" },
  { path: "/", name: "journee-gestionnaire", role: "gestionnaire" },
  { path: "/", name: "journee-administrateur", role: "administrateur" },
  { path: "/", name: "journee-responsable-formation", role: "responsable-formation" },
  { path: "/", name: "journee-chef-departement", role: "chef-departement" },
  { path: "/", name: "journee-secretariat", role: "secretariat" },
  { path: "/", name: "journee-direction", role: "direction" },
  { path: "/design", name: "design", role: "enseignant" },
  { path: "/connexion", name: "connexion", role: "enseignant" },
  { path: "/materiel", name: "materiel", role: "gestionnaire" },
  { path: "/cours", name: "cours", role: "enseignant" },
  { path: "/previsionnel", name: "previsionnel", role: "enseignant" },
  { path: "/emploi-du-temps", name: "emploi-du-temps", role: "responsable-edt" },
  { path: "/salles", name: "salles", role: "gestionnaire" },
  { path: "/scolarite", name: "scolarite", role: "etudiant" },
  { path: "/administration", name: "administration", role: "administrateur" },
];

mkdirSync("captures", { recursive: true });

async function open(page: Page, path: string, role: string, theme?: "light" | "dark") {
  await page.addInitScript(
    ([r, t]) => {
      localStorage.setItem("iut-role", r);
      if (t) localStorage.setItem("iut-theme", t);
    },
    [role, theme ?? ""] as const,
  );
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

for (const vp of viewports) {
  test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const p of pages) {
      test(`${p.name} (${vp.name})`, async ({ page }) => {
        const errors: string[] = [];
        page.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text());
        });
        page.on("pageerror", (e) => errors.push(e.message));

        await open(page, p.path, p.role);

        await expect(page.locator("h1")).toHaveCount(1);
        const title = await page.title();
        expect(title.length).toBeGreaterThan(3);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, "débordement horizontal").toBeLessThanOrEqual(0);

        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + n.html.slice(0, 160)).join(" | ")}`)).toEqual([]);

        await page.screenshot({ path: `captures/${p.name}-${vp.name}.png`, fullPage: true });
        expect(errors).toEqual([]);
      });
    }

    test(`thème sombre (${vp.name})`, async ({ page }) => {
      await open(page, "/design", "enseignant", "dark");
      const axe = await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze();
      expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + n.html.slice(0, 160)).join(" | ")}`)).toEqual([]);
      await page.screenshot({ path: `captures/design-sombre-${vp.name}.png`, fullPage: true });
    });
  });
}

test("navigation clavier : lien d'évitement, palette Ctrl+K, désactivation par rôle", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/", "etudiant");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeFocused();

  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link", { name: "Scolarité" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Administration" })).toHaveCount(0);

  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Recherche globale" });
  await expect(dialog).toBeVisible();
  await page.keyboard.type("cours");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/cours$/);
  await page.screenshot({ path: "captures/palette-apres-navigation.png" });
});

test("palette de commandes ouverte (capture)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/", "administrateur");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Recherche globale" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "captures/palette-desktop.png" });
});
