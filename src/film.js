// the film: where the camera stands, which lens it carries, what burns. one deterministic picture for any instant
import { T, V, E, clamp, lerp, ss, lin, n1, TAU, h1 } from './util.js';
import { Engine, U, mat } from './engine.js';
import { SWORD_V, SWORD_F } from './glsl.js';
import { great, katana, blue } from './swords.js';
import { makeWorld, bakeAO } from './world.js';
import { makeFx, makeTrack, makeBranch, NEV } from './fx.js';
import { TIP, TOP, G, K, B, pose, matrixAt, HITS, SKY, BLK } from './acting.js';
export const DUR = 29,
  FPS = 24;
const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const kf = (t, ...k) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++)
    if (t < k[i][0]) {
      const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
      return lerp(k[i - 1][1], k[i][1], (k[i][2] ? E[k[i][2]] : E.io)(u));
    }
  return k[k.length - 1][1];
};
const MO = V(0, 47, -170),
  md = MO.clone().normalize().toArray();
export const KEYS = { dawn: [-0.55, 0.46, -0.7], rise: [-0.36, 0.165, -0.9], storm: md, night: md, clouds: [0, 0.18, -0.98] };
// ---- shots: [start,end,(t,u)=>P(eye, target, lens angle, roll, focus point, aperture radius)]
const P = (p, l, f = 34, r = 0, z = null, a = 0.02) => ({ p, l, f, r, z, a });
const at = (j, y, t) => {
  const r = pose(j, t);
  return V(0, y, 0).applyQuaternion(r.q).add(r.p).toArray();
};
export const SHOTS = [
  [
    0,
    1.05,
    (t, u) =>
      P(
        mix3([0.95, 0.2, 5.3], [0.62, 0.27, 4.5], E.out2(u)),
        mix3([0.35, 1.62, 0], [0.22, 1.58, 0], u),
        42,
        0.0,
        [0, 2.0, 0],
        0.016,
      ),
  ],
  [
    1.05,
    2.0,
    (t, u) =>
      P(
        mix3([0.6, 0.96, 1.62], [0.4, 1.02, 1.34], E.out2(u)),
        mix3([0.05, 1.22, 0], [0.03, 1.24, 0], u),
        31,
        -0.05,
        [0.03, 1.12, 0],
        0.024,
      ),
  ],
  [
    2.0,
    3.0,
    (t, u) =>
      P(
        mix3([-2.5, 0.42, 4.9], [-2.75, 0.55, 4.3], E.out3(u)),
        mix3([-4.5, 2.6, 0.6], [-4.1, 1.75, 1.0], E.out2(clamp(u * 1.8))),
        45,
        0.03,
        [-4.1, 1.8, 1.1],
        0.018,
      ),
  ],
  [
    3.0,
    4.0,
    (t, u) =>
      P(
        mix3([-2.45, 0.85, 4.6], [-2.75, 1.05, 3.95], u),
        mix3([-3.45, 2.02, 0.9], [-3.35, 2.0, 0.8], u),
        38,
        -0.035,
        [-3.9, 2.05, 1.15],
        0.022,
      ),
  ],
  [
    4.0,
    5.36,
    (t, u) =>
      P(
        mix3([-1.75, 0.85, 5.4], [-0.95, 1.05, 4.8], E.io(u)),
        mix3([-1.05, 1.98, 0], [-0.95, 1.92, 0], u),
        38,
        lerp(0.02, -0.03, u),
        [-0.6, 2, 0],
        0.014,
      ),
  ],
  [
    5.36,
    6.1,
    (t, u) =>
      P(
        mix3([-3.55, 0.62, 5.1], [-3.85, 0.7, 4.7], u),
        mix3([-3.7, 2.0, 0.6], [-4.3, 1.9, 0.7], E.out2(u)),
        39,
        0.02,
        [-5.0, 1.95, 0.95],
        0.02,
      ),
  ],
  [
    6.1,
    7.5,
    (t, u) =>
      P(
        mix3([-2.15, 0.34, 4.5], [-1.98, 0.26, 3.7], E.out2(lin(6.1, 7.0, t))),
        t < 7
          ? mix3([-1.9, 3.4, -3], [-1.85, 4.0, -4], ss(6.1, 6.7, t))
          : mix3([-1.85, 4.0, -4], [-1.75, 2.35, -4], E.out4(lin(7, 7.25, t))),
        47,
        -0.02,
        [-1.7, 2.5, -4],
        0.014,
      ),
  ],
  [
    7.5,
    9.0,
    (t, u) =>
      P(
        mix3([-4.3, 0.2, 0.7], [-1.95, 0.24, 1.55], E.io(u)),
        mix3([-1.75, 2.15, -4], [-1.7, 2.45, -4], u),
        34,
        lerp(-0.06, 0.02, u),
        [-1.7, 2.6, -4],
        0.022,
      ),
  ],
  [
    9.0,
    10.0,
    (t, u) =>
      P(
        mix3([-5.7, 0.62, 3.35], [-5.45, 0.7, 3.05], E.out2(u)),
        mix3([-2.35, 2.2, 0.4], [-2.3, 2.28, 0.4], u),
        42,
        0.035,
        mix3(at(B, 0, t), [-0.2, 2.7, 0.6], ss(9.15, 9.45, t) * (1 - ss(9.6, 9.75, t))),
        0.026,
      ),
  ],
  [
    10.0,
    11.55,
    (t, u) =>
      P(
        mix3([-0.95, 0.8, 5.5], [0.35, 1.05, 4.9], E.io(u)),
        mix3([0.05, 2.1, 0], [0.55, 2.65, 0], E.io(u)),
        41,
        lerp(-0.03, 0.04, u),
        [1.2, 2.2, 0],
        0.012,
      ),
  ],
  [
    11.55,
    12.12,
    (t, u) =>
      P(
        mix3([-0.75, 0.62, 5.0], [-1.0, 0.8, 4.6], u),
        mix3([0.05, 2.75, 0], [-0.45, 2.65, 0], E.out2(u)),
        42,
        0.05,
        [-0.4, 2.6, 0],
        0.014,
      ),
  ],
  [
    12.12,
    13.42,
    (t, u) =>
      P(
        mix3([-4.4, 0.42, 7.0], [-5.05, 0.3, 6.1], E.io(u)),
        mix3([-2.9, 2.6, 1], [-5.45, 1.02, 2.3], E.io3(lin(12.25, 13.1, t))),
        42,
        lerp(-0.07, 0.02, u),
        mix3([-1.5, 2.8, 1], [-5.4, 0.8, 2.4], lin(12.3, 12.9, t)),
        0.016,
      ),
  ],
  [
    13.42,
    14.45,
    (t, u) =>
      P(
        mix3([-4.75, 0.24, 5.3], [-4.95, 0.27, 4.9], u),
        mix3([-5.45, 1.15, 1.6], [-5.75, 1.35, 1.5], u),
        39,
        0.025,
        [-5.9, 0.35, 2.6],
        0.024,
      ),
  ],
  [
    14.45,
    15.25,
    (t, u) =>
      P(
        mix3([-5.0, 0.22, 7.0], [-5.15, 0.2, 7.4], E.io(u)),
        mix3([-6.35, 2.1, 2.4], [-6.35, 2.35, 2.4], E.io(u)),
        45,
        -0.035,
        [-7.2, 3.0, 2.4],
        0.016,
      ),
  ],
  [
    15.25,
    16.2,
    (t, u) =>
      P(
        mix3([-5.0, 0.62, 6.3], [-5.3, 0.68, 5.6], E.out3(u)),
        mix3([-6.05, 1.62, 2.5], [-6.1, 1.5, 2.5], u),
        40,
        0.02,
        [BLK[0], 1.65, 2.6],
        0.014,
      ),
  ],
  [
    16.2,
    17.0,
    (t, u) =>
      P(
        mix3([-5.45, 1.36, 4.35], [-5.62, 1.34, 4.02], u),
        mix3([-6.12, 1.5, 2.5], [-6.15, 1.42, 2.5], u),
        29,
        0.08,
        [-6.3, 1.46, 2.6],
        0.034,
      ),
  ],
  [
    17.0,
    17.5,
    (t, u) => P(mix3([-6.6, 0.62, 4.3], [-6.35, 0.5, 3.75], E.io(u)), [-6.1, 0.4, 2.55], 33, -0.06, [-6.05, 0.38, 2.6], 0.03),
  ],
  [
    17.5,
    18.5,
    (t, u) =>
      P(
        mix3([-6.0, 0.36, 6.6], [-6.5, 0.42, 7.7], E.out3(u)),
        mix3([-6.15, 1.7, 2.5], [-7.0, 2.35, 2.2], E.io(u)),
        45,
        lerp(0.03, -0.05, u),
        [-6.4, 1.9, 2.6],
        0.012,
      ),
  ],
  [
    18.5,
    19.25,
    (t, u) =>
      P(
        mix3([-0.95, 1.05, 3.55], [-0.78, 1.25, 3.05], E.out2(u)),
        mix3([0.03, 2.55, 0], [0.02, 2.62, 0], u),
        37,
        0.06,
        [0, 2.5, 0.15],
        0.03,
      ),
    G,
  ],
  [
    19.25,
    20.0,
    (t, u) =>
      P(
        mix3([0.9, 1.1, 2.75], [0.7, 1.22, 2.35], E.out2(u)),
        mix3([0.02, 2.05, 0], [0.02, 2.02, 0], u),
        39,
        -0.05,
        [0, 2.0, 0.05],
        0.03,
      ),
    K,
  ],
  [
    20.0,
    20.5,
    (t, u) =>
      P(
        mix3([-0.75, 0.95, 3.05], [-0.52, 1.1, 2.55], E.out2(u)),
        mix3([0.0, 2.1, 0], [0.0, 2.05, 0], u),
        40,
        0.05,
        [0, 1.9, 0.05],
        0.03,
      ),
    B,
  ],
  [
    20.5,
    22.0,
    (t, u) => {
      const a = lerp(-0.16, 0.14, E.io(u));
      return P(
        [SKY[0] + Math.sin(a) * 7.6, SKY[1] - 2.3 + u * 1.0, SKY[2] + Math.cos(a) * 7.6],
        [SKY[0], SKY[1] + 0.25, SKY[2]],
        46,
        lerp(-0.16, 0.1, u),
        [...SKY],
        0.008,
      );
    },
  ],
  [
    22.0,
    22.75,
    (t, u) => P(mix3([0.4, 16.7, 0.05], [0.2, 16.9, -0.45], u), [SKY[0], SKY[1] + 0.05, SKY[2]], 45, 0.02, [...SKY], 0.008),
  ],
  [
    22.75,
    23.4,
    (t, u) => P(mix3([0, 16.7, 0.35], [0, 16.85, -0.35], E.out3(u)), [SKY[0], SKY[1] + 0.05, SKY[2]], 45, 0, [...SKY], 0.008),
  ],
  // the edge goes quiet. the moon does not know yet
  [
    23.4,
    24.0,
    (t, u) => {
      const c = at(K, -0.35, t);
      return P(
        [c[0] + lerp(0.62, 0.46, E.out2(u)), c[1] - 0.42, c[2] + lerp(1.75, 1.62, E.out2(u))],
        [c[0] + 0.1, c[1] + 0.06, c[2]],
        38,
        -0.12,
        c,
        0.022,
      );
    },
  ],
  [
    24.0,
    25.6,
    (t, u) =>
      P(
        mix3([0.2, 0.62, 13.2], [0, 0.55, 10.8], E.io(u)),
        mix3([0, 13.0, -30], [0, 9.2, -30], E.io(u)),
        45,
        0,
        mix3([0, 20, -60], [0, 4, 2.6], ss(24.7, 25.3, t)),
        0.01,
      ),
  ],
  [
    25.6,
    27.0,
    (t, u) =>
      P(mix3([-0.05, 0.72, 6.7], [0.12, 0.8, 6.1], u), mix3([0.15, 1.92, 0], [0.2, 1.88, 0], u), 39, 0.0, [-0.2, 2, 0], 0.014),
  ],
  [
    27.0,
    29.01,
    (t, u) =>
      P(
        mix3([-0.85, 0.24, 4.9], [-0.15, 0.36, 7.6], E.io(clamp(u * 1.1))),
        mix3([-0.2, 1.72, -0.3], [-0.15, 2.35, -1], E.io(clamp(u * 1.1))),
        40,
        0,
        [-0.1, 1.9, 0],
        0.013,
      ),
  ],
];
export const CUTS = [7.5, 9, 10, 18.5, 19.25, 20, 20.5, 25.6, 27];
// ---- light of each place
const LOOK = {
  dawn: {
    pl: 'dawn',
    kc: [6.2, 5.3, 4.2],
    fog: [0.0095, 0.2, 4, 0.07],
    mi: [0.042, 0.95, 0.0006, 0.7],
    mj: [46, 0.022, 0.4],
    va: [0.44, 0.45, 0.48],
    sun: [2.6, 2.35, 2.0],
    msun: [-0.86, 0.34, -0.42],
    mdk: [0.01, 0.01, 0.013],
    moc: [0, 0, 0],
    glare: 0.05,
    cor: 0,
    star: 0,
    haze: 0,
    veil: 0.015,
    exp: 1.42,
    sat: 1.3,
    con: 1.72,
    sha: [0.93, 0.99, 1.09],
    hi: [1.03, 1.0, 0.955],
    chop: 0.2,
    fill: [2.9, 2.8, 2.9],
    red: 0,
    rain: 0,
    wet: 0,
    tint: [1, 1, 1],
  },
  rise: {
    pl: 'rise',
    kc: [9.5, 5.4, 2.7],
    fog: [0.01, 0.2, 4, 0.035],
    mi: [0.05, 0.95, 0.0006, 0.42],
    mj: [46, 0.022, 0.4],
    va: [0.2, 0.17, 0.19],
    sun: [2.8, 1.8, 1.1],
    msun: [-0.86, 0.3, -0.42],
    mdk: [0.018, 0.018, 0.026],
    moc: [0, 0, 0],
    glare: 0.07,
    cor: 0,
    star: 0,
    haze: 0,
    veil: 0.01,
    exp: 1.62,
    sat: 1.26,
    con: 1.72,
    sha: [0.9, 0.98, 1.12],
    hi: [1.04, 1.0, 0.945],
    chop: 0.24,
    fill: [1.35, 1.5, 1.95],
    red: 0,
    rain: 0,
    wet: 0.5,
    tint: [1, 1, 1],
    sd: [5, 3.4, 2.0],
  },
  storm: {
    pl: 'storm',
    kc: [2.9, 3.15, 3.7],
    fog: [0.006, 0.12, 6, 0.035],
    mi: [0.03, 0.55, 0.0011, 0.42],
    mj: [50, 0.05, 0.46],
    va: [0.02, 0.026, 0.037],
    sun: [0, 0, 0],
    msun: [-0.86, 0.34, -0.42],
    mdk: [0.006, 0.006, 0.007],
    moc: [0.22, 0.25, 0.3],
    glare: 0.058,
    cor: 1.15,
    star: 0,
    haze: 0.16,
    veil: 1,
    exp: 2.3,
    sat: 1.1,
    con: 1.36,
    sha: [0.93, 0.98, 1.08],
    hi: [1.01, 1.0, 1.0],
    chop: 0.55,
    fill: [2.0, 2.1, 2.4],
    red: 0,
    rain: 1,
    wet: 1,
    tint: [1, 1, 1],
  },
  blue: {
    pl: 'storm',
    kc: [1.5, 2.7, 4.6],
    fog: [0.0065, 0.12, 6, 0.035],
    mi: [0.03, 0.5, 0.0013, 0.42],
    mj: [50, 0.06, 0.44],
    va: [0.009, 0.026, 0.054],
    sun: [0, 0, 0],
    msun: [-0.86, 0.34, -0.42],
    mdk: [0.004, 0.007, 0.012],
    moc: [0.1, 0.25, 0.5],
    glare: 0.06,
    cor: 1.1,
    star: 0,
    haze: 0.18,
    veil: 1,
    exp: 1.95,
    sat: 1.16,
    con: 1.5,
    sha: [0.88, 0.98, 1.14],
    hi: [0.98, 1.0, 1.03],
    chop: 0.7,
    fill: [0.75, 1.4, 2.4],
    red: 0,
    rain: 1,
    wet: 1,
    tint: [0.55, 0.95, 1.7],
  },
  clouds: {
    pl: 'clouds',
    kc: [3.6, 3.2, 3.05],
    fog: [0.002, 0.02, 6, 0.1],
    mi: [0.01, 0.0, 0.0005, 0.3],
    mj: [40, 0.5, 0.52],
    va: [0.01, 0.01, 0.016],
    sun: [1.75, 1.6, 1.48],
    msun: [0.66, 0.3, 0.69],
    mdk: [0.01, 0.01, 0.012],
    moc: [2.2, 2.0, 1.9],
    glare: 0.07,
    cor: 0,
    star: 1,
    haze: 0.3,
    veil: 1,
    exp: 1.9,
    sat: 1.18,
    con: 1.28,
    sha: [0.98, 0.96, 1.06],
    hi: [1.03, 1.0, 0.97],
    chop: 0.5,
    fill: [1.9, 1.75, 1.8],
    red: 0,
    rain: 0,
    wet: 0.7,
    tint: [1, 1, 1],
  },
  night: {
    pl: 'night',
    kc: [2.9, 2.6, 2.5],
    fog: [0.0055, 0.12, 6, 0.035],
    mi: [0.04, 0.6, 0.0016, 0.42],
    mj: [50, 0.03, 0.42],
    va: [0.026, 0.024, 0.034],
    sun: [1.6, 1.46, 1.36],
    msun: [0.66, 0.3, 0.69],
    mdk: [0.01, 0.01, 0.012],
    moc: [2.0, 1.8, 1.7],
    glare: 0.07,
    cor: 0,
    star: 1,
    haze: 0.35,
    veil: 1,
    exp: 1.9,
    sat: 1.18,
    con: 1.28,
    sha: [0.98, 0.96, 1.06],
    hi: [1.03, 1.0, 0.97],
    chop: 0.55,
    fill: [1.4, 1.3, 1.4],
    red: 0,
    rain: 0,
    wet: 0.8,
    tint: [1, 1, 1],
  },
};
const mixL = (a, b, u) => {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const o = {};
  for (const k in a)
    o[k] = typeof a[k] === 'number' ? lerp(a[k], b[k], u) : Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], u)) : a[k];
  o.pl2 = b.pl;
  o.tint2 = b.tint;
  o.tint = a.tint;
  o.k = u;
  return o;
};
export const look = (t) =>
  t < 7
    ? LOOK.dawn
    : t < 7.9
      ? mixL(LOOK.dawn, LOOK.storm, E.io(lin(7.02, 7.62, t)))
      : t < 17.5
        ? LOOK.storm
        : t < 18.5
          ? mixL(LOOK.storm, LOOK.blue, E.out3(lin(17.5, 17.75, t)))
          : t < 19.25
            ? LOOK.storm
            : t < 20
              ? LOOK.dawn
              : t < 20.5
                ? LOOK.blue
                : t < 24
                  ? LOOK.clouds
                  : t < 25.6
                    ? mixL(LOOK.night, LOOK.rise, E.io(lin(24.7, 25.5, t)))
                    : LOOK.rise;
