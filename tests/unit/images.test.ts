import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, it, expect } from "vitest";

import { BUSINESS_STEP_EVIDENCE, BUSINESS_GALLERY, BUSINESS_PRODUCTS } from "~/lib/business-media";
import { BUSINESS_SEGMENTS } from "~/lib/business-segments";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("page art", () => {
  const css = ["global", "home", "negocios"].map((name) => read(`src/styles/${name}.css`)).join("\n");
  const markup = readdirSync(path.join(root, "src/components"))
    .filter((name) => name.endsWith(".astro"))
    .map((name) => read(`src/components/${name}`))
    .concat(read("src/pages/negocios.astro"))
    .join("\n");

  it("every penguin is a webp that exists (the PNGs were 4-5x heavier)", () => {
    const inCss = [...css.matchAll(/url\("?(\/penguin-[a-z-]+\.[a-z]+)"?\)/g)].map((m) => m[1]);
    const inMarkup = [...markup.matchAll(/"(\/penguin-[a-z-]+\.[a-z]+)"/g)].map((m) => m[1]);
    // The sprite sheet is pixel art: a PNG on purpose.
    const penguins = [...inCss, ...inMarkup].filter((url) => !url.includes("sprite"));
    expect(penguins.length).toBeGreaterThan(0);
    for (const url of penguins) {
      expect(url, url).toMatch(/\.webp$/);
      expect(existsSync(path.join(root, "public", url)), url).toBe(true);
    }
  });

  it("every /home/ image named in the styles and markup exists", () => {
    const urls = [...(css + markup).matchAll(/["(](\/home\/[a-z-]+\.webp)[")]/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(existsSync(path.join(root, "public", url)), url).toBe(true);
  });

  it("the 404 art uses the webp too", () => {
    expect(read("src/pages/404.astro")).toMatch(/src="\/penguin-chef-oven-transparent\.webp"/);
  });

  it("keeps the alpha channel", async () => {
    const meta = await sharp(path.join(root, "public/penguin-chef-question-bubble.webp")).metadata();
    expect(meta.hasAlpha).toBe(true);
  });
});

describe("real flavour photos", () => {
  const photos = read("src/components/RealPhotos.astro");

  it("declare the true pixel size of each file, so nothing shifts or stretches", async () => {
    const files = [...photos.matchAll(/file: "([a-z-]+)"/g)].map((m) => m[1]);
    expect(files).toHaveLength(3);
    const [, width, height] = photos.match(/<img[^>]*width="(\d+)" height="(\d+)"/) ?? [];
    for (const file of files) {
      const meta = await sharp(path.join(root, `public/home/${file}.webp`)).metadata();
      expect([meta.width, meta.height], file).toEqual([Number(width), Number(height)]);
    }
  });
});

describe("business photo sizes", () => {
  const all = [
    ...BUSINESS_STEP_EVIDENCE,
    ...BUSINESS_GALLERY,
    ...BUSINESS_PRODUCTS,
    ...BUSINESS_SEGMENTS.map((s) => s.media),
  ];

  // The page keeps 20px of gutter on each side below 640px, so `100vw`
  // over-asks by 40px; on a 412px phone at 1.75x that tipped the pick from the
  // 720w file to the 1200w one.
  it("subtract the mobile gutter instead of claiming the full viewport", () => {
    expect(all.length).toBeGreaterThan(0);
    for (const item of all) {
      expect(item.sizes, item.src).toMatch(/calc\(100vw - 40px\)\s*$/);
    }
  });
});
