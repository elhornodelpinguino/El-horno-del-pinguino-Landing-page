import { test, expect } from "@playwright/test";

test.describe("/negocios — B2B outbound collateral page", () => {
  test("returns 200 with a non-generic title", async ({ page }) => {
    const response = await page.goto("/negocios");
    expect(response?.status()).toBe(200);
    const title = await page.title();
    expect(title.length).toBeGreaterThan(0);
    expect(title).not.toBe("El Horno del Pingüino — Postres artesanales hechos para sorprender");
    expect(title).toMatch(/negocio/i);
  });

  test("renders exactly 4 segment rows with real responsive media", async ({ page }) => {
    await page.goto("/negocios");

    const rows = page.locator("[data-negocios-segment]");
    await expect(rows).toHaveCount(4);

    const mediaSegments = ["cafeterias", "colegios", "clubes", "empresas"];
    for (const slug of mediaSegments) {
      const row = page.locator(`[data-negocios-segment='${slug}']`);
      await expect(row.locator("figure img")).toHaveCount(1);
      await expect(row.locator("img")).toHaveAttribute("src", /b2b-/);
      await expect(row.locator("img")).toHaveAttribute("srcset", /720w/);
      await expect(row.locator("img")).toHaveAttribute("alt", /.+/);
    }
  });

  test("keeps the editorial gallery static and complete", async ({ page }) => {
    await page.goto("/negocios");

    const gallery = page.locator("[data-negocios-gallery]");
    await gallery.evaluate((el) => el.scrollIntoView());
    await expect(gallery.locator("figure")).toHaveCount(4);
    await expect(gallery.locator("figcaption")).toHaveText([
      "Pedidos por volumen",
      "Presentación individual",
      "Detalles personalizados",
      "Listos para entregar",
    ]);
    await expect(gallery.locator("[data-carousel], [data-autoplay], button")).toHaveCount(0);

    for (const image of await gallery.locator("img").all()) {
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute("srcset", /720w/);
      await expect(image).toHaveAttribute("alt", /.+/);
    }
  });

  test("uses the two approved products and evidences all four process steps", async ({ page }) => {
    await page.goto("/negocios");

    await expect(page.locator(".negocios-product-block")).toHaveCount(2);
    await expect(page.locator(".negocios-product-block h3")).toHaveText(["Cheesecake", "Minidonas"]);
    await expect(page.locator(".negocios-products h2")).toHaveText("Cheesecake y minidonas para tu pedido");
    await expect(page.locator(".negocios-products")).not.toContainText(/minitorta/i);
    await expect(page.locator(".negocios-step-media")).toHaveCount(4);
    await expect(page.locator(".negocios-step-media img")).toHaveCount(4);
    await expect(page.locator(".negocios-step-media figcaption")).toHaveText([
      "Opciones para definir",
      "Lote organizado",
      "Lotes preparados",
      "Presentación lista para coordinar",
    ]);

    for (const image of await page.locator(".negocios-step-media img").all()) {
      await expect(image).toHaveAttribute("srcset", /720w/);
      await expect(image).toHaveAttribute("alt", /.+/);
      await expect(image).toHaveAttribute("width", "1200");
      await expect(image).toHaveAttribute("height", "900");
    }
  });

  test("keeps the B2B page inside the viewport on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/negocios");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.locator("[data-negocios-gallery] figure")).toHaveCount(4);
    await expect(page.locator(".negocios-step-media")).toHaveCount(4);
  });

  test("keeps process evidence frames consistent on desktop and mobile", async ({ page }) => {
    const frameSizes = async () =>
      page.locator(".negocios-step-media img").evaluateAll((images) =>
        images.map((image) => {
          const rect = image.getBoundingClientRect();
          return { width: Math.round(rect.width), height: Math.round(rect.height) };
        }),
      );

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/negocios");
    const desktop = await frameSizes();
    expect(desktop).toHaveLength(4);
    expect(new Set(desktop.map(({ width, height }) => `${width}x${height}`)).size).toBe(1);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    const mobile = await frameSizes();
    expect(mobile).toHaveLength(4);
    expect(new Set(mobile.map(({ width, height }) => `${width}x${height}`)).size).toBe(1);
  });

  test("loads every selected image with explicit dimensions", async ({ page }) => {
    await page.goto("/negocios");
    const images = page.locator(
      "[data-negocios-segment] img, [data-negocios-gallery] img, .negocios-product-block img, .negocios-step-media img",
    );
    const count = await images.count();
    expect(count).toBe(14);

    for (let i = 0; i < count; i++) {
      const image = images.nth(i);
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
      await expect(image).toHaveAttribute("width", /\d+/);
      await expect(image).toHaveAttribute("height", /\d+/);
      await expect(image).toHaveAttribute("alt", /.+/);
    }
  });

  test("every segment CTA links to a valid, segment-named wa.me URL", async ({ page }) => {
    await page.goto("/negocios");

    const segmentNameRef: Record<string, string> = {
      cafeterias: "cafetería",
      colegios: "colegio",
      clubes: "club",
      empresas: "empresa",
    };

    for (const [slug, nameRef] of Object.entries(segmentNameRef)) {
      const cta = page.locator(`[data-negocios-segment='${slug}'] a[href*="wa.me"]`);
      await expect(cta).toHaveCount(1);
      const href = await cta.getAttribute("href");
      expect(href).toMatch(/^https:\/\/wa\.me\//);
      const decoded = decodeURIComponent(href ?? "");
      expect(decoded).toContain(nameRef);
    }
  });

  test("proof section shows the sanctioned figure only", async ({ page }) => {
    await page.goto("/negocios");
    const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    expect(bodyText).toContain("+120 pedidos entregados");

    // No other numeric statistic, countdown, or testimonial beyond the
    // sanctioned "+120 pedidos entregados" and "3 años" proof points, and
    // the 4 ordered "how we work" step numerals.
    const suspiciousStats = page.locator(
      "[data-countdown], [data-testimonial], [data-stat]:not([data-stat='proof'])"
    );
    await expect(suspiciousStats).toHaveCount(0);
  });

  test("proof figures count up to exactly the sanctioned values", async ({ page }) => {
    await page.goto("/negocios");
    await expect(page.locator("html")).toHaveClass(/live/);
    await page.locator(".numeros").evaluate((el) => el.scrollIntoView());
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-count]")).toHaveText(["+120", "3"]);
  });

  test("has zero console errors on load", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/negocios");
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });

  test("/sitemap-index.xml is reachable and includes /negocios", async ({ page, request }) => {
    const indexResponse = await request.get("/sitemap-index.xml");
    expect(indexResponse.status()).toBe(200);
    expect(indexResponse.headers()["content-type"] ?? "").toContain("xml");
    const indexBody = await indexResponse.text();

    // The index references per-page sitemap(s); follow whichever contains
    // /negocios rather than assuming a single flat sitemap file.
    const sitemapUrls = [...indexBody.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    let found = false;
    for (const url of sitemapUrls) {
      const path = new URL(url).pathname;
      const res = await request.get(path);
      const body = await res.text();
      if (body.includes("/negocios")) {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  // Whether anything stays hidden after scrolling, under reduced motion or
  // without scripts is checked for both pages in visual-refresh.spec.ts.
  test("reduced motion: the opening is one still donut, not an empty canvas", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/negocios");
    await page.waitForTimeout(500);
    await expect(page.locator(".una img")).toBeVisible();
    await expect(page.locator(".docenas")).toBeHidden();
  });

  test("standard motion: hero entrance settles without scrolling", async ({ page }) => {
    await page.goto("/negocios");
    await page.waitForTimeout(2200);

    for (const selector of [".tu", ".line", ".w0", ".foot .cta"]) {
      const target = page.locator(`.stage ${selector}`);
      await expect(target).toBeVisible();
      await expect(target).toHaveCSS("opacity", "1");
    }
    // The donuts are drawn on the canvas: the tray must not be blank.
    const painted = await page.locator(".docenas").evaluate((el) => {
      const canvas = el as HTMLCanvasElement;
      return canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 0);
    });
    expect(painted).toBe(true);
  });

  for (const [name, viewport] of [
    ["desktop", { width: 1280, height: 800 }],
    ["mobile", { width: 375, height: 800 }],
  ] as const) {
    test(`the opening pins during scroll and releases with no leftover gap on ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/negocios");
      await expect(page.locator("html")).toHaveClass(/live/);
      await page.waitForTimeout(500);
      const top = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

      await page.evaluate(() => window.scrollBy(0, 600));
      await page.waitForTimeout(300);
      expect(Math.abs(await top(".stage"))).toBeLessThan(2);

      // Past the end of the pin the next section follows the stage directly.
      await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2.6));
      await page.waitForTimeout(300);
      expect(await top(".stage")).toBeLessThan(-100);
      const stageBottom = await page.locator(".stage").evaluate((el) => el.getBoundingClientRect().bottom);
      expect(Math.abs((await top(".numeros")) - stageBottom)).toBeLessThan(2);
    });
  }
});

test.describe("Homepage hand-off to /negocios", () => {
  test("BusinessBridge primary CTA links to /negocios", async ({ page }) => {
    await page.goto("/");
    const bridge = page.locator("#negocios");
    const primaryCta = bridge.getByRole("link", { name: /para negocios|conoce|ver para negocios/i }).first();
    await expect(primaryCta).toHaveAttribute("href", "/negocios/");
  });

  test("BusinessBridge still offers a secondary WhatsApp action", async ({ page }) => {
    await page.goto("/");
    const bridge = page.locator("#negocios");
    const secondaryCta = bridge.locator('a[href*="wa.me"]');
    await expect(secondaryCta).toHaveCount(1);
  });

  test("Hero desktop nav anchor navigates to /negocios", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const desktopNavLink = page.locator(".nav-real nav a:visible", { hasText: "Negocios" });
    await expect(desktopNavLink).toHaveAttribute("href", "/negocios/");
  });

  test("/negocios gets its own nav: its sections in page order, a way home and a business CTA", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/negocios");
    const links = page.locator(".nav-real nav a:not(.nav-cta):visible");
    await expect(links).toHaveText(["Cómo trabajamos", "Tu negocio", "Trabajos", "Productos", "Precio", "Para casa"]);

    // Every section link points at a section of this page, in reading order.
    const tops = await links.evaluateAll((anchors) =>
      anchors
        .map((a) => a.getAttribute("href")!)
        .filter((href) => href.startsWith("#"))
        .map((href) => {
          const target = document.querySelector(href);
          return target ? target.getBoundingClientRect().top + window.scrollY : -1;
        }),
    );
    expect(tops).toHaveLength(5);
    expect(tops.every((top) => top >= 0)).toBe(true);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    await expect(links.last()).toHaveAttribute("href", "/");

    // No home-page sections leak into this page's bar.
    await expect(page.locator("nav a", { hasText: "Sabores" })).toHaveCount(0);

    const cta = page.locator("nav a[href*='wa.me']");
    await expect(cta).toHaveText(/Cotizar por WhatsApp/);
    expect(decodeURIComponent((await cta.getAttribute("href"))!)).toMatch(/negocio/i);
  });

  // The phone nav keeps two links, neither of them /negocios.
  test("phones still reach /negocios, from the bridge and the footer", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/");
    await expect(page.locator('#negocios a[href="/negocios/"]')).toBeVisible();
    await expect(page.locator('footer a[href="/negocios/"]')).toBeVisible();
  });

  // The unit guards in tests/unit/business-segments.test.ts only scan the data
  // module. Everything written inline in negocios.astro — the H1, lead, proof
  // line, steps, product list, volume paragraph and closing CTA — had no
  // protection at all. These scan what the visitor actually receives, so both
  // sources of copy plus the structured data are covered.
  test.describe("rendered copy guards", () => {
    // innerText skips what the scroll reveal still hides, so read the still page.
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    const VOSEO_PATTERN = /contás|querés|tenés|podés|hacé|escribinos|\bvos\b/i;
    // Currency can lead as well as trail the amount. Matching only the
    // trailing form let "Desde USD 25 por unidad" through a mutation check,
    // so both orders are covered here and in tests/unit/business-segments.test.ts.
    const PRICE_PATTERN =
      /\$\s?\d|\b\d+([.,]\d+)?\s?(usd|dólares|dolares|ctv\.?|centavos|\$)\b|\b(usd|dólares|dolares)\s?\d/i;

    test("renders no Rioplatense voseo anywhere on the page", async ({ page }) => {
      await page.goto("/negocios");
      const visibleText = await page.locator("body").innerText();
      expect(visibleText).not.toMatch(VOSEO_PATTERN);

      // WhatsApp prefilled messages never reach innerText — they live in hrefs.
      const waLinks = await page.locator('a[href*="wa.me"]').evaluateAll((els) =>
        els.map((el) => decodeURIComponent((el as HTMLAnchorElement).href)),
      );
      expect(waLinks.length).toBeGreaterThan(0);
      for (const href of waLinks) {
        expect(href).not.toMatch(VOSEO_PATTERN);
      }
    });

    test("renders no price figure on the page or in its structured data", async ({ page }) => {
      await page.goto("/negocios");
      const visibleText = await page.locator("body").innerText();
      expect(visibleText).not.toMatch(PRICE_PATTERN);

      const jsonLd = await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((els) => els.map((el) => el.textContent ?? "").join("\n"));
      expect(jsonLd).not.toMatch(PRICE_PATTERN);
      expect(jsonLd).not.toContain('"offers"');
      expect(jsonLd).not.toContain('"price"');
    });
  });
});
