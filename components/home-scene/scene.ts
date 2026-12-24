/**
 * The home page miniature: a guest books on the operator's own website (the phone), the booking
 * reaches the boat, the balloon and the bus, and the day is run from one place.
 * Everything is a generic desert-and-sea landscape built here; it depicts no real place or customer.
 */
import { add, blend, breathe, clamp, mix, noise, place, Renderer, scale, seeded, Shape, smooth, type Spark, type Vec3 } from '@/lib/scene/engine';
import type { SceneFactory } from '@/lib/scene/mount';

export const HOME_VIEWS = ['book', 'answer', 'run'] as const;
export type HomeView = (typeof HOME_VIEWS)[number];

const TAU = Math.PI * 2, RADIUS = 10, SEA = -0.28;
const GOLD = 0xf2c266;

/** Sand with dunes at the back, sloping under the sea at the front right. */
function land(x: number, z: number) {
  const r = Math.hypot(x, z), shore = smooth(-1.2, 2.6, x * 0.72 + z * 0.62 - 2.2 + Math.sin(x * 0.9 - z * 0.6) * 0.55);
  const back = smooth(0.5, 7, -z * 0.7 - x * 0.35 + 1.5);
  const dunes = (Math.pow(1 - Math.abs(Math.sin(x * 0.52 + z * 0.3 + noise(x * 0.3, z * 0.3) * 2.2)), 1.6) * 0.95 + noise(x * 0.7, z * 0.7) * 0.25) * back;
  return mix(dunes * smooth(RADIUS + 0.2, RADIUS - 1.4, r), -1.15, shore);
}
const onLand = (x: number, z: number): Vec3 => [x, land(x, z), z];
const BUS: Vec3 = [-0.6, 0, 4.4], BOAT: Vec3 = [5.4, SEA, 3.2], BALLOON: Vec3 = [2.6, 5.4, -3.4], PHONE: Vec3 = [-5.1, 0, 2.2];
/** The road the bus drives, a gentle loop over the flat sand. */
const road = (t: number): [number, number] => [-1.7 + Math.cos(t) * 3.1, 1.1 + Math.sin(t) * 3.0];

function arc(from: Vec3, to: Vec3, lift: number, n = 28): Vec3[] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [mix(from[0], to[0], t), mix(from[1], to[1], t) + Math.sin(t * Math.PI) * lift, mix(from[2], to[2], t)] as Vec3; });
}

function island() {
  const s = new Shape();
  s.ground(56, 120, (u, v) => { const r = Math.pow(u, 0.75) * RADIUS; return [Math.sin(v * TAU) * r, Math.cos(v * TAU) * r]; }, land, (x, z, y) => {
    const wet = smooth(0.12, -0.12, y), ripple = noise(x * 5, z * 5) * 0.3 + noise(x * 1.3, z * 1.3) * 0.4;
    return blend(blend(0xd79c62, 0xb97440, ripple), blend(0xb98d58, 0x2f7d80, smooth(-0.3, -1, y)), wet);
  });
  // Cut edge: bands of sand and rock, narrowing to an uneven foot.
  const bands = [0xc58c4f, 0x9a6237, 0x7a4a2c, 0x5b3522], sides = 120;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU, b = ((i + 1) / sides) * TAU;
    const at = (t: number, k: number): Vec3 => { const top = land(Math.sin(t) * RADIUS, Math.cos(t) * RADIUS); const w = noise(Math.sin(t) * 6 + 20, Math.cos(t) * 6 + k); const r = RADIUS * (1 - Math.pow(k / 4, 2.2) * 0.3) - (k ? w * 0.35 : 0); return [Math.sin(t) * r, k === 0 ? top : mix(top, -3.1 - w * 0.5, k / 4), Math.cos(t) * r]; };
    for (let k = 0; k < 4; k++) s.paint(bands[k]).quad(at(a, k + 1), at(b, k + 1), at(b, k), at(a, k));
  }
  return s;
}

