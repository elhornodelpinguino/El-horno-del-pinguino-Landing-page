import { test, expect } from "@playwright/test";

// The floating WhatsApp button steps aside at the closing section, so no page
// reserves room for it: the footer is the last thing on every page.
test.describe("Mobile bottom space", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  for (const [path, footer, floating] of [
    ["/", ".end", 1],
    ["/negocios/", ".end", 1],
    ["/this-page-does-not-exist", "footer#contacto", 0],
  ] as const) {
    test(`${path} ends at its footer, with nothing floating over it`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(".sticky")).toHaveCount(floating);
      await page.waitForTimeout(500);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

      await expect
        .poll(() => page.locator(footer).evaluate((el) => Math.abs(el.getBoundingClientRect().bottom - window.innerHeight)))
        .toBeLessThanOrEqual(1);
      if (floating) await expect(page.locator(".sticky")).toBeHidden();
    });
  }
});
