/**
 * Dust in a projector's beam. A few thousand grains of light that first tremble as a sound wave and then,
 * grain by grain, settle into something you can read: a story that is heard becomes a story that is seen.
 * One small WebGL program, no libraries. Everything is in CSS pixels.
 */
const VERT = `
attribute vec2 a_from, a_to; attribute vec4 a_seed; attribute float a_rank;
uniform vec2 u_res, u_mid, u_ptr;
uniform float u_dpr, u_t, u_k, u_wave, u_amp, u_gap, u_ring, u_alpha, u_ptrOn, u_grain, u_calm;
varying vec4 v_col;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float ease(float x) { return x * x * (3. - 2. * x); }
vec3 wave(vec2 s) {
  float id = floor(s.x / u_gap), h = hash(id), w = s.x / u_res.x;
  float phrase = smoothstep(.06, .78, (.5 + .5 * sin(id * .23 - u_t * 1.9)) * (.5 + .5 * sin(id * .071 + u_t * .8)) * 1.6);
  float a = u_amp * (.045 + phrase * (.3 + .7 * abs(sin(u_t * (1.8 + 3. * h) + h * 40.))));
  a *= smoothstep(0., .16, w) * smoothstep(1., .84, w);
  return vec3(s.x, u_mid.y + s.y * a, a / 90.);
}
void main() {
  vec3 cold = vec3(.55, .52, .86), gold = vec3(.95, .69, .24), pale = vec3(1., .90, .70);
  vec2 p; vec3 c; float size, al;
  float ang = a_seed.y * 6.2831;
  if (a_rank < 0.) { // loose dust, drifting through the beam
    p = fract(a_seed.xy + vec2(.006 + .010 * a_seed.z, -.009 - .012 * a_seed.w) * u_t) * (u_res + 60.) - 30.;
    p += 14. * vec2(sin(u_t * .4 + ang), cos(u_t * .33 + ang * 2.));
    c = mix(gold, pale, a_seed.z); size = 1.1 + 2.6 * a_seed.w * a_seed.w;
    al = (.10 + .30 * a_seed.z) * (.55 + .45 * sin(u_t * (.6 + a_seed.w) + ang));
  } else {
    // the wave is read from the right: its first grains to leave are the first letter
    float th = a_rank * .84 + a_seed.x * .10;
    float e = ease(clamp((u_k * 1.06 - th) / .12, 0., 1.));
    vec3 wv = wave(a_from); // the taller a bar, the thinner its grains are spread, so the brighter each one
    vec2 from = mix(a_from, wv.xy, u_wave);
    vec2 to = a_to + (1. - u_calm) * (.5 + a_seed.z) * vec2(sin(u_t * 1.3 + ang), cos(u_t * 1.1 + ang * 3.)) * .7;
    float fly = sin(3.14159 * e);
    p = mix(from, to, e) + fly * vec2(cos(ang + e * 3.), sin(ang + e * 3.) - .5) * (16. + 64. * a_seed.z);
    c = mix(mix(gold, cold, u_wave), mix(gold, pale, a_seed.z * .8), e);
    size = u_grain * (.8 + .85 * a_seed.w) * (1. + .45 * wv.z * u_wave * (1. - e)) + fly * 1.2;
    al = mix(mix(1., .8 + 1.1 * wv.z, u_wave), 1.15, e) * (.62 + .38 * a_seed.z) + fly * .35;
    if (a_seed.x > .965) { size *= 4.; al *= .22; }
  }
  vec2 out_ = p - u_mid; float d = length(out_) + .001;
  float g = u_ring < 0. ? 0. : exp(-pow((d - u_ring) / 44., 2.));
  p += out_ / d * g * 20.; al += g * .7; c = mix(c, vec3(1., .96, .86), g * .8);
  vec2 dv = p - u_ptr; float r = length(dv) + .001;
  p += dv / r * exp(-r * r / 4200.) * 26. * u_ptrOn;
  v_col = vec4(c, clamp(al, 0., 1.4) * u_alpha);
  gl_Position = vec4(p.x / u_res.x * 2. - 1., 1. - p.y / u_res.y * 2., 0., 1.);
  gl_PointSize = max(1., size * u_dpr);
}`;
const FRAG = `
precision mediump float; varying vec4 v_col;
void main() {
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .12, d) * v_col.a;
  gl_FragColor = vec4(v_col.rgb * a, a);
}`;