function sea() {
  const s = new Shape(); const wave = (x: number, z: number) => (land(x, z) > 0 ? -0.8 : 0); // tucked away under dry land
  s.ground(26, 96, (u, v) => { const x = Math.sin(v * TAU), z = Math.cos(v * TAU), r = u * RADIUS * (land(x * RADIUS, z * RADIUS) > SEA ? 0.9 : 0.995); return [x * r, z * r]; }, wave, (x, z) => blend(0x2aa5a8, 0x0d5a78, smooth(0.1, -1.1, land(x, z))));
  return s;
}

function pyramids() {
  const s = new Shape();
  ([[-4.3, -5.0, 3.3, 2.1], [-1.4, -6.5, 2.7, 1.75], [-6.8, -3.0, 1.7, 1.1]] as const).forEach(([x, z, b, h], i) => s.at(place([x, land(x, z) - 0.45, z], 0.35)).paint([0xd59b60, 0xcc9156, 0xd9a269][i]).pyramid(b, b, h + 0.45));
  return s;
}

function palms() {
  const s = new Shape(), rnd = seeded(11);
  const spots: Array<[number, number, number]> = [[0.9, -1.4, 1.25], [1.7, -2.1, 1], [0.1, -2.3, 0.9], [2.5, -0.9, 0.8], [-7.6, 0.4, 1.05], [-8.2, 1.4, 0.8], [4.7, -5.6, 1], [5.4, -4.8, 0.8]];
  for (const [x, z, size] of spots) {
    const base = onLand(x, z), lean = (rnd() - 0.5) * 0.5, turn = rnd() * TAU; const top: Vec3 = [Math.sin(turn) * lean, 1.7, Math.cos(turn) * lean];
    s.at(place(base, 0, size)).paint(0x7b5233).tube([[0, -0.2, 0], [top[0] * 0.3, 0.8, top[2] * 0.3], top], 0.06, 6);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rnd() * 0.4, len = 0.85 + rnd() * 0.25, w = 0.13; const d: Vec3 = [Math.sin(a), 0, Math.cos(a)], o: Vec3 = [Math.cos(a) * w, 0, -Math.sin(a) * w];
      const mid = add(add(top, scale(d, len * 0.5)), [0, 0.2, 0]), tip = add(add(top, scale(d, len)), [0, -0.28, 0]);
      s.paint(i % 2 ? 0x3f8a57 : 0x57a363).tri(top, add(mid, o), sub3(mid, o)).tri(add(mid, o), tip, sub3(mid, o));
    }
  }
  return s;
}
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

function track() {
  const s = new Shape().paint(0x8a6240), n = 90;
  for (let i = 0; i < n; i++) {
    const edge = (t: number, o: number): Vec3 => { const [x, z] = road(t), [a, b] = road(t + 0.01); const l = Math.hypot(a - x, b - z); const px = x + ((b - z) / l) * o, pz = z - ((a - x) / l) * o; return [px, Math.max(land(px, pz), land(x, z)) + 0.035, pz]; };
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; s.paint(0x8d6644).quad(edge(a, 0.3), edge(b, 0.3), edge(b, -0.3), edge(a, -0.3));
    if (i % 3 === 0) s.paint(0xf0d8a8).quad(add(edge(a, 0.03), [0, 0.012, 0]), add(edge(b, 0.03), [0, 0.012, 0]), add(edge(b, -0.03), [0, 0.012, 0]), add(edge(a, -0.03), [0, 0.012, 0]));
  }
  return s;
}

