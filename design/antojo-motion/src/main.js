(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const stage = $('.stage');
  const layers = $$('.layer');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* Width is fitted in CSS. Height is raised like dough to fill the space above the baseline. */
  function fitWords() {
    $$('.word').forEach((w, i) => {
      const fs = parseFloat(getComputedStyle(w).fontSize);
      const desk = innerWidth >= 900;
      const top = i === 0 ? $('.tu').offsetTop + $('.tu').offsetHeight + (desk ? 16 : 5) : (desk ? 100 : 82);
      const sy = (w.offsetHeight - top) / (fs * w.dataset.top);
      w.style.setProperty('--sy', clamp(sy, .7, 2.3).toFixed(3));
    });
  }
  fitWords();
  addEventListener('resize', fitWords);

  new IntersectionObserver(([e]) => stage.classList.toggle('is-off', !e.isIntersecting)).observe($('.pingu'));

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference) and (min-height: 540px)', (ctx) => {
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
      { fill: '#FFB81C', dark: '#C46A00', rim: '#FFE9A8', cast: '#4E0220' },
      { fill: '#1F49D6', dark: '#0A1F86', rim: '#8FB0FF', cast: '#8A4300' }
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

    /* ---------- Pinned timeline: rest, pour, rest, pour, rest ---------- */
    const s1 = { p: 0 }, s2 = { p: 0 };
    const REST = [.12, 1.55, 3.05];
    let active = 0;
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
    }

    const tl = gsap.timeline({
      defaults: { ease: 'none' }, onUpdate: render,
      scrollTrigger: {
        trigger: stage, start: 'top top', end: () => '+=' + H * 3.2, pin: true, scrub: .6,
        invalidateOnRefresh: true, onRefreshInit: () => { measure(); fitWords(); }, onRefresh: render
      }
    });
    const rise = (sel, at) => tl.from(sel + ' .word i', { scaleY: .35, scaleX: 1.08, duration: .42, stagger: .03, ease: 'back.out(1.6)' }, at);
    const squash = (sel, at) => tl.from(sel + ' .cake img', { scaleY: .93, scaleX: 1.03, transformOrigin: '50% 100%', duration: .45, ease: 'back.out(2.4)' }, at);
    tl.to(s1, { p: 1, duration: 1, ease: 'sine.inOut' }, .3);
    rise('.l2', .47); squash('.l2', .8);
    tl.to(s2, { p: 1, duration: 1, ease: 'sine.inOut' }, 1.8);
    rise('.l3', 1.97); squash('.l3', 2.3);
    tl.set({}, {}, 3.2);
    render();

    /* ---------- Links and keyboard inside the pinned stage ---------- */
    const go = (i) => {
      const st = tl.scrollTrigger;
      scrollTo({ top: st.start + (st.end - st.start) * (i ? REST[i] / 3.2 : 0), behavior: 'smooth' });
    };
    const off = new AbortController();
    const on = (t, e, fn) => t.addEventListener(e, fn, { signal: off.signal });
    $$('[data-go]').forEach((a) => on(a, 'click', (e) => { e.preventDefault(); go(+a.dataset.go); }));
    $$('a[href="#inicio"]').forEach((a) => on(a, 'click', (e) => { e.preventDefault(); go(0); }));
    on($('.nav a[href="#pedidos"]'), 'click', (e) => { e.preventDefault(); $('#pedidos').scrollIntoView({ behavior: 'smooth' }); });
    layers.forEach((l, i) => on(l, 'focusin', (e) => { if (i !== active && e.target.matches(':focus-visible')) go(i); }));

    /* ---------- Quiet supporting motion ---------- */
    $$('.block .pic').forEach((img) => gsap.fromTo(img, { y: 34 }, {
      y: -14, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: .6 }
    }));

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
      off.abort();
      root.classList.remove('live');
      layers.forEach((l) => { l.style.clipPath = ''; });
      svg.innerHTML = '';
      stage.dataset.active = 0;
    };
  });
})();
