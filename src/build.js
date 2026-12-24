// solid modelling helpers. Every sword is one buffer of triangles with: position, normal, dat(part, edge, u, v)
import { T, clamp, lerp } from './util.js';
export class Solid {
  next() {
    this.k = (this.k || 0) + 1;
    this.u = (((this.k * 37) % 89) + 1) / 100;
    return this.u;
  }
  merge(o, m) {
    const v = new T.Vector3(),
      nm = new T.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < o.p.length; i += 3) {
      v.set(o.p[i], o.p[i + 1], o.p[i + 2]).applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      v.set(o.n[i], o.n[i + 1], o.n[i + 2])
        .applyMatrix3(nm)
        .normalize();
      this.n.push(v.x, v.y, v.z);
    }
    for (const q of o.d) this.d.push(q);
  }
  constructor(map) {
    this.p = [];
    this.n = [];
    this.d = [];
    this.map = map || ((x, y) => [x, y]);
    this.s = 1;
    this.part = 0;
  }
  tri(a, b, c, na, nb, nc, da, db, dc) {
    this.p.push(...a, ...b, ...c);
    this.n.push(...na, ...nb, ...nc);
    this.d.push(this.part, ...da, this.part, ...db, this.part, ...dc);
  }
  // flat triangle, normal pointing away from `inside`
  flat(
    a,
    b,
    c,
    d = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    hint = null,
  ) {
    let u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n);
    if (l < 1e-12) return;
    n = n.map((q) => q / l);
    if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) {
      [b, c] = [c, b];
      d = [d[0], d[2], d[1]];
      n = n.map((q) => -q);
    }
    this.tri(a, b, c, n, n, n, d[0], d[1], d[2]);
  }
  quad(
    a,
    b,
    c,
    e,
    d = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    hint = null,
  ) {
    this.flat(a, b, c, [d[0], d[1], d[2]], hint);
    this.flat(a, c, e, [d[0], d[2], d[3]], hint);
  }
  // both(fn): run for the front (+z) and the mirrored back (-z)
  both(fn) {
    for (const z of [1, -1]) fn(z);
  }
  // ornament slab standing on the surface zb, height h, chamfer b (local units). Both faces unless one given
  slab(part, ring, zb, h, b, { holes = [], faces = [1, -1], thin = false } = {}) {
    this.next();
    this.part = part + this.u;
    const m = (q) =>
      q.map(([x, y]) => {
        const r = this.map(x, y);
        return new T.Vector2(r[0], r[1]);
      });
    let o = m(ring);
    const hs = holes.map(m);
    const area = T.ShapeUtils.area(o);
    if (area < 0) o.reverse();
    hs.forEach((q) => {
      if (T.ShapeUtils.area(q) > 0) q.reverse();
    });
    const inset = (pts, d) => {
      const n = pts.length;
      return pts.map((p, i) => {
        const a = pts[(i - 1 + n) % n],
          c = pts[(i + 1) % n];
        let e1 = [p.x - a.x, p.y - a.y],
          e2 = [c.x - p.x, c.y - p.y];
        const l1 = Math.hypot(...e1) || 1e-6,
          l2 = Math.hypot(...e2) || 1e-6;
        const n1 = [-e1[1] / l1, e1[0] / l1],
          n2 = [-e2[1] / l2, e2[0] / l2];
        let bx = n1[0] + n2[0],
          by = n1[1] + n2[1];
        const bl = Math.hypot(bx, by) || 1e-6;
        bx /= bl;
        by /= bl;
        const c0 = Math.max(0.38, bx * n1[0] + by * n1[1]);
        return new T.Vector2(p.x + (bx * d) / c0, p.y + (by * d) / c0);
      });
    };
    const widths = (pts) => {
      const n = pts.length,
        cen = pts;
      const w = pts.map((p, i) => {
        let m = 9;
        let L = 0;
        for (let k = 1; k < n >> 1; k++) {
          const a = pts[(i + k) % n],
            c = pts[(i + k - 1) % n];
          L += Math.hypot(a.x - c.x, a.y - c.y);
          const d = Math.hypot(a.x - p.x, a.y - p.y);
          if (L > d * 1.45 && d < m) m = d;
        }
        L = 0;
        for (let k = 1; k < n >> 1; k++) {
          const a = pts[(i - k + n) % n],
            c = pts[(i - k + 1 + n) % n];
          L += Math.hypot(a.x - c.x, a.y - c.y);
          const d = Math.hypot(a.x - p.x, a.y - p.y);
          if (L > d * 1.45 && d < m) m = d;
        }
        return m;
      });
      return w.map((v, i) =>
        Math.max(0.1, Math.min(1, Math.min(v, (w[(i + 1) % n] + w[(i - 1 + n) % n]) / 2 + 0.01) / (h * 2.4))),
      );
    };
    const kz = thin ? widths(o) : o.map(() => 1),
      bz = kz.map((q) => b * Math.min(1, q * 1.2));
    const inset2 = (pts, k) => {
      const full = inset(pts, b);
      return pts.map((p, i) => new T.Vector2(p.x + (full[i].x - p.x) * k[i], p.y + (full[i].y - p.y) * k[i]));
    };
    const oi = inset2(o, kz),
      hi = hs.map((q) => inset(q, b));
    const zk = [kz, ...hs.map((q) => q.map(() => 1))].flat();
    const all = [oi, ...hi].flat();
    let f = [];
    try {
      f = T.ShapeUtils.triangulateShape(oi, hi);
    } catch {}
    for (const z of faces) {
      const zt = zb + h,
        Z = [0, 0, z];
      for (const [a, c, e] of f) {
        this.flat(
          [all[a].x, all[a].y, z * (zb + h * zk[a])],
          [all[c].x, all[c].y, z * (zb + h * zk[c])],
          [all[e].x, all[e].y, z * (zb + h * zk[e])],
          [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
          ],
          Z,
        );
      }
      const wall = (ou, inn, K) => {
        const n = ou.length;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n,
            a = ou[i],
            c = ou[j],
            ai = inn[i],
            ci = inn[j],
            ex = c.y - a.y,
            ey = -(c.x - a.x);
          const ka = K ? K[i] : 1,
            kc = K ? K[j] : 1,
            za = zb + h * ka,
            zc = zb + h * kc,
            la = Math.max(za - b * 1.1 * ka, zb),
            lc = Math.max(zc - b * 1.1 * kc, zb);
          // chamfer (edge=1 marks it for the bright line), then the wall down
          this.quad(
            [a.x, a.y, z * la],
            [c.x, c.y, z * lc],
            [ci.x, ci.y, z * zc],
            [ai.x, ai.y, z * za],
            [
              [1, 0, 0],
              [1, 0, 0],
              [1, 0, 0],
              [1, 0, 0],
            ],
            [ex * 0.6, ey * 0.6, z * 1e-3 + z * Math.hypot(ex, ey)],
          );
          this.quad(
            [a.x, a.y, z * Math.min(zb, 0)],
            [c.x, c.y, z * Math.min(zb, 0)],
            [c.x, c.y, z * lc],
            [a.x, a.y, z * la],
            undefined,
            [ex, ey, 0],
          );
        }
      };
      wall(o, oi, kz);
      hs.forEach((q, i) => wall(q, hi[i]));
    }
  }
  // through-cut plate centred on z=0 (claws, feathers): half thickness t, chamfer b
  plate(part, ring, t, b, o = {}) {
    this.slab(part, ring, 0, t, b, { thin: true, ...o });
  }
  // faceted stone: ring of corners, apex, both faces. lip = small vertical band
  gem(part, ring, zb, h, { c = null, faces = [1, -1], table = 0 } = {}) {
    this.next();
    this.part = part + this.u;
    const r = ring.map((q) => this.map(q[0], q[1])),
      n = r.length;
    let cx = 0,
      cy = 0;
    if (c) {
      [cx, cy] = this.map(c[0], c[1]);
    } else {
      r.forEach((q) => {
        cx += q[0] / n;
        cy += q[1] / n;
      });
    }
    for (const z of faces)
      for (let i = 0; i < n; i++) {
        const a = r[i],
          b = r[(i + 1) % n],
          mx = (a[0] + b[0]) / 2 - cx,
          my = (a[1] + b[1]) / 2 - cy;
        if (table) {
          const ai = [lerp(a[0], cx, 1 - table), lerp(a[1], cy, 1 - table)],
            bi = [lerp(b[0], cx, 1 - table), lerp(b[1], cy, 1 - table)];
          this.quad(
            [a[0], a[1], z * zb],
            [b[0], b[1], z * zb],
            [bi[0], bi[1], z * (zb + h)],
            [ai[0], ai[1], z * (zb + h)],
            [
              [1, 0, 0],
              [1, 0, 0],
              [0, 0.6, 0],
              [0, 0.6, 0],
            ],
            [mx, my, z * 0.02],
          );
          this.flat(
            [ai[0], ai[1], z * (zb + h)],
            [bi[0], bi[1], z * (zb + h)],
            [cx, cy, z * (zb + h)],
            [
              [0, 1, 0],
              [0, 1, 0],
              [0, 1, 0],
            ],
            [0, 0, z],
          );
        } else
          this.flat(
            [a[0], a[1], z * zb],
            [b[0], b[1], z * zb],
            [cx, cy, z * (zb + h)],
            [
              [0.35, 0, 0],
              [0.35, 0, 0],
              [0, 1, 0],
            ],
            [mx, my, z * 0.02],
          );
        if (zb > 1e-5)
          this.quad([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], z * zb], [a[0], a[1], z * zb], undefined, [mx, my, 0]);
      }
  }
  // horn / thorn: polyline spine, half widths, half heights; diamond section, sharp ridge
  horn(part, spine, wid, hei, zc = () => 0) {
    this.next();
    this.part = part + this.u;
    const s = spine.map((q) => this.map(q[0], q[1])),
      n = s.length,
      sec = [];
    for (let i = 0; i < n; i++) {
      const a = s[Math.max(0, i - 1)],
        b = s[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0],
        ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const u = i / (n - 1),
        w = wid(u) * this.s,
        h = hei(u) * this.s,
        z = zc(u) * this.s;
      sec.push({
        c: [s[i][0], s[i][1], z],
        q: [
          [s[i][0] - ty * w, s[i][1] + tx * w, z],
          [s[i][0], s[i][1], z + h],
          [s[i][0] + ty * w, s[i][1] - tx * w, z],
          [s[i][0], s[i][1], z - h],
        ],
        v: u,
      });
    }
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < 4; k++) {
        const A = sec[i],
          B = sec[i + 1],
          k2 = (k + 1) % 4,
          m = [0, 1, 2].map((q) => (A.q[k][q] + A.q[k2][q]) / 2 - A.c[q]);
        const e = (j) => (j % 2 ? 0 : 1);
        this.quad(
          A.q[k],
          A.q[k2],
          B.q[k2],
          B.q[k],
          [
            [e(k), 0, A.v],
            [e(k2), 0, A.v],
            [e(k2), 0, B.v],
            [e(k), 0, B.v],
          ],
          m,
        );
      }
    const A = sec[0];
    for (let k = 0; k < 4; k++)
      this.flat(A.q[k], A.q[(k + 1) % 4], A.c, undefined, [sec[0].c[0] - sec[1].c[0], sec[0].c[1] - sec[1].c[1], 0]);
  }
  // raised line on the surface: polyline, half width w, height h (roof section)
  line(part, pts, w, zb, h, { faces = [1, -1], taper = 0, ws = null } = {}) {
    this.next();
    this.part = part + this.u;
    const s = pts.map((q) => this.map(q[0], q[1])),
      n = s.length;
    const W = w * this.s;
    const L = [],
      R = [];
    for (let i = 0; i < n; i++) {
      const a = s[Math.max(0, i - 1)],
        b = s[Math.min(n - 1, i + 1)],
        p = s[i];
      const d1 = [p[0] - a[0], p[1] - a[1]],
        d2 = [b[0] - p[0], b[1] - p[1]];
      const l1 = Math.hypot(...d1),
        l2 = Math.hypot(...d2);
      const u = l1 ? [d1[0] / l1, d1[1] / l1] : [d2[0] / l2, d2[1] / l2],
        v = l2 ? [d2[0] / l2, d2[1] / l2] : u;
      let nx = -(u[1] + v[1]),
        ny = u[0] + v[0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      const c = Math.max(0.45, nx * -u[1] + ny * u[0]);
      const t = i / (n - 1),
        k = (W / c) * (ws ? ws[i] : 1) * (taper ? Math.min(1, Math.min(t, 1 - t) * taper + 0.02) : 1);
      L.push([p[0] + nx * k, p[1] + ny * k]);
      R.push([p[0] - nx * k, p[1] - ny * k]);
    }
    for (const z of faces)
      for (let i = 0; i < n - 1; i++) {
        const v0 = i / (n - 1),
          v1 = (i + 1) / (n - 1),
          zt = z * (zb + h),
          zl = z * zb,
          c0 = [s[i][0], s[i][1], zt],
          c1 = [s[i + 1][0], s[i + 1][1], zt],
          q = (a, z) => [a[0], a[1], z];
        this.quad(
          q(L[i], zl),
          q(L[i + 1], zl),
          c1,
          c0,
          [
            [1, -1, v0],
            [1, -1, v1],
            [0, 0, v1],
            [0, 0, v0],
          ],
          [0, 0, z],
        );
        this.quad(
          q(R[i], zl),
          q(R[i + 1], zl),
          c1,
          c0,
          [
            [1, 1, v0],
            [1, 1, v1],
            [0, 0, v1],
            [0, 0, v0],
          ],
          [0, 0, z],
        );
      }
  }
  // general loft: sections = arrays of closed rings [x,y,z] with the same count. smooth = round normals
  loft(part, secs, { smooth = false, caps = true, edge = null, closed = true } = {}) {
    this.next();
    this.part = part + this.u;
    const n = secs.length,
      m = secs[0].length,
      C = secs.map((s) => {
        const c = [0, 0, 0];
        s.forEach((p) => {
          for (let q = 0; q < 3; q++) c[q] += p[q] / m;
        });
        return c;
      });
    const N = smooth
      ? secs.map((s, i) =>
          s.map((p, k) => {
            const a = s[(k - 1 + m) % m],
              b = s[(k + 1) % m],
              A = secs[Math.max(0, i - 1)][k],
              B = secs[Math.min(n - 1, i + 1)][k];
            const u = [0, 1, 2].map((q) => b[q] - a[q]),
              v = [0, 1, 2].map((q) => B[q] - A[q]);
            let c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(...c) || 1,
              o = [0, 1, 2].map((q) => p[q] - C[i][q]);
            const g = (c[0] * o[0] + c[1] * o[1] + c[2] * o[2] < 0 ? -1 : 1) / l;
            return c.map((q) => q * g);
          }),
        )
      : null;
    const M = closed ? m : m - 1;
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < M; k++) {
        const k2 = (k + 1) % m,
          a = secs[i][k],
          b = secs[i][k2],
          c = secs[i + 1][k2],
          d = secs[i + 1][k],
          v0 = i / (n - 1),
          v1 = (i + 1) / (n - 1),
          e = (q) => (edge ? edge[q] : 0),
          D = [
            [e(k), k / m, v0],
            [e(k2), (k + 1) / m, v0],
            [e(k2), (k + 1) / m, v1],
            [e(k), k / m, v1],
          ];
        const h = [0, 1, 2].map((q) => (a[q] + b[q] + c[q] + d[q]) / 4 - (C[i][q] + C[i + 1][q]) / 2);
        if (smooth) {
          const na = N[i][k],
            nb = N[i][k2],
            nc = N[i + 1][k2],
            nd = N[i + 1][k];
          const f = [
            (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
            (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
            (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
          ];
          if (f[0] * h[0] + f[1] * h[1] + f[2] * h[2] >= 0) {
            this.tri(a, b, c, na, nb, nc, D[0], D[1], D[2]);
            this.tri(a, c, d, na, nc, nd, D[0], D[2], D[3]);
          } else {
            this.tri(a, c, b, na, nc, nb, D[0], D[2], D[1]);
            this.tri(a, d, c, na, nd, nc, D[0], D[3], D[2]);
          }
        } else this.quad(a, b, c, d, D, h);
      }
    if (caps)
      for (const [i, j] of [
        [0, 1],
        [n - 1, n - 2],
      ]) {
        const h = [0, 1, 2].map((q) => C[i][q] - C[j][q]);
        for (let k = 0; k < m; k++) this.flat(secs[i][k], secs[i][(k + 1) % m], C[i], undefined, h);
      }
  }
  done() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('dat', new T.Float32BufferAttribute(this.d, 4));
    g.computeBoundingSphere();
    return g;
  }
}
