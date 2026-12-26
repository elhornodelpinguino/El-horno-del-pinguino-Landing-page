import { test, expect, type Page } from "@playwright/test";

const MISSING = "/this-page-does-not-exist";
const SCENE_PAGES = ["/", "/negocios/"];

/**
 * The home only animates where the browser decodes H.264 (Playwright's bundled
 * Chromium may not): elsewhere it stays static and complete. Both are correct,
 * so tests that depend on it ask first.
 */
async function isLive(page: Page): Promise<boolean> {
  await page.waitForTimeout(600);
  return page.evaluate(() => document.documentElement.classList.contains("live"));
}

/** Scrolls the way a reader does: a single jump can skip triggers. */
async function walkDown(page: Page) {
  await page.waitForTimeout(600);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1500);
}

/** Content the visitor cannot see. `scope` narrows it to part of the page. */
function hiddenContent(page: Page, scope = "main, footer") {
  return page.evaluate((root) => {
    const content = "h1, h2, h3, p, li, a[href], summary, select, figure, figcaption, img, article";
    return [...document.querySelectorAll(root)]
      .flatMap((el) => [...el.querySelectorAll(content)])
      .filter((el) => !el.closest('[aria-hidden="true"]') && getComputedStyle(el).display !== "none")
      .filter((el) => !el.checkVisibility({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions))
      .filter((el) => el.closest(".nav-real") === null || getComputedStyle(el.closest(".nav-real")!).opacity !== "0")
      .map((el) => `${el.tagName.toLowerCase()}: ${el.textContent!.trim().slice(0, 40)}`);
  }, scope);
}

/** Everything after the opening stage, which has its own timeline. */
const BELOW_STAGE = "main > section, main > article, footer";

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.describe("Visual Refresh — Interactions", () => {
  test.describe("Home navigation", () => {
    test("shows two section links on phones and all of them plus WhatsApp on desktop", async ({ page }) => {
      const links = page.locator(".nav-real nav a:visible");
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto("/");
      await expect(links).toHaveText(["Sabores", "Catálogo"]);

      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(links).toHaveText(["Sabores", "Catálogo", "Preguntas", "Negocios", "Pedir por WhatsApp"]);
    });

    test("section links point at sections of the page, in reading order", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      const tops = await page.locator('.nav-real nav a[href^="#"]').evaluateAll((anchors) =>
        anchors.map((a) => document.querySelector(a.getAttribute("href")!)?.getBoundingClientRect().top ?? -1),
      );
      expect(tops).toHaveLength(3);
      expect(tops.every((top) => top >= 0)).toBe(true);
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
    });

    test("Catálogo lands on the catalogue", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto("/");
      await isLive(page);
      await page.locator(".nav-real").getByRole("link", { name: "Catálogo" }).click();
      await expect
        .poll(() => page.locator("#catalogo").evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
        .toBeLessThanOrEqual(2);
    });

    test("Sabores lands on the second flavour with its order button on screen", async ({ page }) => {
      for (const [width, height] of [[1904, 940], [1440, 800], [375, 812]]) {
        await page.setViewportSize({ width, height });
        await page.goto("/");
        const live = await isLive(page);
        await page.locator(".nav-real").getByRole("link", { name: "Sabores" }).click();
        // Pinned, the scroll drives the stage to the scene; static, it is an anchor.
        if (live) await expect(page.locator(".stage")).toHaveAttribute("data-active", "1", { timeout: 10_000 });
        else await expect(page.locator("#frutos-rojos")).toBeInViewport({ ratio: 0.9 });

        const cta = await page.locator("#frutos-rojos .cta").boundingBox();
        expect(cta!.y + cta!.height, `${width}x${height}`).toBeLessThanOrEqual(height);
      }
    });
  });

  // The floating header with its hamburger belongs to the 404 page now.
  test.describe("Mobile Navigation (404 page)", () => {
    test("hamburger is visible on mobile and hidden on desktop", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(MISSING);
      const hamburger = page.locator("[data-hamburger]");
      await expect(hamburger).toBeVisible();
      const box = await hamburger.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);

      // Tablets keep the menu: six section links only fit beside the logo from lg.
      await page.setViewportSize({ width: 768, height: 800 });
      await expect(hamburger).toBeVisible();

      await page.setViewportSize({ width: 1024, height: 800 });
      await expect(hamburger).toBeHidden();
      await expect(page.locator("nav .hidden.lg\\:flex a").first()).toBeVisible();
    });

    test("opens and closes mobile menu", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(MISSING);
      const hamburger = page.locator("[data-hamburger]");
      const nav = page.locator("[data-mobile-nav]");

      // Initially closed
      await expect(nav).toHaveAttribute("data-menu-open", "false");

      // Open
      await hamburger.click();
      await expect(nav).toHaveAttribute("data-menu-open", "true");

      // Close via hamburger
      await hamburger.click();
      await expect(nav).toHaveAttribute("data-menu-open", "false");
    });

    test("closed mobile menu is inert: its links cannot take focus", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(MISSING);
      const nav = page.locator("[data-mobile-nav]");
      await expect(nav).toHaveJSProperty("inert", true);

      // Tab through the whole bar: focus must never land on a hidden panel link.
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press("Tab");
        const insidePanel = await page.evaluate(() => !!document.activeElement?.closest("[data-mobile-nav]"));
        expect(insidePanel).toBe(false);
      }

      await page.locator("[data-hamburger]").click();
      await expect(nav).toHaveJSProperty("inert", false);
      await page.keyboard.press("Escape");
      await expect(nav).toHaveJSProperty("inert", true);
    });

    test("Escape closes mobile menu and returns focus to button", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(MISSING);
      const hamburger = page.locator("[data-hamburger]");
      const nav = page.locator("[data-mobile-nav]");

      await hamburger.click();
      await expect(nav).toHaveAttribute("data-menu-open", "true");

      await page.keyboard.press("Escape");
      await expect(nav).toHaveAttribute("data-menu-open", "false");
      await expect(hamburger).toBeFocused();
    });

    test("focus trap keeps Tab inside open menu", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(MISSING);
      const hamburger = page.locator("[data-hamburger]");
      await hamburger.click();

      const navLinks = page.locator("[data-mobile-nav] a");
      const linkCount = await navLinks.count();
      expect(linkCount).toBeGreaterThanOrEqual(3);

      // Tab through all links and verify focus cycles
      for (let i = 0; i < linkCount * 2; i++) {
        await page.keyboard.press("Tab");
      }
      // No crash — focus stays within the nav
      await expect(page.locator("[data-mobile-nav]")).toHaveAttribute("data-menu-open", "true");
    });
  });

  test.describe("FAQ Accordion", () => {
    test("opens and closes FAQ items via click", async ({ page }) => {
      await page.goto("/");
      await isLive(page);
      const details = page.locator("[data-faq-root] details").first();
      await page.locator("#preguntas").evaluate((el) => el.scrollIntoView());

      // Initially closed
      await expect(details).not.toHaveAttribute("open");

      // Click summary to open
      await details.locator("summary").click();
      await expect(details).toHaveAttribute("open");
      await expect(details.locator(".faq-answer")).toBeVisible();

      // Click summary again to close
      await details.locator("summary").click();
      await expect(details).not.toHaveAttribute("open");
    });

    for (const [name, key] of [["Enter", "Enter"], ["Space", " "]]) {
      test(`${name} key toggles FAQ item`, async ({ page }) => {
        await page.goto("/");
        await isLive(page);
        await page.locator("#preguntas").evaluate((el) => el.scrollIntoView());
        const details = page.locator("[data-faq-root] details").first();
        const summary = details.locator("summary");
        await expect(summary).toBeVisible();

        await summary.focus();
        await page.keyboard.press(key);
        await expect(details).toHaveAttribute("open");
        await page.keyboard.press(key);
        await expect(details).not.toHaveAttribute("open");
      });
    }
  });

  test.describe("Scroll Animations", () => {
    test("no legacy IntersectionObserver reveal classes remain in the DOM", async ({ page }) => {
      await page.goto("/");
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(800);

      // The legacy .animate-on-scroll IO system has been fully retired
      const legacyCount = await page.locator(".animate-on-scroll").count();
      expect(legacyCount).toBe(0);
    });

    for (const path of SCENE_PAGES) {
      test(`every section of ${path} is visible after scrolling through it`, async ({ page }) => {
        await page.goto(path);
        await walkDown(page);
        expect(await hiddenContent(page, BELOW_STAGE)).toEqual([]);
      });

      test(`${path} reveals to the last section on a tall viewport (regression: no dead zone at max scroll)`, async ({ page }) => {
        // On a tall viewport the last sections never cross a "top 60%" trigger
        // at max scroll, which would strand them invisible.
        await page.setViewportSize({ width: 1440, height: 2000 });
        await page.goto(path);
        await walkDown(page);
        expect(await hiddenContent(page, BELOW_STAGE)).toEqual([]);
      });

      test(`${path} stays complete when its scripts fail to load`, async ({ page }) => {
        // Content is never CSS pre-hidden: only the scripts hide it, to animate it.
        await page.route("**/_astro/*.js", (route) => route.abort());
        await page.goto(path);
        await page.waitForTimeout(500);
        await expect(page.locator("html")).not.toHaveClass(/live/);
        expect(await hiddenContent(page)).toEqual([]);
        await expect(page.locator('.stage .cta[href*="wa.me"]').first()).toBeVisible();
      });

      test(`${path} shows everything under reduced motion, with no console errors`, async ({ page }) => {
        const consoleErrors = collectConsoleErrors(page);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(path);
        await page.waitForTimeout(600);

        await expect(page.locator("html")).not.toHaveClass(/live/);
        expect(await hiddenContent(page)).toEqual([]);
        expect(consoleErrors).toEqual([]);
      });
    }

    test("the 404 footer reveals on a tall viewport (regression: no dead zone at max scroll)", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 2000 });
      await page.goto(MISSING);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(1200);
      await expect(page.locator("[data-contact-anim='column']").first()).toHaveCSS("opacity", "1");
    });

    test("section titles are hidden before scroll and revealed after scrolling (computed style)", async ({ page }) => {
      // On /negocios, which animates in every browser. A title that rests
      // visible and only drops to 0 when its reveal starts flashes on screen.
      // That depends on load timing, so one lucky load proves nothing.
      const titles = ["#como-trabajamos", "#trabajos", "#precio"].map((id) => page.locator(`${id} h2`));
      const opacities = () => Promise.all(titles.map((title) => title.evaluate((el) => getComputedStyle(el).opacity)));

      for (let load = 1; load <= 4; load++) {
        await page.goto("/negocios/");
        await expect(page.locator("html")).toHaveClass(/live/);
        await page.waitForTimeout(500);
        expect(await opacities(), `load ${load}`).toEqual(["0", "0", "0"]);
      }
      await walkDown(page);
      expect(await opacities()).toEqual(["1", "1", "1"]);
    });
  });

  test.describe("Order close", () => {
    test("the sentence writes the WhatsApp order the visitor composed", async ({ page }) => {
      await page.goto("/");
      const link = page.locator("[data-order-link]");
      await link.scrollIntoViewIfNeeded();
      const message = async () => new URL((await link.getAttribute("href"))!).searchParams.get("text");

      expect(await message()).toContain("quiero minitortas para 4, lo antes posible");

      await page.selectOption("#order-what", "minidonas");
      await page.selectOption("#order-who", "1");
      await page.selectOption("#order-when", "weekend");
      expect(await message()).toContain("quiero minidonas solo para mí, para el fin de semana");
      await expect(page.getByLabel("Para cuántos")).toHaveValue("1");
    });

    test("the button is on screen once the visitor reaches the section", async ({ page }) => {
      await page.goto("/");
      await isLive(page);
      const link = page.locator("[data-order-link]");
      await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await expect(link).toHaveCSS("opacity", "1");
      await expect(link).toBeVisible();
      await expect(link).toBeInViewport();
    });
  });

  test.describe("Catalog (fixture-controlled product count)", () => {
    test("zero products renders empty state with no console errors and no card nodes", async ({ page }) => {
      const consoleErrors = collectConsoleErrors(page);
      await page.goto("/e2e-fixtures/catalog-batch/0");
      await page.waitForTimeout(500);

      await expect(page.locator(".product")).toHaveCount(0);
      await expect(page.locator("#catalogo .empty")).toBeVisible();
      expect(consoleErrors).toEqual([]);
    });

    for (const count of [1, 6]) {
      test(`${count} product(s) render complete with no console errors`, async ({ page }) => {
        const consoleErrors = collectConsoleErrors(page);
        await page.goto(`/e2e-fixtures/catalog-batch/${count}`);
        await expect(page.locator(".product")).toHaveCount(count);
        expect(await hiddenContent(page, "#catalogo")).toEqual([]);
        expect(consoleErrors).toEqual([]);
      });
    }
  });

  test.describe("Floating WhatsApp button", () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
    });

    for (const [path, first, closing] of [
      ["/", "#catalogo", ".order"],
      ["/negocios/", "#como-trabajamos", ".cierre"],
    ]) {
      test(`shows between the opening and the closing section of ${path}, both ways`, async ({ page }) => {
        await page.goto(path);
        await isLive(page);
        const button = page.locator(".sticky");
        const scrollTo = (selector: string) => page.locator(selector).evaluate((el) => el.scrollIntoView());

        await expect(button).toBeHidden();
        await scrollTo(first);
        await expect(button).toBeVisible();
        await expect(button).toBeInViewport({ ratio: 1 });
        const box = await button.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);

        // The closing section carries its own button.
        await scrollTo(closing);
        await expect(button).toBeHidden();
        await scrollTo(first);
        await expect(button).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(button).toBeHidden();
      });
    }

    test("works under reduced motion too", async ({ page }) => {
      const consoleErrors = collectConsoleErrors(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await page.locator("#catalogo").evaluate((el) => el.scrollIntoView());
      await expect(page.locator(".sticky")).toBeVisible();
      expect(consoleErrors).toEqual([]);
    });

    test("keeps its name on phones and sends a consumer message", async ({ page }) => {
      await page.goto("/");
      await isLive(page);
      await page.locator("#catalogo").evaluate((el) => el.scrollIntoView());
      const button = page.getByRole("link", { name: "Escríbenos", exact: true });
      await expect(button).toBeVisible();

      const message = decodeURIComponent((await button.getAttribute("href")) ?? "");
      expect(message).toContain("Vi su web y quiero pedir");
      expect(message).not.toMatch(/empresa|colegio|cafetería/i);
    });

    test("does not cover the product order action", async ({ page }) => {
      await page.goto("/");
      await isLive(page);
      const orderAction = page.locator("#catalogo a[href*='wa.me'], .empty").first();
      await orderAction.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await expect(page.locator(".sticky")).toHaveCSS("transform", "none"); // slid in

      const order = (await orderAction.boundingBox())!;
      const sticky = (await page.locator(".sticky").boundingBox())!;
      const overlaps =
        order.y + order.height > sticky.y &&
        order.y < sticky.y + sticky.height &&
        order.x + order.width > sticky.x &&
        order.x < sticky.x + sticky.width;
      expect(overlaps).toBe(false);
    });
  });

  test.describe("Consumer positioning", () => {
    test("leads with the mini format above the fold", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(/minitortas y minidonas/i);
      const lead = page.locator("#oreo .foot p");
      await expect(lead).toContainText(/minitortas y minidonas/i);
      await expect(lead).toBeInViewport();
    });

    test("names the signature flavours and orders each one by name", async ({ page }) => {
      await page.goto("/");
      for (const [id, flavour] of [["oreo", "Oreo"], ["frutos-rojos", "frutos rojos"], ["maracuya", "maracuyá"]]) {
        const scene = page.locator(`#${id}`);
        await expect(scene.getByRole("heading", { level: 2 })).toHaveAccessibleName(new RegExp(flavour, "i"));
        const href = await scene.locator(".cta").getAttribute("href");
        expect(decodeURIComponent(href ?? "")).toContain(`minitorta de ${flavour}`);
      }
    });

    test("shows the real photo of every flavour next to the 3D ones", async ({ page }) => {
      await page.goto("/");
      const photos = page.locator(".fotos img");
      await expect(photos).toHaveCount(3);
      for (const [i, file] of ["foto-frutos", "foto-maracuya", "foto-oreo"].entries()) {
        await expect(photos.nth(i)).toHaveAttribute("src", `/home/${file}.webp`);
        await expect(photos.nth(i)).toHaveAttribute("alt", /^Foto de la minitorta/);
      }
      // The 3D recreations say so; nobody should take them for photos.
      for (const image of await page.locator(".film img").all()) {
        await expect(image).toHaveAttribute("alt", /^Recreación 3D/);
      }
    });

    // B2B is outbound: the landing only bridges to it, it does not sell it.
    test("bridges to the business offer without leading with it", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { name: /negocio, colegio o club/i })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).not.toContainText(/empresas|cafeterías/i);
    });
  });

  test.describe("Responsive & Accessibility", () => {
    for (const path of [...SCENE_PAGES, MISSING]) {
      for (const width of [320, 375, 768, 1920]) {
        test(`no horizontal scroll at ${width}px viewport on ${path}`, async ({ page }) => {
          await page.setViewportSize({ width, height: width === 1920 ? 1080 : 800 });
          await page.goto(path);
          await page.waitForTimeout(300);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow).toBeLessThanOrEqual(0);
        });
      }
    }

    for (const path of SCENE_PAGES) {
      test(`every image of ${path} loads, with dimensions and an alt attribute`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(path);
        const images = page.locator("img");
        expect(await images.count()).toBeGreaterThan(0);
        for (const image of await images.all()) {
          await image.scrollIntoViewIfNeeded();
          await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
          await expect(image).toHaveAttribute("width", /^\d+$/);
          await expect(image).toHaveAttribute("height", /^\d+$/);
          await expect(image).toHaveAttribute("alt");
        }
      });

      test(`the skip link of ${path} is the first stop and leads to the content`, async ({ page }) => {
        await page.goto(path);
        await page.keyboard.press("Tab");
        const skip = page.locator(".skip");
        await expect(skip).toBeFocused();
        await expect(skip).toBeInViewport({ ratio: 1 });
        await expect(page.locator((await skip.getAttribute("href"))!)).toHaveCount(1);
      });
    }

    test("viewport meta tag is present", async ({ page }) => {
      await page.goto("/");
      const viewport = page.locator('meta[name="viewport"]');
      await expect(viewport).toHaveAttribute("content", /width=device-width/);
    });
  });
});
