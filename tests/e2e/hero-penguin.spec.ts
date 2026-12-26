import { test, expect } from "@playwright/test";

const SPRITE = ".pingu .sprite";

test.describe("Hero penguin", () => {
  test("penguin sprite is visible on the page, with explicit dimensions", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(SPRITE)).toBeVisible();

    // 64px pixel-art frames: anything but a whole-number scale blurs or skews them.
    const box = await page.locator(SPRITE).boundingBox();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.width % 64).toBeCloseTo(0, 1);
    expect(box!.height).toBeCloseTo(box!.width, 1);
  });

  test("is hidden from assistive technology and never takes a click", async ({ page }) => {
    await page.goto("/");
    const penguin = page.locator(".pingu");
    await expect(penguin).toHaveAttribute("aria-hidden", "true");
    await expect(penguin).toHaveCSS("pointer-events", "none");
  });

  test("sprite background image loads without 404", async ({ page }) => {
    await page.goto("/");
    const bgImage = await page.locator(SPRITE).evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bgImage).toContain("penguin-sprite.png");

    // Verify the asset is reachable
    const response = await page.request.get("/penguin-sprite.png");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"] ?? "").toContain("image/png");
  });

  test("sprite has image-rendering: pixelated", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(SPRITE)).toHaveCSS("image-rendering", "pixelated");
  });

  test("animation respects prefers-reduced-motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const sprite = page.locator(SPRITE);
    await expect(sprite).toBeVisible();
    await expect(sprite).toHaveCSS("animation-name", "none");

    // Resting on frame 1. Assert the resolved offsets, not the serialized
    // string: "0px 0px" and "0% 0%" are the same frame.
    const offsets = await sprite.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.backgroundPositionX, style.backgroundPositionY];
    });
    for (const offset of offsets) expect(parseFloat(offset)).toBe(0);
  });

  test("reduced motion never pins the opening: it scrolls away with the page", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForTimeout(500);
    await expect(page.locator("html")).not.toHaveClass(/live/);

    const top = () => page.locator(".stage").evaluate((el) => el.getBoundingClientRect().top);
    const before = await top();
    await page.evaluate(() => window.scrollBy(0, 300));
    await page.waitForTimeout(300);
    expect(await top()).toBeCloseTo(before - 300, 0);
  });

  test("CTA buttons remain keyboard-navigable", async ({ page }) => {
    await page.goto("/");
    const catalogLink = page.locator('a[href="#catalogo"]').first();
    await catalogLink.focus();
    await expect(catalogLink).toBeFocused();
  });
});
