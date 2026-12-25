import { deafness } from './audio';
import { isReduced } from './motion';
import { onTier, tier } from './quality';

/**
 * «صوت بيتشاف» — sound you can see.
 * Every call, strike and alarm leaves its source as a ring that bends the picture like heat. The rings cross the
 * room, reach Mariam, and break on the bubble of silence around her. When the alarm becomes light (scene 07),
 * the same rings pass straight through and reach her.
 * As the world is muffled (`deafness`), it also loses its colour; only her bubble keeps it.
 *
 * It is drawn over the clip from the clip's own frames, and timed by the clip's own clock, so ring, picture and
 * sound can't part. Without WebGL (or with reduced motion) the plain clip underneath is what the viewer sees.
 */
export interface LensShot {
  picture: () => HTMLVideoElement | HTMLImageElement | null | undefined;
  /** where the sound comes from and where Mariam's head is, as fractions of the picture */
  from: readonly [number, number];
  girl: readonly [number, number];
  /** radius of her bubble, as a fraction of the picture's height */
  bubble: number;
  /** seconds on `clock` when a ring leaves the source */
  beats: readonly number[];
  clock: () => number;
  /** repeat the beats every so many seconds */
  every?: number;
  /** 0: the rings break on her bubble · 1: they reach her */
  reach?: number;
  /** ring colour (0..1 rgb) */
  tint?: readonly [number, number, number];
  /** how strong the rings are now (default 1) */
  power?: () => number;
  /** how faded the picture itself is, 0..1 */
  grey?: number;
}

const RINGS = 8;
const LIFE = 3;
const VERT = `attribute vec2 a; varying vec2 uv; void main(){ uv = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`;
const FRAG = `
precision highp float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 src, girl;
uniform float ages[${RINGS}];
uniform float bubble, hush, reach, power, grey, time;
uniform vec3 tint;
const float AR = 1.777778;
void main(){
  vec2 p = vec2(uv.x*AR, uv.y), S = vec2(src.x*AR, src.y), G = vec2(girl.x*AR, girl.y);
  vec2 g = p - G;
  float a = atan(g.y, g.x);
  // the edge of the bubble breathes a little, like a drop of water
  float edge = bubble * (1. + .018*sin(a*3. + time*1.3) + .012*sin(a*5. - time*1.9));
  float dg = length(g);
  float inside = 1. - smoothstep(edge*.9, edge*1.04, dg);
  vec2 d = p - S;
  float r = length(d) + 1e-4;
  float push = 0., glow = 0., hit = 0.;
  for (int i = 0; i < ${RINGS}; i++) {
    float t = ages[i];
    if (t < 0.) continue;
    float R = .03 + t*.6, w = .014 + t*.02;
    float x = (r - R)/w;
    float life = exp(-t*1.05)*smoothstep(0., .1, t);
    float e = exp(-x*x)*life;
    push -= x*e;
    glow += e;
    float m = (dg - edge)/.012, n = (r - R)/(w*3.);
    hit += exp(-m*m)*exp(-n*n)*life;
  }
  float through = mix(1. - inside, 1., reach);
  push *= through; glow *= through; hit *= 1. - reach;
  vec2 off = (d/r)*push*.017*power + (g/max(dg,1e-4))*hit*.008*power;
  vec2 q = (p + off)/vec2(AR,1.), k = off*.35/vec2(AR,1.);
  vec3 c = vec3(texture2D(tex, q + k).r, texture2D(tex, q).g, texture2D(tex, q - k).b);
  float l = dot(c, vec3(.299,.587,.114));
  c = mix(c, vec3(l), grey);
  float near = 1. - smoothstep(edge*.8, edge*1.9, dg);
  c = mix(c, l*vec3(.58,.65,.8), hush*(1. - near)*.96);
  c += tint*(glow*.34 + hit*.6)*power*(1. - hush*.45);
  gl_FragColor = vec4(c, 1.);
}`;

let canvas: HTMLCanvasElement | null = null;
let gl: WebGLRenderingContext | null = null;
let loc: Record<string, WebGLUniformLocation | null> = {};
let broken = false;
let shot: LensShot | null = null;
let raf = 0;
let seen: unknown = null;
let seenAt = -1;

