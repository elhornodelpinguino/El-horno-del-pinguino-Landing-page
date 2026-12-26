import { test, expect } from "@playwright/test";

// WCAG 2.1 SC 2.5.8 Target Size (Minimum), AA: 24x24 CSS px. Phones are held to
// the stricter 44px recommendation (last test of this file).
const AA_MINIMUM = 24;
const PHONE_MINIMUM = 44;

/** Viewports that show the wide navigation, touch tablets included. */
const WIDE_VIEWPORTS = [
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1280, height: 800 },
];

for (const viewport of WIDE_VIEWPORTS) {
  test(`nav links meet the minimum target size on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");

    const navLinks = page.locator("nav a[href]:visible");
    const count = await navLinks.count();
    expect(count).toBeGreaterThan(0);

    const undersized: string[] = [];
    for (let i = 0; i < count; i++) {
      const link = navLinks.nth(i);
      const box = await link.boundingBox();
      if (!box) continue;
      if (box.height < AA_MINIMUM || box.width < AA_MINIMUM) {
        const label = (await link.textContent())?.trim() || (await link.getAttribute("href")) || "?";
        undersized.push(`${label} (${Math.round(box.width)}x${Math.round(box.height)})`);
      }
    }

    expect(undersized).toEqual([]);
  });
}

test("contact links meet the minimum target size", async ({ page }) => {
  await page.goto("/");

  // SC 2.5.8 exempts targets "in a sentence or [whose] size is otherwise
  const contactLinks = page.locator(
    'a[href^="tel:"]:visible, a[href*="instagram.com"]:visible, a[href*="wa.me"]:visible',
  );
  const count = await contactLinks.count();
  expect(count).toBeGreaterThan(0);

  const undersized: string[] = [];
  for (let i = 0; i < count; i++) {
    const link = contactLinks.nth(i);
    const box = await link.boundingBox();
    if (!box) continue;
    const label = (await link.textContent())?.trim() || "?";
    if (box.height < AA_MINIMUM) {
      undersized.push(`${label} (${Math.round(box.width)}x${Math.round(box.height)})`);
    }
  }

  expect(undersized).toEqual([]);
});

for (const path of ["/", "/negocios/"]) {
  test(`every standalone action is at least 44px tall on a phone on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: "reduce" }); // everything on screen, nothing mid-reveal
    await page.goto(path);

    // The order selects sit inside a sentence, which SC 2.5.8 exempts.
    const targets = page.locator(
      ".nav-real nav a:visible, .cta:visible, .block, .order-one, .faq-summary, .quote, .end a",
    );
    const undersized = await targets.evaluateAll(
      (els, minimum) =>
        els
          .map((el) => ({ label: el.textContent!.trim().slice(0, 40), box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.height < minimum || box.width < minimum)
          .map(({ label, box }) => `${label} (${box.width.toFixed(1)}x${box.height.toFixed(1)})`),
      PHONE_MINIMUM,
    );
    expect(await targets.count()).toBeGreaterThan(0);
    expect(undersized).toEqual([]);
  });
}
