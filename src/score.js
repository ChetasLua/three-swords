// the whole soundtrack, computed: 120 bpm, D minor, every hit placed from the same times the picture uses. returns [left, right]
export function score(sr = 48000, DUR = 29.0) {
  const N = Math.ceil(sr * DUR),
    mk = () => [new Float32Array(N), new Float32Array(N)],
    MUS = mk(),
    FX = mk(),
    SEND = mk(),
    TAU = Math.PI * 2;
  let seed = 7;
  const rnd = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    },
    ns = () => rnd() * 2 - 1;
  const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
    sm = (a, b, x) => {
      x = cl((x - a) / (b - a));
      return x * x * (3 - 2 * x);
    },
    hz = (m) => 440 * 2 ** ((m - 69) / 12);
  // place a mono voice: gen(i,t) , gain, pan -1..1, reverb send
  const put = (bus, t0, d, g, pan, rv, gen) => {
    const a = Math.round(t0 * sr),
      n = Math.round(d * sr),
      l = Math.cos(((pan + 1) * Math.PI) / 4) * g,
      r = Math.sin(((pan + 1) * Math.PI) / 4) * g;
    for (let i = 0; i < n; i++) {
      const k = a + i;
      const x = gen(i, i / sr);
      if (k < 0 || k >= N) continue;
      bus[0][k] += x * l;
      bus[1][k] += x * r;
      SEND[0][k] += x * l * rv;
      SEND[1][k] += x * r * rv;
    }
  };
  // filters
  const LP = (f) => {
    let y = 0;
    const a = 1 - Math.exp((-TAU * f) / sr);
    return (x) => (y += a * (x - y));
  };
  const LPv = () => {
    let y = 0;
    return (x, f) => (y += (1 - Math.exp((-TAU * f) / sr)) * (x - y));
  };
  const BP = () => {
    let l = 0,
      b = 0;
    return (x, f, q) => {
      const k = 2 * Math.sin((Math.PI * Math.min(f, sr * 0.16)) / sr);
      const h = x - l - q * b;
      b += k * h;
      l += k * b;
      return b;
    };
  };
  // ---- drums
  const boom = (t, g, f0 = 95, f1 = 33, d = 1.8, rv = 0.25) => {
    let p = 0;
    put(MUS, t, d, g, 0, rv, (i, s) => {
      const f = f1 + (f0 - f1) * Math.exp(-s * 9);
      p += f / sr;
      return (
        Math.sin(TAU * p) * Math.exp(((-s * 2.6) / d) * 1.6) * Math.min(1, s * 400) +
        0.18 * Math.sin(TAU * p * 2) * Math.exp(-s * 9)
      );
    });
  };
  const kick = (t, g) => {
    let p = 0;
    put(MUS, t, 0.34, g, 0, 0.03, (i, s) => {
      p += (46 + 120 * Math.exp(-s * 38)) / sr;
      return Math.sin(TAU * p) * Math.exp(-s * 9) * Math.min(1, s * 900);
    });
  };
  const snare = (t, g) => {
    const f = LP(3600),
      b = BP();
    put(
      MUS,
      t,
      0.3,
      g,
      0,
      0.28,
      (i, s) => f(b(ns(), 1500, 1.1)) * Math.exp(-s * 17) * 1.2 + Math.sin(TAU * 188 * s) * Math.exp(-s * 26) * 0.5,
    );
  };
  const hat = (t, g, pan = 0, d = 0.05) => {
    const l = LP(6800),
      h = LP(3400);
    put(MUS, t, d + 0.03, g, pan, 0.02, (i, s) => {
      const x = l(ns());
      return (x - h(x)) * Math.exp((-s / d) * 3);
    });
  };
  const taiko = (t, g, f = 74, pan = 0) => {
    let p = 0;
    const l = LP(700);
    put(MUS, t, 0.9, g, pan, 0.32, (i, s) => {
      p += (f * (1 + 0.9 * Math.exp(-s * 32))) / sr;
      return Math.sin(TAU * p) * Math.exp(-s * 5.2) + l(ns()) * Math.exp(-s * 34) * 1.1;
    });
  };
  const sub = (t, m, d, g, slide = 0) => {
    let p = 0;
    put(MUS, t, d, g, 0, 0, (i, s) => {
      const f = hz(m + slide * sm(d * 0.45, d, s));
      p += f / sr;
      const x = Math.sin(TAU * p);
      return Math.tanh(x * 2.1) * 0.56 * Math.min(1, s * 160) * Math.min(1, (d - s) * 22) * Math.exp(-s * 0.9);
    });
  };
  // ---- melody voices
  const bell = (t, m, g, pan = 0, d = 0.42) => {
    const f = hz(m),
      b = BP(),
      l = LP(4200);
    let p = 0,
      q = 0;
    put(MUS, t, d, g, pan, 0.26, (i, s) => {
      p += f / sr;
      q += (f * 1.5038) / sr;
      const x = Math.tanh(4 * Math.sin(TAU * p)) * 0.6 + Math.tanh(4 * Math.sin(TAU * q)) * 0.5;
      return l(b(x, f * 2.1, 0.9)) * Math.exp(-s * 7.5) * Math.min(1, s * 700);
    });
  }; // the aura cowbell
  const koto = (t, m, g, pan = 0, d = 1.7, br = 0.5) => {
    const f = hz(m),
      L = Math.round(sr / f),
      bf = new Float32Array(L);
    const lp = LP(1500 + 3200 * br);
    for (let i = 0; i < L; i++) bf[i] = lp(ns()) * (1 - Math.abs((2 * i) / L - 1) * 0.4);
    let k = 0,
      y = 0;
    put(MUS, t, d, g, pan, 0.34, (i, s) => {
      const v = bf[k],
        n = bf[(k + 1) % L];
      y = (v * 0.5 + n * 0.5) * 0.9965;
      bf[k] = y;
      k = (k + 1) % L;
      return v * Math.min(1, (d - s) * 8) * 1.6;
    });
  };
  const choir = (t, ms, d, g, at = 0.35, rl = 0.6, vow = 0) => {
    ms.forEach((m, mi) => {
      const F = vow ? [430, 980, 2450] : [700, 1150, 2600],
        bs = [BP(), BP(), BP()],
        vs = [-0.09, 0, 0.08].map((c, j) => ({ f: hz(m + c), p: rnd(), v: 4.6 + j * 0.5 }));
      put(MUS, t, d + rl, g / Math.sqrt(ms.length), (mi / (ms.length - 1 || 1) - 0.5) * 0.9, 0.5, (i, s) => {
        let x = 0;
        for (const o of vs) {
          o.p += (o.f * (1 + 0.0045 * Math.sin(TAU * o.v * s) * sm(0.2, 0.8, s))) / sr;
          o.p -= Math.floor(o.p);
          x += 2 * o.p - 1;
        }
        x = x * 0.16 + ns() * 0.012;
        return (
          (bs[0](x, F[0], 0.16) * 0.9 + bs[1](x, F[1], 0.14) * 0.55 + bs[2](x, F[2], 0.16) * 0.16 + x * 0.1) *
          sm(0, at, s) *
          (1 - sm(d, d + rl, s))
        );
      });
    });
  };
  const strg = (t, m0, m1, d, g, pan = 0) => {
    const l = LPv();
    let ps = [0, 0.3, 0.6];
    put(MUS, t, d, g, pan, 0.35, (i, s) => {
      let x = 0;
      const f = hz(m0 + (m1 - m0) * sm(0, d, s));
      ps = ps.map((p, j) => {
        p += (f * (1 + (j - 1) * 0.004)) / sr;
        p -= Math.floor(p);
        x += 2 * p - 1;
        return p;
      });
      const tr = 0.72 + 0.28 * Math.sin(TAU * 13 * s);
      return l(x * 0.3, 500 + (1700 * s) / d) * sm(0, 0.12 * d, s) * Math.min(1, (d - s) * 30) * tr;
    });
  };
  const drone = (t, d, m, g, f = 260) => {
    const l = LP(f),
      l2 = LP(f * 1.6);
    let a = 0,
      b = 0,
      c = 0;
    put(MUS, t, d, g, 0, 0.2, (i, s) => {
      a += hz(m) / sr;
      b += (hz(m) * 1.0035) / sr;
      c += hz(m + 7) / sr;
      const x = ((a % 1) + (b % 1) - 1) * 0.5 + ((c % 1) - 0.5) * 0.3;
      return l2(l(x)) * sm(0, 0.5, s) * Math.min(1, (d - s) * 3) * (0.85 + 0.15 * Math.sin(TAU * 0.7 * s));
    });
  };
  // ---- the blades
  const clang = (t, f, g, ring = 1, pan = 0, dull = 0) => {
    const P = [1, 1.506, 2.31, 2.76, 3.62, 4.21, 5.4].map((r, j) => ({
      f: f * r * (1 + 0.004 * ns()),
      a: [1, 0.62, 0.7, 0.5, 0.34, 0.26, 0.16][j] * (j > 3 ? 1 - dull : 1),
      d: (2.6 + j * 1.5) / ring,
      p: rnd(),
    }));
    const n = LP(3800);
    put(FX, t, Math.min(2.6, 1.5 * ring), g, pan, 0.42, (i, s) => {
      let x = 0;
      for (const o of P) x += Math.sin(TAU * (o.p + o.f * s * (1 + 0.0016 * Math.exp(-s * 20)))) * o.a * Math.exp(-s * o.d);
      return x * 0.3 * Math.min(1, s * 1600) + n(ns()) * Math.exp(-s * 75) * 0.7;
    });
  };
  const slam = (t, g, pan = 0) => {
    const n = LP(900),
      b = BP();
    put(FX, t, 1.3, g, pan, 0.45, (i, s) => n(ns()) * Math.exp(-s * 6) * 1.5 + b(ns(), 260, 0.35) * Math.exp(-s * 8) * 0.6);
  };
  const whoosh = (t, d, g, f0, f1, p0 = 0, p1 = 0, pk = 0.6) => {
    const b = BP(),
      l = LP(3000);
    const a = Math.round(t * sr),
      n = Math.round(d * sr);
    for (let i = 0; i < n; i++) {
      const u = i / n,
        k = a + i;
      const e = u < pk ? (u / pk) ** 2.2 : (1 - (u - pk) / (1 - pk)) ** 1.7;
      const x = l(b(ns(), f0 + (f1 - f0) * (u < pk ? u / pk : 1 - (u - pk) * 0.8), 0.55)) * e * g;
      if (k < 0 || k >= N) continue;
      const p = p0 + (p1 - p0) * u,
        L = Math.cos(((p + 1) * Math.PI) / 4),
        R = Math.sin(((p + 1) * Math.PI) / 4);
      FX[0][k] += x * L;
      FX[1][k] += x * R;
      SEND[0][k] += x * L * 0.18;
      SEND[1][k] += x * R * 0.18;
    }
  };
  const splash = (t, g, pan = 0, d = 0.9) => {
    const l = LPv(),
      b = BP();
    const dr = Array.from({ length: 18 }, () => ({ t: 0.05 + rnd() * d * 0.8, f: 500 + rnd() * 900, a: rnd() }));
    put(FX, t, d + 0.3, g, pan, 0.25, (i, s) => {
      let x = l(ns(), 260 + 2300 * Math.exp(-s * 5)) * Math.exp(-s * 4.4) * 1.3;
      for (const o of dr) {
        const q = s - o.t;
        if (q > 0 && q < 0.07) x += Math.sin(TAU * (o.f * q + 3500 * q * q)) * Math.exp(-q * 70) * o.a * 0.16;
      }
      return x;
    });
  };
  const zap = (t, d, g, pan = 0) => {
    const b = BP(),
      l = LP(3300);
    let h = 0,
      v = 0;
    put(FX, t, d, g, pan, 0.22, (i, s) => {
      if (--h < 0) {
        h = 20 + rnd() * 170;
        v = rnd() < 0.55 ? ns() : 0;
      }
      return l(b(v + ns() * 0.25 * Math.abs(v), 700 + 900 * v * v, 0.5)) * Math.min(1, s * 60) * (1 - s / d) ** 1.4;
    });
  };
  const scrape = (t, d, g, pan = 0) => {
    const b1 = BP(),
      b2 = BP(),
      b3 = BP(),
      l = LP(3000);
    let a = 0.5,
      h = 0;
    put(FX, t, d, g, pan, 0.3, (i, s) => {
      if (--h < 0) {
        h = 300 + rnd() * 1500;
        a = 0.25 + 0.75 * rnd();
      }
      const x = ns(),
        u = s / d;
      return (
        l(b1(x, 640 + 180 * u, 0.05) * 0.5 + b2(x, 1130 + 260 * u, 0.04) * 0.34 + b3(x, 1710 + 420 * u, 0.04) * 0.18) *
        a *
        sm(0, 0.1, s) *
        Math.min(1, (d - s) * 14) *
        (0.55 + 0.65 * u)
      );
    });
  };
  const heart = (t, g) => {
    for (const [o, a] of [
      [0, 1],
      [0.17, 0.72],
    ]) {
      let p = 0;
      put(FX, t + o, 0.3, g * a, 0, 0.1, (i, s) => {
        p += (40 + 42 * Math.exp(-s * 30)) / sr;
        return Math.sin(TAU * p) * Math.exp(-s * 13) * Math.min(1, s * 300);
      });
    }
  };
  const ting = (t, f, g, pan = 0, d = 2.2) =>
    put(
      FX,
      t,
      d,
      g,
      pan,
      0.6,
      (i, s) =>
        (Math.sin(TAU * f * s) +
          0.35 * Math.sin(TAU * f * 2.004 * s) * Math.exp(-s * 3) +
          0.16 * Math.sin(TAU * f * 3.01 * s) * Math.exp(-s * 6)) *
        Math.exp(-s * 2.6) *
        Math.min(1, s * 500),
    );
  const rise = (t, d, g) => {
    const b = BP(),
      l = LP(3200);
    put(MUS, t, d, g, 0, 0.2, (i, s) => {
      const u = s / d;
      return l(b(ns(), 240 + 1700 * u * u, 0.4)) * u ** 2.4 * Math.min(1, (d - s) * 90);
    });
  };
  const wind = (t, d, g) => {
    const b = BP();
    let q = 0;
    put(MUS, t, d, g, -0.2, 0.2, (i, s) => {
      q += (ns() - q) * 0.00006;
      return (
        b(ns(), 420 + 180 * Math.sin(s * 0.9) + 90 * Math.sin(s * 2.3), 0.35) *
        sm(0, 0.6, s) *
        Math.min(1, (d - s) * 2) *
        (0.7 + 0.3 * Math.sin(s * 1.7))
      );
    });
  };
  // ================================================================= the cue sheet
  // 0 - 2 stillness
  wind(0, 7, 0.1);
  drone(0, 6.95, 38, 0.2, 220);
  koto(0.02, 62, 0.34, -0.2, 2);
  koto(0.5, 69, 0.22, 0.2, 1.8);
  koto(1.0, 65, 0.26, -0.1, 1.6);
  ting(1.5, 1318.5, 0.16, 0.05);
  heart(1.5, 0.55);
  koto(1.5, 74, 0.22, 0.15, 1.6);
  // 2 - 4 the kid
  whoosh(1.98, 0.52, 0.75, 500, 2100, -0.8, -0.4, 0.85);
  splash(2.47, 0.55, -0.45);
  zap(2.45, 0.4, 0.22, -0.4);
  taiko(2.5, 0.55, 82, -0.1);
  const riff = [62, 65, 67, 69, 67, 65, 62, 60];
  for (let i = 0; i < 8; i++) {
    koto(3 + i * 0.125, riff[i] + 12, 0.13 + 0.03 * (i % 2 ? 0 : 1), 0.25 - 0.06 * i, 0.5, 0.8);
    hat(3 + i * 0.125, i % 2 ? 0.05 : 0.09, 0.3);
  }
  whoosh(3.0, 0.2, 0.42, 700, 1500, -0.4, 0.1);
  whoosh(3.17, 0.2, 0.42, 800, 1700, -0.4, 0.1);
  clang(3.6, 1480, 0.05, 0.4, -0.1);
  clang(3.82, 1660, 0.06, 0.4, -0.1);
  kick(3, 0.5);
  kick(3.5, 0.5);
  snare(3.75, 0.16);
  // 4 - 6 miss, miss, parry, bonk
  taiko(4, 0.6);
  whoosh(4.08, 0.26, 0.85, 600, 2300, -0.6, 0.5, 0.72);
  taiko(4.25, 0.45, 92);
  whoosh(4.5, 0.26, 0.85, 560, 2200, -0.5, 0.4, 0.68);
  taiko(4.625, 0.45, 86);
  kick(4.5, 0.4);
  clang(5.0, 760, 0.42, 0.8, 0.0);
  taiko(5.0, 0.7, 70);
  {
    let p = 0;
    put(FX, 5.25, 0.55, 0.55, -0.25, 0.25, (i, s) => {
      p += (232 - 60 * sm(0, 0.4, s)) / sr;
      return (Math.sin(TAU * p) + 0.5 * Math.sin(TAU * p * 2.7) * Math.exp(-s * 18)) * Math.exp(-s * 8.5);
    });
  }
  clang(5.25, 410, 0.18, 0.4, -0.3, 1);
  whoosh(5.33, 0.36, 0.35, 900, 400, -0.3, -0.7, 0.3);
  splash(5.68, 0.26, -0.6, 0.5);
  for (let i = 0; i < 4; i++) ting(5.72 + i * 0.09, 1175 - 90 * i, 0.035, -0.5, 0.4);
  // 6 - 7 the shadow
  strg(6.0, 38, 45, 0.96, 0.34, -0.3);
  strg(6.0, 41, 46, 0.96, 0.26, 0.3);
  rise(6.0, 0.95, 0.42);
  drone(6, 1, 26, 0.5, 120);
  whoosh(6.76, 0.24, 1.0, 900, 260, 0, 0, 0.95);
  // 7 the fall
  boom(7.0, 1.05, 120, 29, 2.6);
  slam(7.0, 0.85);
  splash(7.02, 0.75, 0, 1.4);
  clang(7.0, 196, 0.42, 1.8, 0, 0.6);
  taiko(7, 0.8, 58);
  // 7.5 - 10 tyrant's theme : half time, cowbell and choir
  choir(7.5, [50, 57, 62, 65], 2.35, 0.62, 0.5, 0.4);
  sub(8, 38, 0.95, 0.62);
  sub(9, 34, 0.7, 0.55, 2);
  boom(8, 0.55, 80, 34, 1.0);
  const th = [
    [8, 74],
    [8.25, 74],
    [8.5, 77],
    [8.75, 74],
    [9, 72],
    [9.25, 74],
    [9.5, 69],
    [9.75, 72],
  ];
  th.forEach(([t, m], i) => bell(t, m, i % 2 ? 0.17 : 0.22, i % 2 ? 0.22 : -0.22));
  kick(8, 0.7);
  snare(8.5, 0.24);
  kick(9, 0.6);
  snare(9.5, 0.2);
  heart(9.05, 0.35);
  heart(9.38, 0.4);
  zap(9.6, 0.38, 0.42, -0.4);
  rise(9.5, 0.48, 0.35);
  // 10 - 12 the kid attacks
  for (let i = 0; i < 15; i++) {
    const t = 10 + i * 0.125;
    hat(t, i % 2 ? 0.07 : 0.12, i % 2 ? 0.3 : -0.3);
    if (i % 4 === 0) kick(t, 0.75);
    if (i % 4 === 2) snare(t, 0.2);
  }
  const at = [74, 74, 77, 74, 79, 77, 74, 72, 74, 74, 77, 81, 79, 77, 74];
  at.forEach((m, i) => i % 1 === 0 && bell(10 + i * 0.125, m, 0.12 + 0.05 * (i % 4 === 0), ((i % 3) - 1) * 0.3, 0.26));
  sub(10, 38, 0.48, 0.6);
  sub(10.5, 38, 0.48, 0.6);
  sub(11, 41, 0.48, 0.6);
  sub(11.5, 36, 0.36, 0.6);
  whoosh(9.98, 0.27, 0.8, 500, 2200, -0.8, 0.2, 0.9);
  clang(10.25, 930, 0.34, 0.7, 0.2);
  clang(10.5, 1040, 0.32, 0.7, 0.25);
  clang(10.75, 880, 0.36, 0.7, 0.2);
  clang(11, 1180, 0.36, 0.7, 0.2);
  zap(10.25, 0.2, 0.25, 0.1);
  zap(10.75, 0.2, 0.25, 0.1);
  whoosh(11.05, 0.4, 0.6, 500, 1900, 0.2, -0.1, 0.85);
  clang(11.5, 700, 0.5, 1, 0.2);
  slam(11.5, 0.4, 0.2);
  zap(11.5, 0.35, 0.35, 0.1);
  whoosh(11.72, 0.28, 1.15, 1100, 240, 0.5, -0.1, 0.95);
  // 12 broken
  boom(12, 1.05, 130, 30, 2.2);
  slam(12, 0.95);
  clang(12, 262, 0.55, 1.6, 0, 0.3);
  clang(12.01, 1320, 0.22, 1.2, -0.3);
  taiko(12, 0.8, 60);
  drone(12.3, 2.2, 38, 0.3, 170);
  for (let i = 0; i < 3; i++) whoosh(12.24 + i * 0.24, 0.24, 0.2, 420, 900 - 150 * i, 0.2 - 0.3 * i, -0.1 - 0.3 * i, 0.5);
  splash(13.0, 0.8, -0.4, 1.2);
  boom(13.0, 0.5, 80, 38, 0.8);
  clang(13.0, 520, 0.14, 0.7, -0.4, 0.8);
  splash(13.27, 0.34, -0.5, 0.6);
  koto(13.25, 69, 0.3, -0.2, 2);
  koto(13.75, 65, 0.28, -0.3, 2);
  koto(14.0, 62, 0.3, -0.1, 2.2);
  zap(13.45, 0.4, 0.12, -0.4);
  splash(13.94, 0.24, -0.5, 0.5);
  heart(13.5, 0.35);
  heart(14.25, 0.26);
  // 14 - 15.25 the raised blade
  strg(14.25, 38, 50, 0.97, 0.28, -0.35);
  strg(14.25, 41, 51, 0.97, 0.24, 0.35);
  choir(14.4, [38, 45, 50], 0.75, 0.45, 0.6, 0.12, 1);
  rise(14.5, 0.6, 0.35);
  taiko(14.5, 0.45, 56);
  taiko(14.75, 0.5, 56);
  taiko(15.0, 0.6, 56);
  whoosh(14.99, 0.26, 0.7, 500, 1900, 0.9, 0.1, 0.92);
  whoosh(15.08, 0.17, 1.0, 1200, 300, -0.4, 0, 0.95);
  // 15.25 the block
  clang(15.25, 587.3, 0.62, 2.2, 0.05);
  clang(15.25, 880, 0.26, 2, -0.15);
  boom(15.25, 0.85, 110, 34, 1.6);
  slam(15.25, 0.6);
  splash(15.28, 0.4, 0, 0.9);
  scrape(15.45, 2.02, 0.6);
  [
    [15.75, 1244],
    [16.2, 1108],
    [16.5, 1318],
    [16.75, 1174],
    [17.0, 1396],
    [17.25, 1480],
  ].forEach(([t, f], i) => clang(t, f, 0.12 + 0.015 * i, 0.5, i % 2 ? 0.25 : -0.25));
  strg(15.5, 50, 57, 1.95, 0.2, -0.3);
  strg(15.5, 53, 60, 1.95, 0.18, 0.3);
  koto(15.5, 74, 0.2, 0.2, 1.2);
  koto(16, 72, 0.2, -0.2, 1.2);
  koto(16.5, 69, 0.22, 0.2, 1.2);
  taiko(16.5, 0.35, 60);
  taiko(16.75, 0.4, 60);
  heart(17.0, 0.85);
  zap(17.02, 0.14, 0.25, -0.1);
  heart(17.25, 0.95);
  zap(17.27, 0.14, 0.34, 0.1);
  // 17.5 rekindled, 18 together
  boom(17.5, 0.8, 140, 40, 1.0);
  zap(17.5, 0.55, 0.62);
  splash(17.5, 0.4);
  choir(17.5, [57, 62, 65, 69], 0.46, 0.55, 0.1, 0.1);
  rise(17.5, 0.48, 0.5);
  whoosh(17.84, 0.17, 0.9, 500, 2300, 0.5, -0.2, 0.95);
  clang(18, 698.5, 0.5, 1.4, 0.1);
  clang(18.01, 1046.5, 0.34, 1.2, -0.1);
  boom(18, 1.0, 130, 30, 1.6);
  slam(18, 0.8);
  whoosh(18.05, 0.4, 0.5, 1300, 350, 0, -0.8, 0.2);
  // 18.5 - 20.5 the portraits : full theme
  [
    [18.5, 50, 196],
    [19.25, 57, 587],
    [20.0, 62, 988],
  ].forEach(([t, m, f], i) => {
    boom(t, 0.62, 110, 38, 0.5);
    slam(t, 0.45, [-0.6, 0, 0.6][i]);
    clang(t, f, 0.26, 1.3, [-0.6, 0, 0.6][i]);
    choir(t, [m, m + 7, m + 12], 20.44 - t, 0.42, 0.05, 0.06);
  });
  sub(19, 38, 0.72, 0.72);
  sub(19.75, 41, 0.24, 0.7);
  sub(20, 34, 0.46, 0.72, 3);
  [19, 19.5, 20].forEach((t) => kick(t, 0.75));
  [19.25, 19.75, 20.25].forEach((t) => snare(t, 0.24));
  for (let i = 0; i < 12; i++) hat(19 + i * 0.125, i % 2 ? 0.06 : 0.11, i % 2 ? 0.35 : -0.35);
  [
    [19, 74],
    [19.125, 74],
    [19.25, 77],
    [19.5, 74],
    [19.625, 72],
    [19.75, 74],
    [20, 81],
    [20.125, 79],
    [20.25, 77],
    [20.375, 74],
  ].forEach(([t, m], i) => bell(t, m, 0.21, i % 2 ? 0.25 : -0.25));
  rise(19.9, 0.58, 0.5);
  zap(20.1, 0.38, 0.3, 0.5);
  // 20.5 - 22 the sky
  for (let i = 0; i < 12; i++) {
    const t = 20.5 + i * 0.125;
    hat(t, i % 2 ? 0.08 : 0.13, i % 2 ? 0.35 : -0.35);
    kick(t, i % 2 ? 0 : 0.72);
    if (i % 4 === 2) snare(t, 0.22);
    bell(t, [74, 77, 79, 81, 79, 77, 81, 84, 82, 81, 84, 86][i], 0.15, i % 2 ? 0.3 : -0.3, 0.24);
  }
  sub(20.5, 38, 0.48, 0.68);
  sub(21, 41, 0.48, 0.68);
  sub(21.5, 45, 0.4, 0.68);
  boom(20.5, 0.6, 100, 36, 0.6);
  [
    [20.75, 659],
    [21, 784],
    [21.25, 880],
    [21.5, 988],
    [21.625, 1108],
    [21.75, 1244],
    [21.875, 1396],
  ].forEach(([t, f], i) => {
    clang(t, f, 0.3, 0.6, ((i % 3) - 1) * 0.35);
    if (i < 4) whoosh(t - 0.2, 0.2, 0.35, 500, 1700, i % 2 ? 0.7 : -0.7, 0, 0.9);
  });
  choir(20.5, [62, 65, 69, 74], 1.4, 0.42, 0.08, 0.08);
  rise(21.2, 0.78, 0.45);
  // 22 the held breath
  ting(22.02, 587.3, 0.05, 0, 1.2);
  heart(22.02, 0.5);
  heart(22.42, 0.42);
  whoosh(22.66, 0.14, 0.9, 900, 2600, -0.6, 0.6, 0.8);
  clang(22.76, 1174.7, 0.42, 2.4, 0);
  clang(22.765, 1568, 0.24, 2.2, 0.3);
  boom(22.76, 0.55, 150, 42, 0.5);
  ting(23.0, 2349, 0.045, 0, 1.8);
  ting(23.5, 1760, 0.03, 0.3, 1);
  // 24 the moon falls open
  whoosh(23.94, 0.12, 1.0, 1500, 2800, -0.9, 0.9, 0.6);
  clang(24.0, 880, 0.32, 1.8, -0.4);
  whoosh(24.02, 0.12, 1.0, 1600, 2900, 0.9, -0.9, 0.6);
  clang(24.07, 1174.7, 0.3, 1.8, 0.4);
  boom(24.03, 1.05, 120, 28, 2.8);
  slam(24.05, 0.7);
  splash(24.1, 0.45, 0, 1.4);
  choir(24.15, [50, 57, 62, 66, 69], 2.0, 0.72, 0.45, 0.9);
  sub(24.25, 38, 1.6, 0.45);
  strg(24.25, 62, 62, 1.7, 0.1, -0.4);
  strg(24.25, 69, 69, 1.7, 0.1, 0.4);
  [
    [24.25, 74],
    [24.5, 78],
    [24.75, 81],
    [25.0, 86],
    [25.25, 81],
    [25.5, 78],
  ].forEach(([t, m], i) => koto(t, m, 0.24, i % 2 ? 0.3 : -0.3, 1.8, 0.7));
  taiko(24.5, 0.5, 62);
  taiko(25, 0.5, 62);
  wind(24.2, 4.8, 0.1);
  // 25.6 respect
  choir(25.75, [55, 59, 62], 1.15, 0.34, 0.5, 0.4, 1);
  koto(26.0, 67, 0.28, -0.3, 1.8);
  koto(26.15, 62, 0.22, -0.3, 1.8);
  drone(25.7, 3.3, 38, 0.16, 200);
  clang(26.15, 294, 0.06, 0.8, -0.4, 0.9);
  koto(26.42, 74, 0.24, 0.1, 1.4);
  {
    let p = 0;
    put(FX, 26.27, 0.16, 0.1, 0.45, 0.2, (i, s) => {
      p += (520 + 2400 * s) / sr;
      return Math.sin(TAU * p) * Math.sin((Math.PI * s) / 0.16);
    });
  }
  splash(26.61, 0.2, 0.45, 0.5);
  koto(26.75, 78, 0.2, 0.4, 1.2);
  clang(26.88, 1318, 0.035, 0.5, 0.3);
  // 27 - 29 together
  choir(27.0, [50, 57, 62, 66, 74], 1.25, 0.66, 0.25, 0.75);
  sub(27, 38, 1.5, 0.6);
  boom(27, 0.62, 90, 34, 1.6);
  [
    [27, 74],
    [27.25, 78],
    [27.5, 81],
    [27.75, 86],
  ].forEach(([t, m], i) => bell(t, m, 0.15, i % 2 ? 0.3 : -0.3, 0.6));
  koto(27, 50, 0.3, 0, 2);
  koto(27.5, 69, 0.24, 0.2, 1.5);
  koto(28, 74, 0.26, -0.2, 1);
  zap(27.8, 0.25, 0.1, 0.35);
  ting(28.0, 1174.7, 0.06, 0, 1);
  // ---- hall : 8 combs, 4 allpasses a side
  const rev = (x, o) => {
    const y = new Float32Array(N),
      C = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({
        b: new Float32Array(Math.round((((d + o) * sr) / 44100) * 1.35)),
        k: 0,
        s: 0,
      }));
    for (let i = 0; i < N; i++) {
      const v = x[i] * 0.035;
      let a = 0;
      for (const c of C) {
        const q = c.b[c.k];
        c.s = q * 0.62 + c.s * 0.38;
        c.b[c.k] = v + c.s * 0.835;
        if (++c.k >= c.b.length) c.k = 0;
        a += q;
      }
      y[i] = a;
    }
    for (const d of [556, 441, 341, 225]) {
      const b = new Float32Array(Math.round(((d + o) * sr) / 44100));
      let k = 0;
      for (let i = 0; i < N; i++) {
        const q = b[k],
          v = y[i] + q * 0.5;
        b[k] = v;
        y[i] = q - v * 0.5;
        if (++k >= b.length) k = 0;
      }
    }
    return y;
  };
  const RV = [rev(SEND[0], 0), rev(SEND[1], 23)];
  // ---- mix : effects softened, gentle glue, look-ahead limiter
  const out = [0, 1].map((c) => {
    const o = new Float32Array(N);
    let f1 = 0,
      f2 = 0,
      h = 0,
      hp = 0;
    const a = 1 - Math.exp((-TAU * 7200) / sr),
      b = 1 - Math.exp((-TAU * 10500) / sr),
      hc = Math.exp((-TAU * 26) / sr);
    for (let i = 0; i < N; i++) {
      f1 += a * (FX[c][i] - f1);
      const x = MUS[c][i] * 0.74 + f1 * 1.02 + RV[c][i] * 1.25;
      f2 += b * (x - f2);
      const y = f2;
      h = hc * (h + y - hp);
      hp = y;
      o[i] = h;
    }
    return o;
  });
  const G = 1.62,
    TH = 0.8,
    LA = Math.round(0.004 * sr);
  const pk = new Float32Array(N);
  for (let i = 0; i < N; i++) pk[i] = Math.max(Math.abs(out[0][i]), Math.abs(out[1][i])) * G;
  let g = 1;
  const gr = new Float32Array(N),
    dq = [];
  let hd = 0;
  for (let i = 0; i < N + LA; i++) {
    if (i < N) {
      while (dq.length > hd && pk[dq[dq.length - 1]] <= pk[i]) dq.pop();
      dq.push(i);
    }
    const j = i - LA;
    if (j < 0) continue;
    while (dq[hd] < j) hd++;
    const m = pk[dq[hd]] || 0,
      w = m > TH ? TH / m : 1;
    g = w < g ? w : g + (w - g) * (1 - Math.exp(-1 / (0.11 * sr)));
    gr[j] = g;
  }
  // smooth the gain so it never clicks
  let s1 = 1;
  const gs = 1 - Math.exp(-1 / (0.0009 * sr));
  for (let i = 0; i < N; i++) {
    s1 += (gr[i] - s1) * (gr[i] < s1 ? gs : 1);
    const f = G * s1 * Math.min(1, i / (0.01 * sr)) * (1 - sm(DUR - 0.55, DUR - 0.02, i / sr));
    for (let c = 0; c < 2; c++) out[c][i] = Math.max(-0.89, Math.min(0.89, out[c][i] * f));
  }
  return out;
}