const NAMES = ['u_res', 'u_mid', 'u_ptr', 'u_dpr', 'u_t', 'u_k', 'u_wave', 'u_amp', 'u_gap', 'u_ring', 'u_alpha', 'u_ptrOn', 'u_grain', 'u_calm'] as const;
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
  private ptr: [number, number, number] = [0, 0, 0];
  private ptrTo = 0;
  private readonly t0 = performance.now();

  static make(canvas: HTMLCanvasElement): Dust | null {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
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
    this.n = small ? 6500 : 15000;
    this.loose = small ? 110 : 260;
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
    gl.blendFunc(gl.ONE, gl.ONE);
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
    this.gap = this.W < 560 ? 6 : 9;
  }

  private upload(buf: WebGLBuffer, data: Float32Array): void {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buf);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data);
  }

  /** Grains spread over the ink of `text`, first letter first. `x`,`y`: centre of the line, `baseline` from its middle. */
  private ink(text: string, font: string, cx: number, base: number, mix: number): Float32Array {
    const c = document.createElement('canvas');
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.font = font;
    const size = parseFloat(/([\d.]+)px/.exec(font)![1]);
    const w = Math.ceil(g.measureText(text).width + size * 0.4);
    const h = Math.ceil(size * 2.2);
    c.width = w;
    c.height = h;
    g.font = font;
    g.direction = 'rtl';
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.fillText(text, w / 2, size * 1.4);
    const px = g.getImageData(0, 0, w, h).data;
    const spots: number[] = [];
    for (let i = 3, j = 0; i < px.length; i += 4, j++) if (px[i] > 120) spots.push(j);
    const pts: [number, number, number][] = [];
    for (let i = 0; i < this.n; i++) {
      const s = spots[Math.floor(((i + Math.random()) / this.n) * spots.length)] ?? 0;
      const x = (s % w) + Math.random();
      const y = Math.floor(s / w) + Math.random();
      pts.push([cx - w / 2 + x, base - size * 1.4 + y, x + (Math.random() - 0.5) * w * mix]);
    }
    pts.sort((a, b) => b[2] - a[2]);
    const out = new Float32Array((this.n + this.loose) * 2);
    pts.forEach((p, i) => {
      out[i * 2] = p[0];
      out[i * 2 + 1] = p[1];
    });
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
    const bars = Math.floor(this.W / this.gap);
    for (let i = 0; i < this.n; i++) {
      const bar = Math.min(bars - 1, Math.floor((1 - i / this.n) * bars));
      this.from[i * 2] = (bar + 0.35 + Math.random() * 0.3) * this.gap;
      this.from[i * 2 + 1] = Math.random() * 2 - 1;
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

  /** One large character in the middle of the screen. */
  sign(text: string, family: string, size: number): void {
    const g = document.createElement('canvas').getContext('2d')!;
    const font = `700 ${size}px ${family}`;
    g.font = font;
    const m = g.measureText(text);
    const y = this.H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    this.next(this.ink(text, font, this.W / 2, y, 0.5), [this.W / 2, this.H / 2]);
  }

  /** Silence: a perfectly flat line across the screen. */
  flat(): void {
    const to = new Float32Array((this.n + this.loose) * 2);
    const w = Math.min(this.W * 0.7, 900);
    for (let i = 0; i < this.n; i++) {
      to[i * 2] = this.W / 2 + w / 2 - (i / this.n) * w;
      to[i * 2 + 1] = this.H / 2 + (Math.random() - 0.5) * 1.2;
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
    gl.uniform1f(u.u_grain, this.W < 560 ? 1.55 : 1.7);
    gl.drawArrays(gl.POINTS, 0, this.n + this.loose);
  };

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this.onPointer);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
