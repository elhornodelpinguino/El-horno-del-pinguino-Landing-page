import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { fitWords } from "./fit-words.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

fitWords();
addEventListener("resize", fitWords);
gsap.registerPlugin(ScrollTrigger);

gsap.matchMedia().add("(prefers-reduced-motion: no-preference) and (min-height: 540px)", () => {
  const root = document.documentElement, stage = $(".stage"), scene = $(".scene"), canvas = $(".docenas"), ctx = canvas.getContext("2d");
  root.classList.add("live");
  fitWords();

  /* ---------- One donut, twelve, forty-eight: a camera that steps back over a tray ---------- */
  const KINDS = ["rosa", "choco", "turquesa", "crema"];
  const sprites = KINDS.map((kind) => {
    const image = new Image();
    image.src = `/home/mini-${kind}.webp`;
    return image;
  });
  const state = { land: 0, dozen: 0, all: 0, wave: 0 };
  let W, H, views, cells;

  function measure() {
    const dpr = Math.min(devicePixelRatio, 2), desk = innerWidth >= 900;
    W = scene.clientWidth; H = scene.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = "high";
    const [cols, rows, inCols, inRows] = desk ? [12, 4, 6, 2] : [8, 6, 4, 3];
    const x0 = (cols - inCols) / 2, y0 = Math.floor((rows - inRows) / 2);
    const first = [x0 + Math.floor(inCols / 2), y0 + Math.floor((inRows - 1) / 2)];
    const base = $(".word").offsetHeight, foot = $(".foot").offsetTop, tray = foot - base - (desk ? 26 : 22), mid = base + (desk ? 14 : 10) + tray / 2;
    const fit = (c, r) => Math.min((W - (desk ? 48 : 12)) / c, tray / (r * .92));
    const line = $(".line");
    const big = desk ? Math.min(W * .4, (H * .95 - base * .93) / .92) : Math.min(W * .74, (line.offsetTop - base * .95) / .92);
    // focus in tray cells, screen centre, cell width
    views = [
      { fx: first[0], fy: first[1], x: desk ? W * .66 : W * .5, y: base * .94 + big * .46, s: big },
      { fx: x0 + (inCols - 1) / 2, fy: y0 + (inRows - 1) / 2, x: W / 2, y: mid, s: fit(inCols, inRows) },
      { fx: (cols - 1) / 2, fy: (rows - 1) / 2, x: W / 2, y: mid, s: fit(cols, rows) },
    ];
    cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const inner = c >= x0 && c < x0 + inCols && r >= y0 && r < y0 + inRows, isFirst = c === first[0] && r === first[1];
      const from = inner ? views[0] : views[1];
      cells.push({ c, r, inner, isFirst, col: c / cols, kind: (c - first[0] + 2 * (r - first[1]) + 400) % 4, turn: ((c * 7 + r * 5) % 5 - 2) * .03, far: Math.hypot(c - from.fx, r - from.fy) });
    }
    for (const inner of [true, false]) {
      const group = cells.filter((x) => x.inner === inner), max = Math.max(...group.map((x) => x.far));
      group.forEach((x) => (x.wait = x.far / max));
    }
  }

  const back = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2; // lands a little over its size
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const [from, to, t] = state.all > 0 ? [views[1], views[2], state.all] : [views[0], views[1], state.dozen];
    const v = { fx: mix(from.fx, to.fx, t), fy: mix(from.fy, to.fy, t), x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), s: from.s * (to.s / from.s) ** t };
    for (const d of cells) {
      const p = d.isFirst ? state.land : clamp(((d.inner ? state.dozen : state.all) - .1 - d.wait * .45) / .4);
      const image = sprites[d.kind];
      if (p <= 0 || !image.naturalWidth) continue;
      const lift = Math.sin(Math.PI * clamp(state.wave * 1.9 - d.col * .9));
      const x = v.x + (d.c - v.fx) * v.s, y = v.y + (d.r - v.fy) * v.s * .92 - lift * v.s * .3 - (d.isFirst ? (1 - p) * H * .5 : 0);
      const size = v.s * .96 * (d.isFirst ? 1 : Math.max(0, back(p)));
      if (x < -size || x > W + size || y < -size || y > H + size) continue;
      const h = size * image.naturalHeight / image.naturalWidth;
      ctx.save();
      ctx.translate(x, y);
      const shade = ctx.createRadialGradient(0, 0, size * .2, 0, 0, size * .52);
      shade.addColorStop(0, "rgba(140,62,0,.62)"); shade.addColorStop(1, "rgba(140,62,0,0)");
      ctx.save(); ctx.translate(size * .02, h * .3 + lift * v.s * .3); ctx.scale(1, .5); ctx.fillStyle = shade; ctx.fillRect(-size, -size, size * 2, size * 2); ctx.restore();
      ctx.rotate(d.isFirst ? (1 - p) * -.7 : d.turn + (1 - p) * .9);
      ctx.drawImage(image, -size / 2, -h / 2, size, h);
      ctx.restore();
    }
  }
  measure();
  Promise.all(sprites.map((x) => x.decode().catch(() => {}))).then(() => {
    gsap.to(state, { land: 1, duration: 1, ease: "bounce.out", onUpdate: draw });
    document.body.classList.add("ready");
  });

  const grow = { scaleY: 1, scaleX: 1, duration: .16, stagger: .015, ease: "back.out(1.7)" }, flat = { scaleY: 0, scaleX: 1.12 };
  const sink = { ...flat, duration: .12, stagger: .01, ease: "power2.in" };
  gsap.set(".w0 i", { scaleX: 1, scaleY: 1 }); // the CSS entrance starts at scale 0: do not take that as the base
  const tl = gsap.timeline({
    defaults: { ease: "none" }, onUpdate: draw,
    scrollTrigger: { trigger: stage, start: "top top", end: () => "+=" + stage.clientHeight * 2.6, pin: true, scrub: .35, invalidateOnRefresh: true, onRefreshInit: () => { fitWords(); measure(); }, onRefresh: draw },
  });
  tl.fromTo(".tu, .line", { autoAlpha: 1 }, { autoAlpha: 0, duration: .1 }, .06)
    .fromTo(".w0 i", { scaleY: 1, scaleX: 1 }, sink, .1)
    .to(state, { dozen: 1, duration: .6, ease: "sine.inOut" }, .1)
    .fromTo(".s12 i", flat, grow, .5)
    .fromTo(".s12 i", { scaleY: 1, scaleX: 1 }, { ...sink, immediateRender: false }, .98)
    .to(state, { all: 1, duration: .7, ease: "sine.inOut" }, .9)
    .fromTo(".s48 i", flat, grow, 1.2)
    .fromTo(".s48 i", { scaleY: 1, scaleX: 1 }, { ...sink, immediateRender: false }, 1.85)
    .fromTo(".sfin i", flat, grow, 2.02)
    .to(state, { wave: 1, duration: .55 }, 1.9)
    .to({}, { duration: .2 });

  const REST = { opacity: 1, scaleX: 1, scaleY: 1, clipPath: "inset(0% 0% 0% 0% round 20px)" };
  /* ---------- The rest: each section arrives once, with one idea of its own ---------- */
  const arrive = (trigger, start = "top 72%") => {
    const tl = gsap.timeline({ scrollTrigger: { trigger, start, toggleActions: "play none none reverse" } });
    // Start states are set apart: a from() inside the timeline is undone when ScrollTrigger refreshes, and the element flashes.
    // They use opacity, not visibility, so links stay in the Tab order.
    tl.enter = (targets, { duration, ease, stagger = 0, ...start }, at) => {
      gsap.set(targets, start);
      const end = Object.fromEntries(Object.keys(start).filter((k) => k !== "transformOrigin").map((k) => [k, REST[k] ?? 0]));
      return tl.to(targets, { ...end, duration, ease, stagger }, at);
    };
    return tl;
  };
  $$(".neg .big").forEach((title) => arrive(title, "top 88%").enter(title, { yPercent: 40, opacity: 0, duration: .6, ease: "power3.out" }));
  $$(".neg .lead, .seg ul, .seg .cta, .cierre .cta").forEach((el) => arrive(el, "top 94%").enter(el, { y: 26, opacity: 0, duration: .5, ease: "power2.out" }));

  const proof = arrive(".numeros", "top 75%");
  $$("[data-count]").forEach((el) => {
    const n = { v: 0 }, goal = +el.dataset.count, sign = el.textContent.startsWith("+") ? "+" : "";
    proof.to(n, { v: goal, duration: 1.1, ease: "power2.out", onUpdate: () => (el.textContent = sign + Math.round(n.v)) }, 0);
  });
  proof.enter(".numeros img", { yPercent: 100, duration: .6, ease: "back.out(1.5)" }, .1);

  $$(".como li").forEach((step, i) => {
    const wait = innerWidth < 900 ? 0 : i * .12;
    arrive(step, "top 84%")
      .enter($("b", step), { ...flat, transformOrigin: "50% 100%", duration: .55, ease: "back.out(1.8)" }, wait)
      .enter($("div", step), { y: 20, opacity: 0, duration: .45 }, wait + .1)
      .enter($("img", step), { clipPath: "inset(100% 0% 0% 0% round 20px)", duration: .8, ease: "power3.inOut" }, wait + .1)
      .enter($("figcaption", step), { opacity: 0, duration: .3 }, wait + .7);
  });
  $$(".seg").forEach((seg) => arrive(seg, "top 55%")
    .enter($("figure img", seg), { clipPath: "inset(0% 0% 0% 100% round 20px)", duration: .8, ease: "power3.inOut" })
    .enter($(".seg-pingu", seg), { yPercent: 60, scaleY: .2, opacity: 0, transformOrigin: "50% 100%", duration: .55, ease: "back.out(1.8)" }, .45));
  $$(".galeria figure, .negocios-product-block").forEach((f, i) => arrive(f, "top 84%")
    .enter($("img", f), { clipPath: i % 2 ? "inset(0% 0% 100% 0% round 20px)" : "inset(100% 0% 0% 0% round 20px)", duration: .85, ease: "power3.inOut" })
    .enter($$("figcaption, h3, p", f), { y: 18, opacity: 0, duration: .4, stagger: .08 }, .55));
  arrive(".pilas", "top 78%").enter(".pilas img", { y: -420, rotation: (i) => (i % 2 ? 50 : -50), opacity: 0, duration: .7, stagger: .055, ease: "bounce.out" });
  arrive(".cierre", "top 60%").enter(".cierre > img", { x: () => innerWidth * .5, duration: 1, ease: "power2.out" })
    .to(".cierre > img", { keyframes: { y: [0, -14, 0, -14, 0] }, duration: 1, ease: "none" }, 0);

  return () => root.classList.remove("live");
});