const wind = (t) =>
  kf(
    t,
    [6.95, 0.1],
    [7.05, 1.6, 'out3'],
    [8.4, 0.5],
    [17.5, 0.5],
    [17.6, 1.3, 'out3'],
    [18.5, 0.5],
    [19.25, 0.12],
    [20, 0.5],
    [24, 0.4],
    [25.6, 0.08],
  );
const BL = [0];
for (let i = 1; i <= 1500; i++) BL.push(BL[i - 1] + wind((i - 0.5) / 50) / 50);
const blown = (t) => {
  const x = clamp(t * 50, 0, 1499),
    i = Math.floor(x);
  return lerp(BL[i], BL[i + 1], x - i);
};
const LIGHT = [
  [0.92, 0.95, 1.12],
  [1.0, 0.045, 0.05],
  [0.035, 0.33, 1.0],
];
export class Film {
  constructor(canvas, q = 1) {
    const en = (this.en = new Engine(canvas, q));
    en.size(1280, 720);
    en.places(KEYS);
    const W = (this.world = makeWorld(en));
    this.F = [great(), katana(), blue()].map((g, i) => {
      bakeAO(en, g);
      const m = new T.Mesh(
        g,
        mat(SWORD_V, SWORD_F, {
          uAuraC: { value: V(...LIGHT[i]) },
          uGlow: { value: 1 },
          uDead: { value: 0 },
          uIdx: { value: i },
          uSeam: { value: 1 },
          uCrack: { value: 0 },
          uHeat: { value: 0 },
        }),
      );
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      en.root.add(m);
      return { m, u: m.material.uniforms };
    });
    this.track = makeTrack(DUR + 0.2, (t) => this.power(t), CUTS);
    this.fx = makeFx(en, DUR, this.track);
    this.branch = makeBranch(en, W);
    this.makePetal();
    const tr = [];
    [W.tree, W.tree2, this.branch.grp].forEach((g) => g.children.forEach((c) => tr.push(c)));
    en.casters = [...this.F.map((f) => f.m), ...W.graves, ...tr];
    this.seedF = 0;
  }
  // the petal that lands on the edge and becomes two
  makePetal() {
    const W = (v) => 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.72) * (v < 0.12 ? (v / 0.12) * 0.55 + 0.45 : 1),
      mk = (s) => {
        const p = [],
          uv = [],
          g = new T.BufferGeometry(),
          nu = 22,
          nv = 66,
          Z = (x, y) => x * x * 1.1 + 0.16 * y * y + 0.05 * Math.sin(y * 6) * x - 0.02 * Math.sin(x * 19 + y * 7) * Math.abs(x),
          at = (i, j) => {
            const v = j / nv,
              u = i / nu,
              notch = 0.1 * Math.pow(1 - u, 2.2) * ss(0.82, 1, v),
              x = W(v * 0.965 + 0.01) * u * 0.86,
              y = v - 0.5 - notch + 0.05 * u * u * (v > 0.6 ? 1 : 0);
            return [x * s, y, Z(x, y), u, v];
          };
        for (let j = 0; j < nv; j++)
          for (let i = 0; i < nu; i++) {
            const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1)];
            for (const k of q) {
              p.push(k[0], k[1], k[2]);
              uv.push(k[3], k[4]);
            }
          }
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        const m = new T.Mesh(
          g,
          mat(
            `out vec3 vL,vW,vN;
              out vec2 vU;
              void main(){
                vL=position;
                vU=uv;
                vec4 w=modelMatrix*vec4(position,1.);
                vW=w.xyz;
                vN=mat3(modelMatrix)*normal;
                gl_Position=projectionMatrix*viewMatrix*vec4(w.x,w.y*uMirror,w.zw);
              }`,
            `layout(location=0) out vec4 o0;
              layout(location=1) out vec4 o1;
              in vec3 vL,vW,vN;
              in vec2 vU;
              void main(){
                vec3 N=normalize(vN),V=normalize(uCam-vW);
                if(dot(N,V)<0.)N=-N;
                float a=atan(vL.x,vL.y+.62);
                float ve=pow(abs(sin(a*17.+nz(vL.xy*.9).r*2.6)),.5),n=nz(vL.xy*2.3).g,n2=nz(vL.xy*9.).r;
                vec3 c=mix(vec3(.80,.38,.50),vec3(.95,.82,.85),smoothstep(0.,.55,vU.y));
                c=mix(c,vec3(.93,.70,.76),smoothstep(.55,1.,vU.x)*.6);
                c*=.84+.16*ve;
                c*=.92+.12*n+.08*n2;
                Mt m=mt(c,0.,.48);
                N=bump(N,vW,(ve*.6+n2*.25)*.0011);
                vec3 s=lit(vW,N,V,m,1,.35,shadow(vW,vec3(0.)));
                s+=c*c*uKc*sat(-dot(N,uKd)*.8+.3)*.30*(.75+.25*ve)+c*irr(-N)*.35;
                o0=vec4(fog(s,vW),1.);
                o1=vec4(N*.5+.5,1.);
              }`,
          ),
        );
        m.frustumCulled = false;
        this.en.root.add(m);
        return m;
      };
    this.pet = [mk(1), mk(-1)];
  }
  // how hard each spirit burns
  power(t) {
    return [
      kf(
        t,
        [6.6, 0.45],
        [7.0, 1.0],
        [7.6, 0.55],
        [8.0, 0.55],
        [8.35, 1, 'out3'],
        [9.5, 0.8],
        [11.5, 0.62],
        [12, 1],
        [13, 0.6],
        [14.6, 0.7],
        [15.0, 1],
        [15.6, 0.8],
        [16.2, 0.5],
        [17.1, 0.5],
        [17.6, 0.7],
        [18, 0.9],
        [18.45, 0.3],
        [18.5, 0.7],
        [19.2, 1],
        [20.4, 1],
        [20.5, 0.55],
        [22, 0.62],
        [22.6, 0.3],
        [23.9, 0.12],
        [25.6, 0.12],
        [27.0, 0.25],
        [27.9, 0.62],
        [29, 0.7],
      ),
      kf(
        t,
        [0, 0.34],
        [1.4, 0.3],
        [1.6, 0.42],
        [2.2, 0.32],
        [4, 0.26],
        [5.2, 0.5],
        [6, 0.25],
        [7.5, 0.35],
        [13.5, 0.35],
        [15.0, 0.6],
        [15.25, 1],
        [16.2, 0.6],
        [17.4, 0.55],
        [17.9, 1],
        [18.5, 0.6],
        [19.25, 0.6],
        [19.9, 1],
        [20.4, 1],
        [22, 0.95],
        [22.6, 0.3],
        [23.9, 0.12],
        [25.6, 0.14],
        [27.0, 0.3],
        [27.9, 0.7],
        [29, 0.75],
      ),
      kf(
        t,
        [2, 1.0],
        [3.0, 0.55],
        [3.4, 0.75],
        [4, 0.7],
        [5.25, 0.8],
        [5.4, 0.3],
        [6, 0.25],
        [7, 0.2],
        [9.55, 0.1],
        [9.8, 1, 'out3'],
        [11.5, 1],
        [12.0, 0.6],
        [12.3, 0.25],
        [13.0, 0.1],
        [13.4, 0.0],
        [16.95, 0.0],
        [17.02, 0.35],
        [17.2, 0.04],
        [17.27, 0.6],
        [17.42, 0.1],
        [17.5, 1.15],
        [18.4, 1],
        [18.5, 0.7],
        [20.0, 0.8],
        [20.4, 1.1],
        [22, 0.95],
        [22.6, 0.3],
        [23.9, 0.12],
        [25.6, 0.2],
        [26.4, 0.4],
        [27.0, 0.28],
        [27.9, 0.66],
        [29, 0.72],
      ),
    ];
  }
  shot(t) {
    return SHOTS.find((s) => t >= s[0] && t < s[1]) || SHOTS[SHOTS.length - 1];
  }
  camera(t) {
    const s = this.shot(t),
      u = clamp((t - s[0]) / (s[1] - s[0])),
      c = s[2](t, u),
      cam = this.en.cam;
    let kick = 0;
    for (const h of HITS) {
      const a = t - h[0];
      if (a >= 0 && a < 0.9 && h[6]) kick += h[6] * Math.exp(-a * 7.5) * (1 - ss(0.6, 0.9, a));
    }
    // an operator's shoulder: slow drift, small corrections, a jolt when steel lands
    const q = t * 0.9,
      hs = 0.01 * (c.f / 36);
    const tk = this.tf === undefined ? t : this.tf + (t - this.tf) * 0.12;
    const kx = n1(tk * 27, 11) * kick * 0.085,
      ky = n1(tk * 25, 12) * kick * 0.1,
      kr = n1(tk * 23, 13) * kick * 0.016;
    cam.position.set(
      c.p[0] + n1(q, 1) * hs * 2.2 + kx,
      Math.max(0.12, c.p[1] + n1(q, 2) * hs * 1.6 + ky),
      c.p[2] + n1(q, 3) * hs,
    );
    const dx = (n1(t * 2.3, 21) * 0.6 + n1(t * 5.1, 22) * 0.3) * 0.016,
      dy = (n1(t * 2.1, 23) * 0.6 + n1(t * 4.7, 24) * 0.3) * 0.014;
    cam.fov = c.f + kick * 0.5;
    const r = c.r + kr + n1(q * 0.7, 4) * 0.006;
    const L = V(c.l[0] + kx * 0.5, c.l[1] + ky * 0.5, c.l[2]),
      dist = L.distanceTo(cam.position);
    L.x += dx * dist * 0.35;
    L.y += dy * dist * 0.35;
    cam.up.set(Math.sin(r), Math.cos(r), 0);
    cam.lookAt(L);
    cam.aspect = this.en.W / this.en.H;
    if (cam.aspect < 16 / 9)
      cam.fov = (2 * Math.atan((Math.tan((cam.fov * Math.PI) / 360) * (16 / 9)) / cam.aspect) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const f = V(...(c.z || c.l))
      .sub(cam.position)
      .dot(V(0, 0, -1).applyQuaternion(cam.quaternion));
    this.foc = Math.max(0.3, f);
    this.ap = c.a;
    this.only = s[3];
    return s;
  }
  light(t) {
    const L = look(t),
      en = this.en,
      b = en.back.material.uniforms,
      S = en.S,
      A = S[L.pl],
      Bq = S[L.pl2 || L.pl],
      k = L.k || 0;
    U.uEA.value = A.env;
    U.uEB.value = Bq.env;
    U.uEK.value = k;
    b.tPA.value = A.plate;
    b.tPB.value = Bq.plate;
    const t1 = L.tint,
      t2 = L.tint2 || L.tint;
    // lightning inside the clouds
    const bolt =
      (t > 17.45 && t < 18.5
        ? Math.max(...[17.5, 17.62, 17.93, 18.0, 18.31].map((x) => (t >= x ? Math.exp(-(t - x) * 16) : 0)))
        : 0) +
      (t >= 20 && t < 20.5 ? Math.max(...[20.02, 20.11, 20.3].map((x) => (t >= x ? Math.exp(-(t - x) * 18) : 0))) : 0) +
      (t > 9.7 && t < 12 ? Math.max(...[9.76, 10.6, 11.5].map((x) => (t >= x ? Math.exp(-(t - x) * 20) : 0))) * 0.4 : 0) +
      (t > 7 && t < 9 ? Math.max(...[7.75, 7.84, 8.36].map((x) => (t >= x ? Math.exp(-(t - x) * 20) : 0))) * 0.5 : 0);
    U.uTA.value.set(...t1).multiplyScalar(1 + bolt * 0.8);
    U.uTB.value.set(...t2).multiplyScalar(1 + bolt * 0.8);
    for (let i = 0; i < 9; i++) {
      const x = A.sh[i],
        y = Bq.sh[i];
      U.uSH.value[i]
        .set(lerp(x.x * t1[0], y.x * t2[0], k), lerp(x.y * t1[1], y.y * t2[1], k), lerp(x.z * t1[2], y.z * t2[2], k))
        .multiplyScalar(1 + bolt * 1.2);
    }
    const ka = KEYS[L.pl],
      kb = KEYS[L.pl2 || L.pl];
    U.uKd.value.set(...mix3(ka, kb, k)).normalize();
    U.uKc.value.set(...L.kc).multiplyScalar(1 + bolt * 0.5);
    U.uFog.value.set(...L.fog);
    U.uWet.value = L.wet;
    U.uWind.value = wind(t);
    U.uWdX.value = blown(t);
    0;
    const v = en.mVol.uniforms;
    v.uMi.value.set(...L.mi);
    v.uMj.value.set(...L.mj, 0);
    v.uVA.value.set(...L.va).multiplyScalar(1 + bolt);
    const c = this.en.cam,
      mdv = V(0, 47, -170).sub(c.position).normalize();
    U.uMoP.value.set(mdv.x, mdv.y, mdv.z, 0.215);
    U.uMoC.value.set(...L.moc);
    b.uSunM.value.set(...L.sun);
    b.uMSun.value.set(...L.msun).normalize();
    b.uMDark.value.set(...L.mdk);
    b.uCor.value = L.cor;
    b.uStar.value = L.star;
    b.uHazeM.value = L.haze;
    b.uVeil.value = L.veil;
    b.uRed.value = L.red;
    {
      const a = L.sd || [0, 0, 0],
        q = L.pl2 === 'rise' ? LOOK.rise.sd.map((x) => x * k * k) : a;
      b.uSd.value.set(...q);
    }
    b.uBolt.value = bolt;
    b.uDia.value = t > 7 && t < 9 ? kf(t, [7.25, 0], [7.55, 2.2, 'out3'], [7.95, 1.4], [8.6, 0]) : 0;
    // the cut in the moon: nothing, then two lines of light, then the pieces let go
    const cg = t >= 24.0 ? Math.max(Math.exp(-Math.max(0, t - 24.2) * 2.4), 0.075) * ss(23.98, 24.0, t) : 0,
      sl = E.io(lin(24.35, 26.2, t)) * (t >= 24 ? 1 : 0) * (t < 18.4 ? 0 : 1);
    const on = t >= 24;
    b.uCutG.value = on ? Math.max(cg, 0.0001) : 0;
    const n1a = V(-0.42, 0.9, 0).normalize(),
      n2a = V(0.38, 0.92, 0).normalize();
    b.uCutA.value.set(n1a.x, n1a.y, 0, 0.1);
    b.uCutB.value.set(n2a.x, n2a.y, 0, -0.22);
    b.uRimC.value.set(1.6, lerp(0.1, 1.25, cg), lerp(0.02, 0.95, cg * cg)).multiplyScalar(10);
    const o = b.uOff.value;
    o[0].set(2.6 * sl, 4.4 * sl, 0);
    o[1].set(-4.6 * sl, -0.4 * sl, 0);
    o[2].set(2.2 * sl, -3.6 * sl, 0);
    const w = this.world.water.material.uniforms;
    w.uChop.value = L.chop;
    w.uGlit.value = t < 7.5 || (t >= 20 && t < 24) ? 0 : t < 20 ? 0.7 : lerp(0.8, 1, ss(24.8, 25.35, t));
    w.uClear.value = L.pl === 'dawn' || L.pl === 'rise' ? 1 : 0.8;
    // soft card beside the lens, as on any set
    const e = c.matrixWorld.elements,
      X = V(e[0], e[1], e[2]),
      Y = V(e[4], e[5], e[6]),
      Z = V(e[8], e[9], e[10]);
    const fd = X.multiplyScalar(-0.62).add(Y.multiplyScalar(0.42)).add(Z.multiplyScalar(0.66)).normalize();
    U.uCX.value.set(e[0], e[1], e[2]);
    U.uCY.value.set(e[4], e[5], e[6]);
    U.uCZ.value.set(e[8], e[9], e[10]);
    U.uFi.value.set(fd.x, fd.y, fd.z, 0.8);
    U.uFc.value.set(...L.fill);
    this.L = L;
    this.bolt = bolt;
  }
  auras(t) {
    const F = this.F,
      X = this.fx,
      pw = this.power(t);
    const glow = [
      kf(
        t,
        [7.9, 0.4],
        [8.02, 1.7, 'out3'],
        [8.5, 0.9],
        [14.8, 1.1],
        [15, 1.8],
        [18.5, 1.0],
        [19.2, 1.9],
        [20.4, 2.0],
        [22.6, 0.6],
        [27, 0.6],
        [27.9, 1.1],
      ),
      kf(
        t,
        [0, 0.55],
        [1.45, 0.35],
        [1.55, 1.7],
        [2.1, 1],
        [15.2, 1],
        [15.27, 2.6],
        [16.2, 1.3],
        [17.4, 2.0],
        [18, 2.5],
        [18.5, 1.0],
        [19.9, 2.1],
        [20.4, 2.3],
        [22.6, 0.6],
        [27, 0.8],
        [27.9, 1.4],
      ),
      kf(
        t,
        [2, 1.1],
        [5.24, 1.15],
        [5.4, 0.6],
        [5.8, 1.0],
        [9, 0.45],
        [9.5, 0.35],
        [9.75, 1.6, 'out3'],
        [11.9, 1.3],
        [12.1, 0.7],
        [13.1, 0.35],
        [13.35, 0.08],
        [13.6, 0.5],
        [13.95, 0.05],
        [16.95, 0.03],
        [17.03, 1.2],
        [17.2, 0.12],
        [17.28, 1.7],
        [17.44, 0.3],
        [17.5, 2.4],
        [18.5, 1.3],
        [20.4, 2.2],
        [22.6, 0.6],
        [27, 0.8],
        [27.9, 1.4],
      ),
    ];
    if (t > 9 && t < 9.6) glow[2] *= 0.75 + 0.5 * Math.abs(n1(t * 21, 7));
    if (t > 13.2 && t < 14) glow[2] *= 0.5 + 1.0 * Math.abs(n1(t * 26, 8));
    const day = (this.L.pl === 'dawn' || this.L.pl === 'rise') && !(this.L.k > 0.5) ? 0.62 : 1;
    F.forEach((q, i) => {
      const M = matrixAt(i, t);
      q.m.matrix.copy(M);
      const vis = !((i === G && t < 6.1) || (i === B && t < 2.0)) && (this.only === undefined || this.only === i);
      q.m.visible = vis;
      q.u.uGlow.value = glow[i];
      q.u.uHeat.value = vis ? pw[i] * [1.5, 1.2, 1.7][i] * (0.8 + 0.35 * n1(t * 13, 40 + i)) : 0;
      const a = V(0, TIP[i], 0).applyMatrix4(M),
        b = V(0, TOP[i] * 0.4, 0).applyMatrix4(M),
        fl = 1 + 0.22 * n1(t * 17, 30 + i) + 0.12 * n1(t * 41, 33 + i);
      const P = vis ? (pw[i] * pw[i] * [3.4, 1.5, day < 1 ? 1.7 : 4.2][i] + glow[i] * [0.18, 0.1, 0.22][i]) * fl : 0;
      U.uLa.value[i].set(a.x, Math.max(a.y, 0.03), a.z, P * (i === B ? 1 - kf(t, [13, 0], [13.4, 1], [16.95, 1], [17, 0]) : 1));
      U.uLb.value[i].set(b.x, Math.max(b.y, 0.05), b.z, [0.16, 0.05, 0.06][i]);
      U.uLc.value[i].set(...LIGHT[i]);
      for (const f of [X.fire[i][0], X.fire[i][1], X.embers[i], X.sheet[i]]) f.visible = vis && (pw[i] > 0.01 || t < 14);
      const g = 1;
      for (const f of [...X.fire[i], X.sheet[i]]) {
        f.material.uniforms.uGain.value = [1, 1, 1][i] * (day < 1 ? 0.9 : 0.62);
        f.material.uniforms.uSmk.value = 1;
      }
    });
    F[K].u.uSeam.value = kf(t, [0, 0.3], [1.42, 0.34], [1.62, 1.25, 'out3'], [3, 1.1]);
    F[K].u.uCrack.value = kf(
      t,
      [15.25, 0],
      [15.3, 0.25],
      [16.2, 0.45],
      [17.0, 1.0],
      [18.0, 1.25],
      [18.5, 0.8],
      [24, 0.55],
      [27, 0.4],
    );
    F[B].u.uDead.value = kf(
      t,
      [12.1, 0],
      [13.0, 0.35],
      [13.4, 0.92],
      [13.6, 0.55],
      [13.95, 0.96],
      [16.95, 0.97],
      [17.03, 0.5],
      [17.2, 0.9],
      [17.28, 0.3],
      [17.42, 0.6],
      [17.5, 0],
    );
    const bo = X.bolts.material.uniforms;
    bo.uAmt.value =
      t < 2
        ? 0
        : Math.max(
            kf(t, [2, 0.35], [2.7, 0.45], [3.3, 0.2], [4, 0.16], [5.3, 0.16], [5.4, 0]),
            kf(t, [9.6, 0], [9.76, 1], [10, 0.7], [11.6, 0.9], [12.1, 0.6], [13, 0.25], [13.3, 0]),
            kf(t, [17.48, 0], [17.5, 1.2], [18.45, 0.9], [18.5, 0]),
            t >= 20 && t < 22.2 ? 1 : 0,
            t > 27.7 ? 0.4 : 0,
          );
    bo.uBig.value = (t >= 17.5 && t < 17.66 ? 1 : 0) * (1 - lin(17.58, 17.66, t));
    bo.uGo.value.set(-6.0, 0.3, 2.6);
    X.bolts.visible = (bo.uAmt.value > 0.01 || bo.uBig.value > 0.01) && F[B].m.visible;
    // hits that are still alive
    const tE = this.T1 ?? t;
    const live = HITS.filter((h) => tE >= h[0] && tE - h[0] < 1.5),
      sp = live
        .filter((h) => h[5] < 2)
        .sort((a, b) => b[0] - a[0])
        .slice(0, NEV),
      ev = X.ev;
    for (let i = 0; i < NEV; i++) {
      const h = sp[i];
      if (!h) {
        ev.uEv.value[i].w = -1;
        continue;
      }
      ev.uEv.value[i].set(...h[1], tE - h[0]);
      ev.uEd.value[i].set(...h[2], h[3]);
      const c = h[4],
        m = Math.max(...c);
      ev.uEc.value[i].set(c[0] / m, c[1] / m, c[2] / m, h[5]);
    }
    X.sparks.visible = sp.length > 0;
    const wa = live
        .filter((h) => h[5] === 2)
        .sort((a, b) => b[3] * Math.exp(-(t - b[0])) - a[3] * Math.exp(-(t - a[0])))
        .slice(0, 3),
      wu = X.drops.material.uniforms;
    for (let i = 0; i < 3; i++) {
      const h = wa[i];
      h ? (wu.uWe.value[i].set(...h[1], tE - h[0]), wu.uWd.value[i].set(...h[2], h[3])) : (wu.uWe.value[i].w = -1);
    }
    X.drops.visible = wa.length > 0;
    const mi = HITS.filter((h) => h[5] === 2 && h[3] > 0.7 && t >= h[0] && t - h[0] < 1.9)
        .sort((a, b) => b[0] - a[0])
        .slice(0, 4),
      mu = X.mist.material.uniforms;
    for (let i = 0; i < 4; i++) {
      const h = mi[i];
      h
        ? (mu.uPe.value[i].set(h[1][0], h[1][1], h[1][2], t - h[0]),
          mu.uPd.value[i].set(0, h[3] > 1.5 && i % 2 === 0 && h[5] === 2 ? 1 : 0, 0, h[3] * (h[5] === 1 ? 0.5 : 1)))
        : (mu.uPe.value[i].w = -1);
    }
    X.mist.visible = mi.length > 0;
    const fl = live
      .map((h) => ({ h, p: h[3] * (h[5] === 2 || t < h[0] ? 0 : 1) * Math.exp(-(t - h[0]) * (h[5] === 1 ? 9 : 15)) }))
      .filter((q) => q.p > 0.004)
      .sort((a, b) => b.p - a.p)
      .slice(0, 4);
    for (let i = 0; i < 4; i++) {
      const q = fl[i];
      if (!q) {
        U.uHp.value[i].w = 0;
        continue;
      }
      const h = q.h;
      U.uHp.value[i].set(h[1][0], h[1][1], h[1][2] + 0.25, q.p * (h[5] === 1 ? 9 : 4));
      U.uHc.value[i].set(...h[4]).multiplyScalar(0.6);
    }
    this.flash = fl.reduce((s, q) => s + (q.h[5] === 1 ? q.p : 0), 0);
    X.rain.visible = this.L.rain > 0.01;
    X.rain.material.uniforms.uRain.value = t < 7.6 ? ss(7.2, 7.6, t) : this.L.rain;
    this.branch.uG.value =
      kf(t, [15.25, 0], [15.75, 0.75, 'out3'], [16.2, 0.9], [17.4, 1], [17.95, 1], [18.3, 0]) * (t < 18.5 ? 1 : 0) +
      (t >= 19.25 && t < 20 ? kf(t, [19.25, 0.25], [19.95, 1, 'out2']) : 0) +
      (t >= 27 ? kf(t, [27.3, 0], [28.6, 1, 'io']) : 0);
    this.branch.grp.visible = this.branch.uG.value > 0.005 && F[K].m.visible;
    this.branch.grp.matrix.copy(F[K].m.matrix);
  }
  petal(t) {
    const vis = t >= 1.05 && t < 2.0;
    this.pet.forEach((p) => (p.visible = vis));
    if (!vis) return;
    const tc = 1.5,
      s = 0.15,
      C = V(0.046, 1.145, 0.012),
      L = new T.Quaternion().setFromEuler(new T.Euler(-0.25, 0.35, 1.35));
    if (t < tc) {
      const u = lin(1.05, tc, t),
        k = 1 - u;
      const p = C.clone().add(V(0.17 * k + 0.035 * Math.sin(u * 6.3), 0.3 * k * k + 0.02 * k, 0.1 * k));
      const q = new T.Quaternion()
        .setFromEuler(new T.Euler(1.5 * k * Math.sin(u * 4 + 1), 1.7 * k, 1.1 * Math.sin(u * 5) * k))
        .premultiply(L);
      this.pet.forEach((m) => {
        m.position.copy(p);
        m.quaternion.copy(q);
        m.scale.setScalar(s);
      });
    }
    // the edge passes through it without a sound: two halves, each with its own fall
    else {
      const b = t - tc,
        n = V(1, 0, 0).applyQuaternion(L);
      this.pet.forEach((m, i) => {
        const d = i ? -1 : 1;
        m.position
          .copy(C)
          .addScaledVector(n, d * (0.1 * b + 0.1 * b * b))
          .add(V(d * 0.05 * b, -0.42 * b * b - 0.04 * b, d * 0.05 * b));
        m.quaternion.setFromEuler(new T.Euler(d * b * 2.1, b * 2.6 * d, d * b * 1.0)).premultiply(L);
        m.scale.setScalar(s);
      });
    }
  }
  samples(t, sub, sh, s0) {
    if (sub < 20) return sub;
    const t1 = Math.min(t + sh, s0[1] - 1e-4),
      pr = (j, y, x) => {
        this.camera(x);
        const r = pose(j, x);
        return V(0, y, 0).applyQuaternion(r.q).add(r.p).project(this.en.cam);
      };
    let m = 0;
    for (let j = 0; j < 3; j++) {
      if ((s0[3] !== undefined && s0[3] !== j) || (j === G && t < 6.1) || (j === B && t < 2)) continue;
      for (const y of [TIP[j], 0, TOP[j]]) {
        let d = 0,
          a = pr(j, y, t);
        for (let i = 1; i <= 4; i++) {
          const b = pr(j, y, lerp(t, t1, i / 4));
          if ((Math.abs(a.x) < 1.3 && Math.abs(a.y) < 1.3) || (Math.abs(b.x) < 1.3 && Math.abs(b.y) < 1.3))
            d += Math.hypot((b.x - a.x) * 1920, (b.y - a.y) * 1080);
          a = b;
        }
        m = Math.max(m, d);
      }
    }
    return Math.round(clamp(s0[2](t, 0.5).a >= 0.0235 ? Math.max(m / 2.4, sub * 1.5) : m / 3.2, sub, sub * 8));
  }
  setup(t) {
    U.uTime.value = t;
    let c = 0;
    for (const x of CUTS) if (t >= x - 1e-6) c = x;
    U.uCut.value = c;
    const s = this.camera(t);
    this.light(t);
    this.auras(t);
    this.petal(t);
    this.world.rip(t);
    const pu = this.world.petals.material.uniforms;
    pu.uCen.value.copy(this.en.cam.position).add(V(0, 2, -6));
    pu.uRed.value = t >= 20.5 && t < 25 ? 0.8 : 0;
    pu.uSink.value = t > 7.05 && t < 25 ? 0.45 : 0;
    this.world.petals.visible = !(t >= 20.5 && t < 24);
    this.world.tree.position.x = t >= 24 ? 12.4 : 9.2;
    const sky = t >= 20.5 && t < 24;
    this.world.water.visible = !sky;
    this.world.graves.forEach((g) => (g.visible = !sky));
    this.world.tree.visible = this.world.tree2.visible = !sky;
    this.sky = sky;
    return s;
  }
  frame(t, o) {
    const q = this.plan(t, o);
    for (let i = 0; i < q.N; i++) q.one(i);
    q.dev();
  }
  // the same picture, but the graphics card gets to breathe between handfuls of exposures
  async frameAsync(t, o) {
    const q = this.plan(t, o);
    for (let i = 0; i < q.N; i++) {
      q.one(i);
      if (i % 6 === 5) await this.en.sync();
    }
    q.dev();
    await this.en.sync();
  }
  plan(t, { sub = 32, shutter = 0.5 / FPS, live = false } = {}) {
    const en = this.en;
    const s0 = this.shot(t + 1e-6);
    en.begin();
    this.tf = t;
    const N = live ? sub : this.samples(t, sub, shutter, s0);
    U.uFr.value = Math.round(t * FPS) % 997;
    this.T1 = Math.min(t + shutter, Math.min(s0[1], DUR) - 1e-4);
    U.uT1.value = this.T1;
    U.uSht.value = shutter;
    this.camera(t);
    U.uV0.value.copy(en.cam.matrixWorldInverse);
    this.camera(this.T1);
    U.uV1.value.copy(en.cam.matrixWorldInverse);
    const fr = (x) => x - Math.floor(x);
    let pm = Math.max(1, Math.round(N * 0.618));
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    while (gcd(pm, N) > 1) pm++;
    const one = (i) => {
      const x = N === 1 ? 0 : ((i + 0.5) / N) * shutter;
      const ts = clamp(t + x, s0[0], Math.min(s0[1], DUR) - 1e-4);
      this.setup(ts);
      U.uSi.value = i;
      U.uDt.value = shutter / N;
      U.uPh.value = i / N;
      U.uGapW.value = N > 1 ? (this.ap * 1.7) / Math.sqrt(N) : 0;
      U.uFoc.value = this.foc;
      const k0 = (i * pm + (pm >> 1)) % N,
        r = Math.sqrt((k0 + 0.5) / N),
        a = k0 * 2.39996323,
        ap = this.ap,
        jt = (k) => {
          const v = fr(0.5 + i * [0.8191725134, 0.6710436067][k]) * 2 - 1;
          return Math.sign(v) * (1 - Math.sqrt(1 - Math.abs(v))) * 1.0;
        };
      const f = this.F,
        c =
          this.only !== undefined
            ? [0, 2, 0]
            : t < 9
              ? [-2.4, 2, -1.5]
              : t < 12.2
                ? [-0.6, 2, 0]
                : t < 18.5
                  ? [-5.6, 2, 1.5]
                  : this.sky
                    ? SKY
                    : [0, 2, 0];
      en.expose({
        lens: N === 1 ? [0, 0] : [Math.cos(a) * r * ap, Math.sin(a) * r * ap],
        jit: N === 1 ? [0, 0] : [jt(0), jt(1)],
        focus: this.foc,
        ap,
        n: N,
        k: i,
        mirror: !this.sky,
        sc: c,
        sr: this.sky ? 7 : 13,
      });
    };
    const dev = () => {
      const L = this.L;
      const fl = this.flash || 0;
      en.develop({
        uExp:
          L.exp *
          (1 + Math.min(0.5, fl * 0.22)) *
          (t < 0.3 ? lerp(0.0, 1, E.out2(lin(0, 0.3, t + 1 / FPS))) : 1) *
          (t > 28.4 ? Math.pow(1 - E.io(lin(28.4, 28.98, t)), 2.2) : 1),
        uSat: L.sat,
        uCon: L.con,
        uSha: L.sha,
        uHi: L.hi,
        uGl: L.glare + 0.02 * fl,
        uBlk: 0.055,
        uHal: 0.05,
        uStk: 0.05,
        uVig: 0.75,
        uGrain: live ? 0.03 : 0.04,
        uCA: 0.004,
        uFade: 0,
      });
    };
    return { N, one, dev };
  }
}
