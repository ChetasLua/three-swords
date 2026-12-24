// maths, easing, seeded random, curves
import * as T from '../vendor/three.module.min.js';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const lin = (a, b, x) => clamp((x - a) / (b - a));
export const TAU = Math.PI * 2;
export const rng = (s) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const h1 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
// smooth value noise in 1-D, range -1..1
export const n1 = (x, s = 0) => {
  const i = Math.floor(x),
    f = x - i,
    u = f * f * f * (f * (f * 6 - 15) + 10);
  return lerp(h1(i + s * 57.3), h1(i + 1 + s * 57.3), u) * 2 - 1;
};
export const E = {
  lin: (x) => x,
  in2: (x) => x * x,
  in3: (x) => x * x * x,
  in4: (x) => x * x * x * x,
  in5: (x) => x ** 5,
  out2: (x) => 1 - (1 - x) ** 2,
  out3: (x) => 1 - (1 - x) ** 3,
  out4: (x) => 1 - (1 - x) ** 4,
  out5: (x) => 1 - (1 - x) ** 5,
  io: (x) => x * x * (3 - 2 * x),
  io3: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  io5: (x) => (x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2),
  outExp: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  inExp: (x) => (x <= 0 ? 0 : 2 ** (10 * x - 10)),
  back: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2,
  spring: (x) => 1 - Math.exp(-6 * x) * Math.cos(11 * x),
  whip: (x) => (x < 0.5 ? 0.12 * (x / 0.5) ** 2 : 0.12 + 0.88 * ((x - 0.5) / 0.5) ** 3), // slow wind, violent end
};
// points: [x,y] or [x,y,1] where 1 marks a hard corner. returns dense polyline through them
export function curve(pts, closed = false, step = 6) {
  const n = pts.length,
    out = [],
    at = (i) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]),
    m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p1 = at(i),
      p2 = at(i + 1),
      p0 = p1[2] ? p1 : at(i - 1),
      p3 = p2[2] ? p2 : at(i + 2);
    if (p1[2] && p2[2]) {
      out.push([p1[0], p1[1]]);
      continue;
    }
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]),
      k = Math.max(2, Math.min(26, Math.ceil(d / step)));
    // centripetal-ish tangents, scaled so uneven spacing does not overshoot
    const t = (a, b, c) => {
      const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-3,
        l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1e-3;
      return [((b[0] - a[0]) / l1 + (c[0] - b[0]) / l2) * 0.5, ((b[1] - a[1]) / l1 + (c[1] - b[1]) / l2) * 0.5];
    };
    const a = p1[2] ? null : t(p0, p1, p2),
      b = p2[2] ? null : t(p1, p2, p3),
      c = [(p2[0] - p1[0]) / d, (p2[1] - p1[1]) / d];
    const m1 = (a || c).map((v) => v * d),
      m2 = (b || c).map((v) => v * d);
    for (let j = 0; j < k; j++) {
      const u = j / k,
        u2 = u * u,
        u3 = u2 * u;
      out.push(
        [0, 1].map(
          (q) => (2 * u3 - 3 * u2 + 1) * p1[q] + (u3 - 2 * u2 + u) * m1[q] + (-2 * u3 + 3 * u2) * p2[q] + (u3 - u2) * m2[q],
        ),
      );
    }
  }
  if (!closed) out.push([at(n - 1)[0], at(n - 1)[1]]);
  return out;
}
// piecewise function y -> x from a knot list [[y,x],...], smooth unless flagged
export function fnY(k, smooth = true) {
  k = k.slice().sort((a, b) => a[0] - b[0]);
  return (y) => {
    if (y <= k[0][0]) return k[0][1];
    const n = k.length;
    if (y >= k[n - 1][0]) return k[n - 1][1];
    let i = 0;
    while (k[i + 1][0] < y) i++;
    const a = k[i],
      b = k[i + 1],
      h = b[0] - a[0],
      u = (y - a[0]) / h;
    if (!smooth || (a[2] && b[2])) return lerp(a[1], b[1], u);
    const d = (b[1] - a[1]) / h,
      sl = (j) => {
        if (j <= 0 || j >= n - 1 || k[j][2]) return d;
        const s1 = (k[j][1] - k[j - 1][1]) / (k[j][0] - k[j - 1][0]),
          s2 = (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]);
        return s1 * s2 <= 0 ? 0 : (2 * s1 * s2) / (s1 + s2);
      };
    const m1 = sl(i) * h,
      m2 = sl(i + 1) * h,
      u2 = u * u,
      u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * m2;
  };
}
export { T };
