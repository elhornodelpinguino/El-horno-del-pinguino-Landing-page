import { test, expect } from "@playwright/test";

// The catalog fixture renders ProductGrid (and therefore ProductCard) against a
// deterministic product count, so these assertions never depend on whatever the
// live product-admin backend happens to be serving. See
// `src/pages/e2e-fixtures/catalog-batch/[count].astro` for why the fixture exists.
const FIXTURE = "/e2e-fixtures/catalog-batch/1";
const FIXTURE_DESCRIPTION = "Producto sintético usado solo por tests E2E.";
const PHOTO = ".product img, .product .no-photo";

test.describe("Product card framing", () => {
  for (const [name, viewport] of [
    ["desktop", { width: 1280, height: 800 }],
    ["mobile", { width: 390, height: 844 }],
  ] as const) {
    test(`frames the photo as a square on ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(FIXTURE);

      const box = await page.locator(PHOTO).boundingBox();
      expect(box!.width).toBeGreaterThan(0);
      expect(box!.width / box!.height).toBeCloseTo(1, 2);
    });
  }

  test("lines up the price rows of the cards in a row", async ({ page }) => {
    // Real products: names and descriptions of different lengths.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const rows = await page.locator(".product").evaluateAll((cards) => {
      const byTop = new Map<number, number[]>();
      for (const card of cards) {
        const top = Math.round(card.getBoundingClientRect().top);
        byTop.set(top, [...(byTop.get(top) ?? []), card.querySelector(".buy")!.getBoundingClientRect().bottom]);
      }
      return [...byTop.values()];
    });
    for (const bottoms of rows) expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(1);
  });
});

test.describe("Product description", () => {
  test("is visible on pointer devices without hover, below the photo", async ({ page }) => {
    await page.goto(FIXTURE);

    const description = page.locator(".product p");
    await expect(description).toHaveText(FIXTURE_DESCRIPTION);
    await expect(description).toBeVisible();
    await expect(description).toHaveCSS("opacity", "1");

    const photo = await page.locator(PHOTO).boundingBox();
    const text = await description.boundingBox();
    const price = await page.locator(".product .price").boundingBox();
    expect(text!.y).toBeGreaterThanOrEqual(photo!.y + photo!.height - 1);
    expect(text!.y + text!.height).toBeLessThanOrEqual(price!.y + 1);
  });

  test.describe("on touch devices, which cannot hover", () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test("is visible without any interaction, beside the photo", async ({ page }) => {
      await page.goto(FIXTURE);

      const description = page.locator(".product p");
      await expect(description).toBeVisible();
      await expect(description).toHaveCSS("opacity", "1");

      const photo = await page.locator(PHOTO).boundingBox();
      const text = await description.boundingBox();
      const price = await page.locator(".product .price").boundingBox();
      expect(text!.x).toBeGreaterThanOrEqual(photo!.x + photo!.width - 1);
      expect(text!.y + text!.height).toBeLessThanOrEqual(price!.y + 1);
    });
  });

  // WCAG 2.1 SC 2.1.1: the scroll reveal hides cards and questions until they
  // enter the viewport; Tab alone must still reach every one of them.
  test("every order link and question is reachable with the keyboard alone", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(800);

    const total = await page.evaluate(() => {
      const targets = [...document.querySelectorAll(".product .order-one, .faq-summary")];
      targets.forEach((el, i) => el.setAttribute("data-kb", String(i)));
      return targets.length;
    });
    const reached = new Set<string>();
    const stops = await page.locator("a[href], summary, select").count();
    for (let i = 0; i < stops; i++) {
      await page.keyboard.press("Tab");
      await page.waitForTimeout(120);
      const id = await page.evaluate(() => document.activeElement?.getAttribute("data-kb"));
      if (id) reached.add(id);
    }
    expect(reached.size).toBe(total);
  });
});
