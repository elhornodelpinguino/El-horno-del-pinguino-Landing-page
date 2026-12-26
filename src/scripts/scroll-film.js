/* A film with transparency that follows the scroll. Files come from design/antojo-motion/tools/film04.py.
   The decoder works on groups of frames around the target and they wait on the GPU, so a frame is ready when the scroll asks for it. */
export class ScrollFilm {
  static CACHE = 24;

  static async supported() {
    if (!window.VideoDecoder || !document.createElement('canvas').getContext('webgl')) return false;
    // Software first: at this size it is fast enough, and Chromium on Linux crashes when it copies hardware frames to WebGL.
    // Phones have no software H.264, so they use the video chip.
    for (const hardwareAcceleration of ['prefer-software', 'no-preference']) {
      const c = { codec: 'avc1.640033', codedWidth: 1080, codedHeight: 2160, hardwareAcceleration };
      if (await VideoDecoder.isConfigSupported(c).then((r) => r.supported, () => false)) { ScrollFilm.hardwareAcceleration = hardwareAcceleration; return true; }
    }
    return false;
  }

  constructor(canvas, onFrame) {
    this.canvas = canvas; this.onFrame = onFrame;
    this.at = 0; this.way = 1; this.shown = -1; this.on = false; this.ready = 0;
    this.tex = new Map(); this.free = []; this.queued = new Set(); this.data = [];
    const gl = this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0,1);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision highp float;varying vec2 v;uniform sampler2D t;uniform float h;
      void main(){float y=clamp(v.y,h,1.-h)*.5;
        float a=clamp((texture2D(t,vec2(v.x,y+.5)).g-.016)/.968,0.,1.);
        gl_FragColor=vec4(min(texture2D(t,vec2(v.x,y)).rgb,vec3(a)),a);}`));
    gl.linkProgram(p); gl.useProgram(p); this.program = p;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
  }

  /* Frames can be used as soon as their group has arrived. */
  async load(url, signal) {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const reader = res.body.getReader();
    let buf = new Uint8Array(0);
    const take = (n) => { const a = buf.slice(0, n); buf = buf.subarray(n); return a; };
    for (;;) {
      const { done, value } = await reader.read();
      if (value) { const b = new Uint8Array(buf.length + value.length); b.set(buf); b.set(value, buf.length); buf = b; }
      if (!this.head && buf.length > 4) {
        const n = new DataView(buf.buffer, buf.byteOffset).getUint32(0, true);
        if (buf.length >= n + 4) {
          take(4); this.head = JSON.parse(new TextDecoder().decode(take(n)));
          this.count = this.head.sizes.length; this.gl.uniform1f(this.gl.getUniformLocation(this.program, 'h'), 1 / this.head.px);
        }
      }
      if (this.head) while (this.data.length < this.count && buf.length >= this.head.sizes[this.data.length]) this.data.push(take(this.head.sizes[this.data.length]));
      if (done) break;
      this.pump();
    }
    this.pump();
  }

  /* u: position in the film, 0 to 1 */
  seek(u) {
    if (!this.head) return;
    const i = Math.round(u * (this.count - 1));
    if (i !== this.at) { this.way = i > this.at ? 1 : -1; this.at = i; }
    this.draw(); this.pump();
  }

  active(on) {
    if (on === this.on) return;
    this.on = on;
    if (on) return this.pump();
    this.stop();
    [...this.tex].forEach(([k, t]) => { if (k !== this.shown) { this.gl.deleteTexture(t); this.tex.delete(k); } });
    this.free.forEach((t) => this.gl.deleteTexture(t)); this.free = [];
  }

  stop() {
    if (this.dec && this.dec.state !== 'closed') this.dec.close();
    this.dec = null; this.queued.clear();
  }

  decoder() {
    if (this.dec && this.dec.state === 'configured') return this.dec;
    this.queued.clear();
    const { codec, avcc, px } = this.head;
    const dec = this.dec = new VideoDecoder({
      output: (f) => { if (dec === this.dec) this.keep(f); f.close(); },
      error: () => { if (dec === this.dec) { this.dec = null; this.queued.clear(); } } // the browser may take the chip back: opened again on the next frame
    });
    dec.configure({ codec, codedWidth: px, codedHeight: px * 2, description: Uint8Array.from(atob(avcc), (c) => c.charCodeAt(0)), optimizeForLatency: true, hardwareAcceleration: ScrollFilm.hardwareAcceleration });
    return dec;
  }

  pump() {
    if (!this.on || !this.head) return;
    const G = this.head.gop, g = Math.floor(this.at / G), last = Math.ceil(this.count / G) - 1;
    // the group in view, the next one in the direction of travel, then the one behind
    const want = [g, g + this.way, g - this.way].filter((k) => k >= 0 && k <= last);
    let fed = false;
    for (const k of want) {
      if (this.queued.size >= 2) break;
      const end = Math.min(this.count, (k + 1) * G), all = Array.from({ length: end - k * G }, (_, n) => k * G + n);
      if (this.queued.has(k) || this.data.length < end || all.every((i) => this.tex.has(i))) continue;
      const dec = this.decoder();
      this.queued.add(k); fed = true;
      all.forEach((i, n) => dec.decode(new EncodedVideoChunk({ type: n ? 'delta' : 'key', timestamp: i, data: this.data[i] })));
    }
    if (fed) { const dec = this.dec; dec.flush().then(() => { if (dec === this.dec) { this.pump(); } }, () => {}); }
  }

  keep(frame) {
    const gl = this.gl, i = frame.timestamp, G = this.head.gop, k = Math.floor(i / G);
    if (i === Math.min(this.count, (k + 1) * G) - 1) this.queued.delete(k);
    if (!this.tex.has(i)) {
      let t = this.free.pop();
      if (!t && this.tex.size >= ScrollFilm.CACHE) {
        const far = [...this.tex.keys()].reduce((a, b) => (Math.abs(b - this.at) > Math.abs(a - this.at) ? b : a));
        t = this.tex.get(far); this.tex.delete(far);
      }
      if (!t) {
        t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
      }
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
      this.tex.set(i, t);
    }
    if (Math.abs(i - this.at) < Math.abs(this.shown - this.at) || this.shown < 0) this.draw();
  }

  draw() {
    const gl = this.gl, c = this.canvas, px = Math.min(this.head.px, Math.round(c.clientWidth * Math.min(devicePixelRatio, 2)));
    if (px && c.width !== px) { c.width = c.height = px; gl.viewport(0, 0, px, px); this.shown = -1; }
    if (!this.tex.size) return;
    const best = [...this.tex.keys()].reduce((a, b) => (Math.abs(b - this.at) < Math.abs(a - this.at) ? b : a));
    if (best === this.shown) return;
    this.shown = best;
    gl.bindTexture(gl.TEXTURE_2D, this.tex.get(best));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.onFrame(best / (this.count - 1));
  }

  destroy() {
    this.active(false); this.stop();
    this.tex.forEach((t) => this.gl.deleteTexture(t)); this.tex.clear(); this.data = []; this.head = null; this.shown = -1;
  }
}
