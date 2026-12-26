import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { fitWords } from "./fit-words.js";
import { ScrollFilm } from "./scroll-film.js";

(async () => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const stage = $('.stage');
  const layers = $$('.layer');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  fitWords();
  addEventListener('resize', fitWords);

  new IntersectionObserver(([e]) => stage.classList.toggle('is-off', !e.isIntersecting)).observe($('.pingu'));

  if (!(await ScrollFilm.supported())) return; // without it the page stays still and complete
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference) and (min-height: 540px)', () => {
    const root = document.documentElement;
    root.classList.add('live');

    /* ---------- Glaze ---------- */
    // Per drip: centre x, half width (share of W), length (share of H), start delay, gravity, join offset
    const WIDE = [
      [.035, .030, .20, .10, 1.6, .02], [.140, .044, .44, .00, 1.3, .05], [.245, .026, .15, .22, 2.0, .01],
      [.352, .049, .34, .06, 1.5, .04], [.470, .031, .52, .12, 1.8, .03], [.580, .042, .19, .02, 1.3, .00],
      [.690, .027, .38, .18, 2.1, .03], [.808, .050, .27, .05, 1.4, .06], [.940, .034, .47, .09, 1.7, .02]
    ];
    const NARROW = [
      [.050, .052, .16, .10, 1.6, .01], [.200, .060, .34, .00, 1.3, .03], [.350, .042, .12, .20, 2.0, .00],
      [.505, .066, .26, .05, 1.5, .03], [.665, .046, .40, .12, 1.8, .01], [.805, .056, .15, .03, 1.3, .02],
      [.955, .048, .30, .14, 1.9, .00]
    ];
    const mirror = (a) => a.map(([x, ...r]) => [1 - x, ...r]).reverse();
    const NS = 'http://www.w3.org/2000/svg';
    const svg = $('.glaze');
    svg.innerHTML = `<defs>
      <clipPath id="gz-clip"><path/></clipPath>
      <linearGradient id="gz-fill" gradientUnits="userSpaceOnUse" x1="0" x2="0"><stop offset="0" stop-opacity="0"/><stop offset=".75"/><stop offset="1"/></linearGradient>
    </defs>
    <path class="cast"/><path class="body" fill="url(#gz-fill)"/>
    <g clip-path="url(#gz-clip)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="lip2"/><path class="lip"/><path class="rim"/><g class="shine" stroke="#fff"></g></g>`;
    const el = (c) => $(c, svg);
    const clipP = $('#gz-clip path', svg), grad = $('#gz-fill', svg), shine = el('.shine');
    const parts = { cast: el('.cast'), body: el('.body'), lip: el('.lip'), lip2: el('.lip2'), rim: el('.rim') };
    const marks = WIDE.map(() => {
      const a = document.createElementNS(NS, 'path'), b = document.createElementNS(NS, 'path');
      a.setAttribute('opacity', '.78'); b.setAttribute('opacity', '.9');
      shine.append(a, b);
      return [a, b];
    });
    const SKIN = [ // colours of the glaze that covers scene 2, then scene 3
      { fill: '#A81452', dark: '#5E0227', rim: '#F58AB4', cast: '#06145C' },
      { fill: '#FFB81C', dark: '#C46A00', rim: '#FFE9A8', cast: '#4E0220' }
    ];
    let W, H, drips, skin = -1;
    const measure = () => { W = stage.clientWidth; H = stage.clientHeight; drips = W < 700 ? NARROW : WIDE; };
    measure();
    const f = (n) => n.toFixed(1);

    function geometry(p, k) {
      const set = k ? mirror(drips) : drips;
      const gapMax = W * .06;
      const base = -gapMax - 40 + p * (H * 1.24 + gapMax + 40);
      let d = '', px = -30, py = base;
      const info = set.map(([x, w, L, delay, grav, off]) => {
        const cx = x * W, r = w * W;
        const g = clamp((p - delay * .5) / .72, 0, 1);
        const len = r * 1.5 + L * H * Math.pow(g, grav);
        const neck = r * (1 - .24 * g * clamp(L * 2.4, .3, 1));
        const y0 = base + off * H, yb = y0 + len - r;
        const lift = Math.max(6, (cx - neck - px) * .62);
        d += `C${f(px)} ${f(py - lift)} ${f(cx - neck)} ${f(y0 - lift)} ${f(cx - neck)} ${f(y0)}`
          + `C${f(cx - neck)} ${f(y0 + (yb - y0) * .6)} ${f(cx - r)} ${f(y0 + (yb - y0) * .55)} ${f(cx - r)} ${f(yb)}`
          + `C${f(cx - r)} ${f(yb + r * 1.33)} ${f(cx + r)} ${f(yb + r * 1.33)} ${f(cx + r)} ${f(yb)}`
          + `C${f(cx + r)} ${f(y0 + (yb - y0) * .55)} ${f(cx + neck)} ${f(y0 + (yb - y0) * .6)} ${f(cx + neck)} ${f(y0)}`;
        px = cx + neck; py = y0;
        return { cx, r, y0, yb, len };
      });
      d += `C${f(px)} ${f(py - 20)} ${W + 30} ${f(base - 20)} ${W + 30} ${f(base)}`;
      return { edge: `M-30 ${f(base)}${d}`, base, info };
    }

    function pour(k, p) {
      const layer = layers[k + 1];
      if (p <= 0 || p >= 1) {
        layer.style.clipPath = p <= 0 ? 'inset(0 0 100% 0)' : 'none';
        return false;
      }
      const { edge, base, info } = geometry(p, k);
      layer.style.clipPath = `path("${edge}L${W + 30} -400L-30 -400Z")`;
      const band = H * .2, top = base - band;
      const solid = `${edge}L${W + 30} ${f(top)}L-30 ${f(top)}Z`;
      clipP.setAttribute('d', solid);
      parts.body.setAttribute('d', solid);
      grad.setAttribute('y1', f(top)); grad.setAttribute('y2', f(base));
      parts.cast.setAttribute('d', `${edge}L${W + 30} ${f(base - 60)}L-30 ${f(base - 60)}Z`);
      ['lip', 'lip2', 'rim'].forEach((n) => parts[n].setAttribute('d', edge));
      const u = W < 700 ? .62 : 1;
      if (skin !== k + '-' + u) {
        skin = k + '-' + u;
        const s = SKIN[k], set = (n, a) => Object.entries(a).forEach(([q, v]) => parts[n].setAttribute(q, v));
        $$('stop', grad).forEach((x) => x.setAttribute('stop-color', s.fill));
        set('cast', { fill: s.cast, opacity: .3, transform: `translate(${6 * u} ${16 * u})` });
        set('lip2', { stroke: s.dark, 'stroke-width': 44 * u, opacity: .2, transform: `translate(${7 * u} ${2 * u})` });
        set('lip', { stroke: s.dark, 'stroke-width': 18 * u, opacity: .5, transform: `translate(${3 * u} ${1 * u})` });
        set('rim', { stroke: s.rim, 'stroke-width': 4 * u, opacity: .95, transform: `translate(0 ${-13 * u})` });
      }
      marks.forEach(([a, b], i) => {
        const q = info[i];
        a.style.display = b.style.display = q ? '' : 'none';
        if (!q) return;
        const x = q.cx - q.r * .5, bottom = q.yb + q.r * .1, h = Math.min(q.len * .5, H * .16);
        a.setAttribute('d', `M${f(x + q.r * .1)} ${f(bottom - h)}C${f(x + q.r * .08)} ${f(bottom - h * .5)} ${f(x)} ${f(bottom - h * .4)} ${f(x)} ${f(bottom)}`);
        a.setAttribute('stroke-width', f(q.r * .17));
        b.setAttribute('d', `M${f(x + q.r * .1)} ${f(bottom + q.r * .36)}l${f(q.r * .1)} ${f(q.r * .1)}`);
        b.setAttribute('stroke-width', f(q.r * .17));
      });
      return true;
    }

    /* ---------- Films: a cookie, a strawberry and a passion fruit become each cake (design/antojo-motion/3d/film04.py, played by scroll-film.js) ---------- */
    const size = innerWidth * Math.min(devicePixelRatio, 2) > 900 ? 1080 : 800;
    const halt = new AbortController(), OPEN = .12; // the opening turn belongs to the first film only
    const acts = [['oreo', 0], ['frutos', OPEN], ['maracuya', OPEN]].map(([name, from], i) => {
      const cv = $('.film canvas', layers[i]), box = $('.cake', layers[i]);
      const film = new ScrollFilm(cv, (u) => box.style.setProperty('--set', clamp((from + (1 - from) * u - .74) / .16, 0, 1).toFixed(2)));
      return { name, from, cv, film, t: OPEN, get u() { return (Math.max(this.t, from) - from) / (1 - from); } };
    });
    // Where the object is inside the square frame when its film opens and when it ends: top, bottom, width
    const BOX = [[.249, .767, .52, .213, .718], [.169, .785, .79, .288, .718], [.195, .764, .58, .335, .718]];
    const OPENING = acts.map(() => ({ s: 1, y: 0 }));
    // The word keeps its own space: the object only touches its feet, and ends above the sentence.
    function stageCakes() {
      layers.forEach((l, i) => {
        const scene = $('.scene', l), h = scene.clientHeight, wide = innerWidth >= 900, word = $('.word.w4', l) || $('.word', l);
        const base = word.offsetHeight, top = base - (base - (wide ? 100 : 82)) * .13, floor = wide ? h * .94 : $('.line', l).offsetTop - 4;
        const [t0, b0, w0, t1, b1] = BOX[i], side = Math.min(1.776 * .47 * innerWidth * (wide ? 1 : 2), (floor - top) / (b1 - t1));
        scene.style.setProperty('--cake-w', side / 1.776 + 'px');
        scene.style.setProperty('--cake-top', top - side * t1 + side / 1.776 * .509 + 'px');
        const s = Math.min((floor - top) / (side * (b0 - t0)), innerWidth * (wide ? .56 : .98) / (side * w0));
        OPENING[i] = { s, y: side * t1 - s * side * t0 };
      });
    }
    stageCakes();
    const intro = { t: 0 };
    (async () => { // one after the other: what is on screen first gets the whole connection
      for (const a of acts) {
        const got = a.film.load(`/home/films/${a.name}-${size}.v1.bin`, halt.signal).catch(() => { if (!halt.signal.aborted) a.cv.parentElement.classList.add('still'); });
        if (a === acts[0]) {
          const started = setInterval(() => {
            if (a.film.data.length < 45) return;
            clearInterval(started);
            gsap.to(intro, { t: OPEN, duration: 1.5, ease: 'power2.out', onUpdate: render });
          }, 60);
          halt.signal.addEventListener('abort', () => clearInterval(started));
        }
        await got;
        if (halt.signal.aborted) return;
        render();
        document.body.classList.add('ready');
        if (a === acts[0] && !scrollY) await new Promise((go) => addEventListener('scroll', go, { once: true })); // who never scrolls never pays for the other two
      }
    })();

    /* ---------- Pinned timeline: film, pour, film, pour, film ---------- */
    const s1 = { p: 0 }, s2 = { p: 0 };
    const P1 = 3.9, SPAN = 3.6, P2 = P1 + SPAN, TOTAL = P2 + SPAN; // in screens; P1 and P2 are where the glaze starts to pour
    const REST = [0, P1 + 1, P2 + 1];
    let active = 0, broke = false;
    const hop = gsap.timeline({ paused: true })
      .to('.hop', { y: () => (W < 700 ? -30 : -52), duration: .22, ease: 'power2.out' })
      .to('.hop', { y: 0, duration: .24, ease: 'power2.in' })
      .to('.hop', { y: () => (W < 700 ? -9 : -14), duration: .11, ease: 'power2.out' })
      .to('.hop', { y: 0, duration: .12, ease: 'power2.in' });

    function render() {
      const a = pour(0, s1.p), b = pour(1, s2.p);
      svg.style.visibility = a || b ? 'visible' : 'hidden';
      const now = s2.p > .5 ? 2 : s1.p > .5 ? 1 : 0;
      if (now !== active) { active = now; stage.dataset.active = now; hop.restart(); }
      acts.forEach((x, i) => {
        // a film wakes up a little before its glaze pours and sleeps once it is covered
        x.film.active(i === 0 ? s1.p < 1 : i === 1 ? acts[0].t > .9 && s2.p < 1 : acts[1].t > .9);
        x.film.seek(i === 0 && x.t <= OPEN ? intro.t : x.u);
      });
      const cracked = acts[active].t > .32;
      if (broke !== cracked) { broke = cracked; if (broke) hop.restart(); }
    }

    const tl = gsap.timeline({
      defaults: { ease: 'none' }, onUpdate: render,
      scrollTrigger: {
        trigger: stage, start: 'top top', end: () => '+=' + H * TOTAL, pin: true, scrub: .35,
        invalidateOnRefresh: true, onRefreshInit: () => { measure(); fitWords(); stageCakes(); }, onRefresh: () => render()
      }
    });
    gsap.set('.hook .w0 i', { scaleX: 1, scaleY: 1 }); // the CSS entrance starts at scale 0: do not let GSAP take that as the base

    // One act: its words and its film. map is [screens, film time]: slow where there is something to look at
    function act(i, map, words, line, lineAt, settle) {
      const t = gsap.timeline({ defaults: { ease: 'none' } }), root = layers[i];
      map.reduce((from, [at, v]) => { t.to(acts[i], { t: v, duration: at - from }, from); return at; }, 0);
      t.fromTo(acts[i].cv, { scale: () => OPENING[i].s, y: () => OPENING[i].y, transformOrigin: '50% 0%' }, { scale: 1, y: 0, duration: 1, ease: 'sine.inOut' }, settle);
      words.forEach(([w, enter, leave]) => {
        const l = $$(`${w} i`, root);
        if (enter !== null) t.fromTo(l, { scaleY: 0, scaleX: 1.12 }, { scaleY: 1, scaleX: 1, duration: .3, stagger: .03, ease: 'back.out(1.7)' }, enter);
        if (leave) t.fromTo(l, { scaleY: 1, scaleX: 1 }, { immediateRender: false, scaleY: 0, scaleX: 1.12, duration: .22, stagger: .02, ease: 'power2.in' }, leave);
      });
      t.fromTo($(line, root), { clipPath: 'inset(-20% 100% -20% -5%)' }, { clipPath: 'inset(-20% -5% -20% -5%)', duration: .4 }, lineAt);
      return t;
    }
    const first = act(0, [[.35, .165], [.95, .30], [1.2, .315], [1.6, .40], [1.95, .45], [2.45, .56], [2.75, .61], [3.3, .74], [3.6, .80], [4.05, .97], [4.2, 1]],
      [['.w0', null, .28], ['.w1', .55, .98], ['.w2', 1.2, 1.82], ['.w3', 2.2, 3.05], ['.w4', 3.4]], '.b', 3.8, 2.3);
    first.fromTo('.hook .tu, .hook .a, .hook .foot p', { autoAlpha: 1 }, { immediateRender: false, autoAlpha: 0, duration: .22 }, .2);
    tl.add(first.timeScale(1.17), 0);
    const FLAVOUR = [[.12, .15], [.5, .30], [.65, .315], [1, .40], [1.25, .46], [1.6, .60], [1.9, .74], [2.35, .94], [2.5, 1]];
    [[1, s1, P1], [2, s2, P2]].forEach(([i, s, at]) => {
      tl.to(s, { p: 1, duration: 1, ease: 'sine.inOut' }, at);
      tl.from($$('.w1 i', layers[i]), { scaleY: .35, scaleX: 1.08, duration: .42, stagger: .03, ease: 'back.out(1.6)' }, at + .17);
      tl.add(act(i, FLAVOUR, [['.w1', null, .3], ['.w2', .62, 1.1], ['.w4', 1.55]], '.line', 2, 1.1), at + .95);
    });
    tl.set({}, {}, TOTAL);
    render();

    /* ---------- Links and keyboard inside the pinned stage ---------- */
    const go = (i) => {
      const st = tl.scrollTrigger;
      scrollTo({ top: st.start + (st.end - st.start) * (i ? REST[i] / TOTAL : 0), behavior: 'smooth' });
    };
    const off = new AbortController();
    const on = (t, e, fn) => t.addEventListener(e, fn, { signal: off.signal });
    $$('[data-go]').forEach((a) => on(a, 'click', (e) => { e.preventDefault(); go(+a.dataset.go); }));
    $$('a[href="#inicio"]').forEach((a) => on(a, 'click', (e) => { e.preventDefault(); go(0); }));
    // sections below the stage: jump, instead of playing three films on the way
    $$('.nav-real a[href^="#"]:not([data-go]):not(.mark)').forEach((a) => on(a, 'click', (e) => { e.preventDefault(); $(a.hash).scrollIntoView({ behavior: 'instant' }); history.replaceState(null, '', a.hash); }));
    layers.forEach((l, i) => on(l, 'focusin', (e) => { if (i !== active && e.target.matches(':focus-visible')) go(i); }));

    /* ---------- The rest of the page: each block arrives once, with one idea of its own ----------
       Entrances use opacity, not autoAlpha: visibility:hidden would take links out of the Tab order. */
    const arrive = (el, start = 'top 62%') => gsap.timeline({ scrollTrigger: { trigger: el, start, toggleActions: 'play none none reverse' } });
    const grow = { scaleY: 0, scaleX: 1.12, transformOrigin: '50% 100%', duration: .6, ease: 'back.out(1.7)' };
    const phone = innerWidth < 900;

    arrive('.fotos', 'top 70%').from('.fotos h2', { yPercent: 60, opacity: 0, duration: .6, ease: 'power3.out' }).from('.fotos p', { y: 24, opacity: 0, duration: .5 }, .15);
    $$('.fila figure').forEach((f, i) => arrive(f, 'top 82%')
      .from($('img', f), { clipPath: 'inset(100% 0% 0% 0% round 20px)', duration: .8, ease: 'power3.inOut' }, phone ? 0 : i * .12)
      .from($('figcaption', f), { y: 18, opacity: 0, duration: .4 }, '-=.25'));

    ScrollTrigger.create({ trigger: '.more', start: 'top bottom', end: 'bottom top', toggleClass: 'is-in' });
    arrive('.more', 'top 70%').from('.more-title span', { yPercent: 105, duration: .7, stagger: .12, ease: 'power4.out' });

    // Walnut cake: it lands, and walnuts fall around it
    const nuts = $$('.nut');
    const NUT = [[4, 24], [17, 78], [30, 90], [47, 94], [63, 90], [78, 80], [90, 30], [96, 66], [-4, 64]]; // rest, % of the picture
    nuts.forEach((n, i) => gsap.set(n, { left: NUT[i][0] + '%', top: NUT[i][1] + '%', rotation: i * 67, scale: .7 + (i * 37 % 10) / 18 }));
    arrive('.b-nuez', 'top 45%')
      .from('.b-nuez .pic img', { y: -120, opacity: 0, duration: .5, ease: 'power2.in' })
      .fromTo('.b-nuez .pic img', { scaleY: .9, scaleX: 1.04, transformOrigin: '50% 100%' }, { scaleY: 1, scaleX: 1, duration: .6, ease: 'elastic.out(1,.45)' }, .5)
      .from(nuts, { y: -520, rotation: '-=260', duration: .85, stagger: .07, ease: 'bounce.out' }, .45)
      .from(nuts, { opacity: 0, duration: .1, stagger: .07 }, .45);

    // Party cake: rises, gets its topper, and the butterflies come
    const FLY = [[-9, 36, -22], [88, 12, 20], [70, 52, -10]];
    const flies = $$('.fly');
    flies.forEach((x, i) => gsap.set(x, { left: FLY[i][0] + '%', top: FLY[i][1] + '%', rotation: FLY[i][2], scale: [.85, 1, .7][i] }));
    arrive('.b-fiesta', phone ? 'top 45%' : 'top 65%')
      .from('.b-fiesta .base', { scaleY: .2, opacity: 0, transformOrigin: '50% 100%', duration: .7, ease: 'back.out(1.6)' })
      .from('.b-fiesta .topper', { y: -260, opacity: 0, duration: .45, ease: 'power2.in' }, .5)
      .fromTo('.b-fiesta .topper', { rotation: 7 }, { rotation: 0, duration: 1.2, ease: 'elastic.out(1.2,.25)' }, .95)
      .from(flies, { x: (i) => [-260, 300, 240][i], y: (i) => [160, -200, 260][i], opacity: 0, duration: 1.5, stagger: .18, ease: 'power2.out' }, .8);
    flies.forEach((x, i) => $$('b', x).length && gsap.to(x, { yPercent: 22, xPercent: i % 2 ? 14 : -14, duration: 1.7 + i * .4, ease: 'sine.inOut', yoyo: true, repeat: -1, paused: true, id: 'fly' + i }));
    ScrollTrigger.create({ trigger: '.b-fiesta', start: 'top bottom', end: 'bottom top', onToggle: (st) => flies.forEach((x, i) => gsap.getById('fly' + i)?.paused(!st.isActive)) });

    // Donuts: the two in front drop, the two behind pop out from under them
    arrive('.b-donas', phone ? 'top 55%' : 'top 65%')
      .from('.d-lazo', { yPercent: -70, xPercent: -30, rotation: -70, opacity: 0, transformOrigin: '22% 50%', duration: .8, ease: 'back.out(1.4)' })
      .from('.d-oreo', { yPercent: -80, xPercent: 20, rotation: 80, opacity: 0, transformOrigin: '63% 73%', duration: .8, ease: 'back.out(1.4)' }, .14)
      .from('.d-perlas', { xPercent: -9, yPercent: 24, scale: .7, opacity: 0, transformOrigin: '44% 22%', duration: .6, ease: 'back.out(1.9)' }, .62)
      .from('.d-uno', { xPercent: -10, yPercent: 24, scale: .7, opacity: 0, transformOrigin: '81% 41%', duration: .6, ease: 'back.out(1.9)' }, .74)
      .from('.b-donas .pic', { '--soft': 0, duration: .5 }, .4);
    $$('.block .txt').forEach((t) => arrive(t.parentElement, 'top 55%').from(t.children, { y: 26, opacity: 0, duration: .5, stagger: .1, ease: 'power2.out' }, .1));

    // Catalogue, steps, questions, businesses: each group comes up in order
    ScrollTrigger.batch('[data-rise]', { start: 'top 88%', once: true, onEnter: (els) => gsap.fromTo(els, { y: 44, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .08, ease: 'back.out(1.3)', overwrite: true }) });
    gsap.set('[data-rise]', { opacity: 0 });

    // Order: the question rises like dough and the penguin runs in with the box
    arrive('.order', 'top 60%').from('.up', { ...grow, stagger: .12 })
      .from('.courier', { x: () => innerWidth * .7, duration: 1.1, ease: 'power2.out' }, .2)
      .to('.courier', { keyframes: { y: [0, -14, 0, -14, 0, -14, 0] }, duration: 1.1, ease: 'none' }, .2)
      .from('.order-txt > :not(.sentence)', { y: 24, opacity: 0, duration: .5, stagger: .12 }, .7);

    if (matchMedia('(hover:hover) and (pointer:fine) and (min-width:900px)').matches) {
      const move = (sel, d) => {
        const x = gsap.quickTo(sel, 'x', { duration: .9, ease: 'power3' }), y = gsap.quickTo(sel, 'y', { duration: .9, ease: 'power3' });
        return (nx, ny) => { x(nx * d); y(ny * d * .6); };
      };
      const planes = [move('.word', -10), move('.cake', 14), move('.line', 22)];
      on(stage, 'pointermove', (e) => {
        const nx = e.clientX / innerWidth * 2 - 1, ny = e.clientY / innerHeight * 2 - 1;
        planes.forEach((m) => m(nx, ny));
      });
    }

    return () => {
      off.abort(); halt.abort(); acts.forEach((a) => a.film.destroy());
      root.classList.remove('live');
      layers.forEach((l) => { l.style.clipPath = ''; ['--cake-w', '--cake-top'].forEach((v) => $('.scene', l).style.removeProperty(v)); });
      svg.innerHTML = '';
      stage.dataset.active = 0;
    };
  });
})();
