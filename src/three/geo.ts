import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type P2 = [number, number]
export type V3 = [number, number, number]
export const v3 = (a: V3) => new THREE.Vector3(a[0], a[1], a[2])

/** Monotone cubic interpolation (no overshoot) - used for hood / belt / width profiles */
export function pchip(pts: P2[]): (x: number) => number {
  const s = [...pts].sort((a, b) => a[0] - b[0])
  const n = s.length
  const xs = s.map((p) => p[0])
  const ys = s.map((p) => p[1])
  const h: number[] = []
  const d: number[] = []
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(1e-6, xs[i + 1] - xs[i])
    d[i] = (ys[i + 1] - ys[i]) / h[i]
  }
  const m: number[] = new Array(n).fill(0)
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0
    else {
      const w1 = 2 * h[i] + h[i - 1]
      const w2 = h[i] + 2 * h[i - 1]
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (x > xs[i + 1]) i++
    const t = (x - xs[i]) / h[i]
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h[i] * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h[i] * m[i + 1]
    )
  }
}

function signedVolume(pos: Float32Array | number[], idx: number[]) {
  let v = 0
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3
    v +=
      (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
        pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
        pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) /
      6
  }
  return v
}

/**
 * Loft closed cross-sections ([z,y] points) placed at x positions.
 * Produces a watertight solid with creased normals (crisp edges, smooth panels).
 */
export function loft(xs: number[], rings: P2[][], crease = Math.PI / 4.2): THREE.BufferGeometry {
  const m = rings[0].length
  const pos: number[] = []
  const idx: number[] = []
  rings.forEach((r, i) => r.forEach(([z, y]) => pos.push(xs[i], y, z)))
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * m + j
      const b = i * m + ((j + 1) % m)
      const c = (i + 1) * m + ((j + 1) % m)
      const d = (i + 1) * m + j
      idx.push(a, b, c, a, c, d)
    }
  }
  const cap = (ri: number, flip: boolean) => {
    let cx = 0,
      cy = 0,
      cz = 0
    for (let j = 0; j < m; j++) {
      cx += pos[(ri * m + j) * 3]
      cy += pos[(ri * m + j) * 3 + 1]
      cz += pos[(ri * m + j) * 3 + 2]
    }
    cx /= m
    cy /= m
    cz /= m
    // Multi-ring radial cap (8 concentric rings) so sculpted 3D front/rear deformations never chord across concave bays!
    const K = 8
    const centerIdx = pos.length / 3
    pos.push(cx, cy, cz)
    const ringStart: number[] = []
    for (let k = 1; k < K; k++) {
      const t = k / K
      ringStart.push(pos.length / 3)
      for (let j = 0; j < m; j++) {
        const px = pos[(ri * m + j) * 3]
        const py = pos[(ri * m + j) * 3 + 1]
        const pz = pos[(ri * m + j) * 3 + 2]
        pos.push(cx + (px - cx) * t, cy + (py - cy) * t, cz + (pz - cz) * t)
      }
    }
    ringStart.push(ri * m) // outer perimeter ring k = K

    // Inner fan (center to ring 1)
    const r0 = ringStart[0]
    for (let j = 0; j < m; j++) {
      const a = r0 + j
      const b = r0 + ((j + 1) % m)
      if (flip) idx.push(centerIdx, b, a)
      else idx.push(centerIdx, a, b)
    }
    // Concentric quad strips (ring 1 .. K)
    for (let k = 0; k < K - 1; k++) {
      const s0 = ringStart[k]
      const s1 = ringStart[k + 1]
      for (let j = 0; j < m; j++) {
        const j2 = (j + 1) % m
        const a = s0 + j,
          b = s0 + j2,
          c = s1 + j2,
          d = s1 + j
        if (flip) idx.push(a, b, c, a, c, d)
        else idx.push(a, d, c, a, c, b)
      }
    }
  }
  cap(0, true)
  cap(rings.length - 1, false)
  if (signedVolume(pos, idx) < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  const out = toCreasedNormals(g, crease)
  out.deleteAttribute('uv')
  return out
}

