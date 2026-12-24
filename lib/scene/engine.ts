/**
 * Small WebGL2 renderer for the site's miniature scenes. No dependency, no downloaded model:
 * every shape is built in code, lit by one sun with soft shadows, over a transparent canvas so
 * the page's own background shows through.
 *
 * Shared file: the same copy lives in each Foxes site that has a scene. Change it in one place
 * and copy it to the others; scene-specific work belongs in the scene, not here.
 */
export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

// ---------- vectors and matrices (column-major) ----------
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (lo: number, hi: number, v: number) => { const t = clamp((v - lo) / (hi - lo)); return t * t * (3 - 2 * t); };

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!;
  return o;
}
export function perspective(fov: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
export function orthographic(r: number, near: number, far: number): Mat4 {
  return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
}
export function lookAt(eye: Vec3, at: Vec3): Mat4 {
  const z = normalize(sub(eye, at)); const x = normalize(cross(Math.abs(z[1]) > .999 ? [0, 0, 1] : [0, 1, 0], z)); const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
/** Place, then turn about Y, X and Z, then size. */
export function place(p: Vec3 = [0, 0, 0], ry = 0, s: number | Vec3 = 1, rx = 0, rz = 0): Mat4 {
  const [sx, sy, sz] = typeof s === "number" ? [s, s, s] : s;
  const cy = Math.cos(ry), ny = Math.sin(ry), cx = Math.cos(rx), nx = Math.sin(rx), cz = Math.cos(rz), nz = Math.sin(rz);
  return new Float32Array([
    (cy * cz + ny * nx * nz) * sx, cx * nz * sx, (-ny * cz + cy * nx * nz) * sx, 0,
    (-cy * nz + ny * nx * cz) * sy, cx * cz * sy, (ny * nz + cy * nx * cz) * sy, 0,
    ny * cx * sz, -nx * sz, cy * cx * sz, 0, p[0], p[1], p[2], 1]);
}
const point = (m: Mat4, p: Vec3): Vec3 => [m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!, m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!, m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!];
/** Normals under uneven scaling need the cofactor matrix, not the matrix itself. */
function direction(m: Mat4, n: Vec3): Vec3 {
  const a: Vec3 = [m[0]!, m[1]!, m[2]!], b: Vec3 = [m[4]!, m[5]!, m[6]!], c: Vec3 = [m[8]!, m[9]!, m[10]!];
  return normalize(add(add(scale(cross(b, c), n[0]), scale(cross(c, a), n[1])), scale(cross(a, b), n[2])));
}

/** Gives the page a turn between two pieces of work. */
export const breathe = (ms = 0) => new Promise<void>((done) => setTimeout(done, ms));

/** Repeatable "random" so every visitor, and the still picture, gets the same scene. */
export function seeded(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function noise(x: number, z: number): number {
  const h = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
  return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
}

// ---------- shapes ----------
const STRIDE = 20; // position 3×float, normal 4×int8, colour 4×uint8 (alpha = how much it glows)

export class Shape {
  private data: number[] = []; private colour: [number, number, number, number] = [200, 200, 200, 0]; private m: Mat4 = place();
  /** Colour for what follows; `glow` 0–1 lights the surface from within. */
  paint(hex: number, glow = 0) { this.colour = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, Math.round(clamp(glow) * 255)]; return this; }
  at(m: Mat4 = place()) { this.m = m; return this; }
  vertex(p: Vec3, n: Vec3, hex?: number) {
    const q = point(this.m, p), d = direction(this.m, n), c = this.colour;
    this.data.push(q[0], q[1], q[2], d[0], d[1], d[2], hex === undefined ? c[0] : (hex >> 16) & 255, hex === undefined ? c[1] : (hex >> 8) & 255, hex === undefined ? c[2] : hex & 255, c[3]);
  }
  tri(a: Vec3, b: Vec3, c: Vec3) { const n = normalize(cross(sub(b, a), sub(c, a))); this.vertex(a, n); this.vertex(b, n); this.vertex(c, n); return this; }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3) { return this.tri(a, b, c).tri(a, c, d); }
  /** Sits on y = 0 and is centred on x and z. */
  box(w: number, h: number, d: number) {
    const x = w / 2, z = d / 2;
    return this.quad([-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]).quad([x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z])
      .quad([x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]).quad([-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z])
      .quad([-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]).quad([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]);
  }
  /** Four sloping sides; `top` is the side length left at the top (0 = a point). */
  pyramid(bx: number, bz: number, h: number, top = 0) {
    const x = bx / 2, z = bz / 2, t = top / 2;
    return this.quad([-x, 0, z], [x, 0, z], [t, h, t], [-t, h, t]).quad([x, 0, -z], [-x, 0, -z], [-t, h, -t], [t, h, -t])
      .quad([x, 0, z], [x, 0, -z], [t, h, -t], [t, h, t]).quad([-x, 0, -z], [-x, 0, z], [-t, h, t], [-t, h, -t])
      .quad([-t, h, t], [t, h, t], [t, h, -t], [-t, h, -t]);
  }
  /** Turns a profile of [radius, height] points about the Y axis. `hue` may colour each side. */
  lathe(profile: Array<[number, number]>, sides = 24, hue?: (side: number, row: number) => number) {
    for (let r = 0; r < profile.length - 1; r++) {
      const slope = (k: number): Vec3 => { const a = profile[Math.max(0, k - 1)], b = profile[Math.min(profile.length - 1, k + 1)]; return [b![1] - a![1], -(b![0] - a![0]), 0]; };
      const [r0, y0] = profile[r]!, [r1, y1] = profile[r + 1]!; const n0 = slope(r), n1 = slope(r + 1);
      for (let i = 0; i < sides; i++) {
        const c = hue?.(i, r); const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2;
        const v = (rad: number, y: number, t: number, n: Vec3) => this.vertex([Math.sin(t) * rad, y, Math.cos(t) * rad], normalize([Math.sin(t) * n[0], n[1], Math.cos(t) * n[0]]), c);
        v(r0, y0, a, n0); v(r0, y0, b, n0); v(r1, y1, b, n1); v(r0, y0, a, n0); v(r1, y1, b, n1); v(r1, y1, a, n1);
      }
    }
    return this;
  }
  cylinder(r0: number, r1: number, h: number, sides = 12) { this.lathe([[r0, 0], [r1, h]], sides); if (r1 > 0) this.disc(r1, h, sides); return this; }
  disc(r: number, y: number, sides = 24) { for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2; this.tri([0, y, 0], [Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(b) * r, y, Math.cos(b) * r]); } return this; }
  ball(r: number, sides = 16) { const p: Array<[number, number]> = []; for (let i = 0; i <= sides / 2; i++) { const a = (i / (sides / 2)) * Math.PI; p.push([Math.sin(a) * r, -Math.cos(a) * r]); } return this.lathe(p, sides); }
  /** A round-cornered slab standing on XY with thickness along Z, front face at z = depth / 2. */
  slab(w: number, h: number, depth: number, radius: number, steps = 6) {
    const e: Array<[number, number]> = [];
    ([[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const).forEach(([sx, sy, q]) => { for (let i = 0; i <= steps; i++) { const a = ((q + i / steps) * Math.PI) / 2; e.push([sx * (w / 2 - radius) + Math.cos(a) * radius, sy * (h / 2 - radius) + Math.sin(a) * radius]); } });
    const z = depth / 2;
    e.forEach((p, i) => { const q = e[(i + 1) % e.length]; this.tri([0, 0, z], [p[0], p[1], z], [q![0], q![1], z]).tri([0, 0, -z], [q![0], q![1], -z], [p[0], p[1], -z]).quad([p[0], p[1], z], [p[0], p[1], -z], [q![0], q![1], -z], [q![0], q![1], z]); });
    return this;
  }
  /** A round tube through the points. */
  tube(path: Vec3[], r: number, sides = 6) {
    const rings = path.map((p, i) => {
      const d = normalize(sub(path[Math.min(path.length - 1, i + 1)]!, path[Math.max(0, i - 1)]!)); const u = normalize(cross(Math.abs(d[1]) > .95 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u);
      return Array.from({ length: sides + 1 }, (_, k) => { const a = (k / sides) * Math.PI * 2; const n = add(scale(u, Math.cos(a)), scale(v, Math.sin(a))); return { p: add(p, scale(n, r)), n }; });
    });
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) { const a = rings[i]![k], b = rings[i]![k + 1], c = rings[i + 1]![k + 1], d = rings[i + 1]![k]; for (const v of [a, b, c, a, c, d]) this.vertex(v!.p, v!.n); }
    return this;
  }
  /** Ground from a height function over a grid the caller lays out, with smooth normals. */
  ground(nu: number, nv: number, at: (u: number, v: number) => [number, number], height: (x: number, z: number) => number, hue: (x: number, z: number, y: number) => number, eps = .02) {
    const make = (u: number, v: number) => { const [x, z] = at(u / nu, v / nv); const y = height(x, z); const n = normalize([height(x - eps, z) - height(x + eps, z), 2 * eps, height(x, z - eps) - height(x, z + eps)]); return { p: [x, y, z] as Vec3, n, c: hue(x, z, y) }; };
    let last = Array.from({ length: nv + 1 }, (_, v) => make(0, v));
    for (let u = 1; u <= nu; u++) { const row = Array.from({ length: nv + 1 }, (_, v) => make(u, v)); for (let v = 0; v < nv; v++) for (const k of [last[v], row[v], row[v + 1], last[v], row[v + 1], last[v + 1]]) this.vertex(k!.p, k!.n, k!.c); last = row; }
    return this;
  }
  get triangles() { return this.data.length / 30; }
  pack(): ArrayBuffer {
    const n = this.data.length / 10, out = new ArrayBuffer(n * STRIDE), v = new DataView(out);
    for (let i = 0; i < n; i++) { const o = i * STRIDE, d = i * 10; for (let k = 0; k < 3; k++) { v.setFloat32(o + k * 4, this.data[d + k]!, true); v.setInt8(o + 12 + k, Math.round(this.data[d + 3 + k]! * 127)); } for (let k = 0; k < 4; k++) v.setUint8(o + 16 + k, this.data[d + 6 + k]!); }
    return out;
  }
}

/** Blend two 0xRRGGBB colours. */
export const blend = (a: number, b: number, t: number) => [16, 8, 0].reduce((o, s) => o | (Math.round(mix((a >> s) & 255, (b >> s) & 255, clamp(t))) << s), 0);
export const rgb = (hex: number): Vec3 => [16, 8, 0].map((s) => Math.pow(((hex >> s) & 255) / 255, 2.2)) as Vec3;

// ---------- renderer ----------
export type Thing = { model: Mat4; alpha: number; glow: number; shadow: boolean; count: number; vao: WebGLVertexArrayObject; buffer: WebGLBuffer };
export type Spark = { p: Vec3; size: number; hex: number; alpha: number };
export type Light = { sun: Vec3; sunHex: number; sunPower: number; sky: number; ground: number; fill: number; exposure: number };
export type Camera = { eye: Vec3; at: Vec3; fov: number };

const VERTEX = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c;
uniform mat4 V, M, L; out vec3 w, q, s; out vec4 k; out vec3 o;
void main(){ vec4 a = M * vec4(p, 1.); w = a.xyz; o = p; q = mat3(M) * n; k = vec4(pow(c.rgb, vec3(2.2)), c.a); vec4 b = L * vec4(a.xyz + normalize(q) * SHIFT, 1.); s = b.xyz * .5 + .5; gl_Position = V * a; }`;
const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 w, q, s; in vec4 k; in vec3 o; out vec4 f;
uniform vec3 D, S, H, G, E; uniform float A, W, X, T; uniform vec4 F; uniform sampler2DShadow Z;
float hash(vec2 v){ return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
float value(vec2 v){ vec2 i = floor(v), u = fract(v); u = u * u * (3. - 2. * u); return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y); }
vec3 surface(vec3 w, vec3 n, vec3 c){ SURFACE return c; }
float lit(){ if (s.z > 1. || any(lessThan(s.xy, vec2(0))) || any(greaterThan(s.xy, vec2(1)))) return 1.; float r = 0.; float t = TEXEL;
 for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) r += texture(Z, vec3(s.xy + vec2(x, y) * t * 1.4, s.z - .0012)); return r / 9.; }
void main(){ vec3 n = normalize(q); vec3 v = normalize(E - w); if (dot(n, v) < 0. && gl_FrontFacing == false) n = -n;
 vec3 c = surface(w, n, k.rgb); float d = max(dot(n, D), 0.); vec3 light = S * d * (d > 0. ? lit() : 0.) + mix(G, H, n.y * .5 + .5);
 float rim = pow(1. - max(dot(n, v), 0.), 4.) * .18; vec3 r = c * light + H * rim + c * (k.a + W) * 2.2;
 r *= X; r = clamp((r * (2.51 * r + .03)) / (r * (2.43 * r + .59) + .14), 0., 1.); r = pow(r, vec3(1. / 2.2)); r += (hash(gl_FragCoord.xy) - .5) / 255.;
 float e = A * (F.w > 0. ? 1. - smoothstep(F.z, F.w, distance(w.xz, F.xy)) : 1.); f = vec4(r * e, e); }`;
const SHADOW_VERTEX = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 V, M; void main(){ gl_Position = V * M * vec4(p, 1.); }`;
const SHADOW_FRAGMENT = `#version 300 es
precision mediump float; void main(){}`;
const SPARK_VERTEX = `#version 300 es
layout(location=0) in vec4 p; layout(location=1) in vec4 c; uniform mat4 V; uniform float R; out vec4 k; void main(){ k = c; gl_Position = V * vec4(p.xyz, 1.); gl_PointSize = p.w * R / gl_Position.w; }`;
const SPARK_FRAGMENT = `#version 300 es
precision mediump float; in vec4 k; out vec4 f; void main(){ float d = length(gl_PointCoord * 2. - 1.); float a = pow(max(0., 1. - d), 2.2) * k.a; f = vec4(k.rgb * a, a * .25); }`;

export type RendererOptions = {
  /** Extra GLSL that may change `c` from world position `w`, object position `o`, normal `n`, time `T`. */
  surface?: string;
  /** Half-width of the square the sun's shadow covers, and its centre. */
  reach: number; centre?: Vec3; shadowSize?: number; shift?: number;
  /** Ground fades out between these distances from a point: [x, z, from, to]. */
  fade?: [number, number, number, number];
};

export class Renderer {
  readonly things: Thing[] = []; sparks: Spark[] = [];
  light: Light = { sun: [1, 1, 1], sunHex: 0xffffff, sunPower: 2, sky: 0x88aacc, ground: 0x554433, fill: .6, exposure: 1 };
  camera: Camera = { eye: [0, 5, 10], at: [0, 0, 0], fov: .6 };
  /** A scene whose solid parts never move sets this once and the shadow is drawn once. */
  shadowStale = true;
  private readonly main: WebGLProgram; private readonly dark: WebGLProgram; private readonly dots: WebGLProgram;
  private readonly depth: WebGLTexture; private readonly frame: WebGLFramebuffer; private readonly sparkVao: WebGLVertexArrayObject; private readonly sparkBuffer: WebGLBuffer;
  private readonly size: number; private readonly at = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext, private readonly options: RendererOptions) {
    this.size = options.shadowSize ?? 2048;
    const fill = (s: string) => s.replace("SHIFT", (options.shift ?? options.reach / 400).toFixed(5)).replace("TEXEL", (1 / this.size).toFixed(7)).replace("SURFACE", options.surface ?? "");
    [this.main, this.dark, this.dots] = this.link([[fill(VERTEX), fill(FRAGMENT)], [SHADOW_VERTEX, SHADOW_FRAGMENT], [SPARK_VERTEX, SPARK_FRAGMENT]]);
    this.depth = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.size, this.size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k!, v!);
    this.frame = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.sparkVao = gl.createVertexArray()!; this.sparkBuffer = gl.createBuffer()!; gl.bindVertexArray(this.sparkVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null);
  }

  private link(sources: Array<[string, string]>) {
    const gl = this.gl;
    const made = sources.map(([v, f]) => { const p = gl.createProgram()!; const shaders = ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const).map(([type, text]) => { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); return s; }); return { p, shaders }; });
    for (const { p } of made) gl.linkProgram(p);
    this.pending = made; return made.map(({ p }) => p) as [WebGLProgram, WebGLProgram, WebGLProgram];
  }
  private pending: Array<{ p: WebGLProgram; shaders: WebGLShader[] }> = [];
  /** Shaders are all sent first and only asked about once finished, so the page never waits on the compiler. */
  async ready() {
    const gl = this.gl, side = gl.getExtension("KHR_parallel_shader_compile");
    if (side) for (let i = 0; i < 300 && this.pending.some(({ p }) => !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR)); i++) await breathe(16);
    for (const { p, shaders } of this.pending) { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`scene shader: ${shaders.map((s) => gl.getShaderInfoLog(s)).join(" ")}`); shaders.forEach((s) => gl.deleteShader(s)); }
    this.pending = []; return this;
  }
  private u(p: WebGLProgram, name: string) { const key = (p === this.main ? "m" : p === this.dark ? "d" : "s") + name; if (!this.at.has(key)) this.at.set(key, this.gl.getUniformLocation(p, name)); return this.at.get(key)!; }

  add(shape: Shape, model: Mat4 = place(), options: Partial<Pick<Thing, "alpha" | "glow" | "shadow">> = {}): Thing {
    const gl = this.gl, vao = gl.createVertexArray()!, buffer = gl.createBuffer()!, bytes = shape.pack();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, STRIDE, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 16); gl.bindVertexArray(null);
    const thing: Thing = { model, alpha: 1, glow: 0, shadow: true, count: bytes.byteLength / STRIDE, vao, buffer, ...options };
    this.things.push(thing); this.shadowStale = true; return thing;
  }

  /** Where a world point lands on the canvas, 0–1 from the top left; `front` is false behind the camera. */
  project(p: Vec3, aspect: number) {
    const m = this.matrix(aspect); const w = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!; const q = point(m, p);
    return { x: (q[0] / w) * .5 + .5, y: .5 - (q[1] / w) * .5, front: w > 0 };
  }
  private matrix(aspect: number) { const { eye, at, fov } = this.camera; const d = Math.hypot(...sub(eye, at)); return multiply(perspective(fov, aspect, d / 60, d * 12), lookAt(eye, at)); }

  draw(width: number, height: number, time = 0) {
    const gl = this.gl, { reach, centre = [0, 0, 0], fade = [0, 0, 0, 0] } = this.options, l = this.light, sun = normalize(l.sun);
    const L = multiply(orthographic(reach, .1, reach * 6), lookAt(add(centre, scale(sun, reach * 3)), centre));
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    if (this.shadowStale) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame); gl.viewport(0, 0, this.size, this.size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.dark); gl.uniformMatrix4fv(this.u(this.dark, "V"), false, L);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      for (const t of this.things) if (t.shadow && t.alpha > .5) { gl.uniformMatrix4fv(this.u(this.dark, "M"), false, t.model); gl.bindVertexArray(t.vao); gl.drawArrays(gl.TRIANGLES, 0, t.count); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.shadowStale = false;
    }
    const V = this.matrix(width / height), p = this.main, u = (n: string) => this.u(p, n);
    gl.viewport(0, 0, width, height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(p);
    gl.uniformMatrix4fv(u("V"), false, V); gl.uniformMatrix4fv(u("L"), false, L); gl.uniform3fv(u("D"), sun); gl.uniform3fv(u("S"), scale(rgb(l.sunHex), l.sunPower)); gl.uniform3fv(u("H"), scale(rgb(l.sky), l.fill)); gl.uniform3fv(u("G"), scale(rgb(l.ground), l.fill));
    gl.uniform3fv(u("E"), this.camera.eye); gl.uniform1f(u("X"), l.exposure); gl.uniform1f(u("T"), time); gl.uniform4fv(u("F"), fade); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.depth); gl.uniform1i(u("Z"), 0);
    const paint = (t: Thing) => { gl.uniformMatrix4fv(u("M"), false, t.model); gl.uniform1f(u("A"), t.alpha); gl.uniform1f(u("W"), t.glow); gl.bindVertexArray(t.vao); gl.drawArrays(gl.TRIANGLES, 0, t.count); };
    if (fade[3] > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    for (const t of this.things) if (t.alpha >= 1) paint(t);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const t of this.things) if (t.alpha < 1 && t.alpha > .01) paint(t);
    if (this.sparks.length) {
      const d = new Float32Array(this.sparks.length * 8); this.sparks.forEach((s, i) => d.set([...s.p, s.size, ((s.hex >> 16) & 255) / 255, ((s.hex >> 8) & 255) / 255, (s.hex & 255) / 255, s.alpha], i * 8));
      gl.useProgram(this.dots); gl.uniformMatrix4fv(this.u(this.dots, "V"), false, V); gl.uniform1f(this.u(this.dots, "R"), height / Math.tan(this.camera.fov / 2)); gl.bindVertexArray(this.sparkVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuffer); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, this.sparks.length);
    }
    gl.depthMask(true); gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl; for (const t of this.things) { gl.deleteVertexArray(t.vao); gl.deleteBuffer(t.buffer); } this.things.length = 0;
    gl.deleteVertexArray(this.sparkVao); gl.deleteBuffer(this.sparkBuffer); gl.deleteTexture(this.depth); gl.deleteFramebuffer(this.frame); for (const p of [this.main, this.dark, this.dots]) gl.deleteProgram(p);
  }
}
