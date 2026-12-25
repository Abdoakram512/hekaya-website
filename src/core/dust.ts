/**
 * Light as fine as powder. Tens of thousands of grains first stand as a sound wave and then pour, in one smooth
 * current, into something you can read: a story that is heard becomes a story that is seen.
 * One small WebGL program, no libraries. Everything is in CSS pixels.
 */
const VERT = `
attribute vec2 a_from, a_to; attribute vec4 a_seed; attribute float a_rank;
uniform vec2 u_res, u_mid, u_ptr, u_lit;
uniform float u_dpr, u_t, u_k, u_wave, u_amp, u_gap, u_ring, u_alpha, u_ptrOn, u_grain, u_calm;
varying vec4 v_col; varying float v_px;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 wave(vec2 s) {
  float id = floor(s.x / u_gap), h = hash(id), w = s.x / u_res.x;
  float phrase = smoothstep(.06, .78, (.5 + .5 * sin(id * .23 - u_t * 1.5)) * (.5 + .5 * sin(id * .071 + u_t * .6)) * 1.6);
  float a = u_amp * (.03 + phrase * (.30 + .70 * abs(sin(u_t * (1.3 + 2. * h) + h * 40.))));
  a *= smoothstep(0., .16, w) * smoothstep(1., .84, w);
  return vec3(s.x, u_mid.y + s.y * a, a);
}
/** a slow current without sources or sinks: neighbours travel together, so the stream looks like silk, not confetti */
vec2 current(vec2 p) {
  vec2 q = p / 250.; float t = u_t * .55;
  float a = cos(1.7 * q.x + 1.3 * q.y + t), b = cos(-2.9 * q.x + 2.3 * q.y - t * 1.3 + 1.7), c = cos(5.1 * q.x + 4.3 * q.y + t * 1.9);
  return vec2(1.3 * a + 1.15 * b + .75 * c, -(1.7 * a - 1.45 * b + .85 * c));
}
void main() {
  // two colours only: the ivory of the text and the gold of the title
  vec3 ivory = vec3(1., .955, .865), gold = mix(vec3(.985, .795, .415), vec3(.905, .625, .185), smoothstep(u_lit.x, u_lit.y, a_to.y));
  vec2 p; vec3 c; float size, al, ang = a_seed.y * 6.2831;
  if (a_rank < 0.) { // a little dust in the room
    p = fract(a_seed.xy + vec2(.004 + .006 * a_seed.z, -.005 - .007 * a_seed.w) * u_t) * (u_res + 60.) - 30.;
    c = ivory; size = 1. + .8 * a_seed.w;
    al = (.05 + .22 * a_seed.z * a_seed.z) * (.6 + .4 * sin(u_t * (.5 + a_seed.w) + ang));
  } else {
    // the wave is read from the right: its first grains to leave are the first letter
    float th = a_rank * .76 + a_seed.x * .035;
    float e = clamp((u_k * 1.04 - th) / .235, 0., 1.);
    e = e * e * e * (e * (e * 6. - 15.) + 10.);
    vec3 wv = wave(a_from);
    vec2 from = mix(a_from, wv.xy, u_wave), way = mix(from, a_to, e);
    float fly = sin(3.14159 * e);
    p = way + fly * (current(way) * (13. + 25. * a_seed.z) + 5. * vec2(cos(ang), sin(ang)) * a_seed.w);
    p += (1. - u_calm) * e * .35 * vec2(sin(u_t * 1.1 + ang), cos(u_t * .9 + ang * 3.));
    vec3 start = mix(gold, ivory, u_wave);
    c = mix(start, gold, smoothstep(.35, 1., e));
    c = mix(c, ivory, fly * .45) * (.90 + .16 * a_seed.z);
    size = u_grain * (.85 + .40 * a_seed.w) * (1. - .22 * fly) * (1. + .35 * smoothstep(40., 130., wv.z) * u_wave * (1. - e));
    al = mix(mix(1., .98 - .50 * a_from.y * a_from.y, u_wave), 1., e) * (1. - .30 * fly);
  }
  vec2 out_ = p - u_mid; float d = length(out_) + .001;
  float g = u_ring < 0. ? 0. : exp(-pow((d - u_ring) / 34., 2.));
  p += out_ / d * g * 9.;
  vec2 dv = p - u_ptr; float r = length(dv) + .001;
  p += dv / r * exp(-r * r / 3600.) * 20. * u_ptrOn;
  v_px = max(1.35, size * u_dpr);
  v_col = vec4(min(c, 1.), al * (a_rank < 0. ? 1. : u_alpha));
  gl_Position = vec4(p.x / u_res.x * 2. - 1., 1. - p.y / u_res.y * 2., 0., 1.);
  gl_PointSize = v_px + 1.;
}`;
/** a crisp disc, one pixel of soft edge and no halo */
const FRAG = `
precision mediump float; varying vec4 v_col; varying float v_px;
void main() {
  float a = clamp(v_px * .5 + .5 - length(gl_PointCoord - .5) * (v_px + 1.), 0., 1.) * v_col.a;
  gl_FragColor = vec4(v_col.rgb * a, a);
}`;

