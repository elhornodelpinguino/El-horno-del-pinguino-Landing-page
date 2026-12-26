// Scroll-scrubbed 3D film. One eased scroll value `s` (in screens) drives film time, colours and every line.
// Engine idea from the MotionSites "Emberbun" scroll story (MIT); frames are our own Blender render.
(() => {
  const N = 150, $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
  const film = $('#film'), stage = $('.stage'), cv = $('canvas'), cx = cv.getContext('2d'), nav = $('.nav'), shadow = $('.shadow');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dir = innerWidth * Math.min(devicePixelRatio, 2) > 900 ? 'l' : 's';
  // screens -> film time: flat where people read, steep between
  const MAP = [[0, .12], [.8, .165], [1.3, .18], [2, .295], [2.45, .312], [3, .368], [3.6, .41], [4.3, .555], [4.7, .585], [5.3, .665], [5.8, .73], [6.5, .81], [7.1, .93], [7.5, 1], [99, 1]];
  const lines = $$('[data-in]').map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out }));
  const blobs = Array(N), bmp = new Map(), busy = new Set();
  const clamp = (x) => Math.min(1, Math.max(0, x)), seg = (v, a, b) => clamp((v - a) / (b - a)), smooth = (x) => x * x * (3 - 2 * x), out = (x) => 1 - (1 - x) ** 3;
  const at = (s) => { let i = 1; while (MAP[i][0] < s) i++; const [a, u] = MAP[i - 1], [b, v] = MAP[i]; return u + (v - u) * clamp((s - a) / (b - a)); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const blend = (a, b, k) => `rgb(${hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * k))})`;

  let frame = 0, last = -1;
  function bitmap(i) {
    if (bmp.has(i)) return bmp.get(i);
    if (blobs[i] && !busy.has(i)) {
      busy.add(i);
      createImageBitmap(blobs[i]).then((b) => {
        bmp.set(i, b); busy.delete(i); last = -1;
        if (bmp.size > 26) [...bmp.keys()].sort((p, q) => Math.abs(q - frame) - Math.abs(p - frame)).slice(0, bmp.size - 26).forEach((k) => { bmp.get(k).close(); bmp.delete(k); });
      });
    }
  }
  function draw(t) {
    const px = Math.min(1100, Math.round(cv.clientWidth * Math.min(devicePixelRatio, 2)));
    if (cv.width !== px) { cv.width = cv.height = px; last = -1; }
    const i = Math.round(t * (N - 1)), way = i >= frame ? 1 : -1; frame = i;
    for (let n = 1; n <= 7; n++) if (i + n * way >= 0 && i + n * way < N) bitmap(i + n * way);
    let b = bitmap(i);
    for (let n = 1; !b && n < N; n++) b = bmp.get(i - n) || bmp.get(i + n);
    if (b && (last !== i)) { cx.clearRect(0, 0, px, px); cx.drawImage(b, 0, 0, px, px); last = bmp.has(i) ? i : -1; }
  }

  function render(s, intro) {
    const t = s < .01 ? .12 * intro : at(s);
    draw(t);
    const k = smooth(seg(t, .47, .60));
    stage.style.setProperty('--ground', blend('#F7A8C4', '#A81452', k));
    const past = film.getBoundingClientRect().bottom - 60, dark = k > .5;
    nav.style.setProperty('--ink', dark ? '#FFF1E0' : '#A81452'); nav.style.setProperty('--ink-2', dark ? '#F9A550' : '#2A1210');
    stage.style.setProperty('--ink', k > .5 ? '#F7A8C4' : '#A81452');
    // desktop: the product trades sides with the words
    if (innerWidth > 820) { let x = 70; for (const [a, b, to] of [[.9, 1.6, 30], [2.3, 2.95, 71], [3.75, 4.4, 29], [6.35, 6.95, 71]]) x += (to - x) * smooth(seg(s, a, b)); stage.style.setProperty('--cx', x.toFixed(2) + '%'); } else stage.style.removeProperty('--cx');
    const big = smooth(seg(t, .8, 1)); shadow.style.setProperty('--sy', big * 38 + '%'); shadow.style.setProperty('--sk', 1 + .28 * big);
    document.body.classList.toggle('past', past < 0); document.body.classList.toggle('asking', $('#pedir').getBoundingClientRect().top < innerHeight * .55);
    shadow.style.opacity = smooth(seg(t, .46, .58));
    for (const { el, a, b } of lines) {
      const i = out(seg(s, a, a + .35)), o = smooth(seg(s, b - .3, b));
      el.style.opacity = a < 0 ? 1 - o : i * (1 - o);
      el.style.transform = `translateY(${((1 - (a < 0 ? 1 : i)) * 14 - o * 10).toFixed(2)}vh)`;
      el.style.visibility = el.style.opacity < .01 ? 'hidden' : 'visible';
    }
  }

  let s = 0, prev = 0, born = 0;
  const goal = () => Math.max(0, -film.getBoundingClientRect().top / innerHeight);
  function tick(now) {
    const dt = Math.min(64, now - prev); prev = now; const g = goal();
    s += (g - s) * (1 - Math.exp(-dt / 110)); if (Math.abs(g - s) < .0005) s = g;
    render(s, out(clamp((now - born) / 1500))); requestAnimationFrame(tick);
  }
  const get = async (i) => { const r = await fetch(`frames/${dir}/f${String(i).padStart(3, '0')}.webp`); if (!r.ok) throw Error(r.status); blobs[i] = await r.blob(); };

  async function start() {
    if (still) { await get(N - 1); const b = await createImageBitmap(blobs[N - 1]); cv.width = cv.height = 1100; cx.drawImage(b, 0, 0, 1100, 1100); document.body.classList.add('ready'); return; }
    // first the opening and a coarse pass over the whole film, then the rest behind the scenes
    const first = [...Array(26).keys(), ...Array.from({ length: 21 }, (_, k) => 26 + k * 6)].filter((i) => i < N), rest = [...Array(N).keys()].filter((i) => !first.includes(i));
    let n = 0; const run = async (list, on) => { const q = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { await get(q.shift()).catch(() => {}); on && on(); } })); };
    await run(first, () => $('.load').style.setProperty('--p', ++n / first.length));
    await document.fonts.ready; s = goal(); document.body.classList.add('ready'); born = prev = performance.now(); requestAnimationFrame(tick); run(rest);
  }
  start();
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const y = a.hash === '#inicio' ? 0 : $(a.hash).getBoundingClientRect().top + scrollY; scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); }));
})();