function bus() {
  const s = new Shape(), body = (m: Vec3) => s.at(place(m));
  body([0, 0.16, 0]).paint(0xf6efe2).box(0.62, 0.36, 1.42); body([0, 0.52, -0.05]).paint(0x18323c).box(0.56, 0.24, 1.2); body([0, 0.76, -0.05]).paint(0xf6efe2).box(0.6, 0.07, 1.26);
  body([0, 0.3, 0]).paint(GOLD).box(0.635, 0.09, 1.43); for (const z of [-0.32, 0.02, 0.34]) body([0, 0.52, z]).paint(0xf6efe2).box(0.58, 0.24, 0.05);
  body([0, 0.83, -0.1]).paint(0xb5532c).box(0.4, 0.13, 0.5); body([0, 0.24, 0.715]).paint(0xfff1c4, 0.8).box(0.5, 0.07, 0.02);
  for (const [x, z] of [[-0.3, 0.44], [0.3, 0.44], [-0.3, -0.44], [0.3, -0.44]]) s.at(place([x - 0.05, 0.15, z], 0, 1, 0, -Math.PI / 2)).paint(0x1b1712).cylinder(0.15, 0.15, 0.1, 12);
  return s;
}

function boat() {
  const s = new Shape(), n = 14;
  const rib = (t: number) => { const w = Math.pow(Math.sin(clamp(t * 0.94 + 0.06) * Math.PI), 0.7) * 0.42, z = mix(-1.25, 1.25, t), rise = Math.pow(Math.abs(t - 0.5) * 2, 2.4) * 0.34; return { l: [-w, 0.3 + rise, z] as Vec3, r: [w, 0.3 + rise, z] as Vec3, k: [0, -0.16 + rise * 0.8, z] as Vec3 }; };
  for (let i = 0; i < n; i++) { const a = rib(i / n), b = rib((i + 1) / n); s.paint(0xfaf3e4).quad(a.k, b.k, b.l, a.l).quad(b.k, a.k, a.r, b.r); s.paint(0x9c6a3e).quad(add(a.l, [0, -0.06, 0]), add(b.l, [0, -0.06, 0]), add(b.r, [0, -0.06, 0]), add(a.r, [0, -0.06, 0])); s.paint(0xb5532c).quad(add(a.l, [-0.012, -0.09, 0]), add(b.l, [-0.012, -0.09, 0]), b.l, a.l).quad(add(b.r, [0.012, -0.09, 0]), add(a.r, [0.012, -0.09, 0]), a.r, b.r); }
  s.paint(0x6b4527).tube([[0, 0.1, 0.35], [0, 2.1, 0.35]], 0.035, 6).tube([[0, 0.62, 1.15], [0, 3.15, -0.35]], 0.025, 6);
  // Lateen sail, bellied by the wind.
  const A: Vec3 = [0, 0.62, 1.12], B: Vec3 = [0, 3.1, -0.33], C: Vec3 = [0, 0.62, -1.05], m = 8;
  const cloth = (u: number, v: number): Vec3 => { const p = add(add(scale(A, 1 - u - v), scale(B, u)), scale(C, v)); return add(p, [Math.sin(clamp((1 - u - v) * 1.2 + v) * Math.PI) * 0.34 * (1 - u), 0, 0]); };
  for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) { const f = (a: number, b: number) => cloth(a / m, b / m); s.paint(i === 5 ? GOLD : 0xfffaf0, 0.05).tri(f(i, j), f(i, j + 1), f(i + 1, j)); if (j < m - i - 1) s.tri(f(i + 1, j), f(i, j + 1), f(i + 1, j + 1)); }
  return s;
}