const NAMES = ['u_res', 'u_mid', 'u_ptr', 'u_lit', 'u_dpr', 'u_t', 'u_k', 'u_wave', 'u_amp', 'u_gap', 'u_ring', 'u_alpha', 'u_ptrOn', 'u_grain', 'u_calm'] as const;
type U = Record<(typeof NAMES)[number], WebGLUniformLocation | null>;

export class Dust {
  /** 0..1 how much of the wave has become the word */
  k = 0;
  /** loudness of the wave */
  energy = 1;
  alpha = 1;
  /** radius of the ring of light passing through, -1 = none */
  ring = -1;
  /** 0 = the grains breathe, 1 = perfectly still */
  calm = 0;
  private wave = 1;
  private readonly n: number;
  private readonly loose: number;
  private readonly from: Float32Array;
  private to: Float32Array;
  private readonly bufFrom: WebGLBuffer;
  private readonly bufTo: WebGLBuffer;
  private readonly u: U;
  private raf = 0;
  private W = 1;
  private H = 1;
  private dpr = 1;
  private gap = 9;
  private amp = 100;
  private mid: [number, number] = [0, 0];
  /** top and bottom of the letters: their gold is a touch lighter above */
  private lit: [number, number] = [0, 1];
  private ptr: [number, number, number] = [0, 0, 0];
  private ptrTo = 0;
  private readonly t0 = performance.now();

