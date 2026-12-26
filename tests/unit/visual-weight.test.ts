import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, it, expect } from "vitest";

// Redesign contract: the page read thin and the penguin barely showed. These
// checks pin the two moves that fixed it, so a later edit cannot quietly slide
// the headings back to a light face or shrink the mascot to an icon again.
const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const css = read("src/styles/home.css");
const business = read("src/styles/negocios.css");
const global = read("src/styles/global.css");

/** Declarations of the first rule written exactly as `selector` in `sheet`. */
function rule(selector: string, sheet = css): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = sheet.match(new RegExp(`(?:^|\\n)[ \\t]*${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`${selector} not found`);
  return match[1];
}

/** The rule for the same selector inside the desktop media query. */
function desktopRule(selector: string, sheet = css): string {
  const start = sheet.indexOf("@media (min-width:900px){");
  if (start === -1) throw new Error("desktop media query not found");
  return rule(selector, sheet.slice(start));
}

function px(declarations: string, prop: string): number {
  const match = declarations.match(new RegExp(`(?:^|;)\\s*${prop}:\\s*(\\d+)px`));
  return match ? Number(match[1]) : 0;
}

describe("heavier type", () => {
  it("sets the hero words and every section heading in the display face", () => {
    for (const selector of [".word", ".big", ".fotos h2", ".more-title", ".aviso h2", ".order h2", ".product h3"]) {
      expect(rule(selector), selector).toMatch(/font:400 [^;]*var\(--display\)/);
    }
    expect(rule(".neg h3", business)).toMatch(/var\(--display\)/);
  });

  it("uses the heading class in every section that has no rule of its own", () => {
    for (const file of ["ProductGrid", "HowToOrder", "FAQ", "BusinessBridge", "BusinessEditorialGallery", "BusinessProductShowcase"]) {
      expect(read(`src/components/${file}.astro`), file).toMatch(/<h2 class="big"/);
    }
    const headings = read("src/pages/negocios.astro").match(/<h2[^>]*>/g) ?? [];
    expect(headings.length).toBeGreaterThan(0);
    for (const heading of headings) expect(heading).toMatch(/class="big"/);
  });

  it("raises body copy to medium weight", () => {
    expect(rule("body")).toMatch(/font:500 /);
    expect(rule("body", global)).toMatch(/font-weight:\s*500/);
  });
});

describe("penguin presence", () => {
  // The hero penguin is 64px pixel art: --k is its scale, and only a whole
  // number keeps the pixels square.
  it("renders the hero penguin at a whole-number scale, never as an icon", () => {
    const scales = [...css.matchAll(/\.pingu\{--k:([\d.]+)/g)].map((m) => Number(m[1]));
    expect(scales.length).toBeGreaterThanOrEqual(3);
    for (const scale of scales) {
      expect(Number.isInteger(scale)).toBe(true);
      expect(scale).toBeGreaterThanOrEqual(2);
    }
    expect(Number(desktopRule(".pingu").match(/--k:(\d+)/)?.[1])).toBeGreaterThanOrEqual(4);
  });

  it("keeps the section penguins large", () => {
    expect(px(rule(".pasos img"), "width")).toBeGreaterThanOrEqual(128);
    expect(px(desktopRule(".pasos img"), "width")).toBeGreaterThanOrEqual(256);
    expect(px(rule(".crew img"), "width")).toBeGreaterThanOrEqual(128);
    expect(px(rule(".courier"), "width")).toBeGreaterThanOrEqual(256);
  });

  it("puts a penguin in the final call to action", () => {
    expect(read("src/components/FinalCTA.astro")).toMatch(/data-order-penguin[^>]*>\s*<img src="\/penguin-/);
  });
});

describe("negocios page redesign", () => {
  const page = () => read("src/pages/negocios.astro");

  it("gives every business segment its own penguin, as CSS art not an <img>", () => {
    // tests/e2e/negocios.spec.ts counts exactly one <img> per segment row.
    const row = read("src/components/BusinessSegmentRow.astro");
    expect(row).toMatch(/seg-pingu[^>]*--art:url\(\/penguin-/);
    expect(row.match(/<img\b/g)).toHaveLength(1);

    const art = row.match(/const PENGUINS = \{([^}]*)\}/)?.[1] ?? "";
    for (const slug of ["cafeterias", "colegios", "clubes", "empresas"]) {
      expect(art, slug).toMatch(new RegExp(`${slug}: "[a-z-]+"`));
    }
    expect(rule(".seg-pingu", business)).toMatch(/background:var\(--art\)/);
  });

  it("puts penguins in the proof band and the closing call to action", () => {
    const band = (name: string) => page().match(new RegExp(`<section class="${name}"[\\s\\S]*?</section>`))?.[0] ?? "";
    expect(band("numeros")).toMatch(/src="\/penguin-/);
    expect(band("cierre")).toMatch(/src="\/penguin-/);
  });
});

describe("business bridge", () => {
  const bridge = () => read("src/components/BusinessBridge.astro");

  it("is a full-bleed brand band, not a cream card on a cream page", () => {
    expect(bridge()).toMatch(/<section id="negocios" class="negocio"/);
    expect(rule(".negocio")).toMatch(/background:var\(--pink\)/);
  });

  it("shows the three business penguins", () => {
    for (const art of ["business", "student", "coffee"]) {
      expect(bridge(), art).toContain(`"${art}"`);
    }
    expect(bridge()).toMatch(/\/penguin-\$\{who\}-transparent\.webp/);
  });

  it("keeps both exits: the /negocios page and the WhatsApp quote", () => {
    expect(bridge()).toMatch(/href="\/negocios\/"/);
    expect(bridge()).toMatch(/data-whatsapp-context="business-intro"/);
  });
});

// Home and /negocios carry their nav inside the opening stage; the floating
// header is the 404 page's.
describe("floating site header", () => {
  it("renders once from the 404 page's layout and nowhere else", () => {
    const layout = read("src/layouts/BaseLayout.astro");
    expect(layout).toMatch(/import SiteHeader from "~\/components\/SiteHeader\.astro"/);
    expect(layout).toMatch(/<SiteHeader\b/);
    expect(read("src/pages/404.astro")).toMatch(/<BaseLayout\b/);
    for (const page of ["index", "negocios"]) {
      expect(read(`src/pages/${page}.astro`), page).toMatch(/<SceneLayout\b/);
    }
    expect(read("src/layouts/SceneLayout.astro")).not.toMatch(/SiteHeader|data-theme/);
  });

  it("stays fixed to the viewport while scrolling", () => {
    expect(rule(".site-header", global)).toMatch(/position:\s*fixed/);
  });

  it("keeps the e2e nav contract: desktop links, hamburger, mobile panel", () => {
    const header = read("src/components/SiteHeader.astro");
    expect(header).toMatch(/<nav\b/);
    expect(header).toMatch(/class="hidden[^"]*lg:flex/);
    expect(header).toMatch(/data-hamburger[^>]*lg:hidden/);
    expect(header).toMatch(/data-mobile-nav/);
  });

  it("links only to sections the home page has", () => {
    const header = read("src/components/SiteHeader.astro");
    const homeLinks = header.slice(header.indexOf("const homeLinks"), header.indexOf("const businessLinks"));
    const anchors = [...homeLinks.matchAll(/\$\{sectionBase\}#([\w-]+)/g)].map((m) => m[1]);
    expect(anchors.length).toBeGreaterThan(0);

    const page = read("src/pages/index.astro");
    const imported = [...page.matchAll(/from "~\/(components\/\w+\.astro)"/g)].map((m) => read(`src/${m[1]}`)).join("\n");
    expect(anchors.filter((id) => !imported.includes(`id="${id}"`))).toEqual([]);
  });

  it("points section links back to the home page when off the home page", () => {
    const header = read("src/components/SiteHeader.astro");
    expect(header).toMatch(/const sectionBase = isHome \? "" : "\/"/);
  });
});
