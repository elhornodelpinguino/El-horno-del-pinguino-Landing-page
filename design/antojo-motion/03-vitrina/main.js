// A night street. Every lamp was rendered on its own in Blender; the browser adds them up in linear light,
// so switching one on really lights the tiles, the brass and the wet pavement. Photos are whole, never cut out:
// a depth map lets the lamp sweep across them before they settle into the original photo.
(async () => {
  const $ = (q) => document.querySelector(q), root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const film = $('#film'), stage = $('.stage'), world = $('.world'), cv = $('canvas'), peng = $('.peng'), pimg = $('.peng img'), flood = $('.flood');
  const clamp = (x) => Math.min(1, Math.max(0, x)), seg = (v, a, b) => clamp((v - a) / (b - a)), smooth = (x) => x * x * (3 - 2 * x);
  const [LAY, LUZ] = await Promise.all(['layout.json', 'fachada/luces.json'].map((f) => fetch(f).then((r) => r.json())));
  const NAMES = ['letrero', ...LAY.windows.map((w) => w.id), 'puerta'];

  // scroll, in screens: hold where people read, walk between
  const HOLD = [[0, .45], [1.35, 1.95], [2.8, 3.4], [4.25, 4.85], [5.7, 6.2]], END = 7;
  const ON = [-1, -1, 1.02, 2.5, 3.95, 5.35];
  const PENG = { d: [.76, 2.62, 3.98, 5.92, 6.95], m: [.10, .84, 1.56, 2.28, 2.985] };
  const along = (s, pts, lead) => {
    for (let i = 0; i < HOLD.length; i++) {
      const [a, b] = HOLD[i]; if (s <= b) {
        if (s >= a || !i) return pts[i];
        const p = HOLD[i - 1][1]; let k = seg(s, p, p + (a - p) * lead); return pts[i - 1] + (pts[i] - pts[i - 1]) * (lead < 1 ? k : smooth(k));
      }
    }
    return pts.at(-1);
  };

  let mode, L, U, W, H, oy, gl, P, tex = {}, fbo, ftex, ok = true;
  const flat = () => { document.body.classList.add('flat'); document.querySelectorAll('.win img').forEach((i) => { i.src = i.dataset.src; }); };
  const gen = {}; // textures per mode
  const place = (el, [x, y, w, h]) => { el.style.setProperty('--x', x); el.style.setProperty('--y', y); el.style.setProperty('--w', w); el.style.setProperty('--h', h); };
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; const m = W / H >= 1.2 ? 'd' : 'm';
    U = m === 'd' ? Math.min(H, W / 1.56) : Math.min(H, W / .445); oy = (H - U) * .6;
    root.style.setProperty('--u', U + 'px'); peng.style.setProperty('--pw', (m === 'm' ? 128 : U >= 800 ? 192 : U >= 480 ? 128 : 64) + 'px');
    if (m !== mode) {
      mode = m; L = LAY[m]; root.classList.toggle('wide', m === 'd');
      LAY.windows.forEach((w, i) => place($('#w-' + w.id), L.rects[i]));
      const [x, y, w, h] = L.door, q = w * .13, hh = L.ground - .0194 - y; L.glass = [x + q, y + q * .97, w - 2 * q, hh * .8 - q]; place($('#w-puerta'), L.glass);
      if (gl) load(m);
    }
    if (gl) { const d = Math.min(devicePixelRatio, 2, Math.sqrt(3.4e6 / (W * H))); cv.width = Math.round(W * d); cv.height = Math.round(H * d); target(); }
    dirty = true;
  }

  // ---- WebGL
  const VS = `#version 300 es
  uniform vec4 r; uniform vec4 cam; out vec2 v; out vec2 w; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); v=q; w=r.xy+q*r.zw; vec2 s=(w-cam.xy)*cam.zw; gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0,1); }`;
  const LIGHT = `#version 300 es
  precision highp float; in vec2 v; in vec2 w; out vec4 o; uniform sampler2D t; uniform vec3 k; uniform float G, feather; 
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.54); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ vec3 c=texture(t,vec2(v.x,w.y)).rgb; float d=w.y-G;
    if(d>.0){ float wet=.35+.9*smoothstep(.35,.7,n(w*vec2(5.,26.))); vec2 m=vec2(v.x+(n(w*vec2(40.,160.))-.5)*.010, G-d*3.3); c+=(textureLod(t,m,4.4).rgb*.55+textureLod(t,m,6.).rgb*.75)*wet*.34*smoothstep(0.,.02,d)*(1.-d*2.); }
    float e=feather>0.?smoothstep(0.,feather,v.x)*smoothstep(0.,feather,1.-v.x):1.; o=vec4(c*k*e,1); }`;
  const FINAL = `#version 300 es
  precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.54); }
  void main(){ vec3 c=texture(t,vec2(v.x,1.-v.y)).rgb; c=1.-exp(-1.55*c); c*=1.-.32*pow(length((v-.5)*vec2(1.05,.9))*1.25,3.); o=vec4(pow(c,vec3(1./2.2))+(h(gl_FragCoord.xy)-.5)*.022,1); }`;
  const PHOTO = `#version 300 es
  precision highp float; in vec2 v; out vec4 o; uniform sampler2D t, z; uniform vec3 tint; uniform float lit, sweep, shift, far; uniform vec2 asp;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.54); }
  void main(){ vec2 q=(v-.5)*.972+.5; float d0=texture(z,q).r; q.x+=(d0-.45)*shift; float d=texture(z,q).r; vec3 a=texture(t,q).rgb;
    vec2 e=vec2(.010,0.); vec2 dn=vec2(textureLod(z,q-e.xy,1.6).r-textureLod(z,q+e.xy,1.6).r, textureLod(z,q-e.yx,1.6).r-textureLod(z,q+e.yx,1.6).r); dn/=1.+length(dn)*9.; vec3 n=normalize(vec3(dn,.075));
    vec3 lp=vec3(mix(-.25,1.15,sweep),.12,.75), l=lp-vec3(q,d*.55); float f=(.22+.78*max(dot(n,normalize(l)),0.))*1.45*exp(-dot(l.xy,l.xy)*2.2);
    float wall=(1.-smoothstep(.04,.24,d))*far; vec3 full=a*mix(vec3(1.),tint,wall);
    vec3 c=full*mix(f*mix(vec3(1.),tint,.25)*1.25,vec3(1.),smoothstep(.55,1.,sweep))*lit + a*vec3(.030,.018,.050)*(1.-lit);
    vec2 b=min(v,1.-v)*asp; c*=mix(.45,1.,smoothstep(0.,.05,min(b.x,b.y+.01)))*mix(.6,1.,smoothstep(0.,.10,v.y*asp.y+.02));
    float g=smoothstep(.0,.02,v.x*asp.x+v.y*asp.y*.6-.10)*smoothstep(.19,.17,v.x*asp.x+v.y*asp.y*.6); c+=vec3(.010,.008,.014)*g*(1.-v.y);
    o=vec4(pow(c,vec3(1./2.2))+(h(gl_FragCoord.xy)-.5)*.012,1); }`;
  function prog(fs) {
    const p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  }
  function target() {
    ftex && gl.deleteTexture(ftex); ftex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ftex);
    const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    half ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cv.width, cv.height, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    fbo ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ftex, 0);
  }
  async function texture(url, linear) {
    const r = await fetch(url); if (!r.ok) throw Error(url); const b = await createImageBitmap(await r.blob()), t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, linear ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); b.close();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT); return t;
  }
  function load(m) {
    return gen[m] ||= (async () => {
      const g = tex[m] = {}, get = async (k, u, lin) => { g[k] = await texture(u, lin); dirty = true; }, ids = LAY.windows.map((w) => w.id);
      const one = (id) => [get(id, `fachada/${id}-${m}.webp`), get('p' + id, `assets/${id}-${m}.webp`), get('z' + id, `assets/${id}-${m}-z.webp`, 1)];
      await Promise.all([get('base0', `fachada/base0-${m}.webp`), get('letrero', `fachada/letrero-${m}.webp`), ...one(ids[0])]);
      g.rest = Promise.all([...LUZ[m].base.slice(1).map((_, i) => get('base' + (i + 1), `fachada/base${i + 1}-${m}.webp`)), ...ids.slice(1).flatMap(one), get('puerta', `fachada/puerta-${m}.webp`)]);
    })();
  }
  const bind = (n, t) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); };
  function draw(cam, lit, sweep, zoom, cy) {
    const g = tex[mode]; if (!g) return; const vw = W / U / zoom, vh = H / U / zoom, x0 = cam - vw / 2, y0 = cy - vh / 2, seen = (x, w) => x < x0 + vw && x + w > x0;
    const quad = (pr, x, y, w, h) => { gl.uniform4f(pr.u.r, x, y, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    gl.viewport(0, 0, cv.width, cv.height); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); let pr = P.light; gl.useProgram(pr.p); gl.uniform4f(pr.u.cam, x0, y0, 1 / vw, 1 / vh); gl.uniform1f(pr.u.G, L.ground); gl.uniform1f(pr.u.feather, 0);
    LUZ[mode].base.forEach(([x, w], i) => { if (g['base' + i] && seen(x, w)) { bind(0, g['base' + i]); gl.uniform3f(pr.u.k, .30, .25, .33); quad(pr, x, -.3, w, 1.6); } });
    gl.uniform1f(pr.u.feather, .16);
    NAMES.forEach((n, i) => { const [x, w] = LUZ[mode].luz[n]; if (lit[i] > .002 && g[n] && seen(x, w)) { bind(0, g[n]); const k = lit[i] * 1.15; gl.uniform3f(pr.u.k, k, k, k); quad(pr, x, -.3, w, 1.6); } });
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); pr = P.final; gl.useProgram(pr.p); gl.uniform4f(pr.u.cam, 0, 0, 1, 1); bind(0, ftex); quad(pr, 0, 0, 1, 1);
    pr = P.photo; gl.useProgram(pr.p); gl.uniform4f(pr.u.cam, x0, y0, 1 / vw, 1 / vh); gl.uniform1i(pr.u.z, 1);
    LAY.windows.forEach((w, i) => {
      const [x, y, ww, h] = L.rects[i]; if (!g['p' + w.id] || !g['z' + w.id] || !seen(x, ww)) return;
      bind(0, g['p' + w.id]); bind(1, g['z' + w.id]); gl.uniform3f(pr.u.tint, ...w.light.map((c) => .16 + c * .62)); gl.uniform1f(pr.u.far, w.wall ? 1 : 0);
      gl.uniform1f(pr.u.lit, lit[i + 1]); gl.uniform1f(pr.u.sweep, sweep[i + 1]); gl.uniform1f(pr.u.shift, still ? 0 : Math.max(-1, Math.min(1, x + ww / 2 - cam)) * .028); gl.uniform2f(pr.u.asp, ww, h); quad(pr, x - .002, y - .002, ww + .004, h + .010);
    });
  }

  // ---- time
  const t = NAMES.map(() => 0), lit = NAMES.map(() => 0), sweep = NAMES.map(() => 0); let s = 0, prev = 0, born = 0, dirty = true, face = 1, lastP = null, drawn = '';
  const flick = (x) => x < .06 ? x / .06 * .7 : x < .10 ? .08 : x < .16 ? .55 : x < .24 ? .05 : .35 + .65 * smooth(seg(x, .24, .5));
  const goal = () => Math.max(0, -film.getBoundingClientRect().top / stage.clientHeight);
  function tick(now) {
    requestAnimationFrame(tick); const dt = Math.min(64, now - prev); prev = now; const g = goal();
    if (g > END + 1.2 && s > END) return;
    s += (g - s) * (still ? 1 : 1 - Math.exp(-dt / 120)); if (Math.abs(g - s) < .0004) s = g;
    const v = still ? HOLD.reduce((a, [p], i) => (s > p - .45 ? HOLD[i][0] : a), 0) : s, age = (now - born) / 1000;
    NAMES.forEach((n, i) => {
      const on = i === 0 ? age > .35 : i === 1 ? age > 1.25 : v > ON[i]; t[i] = still ? +on : clamp(t[i] + (on ? dt / 1700 : -dt / 350));
      lit[i] = t[i] <= 0 ? 0 : flick(t[i]); sweep[i] = smooth(seg(t[i], .12, 1));
    });
    // the walk ends by stepping through the door: the camera closes in on the glass
    const f = still ? 0 : smooth(seg(s, HOLD[4][1] + .02, END - .25)), [gx, gy, gw, gh] = L.glass, far = Math.max(W / U / gw, H / U / gh) * 1.02, zoom = far ** f, near = (1 - 1 / zoom) / (1 - 1 / far) || 0;
    const cy0 = (H / 2 - oy) / U, cy = cy0 + (gy + gh / 2 - cy0) * near, cam0 = along(v, L.stops, 1), cam = cam0 + (gx + gw / 2 - cam0) * near, px = along(v, PENG[mode], .82);
    const key = [cam.toFixed(5), px.toFixed(5), s.toFixed(4), ...lit.map((x) => x.toFixed(3)), ...sweep.map((x) => x.toFixed(3))].join(); if (key === drawn && !dirty) return; drawn = key; dirty = false;
    ok && draw(cam, lit, sweep, zoom, cy);
    world.style.transform = `translate3d(${(W / 2 - cam * U * zoom).toFixed(2)}px,${(H / 2 - cy * U * zoom).toFixed(2)}px,0) scale(${zoom.toFixed(4)})`; world.style.setProperty('--door', lit[5].toFixed(3)); world.style.setProperty('--iso', 1 - seg(f, .25, .6));
    document.querySelectorAll('.say').forEach((el, i) => el.classList.toggle('on', t[i === 0 ? 0 : i + 1] > .2 && Math.abs(cam0 - L.stops[i]) < (mode === 'd' ? 1.15 : .55)));
    // penguin
    const dx = lastP === null ? 0 : px - lastP; lastP = px; if (Math.abs(dx) > 1e-4) face = dx > 0 ? 1 : -1; const ph = px * (mode === 'd' ? 34 : 60), walk = still ? 0 : smooth(clamp(Math.abs(dx) * (16 / (dt || 16)) * 400));
    peng.style.setProperty('--x', px); peng.style.setProperty('--y', mode === 'd' ? L.ground + .098 : Math.min(L.ground + .062, (H - oy - 78) / U));
    pimg.style.transform = `translateY(${(-Math.abs(Math.sin(ph)) * 7 * walk).toFixed(1)}%) rotate(${(Math.sin(ph) * 5 * walk).toFixed(1)}deg) scaleX(${face})`;
    let br = .42; NAMES.forEach((n, i) => { const [x, w] = LUZ[mode].luz[n]; br += lit[i] * .62 * Math.exp(-(((px - x - w / 2) / .55) ** 2)); }); pimg.style.filter = `brightness(${Math.min(1.05, br).toFixed(2)})`;
    const o = seg(f, .8, .97); flood.style.visibility = o ? 'visible' : 'hidden'; flood.style.opacity = o;
    document.body.classList.toggle('away', cam > (mode === 'd' ? 1.35 : .5)); document.body.classList.toggle('asking', f > .5 || $('#pedir').getBoundingClientRect().top < innerHeight * .5);
  }

  gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  try { if (!gl) throw Error('no webgl2'); gl.bindVertexArray(gl.createVertexArray()); P = { light: prog(LIGHT), final: prog(FINAL), photo: prog(PHOTO) }; } catch (e) { console.warn(e); ok = false; gl = null; flat(); }
  cv.addEventListener('webglcontextlost', () => { ok = false; flat(); });
  measure(); addEventListener('resize', measure);
  if (gl) await load(mode);
  await document.fonts.ready; s = goal(); born = prev = performance.now(); document.body.classList.add('ready'); requestAnimationFrame(tick);
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: a.hash === '#inicio' ? 0 : $(a.hash).getBoundingClientRect().top + scrollY, behavior: 'instant' }); }));
})();