  static make(canvas: HTMLCanvasElement): Dust | null {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    try {
      return new Dust(canvas, gl);
    } catch {
      return null;
    }
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGLRenderingContext,
  ) {
    const small = Math.min(innerWidth, innerHeight) < 560;
    this.n = small ? 30000 : 90000;
    this.loose = small ? 60 : 140;
    const total = this.n + this.loose;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    this.u = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(prog, name)])) as U;

    const seeds = new Float32Array(total * 4).map(() => Math.random());
    const rank = new Float32Array(total).map((_, i) => (i < this.n ? i / this.n : -1));
    this.from = new Float32Array(total * 2);
    this.to = new Float32Array(total * 2);
    const attr = (name: string, size: number, data: Float32Array) => {
      const buf = gl.createBuffer()!;
      const loc = gl.getAttribLocation(prog, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };
    attr('a_seed', 4, seeds);
    attr('a_rank', 1, rank);
    this.bufFrom = attr('a_from', 2, this.from);
    this.bufTo = attr('a_to', 2, this.to);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // grains cover each other like paint: the colour stays pure
    this.fit();
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    this.raf = requestAnimationFrame(this.draw);
  }

  private readonly onPointer = (e: PointerEvent) => {
    this.ptr[0] = e.clientX;
    this.ptr[1] = e.clientY;
    this.ptrTo = 1;
  };

  fit(): void {
    this.W = this.canvas.clientWidth || innerWidth;
    this.H = this.canvas.clientHeight || innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.gap = this.W < 560 ? 5 : 8;
  }

  private upload(buf: WebGLBuffer, data: Float32Array): void {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buf);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data);
  }

  /** Grains laid evenly over the ink of `text`, first letter first, its line centred on `cx` and standing on `base`. */
  private ink(text: string, font: string, cx: number, base: number, mix: number): Float32Array {
    const c = document.createElement('canvas');
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.font = font;
    const size = parseFloat(/([\d.]+)px/.exec(font)![1]);
    const q = size > 260 ? 1.5 : 2; // finer than the screen, so the edges of the letters are clean
    const w = Math.ceil(g.measureText(text).width + size * 0.4);
    const h = Math.ceil(size * 2.2);
    const pw = (c.width = Math.ceil(w * q));
    c.height = Math.ceil(h * q);
    g.setTransform(q, 0, 0, q, 0, 0);
    g.font = font;
    g.direction = 'rtl';
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.fillText(text, w / 2, size * 1.4);
    const px = g.getImageData(0, 0, pw, c.height).data;
    const spots: number[] = [];
    for (let i = 3, j = 0; i < px.length; i += 4, j++) if (px[i] > 140) spots.push(j);
    const { n } = this;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const bin = new Uint16Array(n);
    const BINS = 2048;
    const count = new Uint32Array(BINS + 1);
    for (let i = 0; i < n; i++) {
      const s = spots[Math.floor(((i + Math.random()) / n) * spots.length)] ?? 0;
      const x = ((s % pw) + Math.random()) / q;
      xs[i] = cx - w / 2 + x;
      ys[i] = base - size * 1.4 + (Math.floor(s / pw) + Math.random()) / q;
      const at = 1 - (x + (Math.random() - 0.5) * w * mix) / w; // from the right
      bin[i] = Math.min(BINS - 1, Math.max(0, Math.floor(at * BINS)));
      count[bin[i] + 1]++;
    }
    for (let i = 0; i < BINS; i++) count[i + 1] += count[i];
    const out = new Float32Array((n + this.loose) * 2);
    for (let i = 0; i < n; i++) {
      const o = count[bin[i]]++;
      out[o * 2] = xs[i];
      out[o * 2 + 1] = ys[i];
    }
    return out;
  }

  /** The wave runs through `el`, and its grains will settle exactly on the letters of `el`. */
  word(el: HTMLElement): void {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    const font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    const g = document.createElement('canvas').getContext('2d')!;
    g.font = font;
    const m = g.measureText(el.textContent!);
    const base = r.top + r.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    this.mid = [r.left + r.width / 2, r.top + r.height / 2];
    this.amp = Math.min(this.H * 0.17, parseFloat(st.fontSize) * 0.52); // never over the sentence under it
    this.to = this.ink(el.textContent!.trim(), font, this.mid[0], base, 0.05);
    this.upload(this.bufTo, this.to);
    this.lit = [r.top + r.height * 0.18, r.top + r.height * 0.82];
    const bars = Math.floor(this.W / this.gap);
    for (let i = 0; i < this.n; i++) {
      const bar = Math.min(bars - 1, Math.floor((1 - i / this.n) * bars));
      this.from[i * 2] = (bar + 0.42 + Math.random() * 0.16) * this.gap;
      const inBar = (1 - i / this.n) * bars;
      this.from[i * 2 + 1] = (inBar - Math.floor(inBar)) * 2 - 1; // evenly, so a loud bar is still one clean line
    }
    this.upload(this.bufFrom, this.from);
    this.wave = 1;
  }

  /** From whatever they form now, all the grains fly to a new shape. */
  private next(to: Float32Array, mid: [number, number]): void {
    this.from.set(this.to);
    this.upload(this.bufFrom, this.from);
    this.to = to;
    this.upload(this.bufTo, to);
    this.mid = mid;
    this.wave = 0;
    this.k = 0;
  }

  private readonly signs = new Map<string, Float32Array>();
  /** Lays out large characters for the middle of the screen, one per idle moment, so the countdown never stutters. */
  async prepare(texts: readonly string[], family: string, size: number): Promise<void> {
    const g = document.createElement('canvas').getContext('2d')!;
    const font = `700 ${size}px ${family}`;
    g.font = font;
    g.direction = 'rtl';
    g.textAlign = 'center';
    for (const t of texts) {
      await new Promise((r) => setTimeout(r, 40));
      const m = g.measureText(t);
      const x = this.W / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
      const y = this.H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      this.signs.set(t, this.ink(t, font, x, y, 0.35));
    }
  }
  sign(text: string, size: number): void {
    this.lit = [this.H / 2 - size * 0.32, this.H / 2 + size * 0.32];
    this.next(this.signs.get(text)!, [this.W / 2, this.H / 2]);
  }

  /** Silence: a perfectly flat line across the screen. */
  flat(): void {
    const to = new Float32Array((this.n + this.loose) * 2);
    const w = Math.min(this.W * 0.72, 980);
    for (let i = 0; i < this.n; i++) {
      to[i * 2] = this.W / 2 + w / 2 - (i / this.n) * w;
      to[i * 2 + 1] = this.H / 2 + (Math.random() - 0.5) * 0.6;
    }
    this.next(to, [this.W / 2, this.H / 2]);
  }

  private readonly draw = (now: number): void => {
    this.raf = requestAnimationFrame(this.draw);
    const { gl, u } = this;
    this.ptr[2] += (this.ptrTo - this.ptr[2]) * 0.08;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.u_res, this.W, this.H);
    gl.uniform2f(u.u_mid, this.mid[0], this.mid[1]);
    gl.uniform2f(u.u_lit, this.lit[0], this.lit[1]);
    gl.uniform2f(u.u_ptr, this.ptr[0], this.ptr[1]);
    gl.uniform1f(u.u_ptrOn, this.ptr[2] * (1 - this.calm));
    gl.uniform1f(u.u_dpr, this.dpr);
    gl.uniform1f(u.u_t, (now - this.t0) / 1000);
    gl.uniform1f(u.u_k, this.k);
    gl.uniform1f(u.u_wave, this.wave);
    gl.uniform1f(u.u_amp, this.amp * this.energy);
    gl.uniform1f(u.u_gap, this.gap);
    gl.uniform1f(u.u_ring, this.ring);
    gl.uniform1f(u.u_alpha, this.alpha);
    gl.uniform1f(u.u_calm, this.calm);
    gl.uniform1f(u.u_grain, this.W < 560 ? 1.05 : 1.3);
    gl.drawArrays(gl.POINTS, 0, this.n + this.loose);
  };

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this.onPointer);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