function balloon() {
  const s = new Shape(); const profile: Array<[number, number]> = [];
  // A round crown over a long taper down to the mouth.
  for (let i = 0; i <= 7; i++) { const t = i / 7; profile.push([mix(0.2, 1.24, Math.sin((t * Math.PI) / 2.35) / Math.sin(Math.PI / 2.35)), t * 1.55]); }
  for (let i = 1; i <= 9; i++) { const a = mix(0.16, Math.PI / 2, i / 9); profile.push([Math.max(0.001, Math.cos(a) * 1.3), 1.36 + Math.sin(a) * 1.32]); } const tones = [0xd9622f, 0xf6e7c6, 0xf2c266, 0xf6e7c6];
  s.lathe(profile, 32, (i, r) => (r === 7 ? 0x7e2f1c : tones[Math.floor(i / 2) % 4]));
  s.at(place([0, -0.72, 0])).paint(0x8c5a33).cylinder(0.2, 0.25, 0.32, 10); s.at().paint(0xffc46a, 1).ball(0.09, 8);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; s.paint(0x5b4029).tube([[Math.sin(a) * 0.23, -0.42, Math.cos(a) * 0.23], [Math.sin(a) * 0.24, 0.08, Math.cos(a) * 0.24]], 0.012, 4); }
  return s;
}

/** The operator's own website on a guest's phone: a photo, a month to pick from and one button. */
function phone() {
  const s = new Shape(), put = (x: number, y: number, z = 0.17) => s.at(place([x, y, z]));
  s.at().paint(0x2a2118).slab(2.5, 5, 0.3, 0.38); put(0, 0, 0.002).paint(0xc8975a).slab(2.54, 5.04, 0.16, 0.39); put(0, 0, 0.152).paint(0xf7efe0, 0.1).slab(2.28, 4.78, 0.02, 0.3);
  // photo with a sun, a hill and the sea
  put(0, 1.52).paint(0x3f9fb0, 0.12).slab(2.0, 1.25, 0.02, 0.14); put(0.5, 1.72, 0.185).paint(0xffd27a, 0.5).slab(0.36, 0.36, 0.01, 0.18); s.at(place([0, 0, 0.187])).paint(0xd18a45, 0.08).tri([-0.95, 0.93, 0], [0.25, 0.93, 0], [-0.4, 1.68, 0]).tri([-0.2, 0.93, 0.002], [0.95, 0.93, 0.002], [0.42, 1.38, 0.002]);
  put(-0.42, 0.62).paint(0x3a2c1c).slab(1.15, 0.13, 0.02, 0.06); put(-0.64, 0.41).paint(0xb9a88d).slab(0.7, 0.09, 0.02, 0.04);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { const pick = r === 2 && c === 4, off = (r === 0 && c < 2) || (r === 3 && c > 4); if (off) continue; put(-0.84 + c * 0.28, 0.08 - r * 0.29).paint(pick ? 0xd9531f : 0xd3c2a2, pick ? 0.35 : 0.04).slab(0.21, 0.21, pick ? 0.06 : 0.02, 0.07, 3); }
  return s;
}
const button = () => new Shape().paint(0xe8952b, 0.2).slab(1.96, 0.5, 0.09, 0.22);
const pin = () => { const s = new Shape(); s.at(place([0, 0.72, 0])).paint(0xd9531f, 0.3).ball(0.3, 16); s.at().paint(0xd9531f, 0.25).lathe([[0.001, 0], [0.235, 0.56]], 16); s.at(place([0, 0.72, 0])).paint(0xfffaf0, 0.6).ball(0.31, 4); return s; };
const ring = () => { const s = new Shape().paint(GOLD, 0.8); s.tube(Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * TAU; return [Math.cos(a), Math.sin(a), 0] as Vec3; }), 0.028, 6); return s; };

type Pose = { at: Vec3; yaw: number; pitch: number; distance: number };
const POSES: Record<HomeView, Pose> = {
  book: { at: [0, 1.7, 0], yaw: -0.1, pitch: 0.34, distance: 35 },
  answer: { at: [-0.3, 1.6, 0], yaw: 0.24, pitch: 0.24, distance: 34 },
  run: { at: [0, 1.9, 0], yaw: 0.4, pitch: 0.5, distance: 40 },
};