/** Glass / panel slab with real thickness and optional bulge. corners: p00,p10,p11,p01 */
export function slab(c: THREE.Vector3[], thick: number, bulge = 0, nu = 10, nv = 8): THREE.BufferGeometry {
  const [p00, p10, p11, p01] = c
  const N = new THREE.Vector3()
    .crossVectors(p10.clone().sub(p00), p01.clone().sub(p00))
    .normalize()
  const grid = (off: number) => {
    const out: THREE.Vector3[] = []
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv
        const a = p00.clone().lerp(p10, u)
        const b = p01.clone().lerp(p11, u)
        const p = a.lerp(b, v)
        p.addScaledVector(N, bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) + off)
        out.push(p)
      }
    return out
  }
  const top = grid(thick / 2)
  const bot = grid(-thick / 2)
  const pos: number[] = []
  const idx: number[] = []
  const push = (arr: THREE.Vector3[]) => {
    const base = pos.length / 3
    arr.forEach((p) => pos.push(p.x, p.y, p.z))
    return base
  }
  const row = nu + 1
  const tb = push(top)
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = tb + j * row + i
      idx.push(a, a + 1, a + row + 1, a, a + row + 1, a + row)
    }
  const bb = push(bot)
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = bb + j * row + i
      idx.push(a, a + row + 1, a + 1, a, a + row, a + row + 1)
    }
  // edges
  const edge = (ids: number[]) => {
    const t = push(ids.map((k) => top[k]))
    const b = push(ids.map((k) => bot[k]))
    for (let k = 0; k < ids.length - 1; k++) {
      idx.push(t + k, b + k, b + k + 1, t + k, b + k + 1, t + k + 1)
    }
  }
  const bottomEdge = Array.from({ length: nu + 1 }, (_, i) => i)
  const topEdge = Array.from({ length: nu + 1 }, (_, i) => nv * row + i).reverse()
  const leftEdge = Array.from({ length: nv + 1 }, (_, j) => j * row).reverse()
  const rightEdge = Array.from({ length: nv + 1 }, (_, j) => j * row + nu)
  ;[bottomEdge, rightEdge, topEdge, leftEdge].forEach(edge)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape()
  const x = -w / 2,
    y = -h / 2
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4)
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

export function extrudeShape(shape: THREE.Shape, depth: number, bevel = 0.003, curveSeg = 6) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: curveSeg,
  })
  g.translate(0, 0, -depth / 2)
  // creased normals: soft-bevelled panels shade smoothly (no faceting) while 90° edges stay crisp
  return toCreasedNormals(g, 0.95)
}

/** Cylinder between two points */
export function cylBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 14, r2?: number) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const g = new THREE.CylinderGeometry(r2 ?? r, r, len, seg, 1)
  const m = new THREE.Mesh(g, mat)
  m.position.copy(a).addScaledVector(dir, 0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return m
}

/** Box bar between two points: w across the (up) vector, t thickness */
export function barBetween(a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, mat: THREE.Material) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, t, w), mat)
  m.position.copy(a).addScaledVector(dir, 0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize())
  return m
}

/** Path with filleted bends -> tube geometry (cage tubes, exhaust, hoses) */
export function bentTube(points: V3[], radius: number, bend = 0.08, radial = 12, perMeter = 40) {
  const pts = points.map(v3)
  const path = new THREE.CurvePath<THREE.Vector3>()
  let prev = pts[0].clone()
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]
    const d1 = p.clone().sub(pts[i - 1])
    const d2 = pts[i + 1].clone().sub(p)
    const l1 = d1.length(),
      l2 = d2.length()
    const r1 = Math.min(bend, l1 * 0.45),
      r2 = Math.min(bend, l2 * 0.45)
    const s = p.clone().addScaledVector(d1.normalize(), -r1)
    const e = p.clone().addScaledVector(d2.normalize(), r2)
    if (prev.distanceTo(s) > 1e-5) path.add(new THREE.LineCurve3(prev, s))
    path.add(new THREE.QuadraticBezierCurve3(s, p.clone(), e))
    prev = e
  }
  path.add(new THREE.LineCurve3(prev, pts[pts.length - 1]))
  const len = path.getLength()
  return new THREE.TubeGeometry(path, Math.max(8, Math.ceil(len * perMeter)), radius, radial, false)
}

export function mirrorZ(v: V3): V3 {
  return [v[0], v[1], -v[2]]
}

export function mergeInto(group: THREE.Group, ...objs: THREE.Object3D[]) {
  objs.forEach((o) => group.add(o))
  return group
}

export function named<T extends THREE.Object3D>(o: T, name: string): T {
  o.name = name
  return o
}
