import { test, expect } from "@playwright/test";

test.describe("Smoke tests", () => {
  // FAQ copy comes from the admin at build time (fallback copy is pinned in
  // tests/unit/site-content.test.ts), so this checks structure, not wording.
  test("FAQ renders every question with a non-empty answer", async ({ page }) => {
    await page.goto("/");
    const items = page.locator("[data-faq-root] .faq-item");
    // Questions come up as their section scrolls into view.
    await page.waitForTimeout(600);
    await page.locator("#preguntas").evaluate((el) => el.scrollIntoView());
    await expect(items.first()).toBeVisible();
    const count = await items.count();
    for (let i = 0; i < count; i++) {
      await expect(items.nth(i).locator(".faq-summary")).not.toBeEmpty();
      await expect(items.nth(i).locator(".faq-answer")).not.toHaveText(/^\s*$/);
    }
  });

  test("index page loads with title and no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Horno del Pingüino/);
    expect(errors).toHaveLength(0);
  });

  test("product section is visible", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(600);
    await page.locator("#catalogo").evaluate((el) => el.scrollIntoView());
    const productCards = page.locator("#catalogo .product");
    const emptyState = page.getByText("Estamos horneando el catálogo");
    await expect(productCards.first().or(emptyState.first())).toBeVisible({ timeout: 10000 });
  });

  test("WhatsApp CTA link is valid", async ({ page }) => {
    await page.goto("/");
    const waLink = page.locator('#oreo a[href*="wa.me"]');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\//);
  });

  for (const path of ["/", "/negocios/"]) {
    test(`every WhatsApp link on ${path} has a number, a message and an analytics context`, async ({ page }) => {
      await page.goto(path);
      const links = await page.locator('a[href*="wa.me"]').evaluateAll((els) =>
        els.map((el) => ({ href: el.getAttribute("href")!, context: el.getAttribute("data-whatsapp-context") })),
      );
      expect(links.length).toBeGreaterThanOrEqual(5);
      for (const { href, context } of links) {
        expect(href).toMatch(/^https:\/\/wa\.me\/\d{8,15}\?text=.+/);
        expect(["consumer", "business-intro", "business-closing"], href).toContain(context);
      }
    });
  }

  test("/sitemap-index.xml is reachable", async ({ request }) => {
    const response = await request.get("/sitemap-index.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"] ?? "").toContain("xml");
  });
});