export const createHomeScene: SceneFactory = async (gl, { small }) => {
  const r = new Renderer(gl, {
    reach: 12.5, centre: [0, 0.5, 0], shadowSize: small ? 1024 : 2048,
    // Fine sand grain and moving light on the water; both follow the ground, not the screen.
    surface: 'if (c.r > c.b * 1.6) c *= .93 + .14 * value(w.xz * 9.); if (o.y == 0. && c.b > c.r * 2.) c += vec3(.5,.62,.55) * (.05 * value(w.xz * vec2(.9, 2.6) + T * .3) + .5 * smoothstep(.8, 1., value(w.xz * vec2(2.2, 7.) + vec2(T * .35, T * .2)) * .6 + value(w.xz * vec2(4., 13.) - vec2(T * .3, 0)) * .5));',
  });
  r.light = { sun: [-0.74, 0.56, 0.5], sunHex: 0xffcf9c, sunPower: 2.75, sky: 0x7f97d0, ground: 0xa05f34, fill: 0.5, exposure: 0.84 };
  r.add(island()); await breathe(); r.add(sea(), place([0, SEA, 0]), { alpha: 0.86, shadow: false }); await breathe(); r.add(pyramids()); r.add(palms()); r.add(track()); await breathe();
  const phoneAt = place([PHONE[0], 2.7, PHONE[2]], 0.42, 1, -0.1); r.add(phone(), phoneAt);
  const press = r.add(button()), vehicle = r.add(bus()), vessel = r.add(boat()), air = r.add(balloon()); await breathe();
  const pins = [0, 1, 2].map(() => r.add(pin())), rings = [0, 1, 2].map(() => r.add(ring(), place(), { alpha: 0, shadow: false }));
  const onPhone = (x: number, y: number, z: number): Vec3 => [phoneAt[0] * x + phoneAt[4] * y + phoneAt[8] * z + phoneAt[12], phoneAt[1] * x + phoneAt[5] * y + phoneAt[9] * z + phoneAt[13], phoneAt[2] * x + phoneAt[6] * y + phoneAt[10] * z + phoneAt[14]];
  const from = onPhone(0, -1.55, 0.35), stops: Vec3[] = [[BOAT[0], 1.2, BOAT[2]], [BALLOON[0], BALLOON[1] - 0.6, BALLOON[2]], [BUS[0], 1, BUS[2]]];
  const paths = [arc(from, stops[0], 3.4), arc(from, stops[1], 2.4), arc(from, stops[2], 1.5)];
  const lines = paths.map((p) => r.add(new Shape().paint(GOLD, 0.35).tube(p, 0.022, 5), place(), { alpha: 0.4, shadow: false }));

  await r.ready();

  let view: HomeView = 'book', pose: Pose = { ...POSES.book }; const weight: Record<HomeView, number> = { book: 1, answer: 0, run: 0 };
  return {
    renderer: r,
    view(name, instant) { if (!(name in POSES)) return; view = name as HomeView; if (instant) { pose = { ...POSES[view] }; for (const k of HOME_VIEWS) weight[k] = k === view ? 1 : 0; } },
    frame(t, dt, pointer, aspect) {
      const go = 1 - Math.exp(-dt * 2.6), want = POSES[view];
      pose = { at: [0, 1, 2].map((i) => mix(pose.at[i], want.at[i], go)) as Vec3, yaw: mix(pose.yaw, want.yaw, go), pitch: mix(pose.pitch, want.pitch, go), distance: mix(pose.distance, want.distance, go) };
      for (const k of HOME_VIEWS) weight[k] = mix(weight[k], k === view ? 1 : 0, go);
      const yaw = pose.yaw + pointer.yaw + Math.sin(t * 0.22) * 0.1, pitch = clamp(pose.pitch + pointer.pitch, 0.08, 1.2), d = pose.distance * Math.max(1, 1.27 / aspect);
      r.camera = { at: pose.at, eye: add(pose.at, [Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d]), fov: 0.5 };

      // Three moving things, always alive.
      const drive = 1.62 + Math.sin(t * 0.16) * 0.5, [bx, bz] = road(drive), [nx, nz] = road(drive + 0.02); const ahead = Math.cos(t * 0.16) >= 0 ? 0 : Math.PI;
      const busAt: Vec3 = [bx, land(bx, bz) + 0.05, bz]; vehicle.model = place(busAt, Math.atan2(nx - bx, nz - bz) + ahead, 1.25);
      const boatAt: Vec3 = [BOAT[0] + Math.sin(t * 0.21) * 0.5, SEA + Math.sin(t * 1.1) * 0.05, BOAT[2] + Math.cos(t * 0.21) * 0.4]; vessel.model = place(boatAt, 0.75 + Math.sin(t * 0.3) * 0.1, 1.15, Math.sin(t * 0.9) * 0.03, Math.sin(t * 1.1) * 0.05);
      const airAt: Vec3 = [BALLOON[0] + Math.sin(t * 0.17) * 0.35, BALLOON[1] + Math.sin(t * 0.45) * 0.22, BALLOON[2]]; air.model = place(airAt, t * 0.08);

      // Book: the button is pressed and a booking travels to each of them.
      const sparks: Spark[] = []; const beat = (t * 0.36) % 1, down = smooth(0, 0.05, beat) * smooth(0.14, 0.07, beat);
      press.model = multiplyInto(phoneAt, place([0, -1.62, 0.2 - down * 0.05])); press.glow = down * 0.5 * weight.book + weight.book * 0.08;
      paths.forEach((path, i) => { const run = clamp((beat - 0.08 - i * 0.06) / 0.72), at = path[Math.min(path.length - 1, Math.floor(run * (path.length - 1)))]; lines[i].alpha = 0.1 + 0.42 * weight.book + 0.3 * weight.run;
        if (run > 0 && run < 1) for (let k = 0; k < 5; k++) { const p = path[Math.max(0, Math.floor(run * (path.length - 1)) - k)]; sparks.push({ p: k ? p : at, size: 0.62 - k * 0.1, hex: 0xffd27a, alpha: (0.95 - k * 0.18) * Math.max(weight.book, weight.run * 0.7) }); } });
      // Answer: rings leave the phone the way a voice does.
      rings.forEach((o, i) => { const k = (t * 0.34 + i / 3) % 1; o.alpha = Math.min(0.94, weight.answer * smooth(0, 0.15, k) * (1 - k) * 1.3); o.model = multiplyInto(phoneAt, place([0, 0.4, 0.5 + k * 1.6], 0, 0.7 + k * 2.6)); });
      if (weight.answer > 0.05) sparks.push({ p: onPhone(0, 0.4, 0.6), size: 2.2 + Math.sin(t * 3) * 0.25, hex: 0xffc765, alpha: 0.32 * weight.answer });
      // Run: every trip of the day wears a marker.
      const marks: Vec3[] = [add(boatAt, [0, 3.7, -0.3]), add(airAt, [0, 2.95, 0]), add(busAt, [0, 1.3, 0])];
      pins.forEach((o, i) => { const s = smooth(i * 0.12, 0.6 + i * 0.12, weight.run); o.model = place(add(marks[i], [0, Math.abs(Math.sin(t * 1.6 + i)) * 0.14, 0]), yaw, Math.max(0.001, s * 1.7)); });
      sparks.push({ p: add(airAt, [0, 0, 0]), size: 0.8 + Math.sin(t * 7) * 0.1, hex: 0xffb14d, alpha: 0.6 });
      r.sparks = sparks; r.shadowStale = true; return true;
    },
  };
};
function multiplyInto(a: Float32Array, b: Float32Array) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + k] = a[k] * b[c * 4] + a[4 + k] * b[c * 4 + 1] + a[8 + k] * b[c * 4 + 2] + a[12 + k] * b[c * 4 + 3]; return o; }