function init(): boolean {
  if (gl) return true;
  if (broken) return false;
  canvas = document.createElement('canvas');
  canvas.className = 'film-lens';
  gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  const g = gl;
  if (!g) return !(broken = true);
  const make = (type: number, code: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, code);
    g.compileShader(s);
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, make(g.VERTEX_SHADER, VERT));
  g.attachShader(prog, make(g.FRAGMENT_SHADER, FRAG));
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
    console.warn('lens:', g.getProgramInfoLog(prog));
    gl = null;
    return !(broken = true);
  }
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const at = g.getAttribLocation(prog, 'a');
  g.enableVertexAttribArray(at);
  g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
  for (const n of ['src', 'girl', 'ages', 'bubble', 'hush', 'reach', 'power', 'grey', 'time', 'tint']) loc[n] = g.getUniformLocation(prog, n);
  canvas.addEventListener('webglcontextlost', () => {
    broken = true;
    gl = null;
    lens.hide();
  });
  return true;
}

function draw(now: number): void {
  raf = requestAnimationFrame(draw);
  const g = gl;
  const s = shot;
  if (!g || !s || !canvas) return;
  const pic = s.picture();
  const video = pic instanceof HTMLVideoElement ? pic : null;
  const ready = !!pic && (video ? video.readyState >= 2 : (pic as HTMLImageElement).complete && (pic as HTMLImageElement).naturalWidth > 0);
  if (!ready) return void (canvas.style.opacity = '0');
  const mark = video ? video.currentTime : 0;
  if (seen !== pic || seenAt !== mark) {
    try {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, pic!);
    } catch {
      return;
    }
    seen = pic;
    seenAt = mark;
  }
  const ages = new Float32Array(RINGS).fill(-1);
  const t = s.clock();
  let n = 0;
  const loops = s.every ? Math.ceil(LIFE / s.every) + 1 : 1;
  for (let l = 0; l < loops; l++)
    for (const b of s.beats) {
      const age = s.every ? (((t - b) % s.every) + s.every) % s.every + l * s.every : t - b;
      if (age >= 0 && age < LIFE && age <= t && n < RINGS) ages[n++] = age;
    }
  g.uniform2f(loc.src, s.from[0], s.from[1]);
  g.uniform2f(loc.girl, s.girl[0], s.girl[1]);
  g.uniform1fv(loc.ages, ages);
  g.uniform1f(loc.bubble, s.bubble);
  g.uniform1f(loc.hush, deafness());
  g.uniform1f(loc.reach, s.reach ?? 0);
  g.uniform1f(loc.power, s.power?.() ?? 1);
  g.uniform1f(loc.grey, s.grey ?? 0);
  g.uniform1f(loc.time, now / 1000);
  const [r, gg, b] = s.tint ?? [1, 0.76, 0.34];
  g.uniform3f(loc.tint, r, gg, b);
  g.drawArrays(g.TRIANGLES, 0, 3);
  canvas.style.opacity = '1';
}

export const lens = {
  /** Draw `next` over its picture inside `host`. Returns false when the plain picture should be used instead. */
  show(host: HTMLElement, next: LensShot): boolean {
    if (isReduced() || tier >= 2 || !init() || !gl || !canvas) {
      this.hide();
      return false;
    }
    if (shot === next && canvas.parentElement === host) return true;
    const [w, h] = tier === 0 ? [1600, 900] : [960, 540];
    if (canvas.width !== w) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    canvas.style.opacity = '0';
    if (canvas.parentElement !== host) host.appendChild(canvas);
    shot = next;
    seen = null;
    cancelAnimationFrame(raf);
    draw(performance.now());
    return true;
  },
  hide(only?: LensShot): void {
    if (only && shot !== only) return;
    shot = null;
    cancelAnimationFrame(raf);
    canvas?.remove();
  },
  /** true while this shot is being drawn */
  shows: (s: LensShot): boolean => shot === s,
};
onTier((t) => t >= 2 && lens.hide());
