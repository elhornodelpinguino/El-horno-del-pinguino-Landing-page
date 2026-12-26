import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, it, expect } from "vitest";

import tailwindConfig from "../../tailwind.config.mjs";
import { contrastRatio } from "./brand-contrast.test";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const brand = (tailwindConfig as { theme: { extend: { colors: { horno: Record<string, string> } } } })
  .theme.extend.colors.horno;
const AA_NORMAL = 4.5;

type Rgb = [number, number, number];
const hex = (value: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
const toHex = ([r, g, b]: Rgb) =>
  "#" + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
const blend = (fg: Rgb, alpha: number, bg: Rgb): Rgb =>
  fg.map((c, i) => c * alpha + bg[i] * (1 - alpha)) as Rgb;

// The contrast of the home and /negocios palette is in brand-contrast.test.ts.
describe("accessible names", () => {
  // WCAG 2.5.3: someone who speaks the visible label must hit the control.
  it("start with the visible text wherever an aria-label replaces it", () => {
    const card = read("src/components/ProductCard.astro");
    expect(card).toMatch(/class="order-one"[^>]*aria-label=\{`Pedir \$\{product\.name\}`\}>Pedir<\/a>/);

    const row = read("src/components/BusinessSegmentRow.astro");
    expect(row).toMatch(/aria-label=\{`\$\{segment\.ctaLabel\}: \$\{segment\.title\}`\}>.*\{segment\.ctaLabel\}<\/a>/);
  });
});

describe("404 page buttons", () => {
  it("white CTA text on the brand magenta clears AA", () => {
    expect(contrastRatio("#ffffff", brand.magenta)).toBeGreaterThanOrEqual(AA_NORMAL);
    expect(contrastRatio("#ffffff", brand.magentaDeep)).toBeGreaterThanOrEqual(AA_NORMAL);
  });
});

describe("footer and heading structure", () => {
  const contact = read("src/components/Contact.astro");

  it("footer headings do not skip levels", () => {
    expect(contact).not.toMatch(/<h4\b/);
    expect(contact.match(/<h2\b/g)?.length).toBe(2);
  });

  // The copyright line (cream/50) scored 2.98:1 and "Síguenos" (cream/60)
  // 3.72:1 on the deep magenta. This footer is the 404 page's now.
  it("footer text, whatever its opacity, clears AA over the deep magenta", () => {
    const cream = hex(brand.cream);
    const deep = hex(brand.magentaDeep);
    const alphas = [...contact.matchAll(/text-horno-cream\/(\d+)/g)].map((m) => Number(m[1]) / 100);
    expect(alphas.length).toBeGreaterThan(0);
    for (const alpha of alphas) {
      const painted = toHex(blend(cream, alpha, deep));
      expect(contrastRatio(painted, brand.magentaDeep), `cream/${alpha * 100}`).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it("footer logo has intrinsic dimensions", () => {
    const logo = contact.match(/<img[^>]*logo-horizontal\.svg[^>]*>/)?.[0] ?? "";
    expect(logo).toMatch(/\bwidth="160"/);
    expect(logo).toMatch(/\bheight="40"/);
  });

  it.each([
    ["src/pages/index.astro", "HomeFooter"],
    ["src/pages/negocios.astro", "HomeFooter"],
    ["src/pages/404.astro", "Contact"],
  ])("%s renders the footer as a top-level landmark, outside <main>", (file, footer) => {
    const page = read(file);
    expect(read(`src/components/${footer}.astro`)).toMatch(/<footer\b/);
    expect(page).toMatch(new RegExp(`<${footer}\\b[^>]*/>`));
    expect(page.indexOf(`<${footer}`)).toBeGreaterThan(page.indexOf("</main>"));
  });
});

describe("internal links", () => {
  it("point to /negocios/ (the canonical form), not the redirecting /negocios", () => {
    for (const file of ["SiteHeader", "Hero", "HomeFooter", "BusinessBridge"].map((name) => `src/components/${name}.astro`)) {
      expect(read(file), file).not.toMatch(/href[:=]\s*["{]?"\/negocios"/);
      expect(read(file), file).toMatch(/\/negocios\//);
    }
  });
});
