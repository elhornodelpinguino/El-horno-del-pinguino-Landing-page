import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, it, expect } from "vitest";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const css = read("src/styles/global.css"); // 404 page
const homeCss = read("src/styles/home.css"); // home and /negocios
const layout = read("src/layouts/BaseLayout.astro");
const sceneLayout = read("src/layouts/SceneLayout.astro");
const headers = read("public/_headers");
const csp = headers.match(/Content-Security-Policy:\s*(.+)/)?.[1] ?? "";

const directive = (name: string) =>
  csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";

// Fraunces + Poppins used to come from Google Fonts: a render-blocking
// stylesheet on another origin (~1 s of FCP on mobile) that the CSP also
// blocked as a preload. They are static files now.
describe("self-hosted fonts", () => {
  const facesOf = (sheet: string) => [...sheet.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
  const face = (family: string, weight: string, sheet = css) =>
    facesOf(sheet).find(
      (f) => new RegExp(`font-family:\\s*["']?${family}["']?`).test(f) && new RegExp(`font-weight:\\s*${weight}\\s*;`).test(f),
    );

  it("declares Fraunces (variable 600-900) and Poppins 500/600/700 with font-display swap", () => {
    for (const [family, weight] of [
      ["Fraunces", "600 900"],
      ["Poppins", "500"],
      ["Poppins", "600"],
      ["Poppins", "700"],
    ]) {
      const f = face(family, weight);
      expect(f, `${family} ${weight}`).toBeDefined();
      expect(f).toMatch(/font-display:\s*swap/);
      expect(f).toMatch(/format\("woff2"\)/);
    }
  });

  it("declares Bagel Fat One and Poppins 500/600/700 for the home and /negocios", () => {
    for (const weight of ["500", "600", "700"]) {
      const f = face("Poppins", weight, homeCss);
      expect(f, `Poppins ${weight}`).toBeDefined();
      expect(f).toMatch(/font-display:\s*swap/);
      expect(f).toMatch(/format\("woff2"\)/);
    }
    const display = facesOf(homeCss).find((f) => /"Bagel Fat One"/.test(f));
    expect(display).toBeDefined();
    expect(display).toMatch(/format\("woff2"\)/);
  });

  it.each([
    ["global.css", css],
    ["home.css", homeCss],
  ])("points every @font-face in %s at a woff2 that exists under public/fonts", (_, sheet) => {
    const urls = [...sheet.matchAll(/url\("?(\/fonts\/[^")]+\.woff2)"?\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThanOrEqual(4);
    expect(urls).toHaveLength(facesOf(sheet).length);
    for (const url of urls) {
      const file = path.join(root, "public", url);
      expect(existsSync(file), url).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1000);
    }
  });

  it("ships the OFL license next to the fonts", () => {
    expect(existsSync(path.join(root, "public/fonts/OFL-Fraunces.txt"))).toBe(true);
    expect(existsSync(path.join(root, "public/fonts/OFL-Poppins.txt"))).toBe(true);
    expect(existsSync(path.join(root, "public/fonts/OFL-BagelFatOne.txt"))).toBe(true);
  });

  it.each([
    ["BaseLayout", layout, css, ["fraunces", "poppins-latin-500"]],
    ["SceneLayout", sceneLayout, homeCss, ["bagel-fat-one", "poppins-latin-600"]],
  ])("%s preloads its first-paint fonts as crossorigin woff2", (_, source, sheet, expected) => {
    const preloads = [...source.matchAll(/<link[^>]*rel="preload"[^>]*>/g)].map((m) => m[0]);
    const fonts = preloads.filter((p) => /as="font"/.test(p));
    for (const name of expected) expect(fonts.some((p) => p.includes(name)), name).toBe(true);
    for (const p of fonts) {
      expect(p).toMatch(/type="font\/woff2"/);
      expect(p).toMatch(/crossorigin/);
      // A preload the stylesheet never asks for is a wasted download.
      expect(sheet).toContain(p.match(/href="([^"]+)"/)![1]);
    }
  });

  it("no longer talks to Google Fonts anywhere the browser can see", () => {
    for (const source of [layout, sceneLayout, css, homeCss, read("src/components/SiteHead.astro")]) {
      expect(source).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    }
    expect(headers).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it("CSP allows fonts from self only and keeps the rest of the policy intact", () => {
    expect(directive("font-src")).toBe("font-src 'self'");
    expect(directive("style-src")).toBe("style-src 'self' 'unsafe-inline'");
    expect(directive("img-src")).toContain("https://res.cloudinary.com");
    expect(directive("connect-src")).toContain("https://horno-product-admin.onrender.com");
  });

  it("caches the unhashed font files for a year", () => {
    expect(headers).toMatch(/\/fonts\/\*\s*\n\s+Cache-Control:\s*public, max-age=31536000, immutable/);
  });
});
