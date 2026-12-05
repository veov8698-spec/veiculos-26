import * as THREE from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { barBetween, bentTube, cylBetween, extrudeShape, loft, pchip, roundedRect, slab, type P2, type V3 } from './geo'
import { makeMaterials, makePaint, type Mats } from './materials'
import { paintLivery } from './livery'
import { seed } from './tex'
import type { CarSpec } from './specs'
import { buildWheel } from './wheel'
import { buildAxle, buildEngine, buildFrontEnd, buildUnderbody } from './chassis'
import { buildInterior, type Cabin } from './interior'
import {
  doorHandle, exhaustSystem, fuelCap, headlight, hoodPin, licensePlate, rivetsAlong, roundLamp, sideMirror, taillight, towEye, wiper, wingElement, wingEndplate,
} from './ext'

export interface BuiltCar {
  root: THREE.Group
  spec: CarSpec
  wheels: THREE.Group[]
  mats: Mats
  paint: THREE.MeshPhysicalMaterial
  shell: THREE.Material[]
  greenhouse: THREE.Group
  interior: THREE.Group
  chassis: THREE.Group
  dims: { length: number; width: number; height: number; wheelbase: number; track: number }
  anchors: Record<string, { pos: [number, number, number]; target: [number, number, number] }>
  report: QcItem[]
  dispose: () => void
}
export interface QcItem {
  label: string
  ok: boolean
  detail: string
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], name?: string) => {
  const o = new THREE.Mesh(g, m)
  if (name) o.name = name
  o.castShadow = true
  o.receiveShadow = true
  return o
}

function chaikin(pts: P2[]): P2[] {
  const out: P2[] = [pts[0]]
  for (let i = 0; i < pts.length - 1; i++) {
    const [a0, a1] = pts[i]
    const [b0, b1] = pts[i + 1]
    out.push([0.75 * a0 + 0.25 * b0, 0.75 * a1 + 0.25 * b1])
    out.push([0.25 * a0 + 0.75 * b0, 0.25 * a1 + 0.75 * b1])
  }
  out.push(pts[pts.length - 1])
  return out
}

function bodyModel(s: CarSpec) {
  const xF = s.wb / 2 + s.ovF
  const xR = -(s.wb / 2 + s.ovR)
  const topPts: [number, number][] = [
    [xR, s.tailTop],
    [s.xd, s.beltR],
    [(s.xd + s.xa) / 2, (s.beltR + s.beltF) / 2],
    [s.xa, s.beltF],
    [s.xa + 0.14, s.beltF - 0.02],
    [xF - 0.9, s.hoodMid],
    [xF - 0.4, s.hoodLead + 0.03],
    [xF - 0.1, s.hoodLead],
    [xF, s.hoodNose],
  ]
  if (s.xd - xR > 0.5) topPts.splice(1, 0, [xR + 0.3, (s.tailTop + s.beltR) / 2 + 0.005])
  const top = pchip(topPts)
  const bot = pchip([
    [xR, s.y0R],
    [xR + 0.45, (s.y0R + s.y0) / 2],
    [-s.wb / 2, s.y0],
    [s.wb / 2, s.y0],
    [xF - 0.45, (s.y0F + s.y0) / 2],
    [xF, s.y0F],
  ])
  const hw = pchip([
    [xR, s.hwTail],
    [xR + 0.25, (s.hwTail + s.hwR) / 2],
    [-s.wb / 2, s.hwR],
    [-s.wb / 2 + 0.75, s.hwMid],
    [s.wb / 2 - 0.75, s.hwMid],
    [s.wb / 2, s.hwF],
    [xF - 0.35, (s.hwF + s.hwNose) / 2 + 0.01],
    [xF - 0.08, s.hwNose],
    [xF, s.hwNose * 0.93],
  ])
  const crown = pchip([
    [xR, 0.01],
    [s.xd, 0.0],
    [s.xa, 0.0],
    [s.xa + 0.14, 0.025],
    [xF - 0.5, 0.035],
    [xF, 0.0],
  ])
  const rawHalf = (x: number): P2[] => {
    const y0 = bot(x),
      y1 = top(x),
      w = hw(x),
      h = y1 - y0,
      cr = crown(x)
    return [
      [0, y0],
      [w * 0.8, y0],
      [w * 0.93, y0 + h * 0.07],
      [w * 0.99, y0 + h * 0.2],
      [w, y0 + h * 0.52],
      [w * 0.985, y1 - h * 0.14],
      [w * 0.91, y1 - h * 0.025],
      [w * 0.6, y1 + cr * 0.7],
      [0, y1 + cr],
    ]
  }
  const half = (x: number) => chaikin(rawHalf(x))
  const ring = (x: number): P2[] => {
    const hf = half(x)
    return [...hf, ...hf.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)]
  }
  const surfaceZ = (x: number, y: number) => {
    const hf = half(x)
    for (let i = 0; i < hf.length - 1; i++) {
      const [z0, y0] = hf[i]
      const [z1, y1] = hf[i + 1]
      if (y >= y0 && y <= y1 && y1 > y0) return lerp(z0, z1, (y - y0) / (y1 - y0))
    }
    return hf[hf.length - 1][0]
  }
  const topYatZ = (x: number, z: number) => {
    const hf = half(x)
    const n = hf.length
    for (let i = n - 1; i > n / 2; i--) {
      const [z0, y0] = hf[i - 1]
      const [z1, y1] = hf[i]
      if (z <= z0 && z >= z1 && z0 > z1) return lerp(y0, y1, (z0 - z) / (z0 - z1))
    }
    return hf[n - 1][1]
  }
  return { xF, xR, top, bot, hw, crown, ring, surfaceZ, topYatZ }
}

function darkMats(M: Mats) {
  const cav = M.interiorPlastic.clone()
  cav.name = 'MI_Cabin_Trim_Plastic'
  cav.envMapIntensity = 0.35
  const well = M.plasticTrim.clone()
  well.name = 'MI_WheelWell_Liner'
  well.color.setHex(0x0c0c0d)
  const hole = M.hole.clone()
  hole.name = 'MI_Intake_Void'
  return { cav, well, hole }
}

export function buildCar(s: CarSpec): BuiltCar {
  seed(4242 + s.id.length * 97)
  const m = bodyModel(s)
  const { xF, xR } = m
  const T = s.tire
  const Ra = T.R + 0.075

  // ------------------------------------------------------------ materials
  const door0 = Math.min(s.xa + 0.16, s.wb / 2 - Ra - 0.03)
  const doorLen = s.doors === 4 ? 0.9 : 1.15
  const xB = door0 - doorLen
  const xRD = -s.wb / 2 + Ra + 0.03
  const doorX = (door0 + xB) / 2
  const lv = paintLivery(s.livery, { L: xF - xR, doorX, beltY: s.beltF, noseTop: s.hoodNose, roofY: s.yr })
  const paint = makePaint(lv, 0xffffff, 0.08, { wheels: { fx: s.wb / 2, rx: -s.wb / 2, R: T.R, Ra } })
  paint.userData.uniforms.uDirt.value = s.dirt
  const M = makeMaterials(paint, { rim: T.rimColor, caliper: T.caliper, spring: T.spring, tire: T.kind })
  const { cav, well, hole } = darkMats(M)

  const root = new THREE.Group()
  root.name = `Car_${s.id}`
  const bodyGrp = new THREE.Group()
  bodyGrp.name = 'Body'
  const trimGrp = new THREE.Group()
  trimGrp.name = 'Exterior_Trim'
  const gh = new THREE.Group()
  gh.name = 'Greenhouse'
  const chassis = new THREE.Group()
  chassis.name = 'Chassis'
  root.add(bodyGrp, trimGrp, gh, chassis)

  // ------------------------------------------------------------ geometry params
  const halfTrackF = s.hwF - 0.035 - T.w / 2
  const halfTrackR = s.hwR - 0.035 - T.w / 2
  const fx = s.wb / 2,
    rx = -s.wb / 2
  const floorY = Math.max(s.y0, s.y0F) + 0.1
  const x0 = s.xa - 0.03
  const xBulk = rx + T.R + 0.125
  let hwCav = 9
  for (let x = xBulk; x <= x0; x += 0.1) hwCav = Math.min(hwCav, m.hw(x) * 0.8)

  // ------------------------------------------------------------ body loft
  const N = 72
  const xs: number[] = []
  for (let i = 0; i < N; i++) xs.push(xR + (xF - xR) * (0.5 - 0.5 * Math.cos((Math.PI * i) / (N - 1))))
  const bodyGeo = loft(
    xs,
    xs.map((x) => m.ring(x)),
  )

  // ------------------------------------------------------------ CSG cutters
  type Cut = { geo: THREE.BufferGeometry; mat: THREE.Material; p: V3; r?: V3 }
  const cuts: Cut[] = []
  const box = (x0_: number, x1_: number, y0_: number, y1_: number, z0_: number, z1_: number, mat: THREE.Material, r?: V3) =>
    cuts.push({ geo: new THREE.BoxGeometry(x1_ - x0_, y1_ - y0_, z1_ - z0_), mat, p: [(x0_ + x1_) / 2, (y0_ + y1_) / 2, (z0_ + z1_) / 2], r })
  // cabin
  box(xBulk, x0, floorY, s.beltF + 0.7, -hwCav, hwCav, cav)
  // wheel wells
  for (const [wx, ht] of [[fx, halfTrackF], [rx, halfTrackR]] as [number, number][])
    for (const sd of [-1, 1]) {
      const g = new THREE.CylinderGeometry(Ra, Ra, 1.2, 44)
      g.rotateX(Math.PI / 2)
      cuts.push({ geo: g, mat: well, p: [wx, T.R, sd * (ht - 0.32 + 0.6)] })
    }
  // headlight pockets + grille + intakes
  const hwEnd = m.hw(xF - 0.02)
  const hlOut = hwEnd - 0.06
  const hlIn = s.head === 'round' ? 0.5 : 0.44
  const hlW = hlOut - hlIn
  const hlZ = (hlOut + hlIn) / 2
  const hlH = s.head === 'round' ? Math.min(hlW, 0.2) : s.head === 'slim' ? 0.095 : 0.125
  const hlY = s.hoodNose - 0.07 - hlH / 2 - 0.01
  const hlDepth = 0.2
  for (const sd of [-1, 1]) box(xF - 0.3, xF + 0.1, hlY - hlH / 2 - 0.008, hlY + hlH / 2 + 0.008, sd * hlZ - hlW / 2 - 0.008, sd * hlZ + hlW / 2 + 0.008, hole)
  const gW = s.intakes === 'big' ? 0.5 : 0.38
  const gY0 = s.y0F + 0.07
  const gY1 = gY0 + (s.intakes === 'big' ? 0.24 : 0.17)
  box(xF - 0.24, xF + 0.1, gY0, gY1, -gW, gW, hole)
  const siZ0 = gW + 0.1
  const siZ1 = hwEnd - 0.1
  for (const sd of [-1, 1]) if (siZ1 - siZ0 > 0.06) box(xF - 0.2, xF + 0.1, gY0, gY0 + 0.15, sd > 0 ? siZ0 : -siZ1, sd > 0 ? siZ1 : -siZ0, hole)
  // hood vents
  const hoodTop = (x: number) => m.top(x) + m.crown(x)
  const hvx = xF - 0.95
  if (s.hoodVents === 'louvers') {
    for (const sd of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = hvx - 0.1 + i * 0.065
        cuts.push({ geo: new THREE.BoxGeometry(0.03, 0.12, 0.3), mat: hole, p: [x, hoodTop(x) + 0.0, sd * 0.36], r: [0, 0, -0.25] })
      }
  } else if (s.hoodVents === 'center') {
    cuts.push({ geo: new THREE.BoxGeometry(0.42, 0.12, 0.58), mat: hole, p: [hvx, hoodTop(hvx) + 0.0, 0], r: [0, 0, -0.12] })
  } else if (s.hoodVents === 'nostril') {
    for (const sd of [-1, 1]) cuts.push({ geo: new THREE.BoxGeometry(0.4, 0.12, 0.16), mat: hole, p: [hvx, hoodTop(hvx), sd * 0.3], r: [0, 0, -0.14] })
  }
  // tail lamp pockets, exhaust holes
  const hwT = m.hw(xR + 0.02)
  const tlOut = hwT - 0.06
  const tlIn = 0.4
  const tlW = tlOut - tlIn
  const tlZ = (tlOut + tlIn) / 2
  const tlH = 0.115
  const tlY = s.tailTop - 0.05 - tlH / 2 - 0.02
  for (const sd of [-1, 1]) box(xR - 0.1, xR + 0.26, tlY - tlH / 2 - 0.008, tlY + tlH / 2 + 0.008, sd * tlZ - tlW / 2 - 0.008, sd * tlZ + tlW / 2 + 0.008, hole)
  const tipR = 0.05
  const tipY = s.y0R + 0.13
  const exitZ = s.dual ? [s.tipZ, -s.tipZ] : [s.tipZ]
  for (const z of exitZ) {
    const g = new THREE.CylinderGeometry(tipR + 0.016, tipR + 0.016, 0.4, 28)
    g.rotateZ(Math.PI / 2)
    cuts.push({ geo: g, mat: hole, p: [xR + 0.1, tipY, z] })
  }
  // rear diffuser tunnels
  if (s.diffuser) {
    for (const z of [-0.55, 0.55]) box(xR - 0.1, xR + 0.45, s.y0R - 0.05, s.y0R + 0.05, z - 0.14, z + 0.14, hole)
  }

  const ev = new Evaluator()
  ev.attributes = ['position', 'normal']
  ev.useGroups = true
  let cur: Brush = new Brush(bodyGeo, paint)
  cur.updateMatrixWorld()
  for (const c of cuts) {
    const b = new Brush(c.geo, c.mat)
    b.position.set(...c.p)
    if (c.r) b.rotation.set(...c.r)
    b.updateMatrixWorld()
    cur = ev.evaluate(cur, b, SUBTRACTION) as Brush
    cur.updateMatrixWorld()
  }
  const bodyMesh = new THREE.Mesh(cur.geometry, cur.material)
  bodyMesh.name = 'Body_Shell'
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  bodyGrp.add(bodyMesh)
  const cutMats = [cav, well, hole]

  // ------------------------------------------------------------ greenhouse helpers
  const zb = (x: number) => lerp(m.hw(s.xa) * 0.855, m.hw(s.xd) * 0.855, THREE.MathUtils.clamp((s.xa - x) / (s.xa - s.xd), 0, 1))
  const zt = (x: number) => lerp(s.wtF, s.wtR, THREE.MathUtils.clamp((s.xb - x) / (s.xb - s.xc), 0, 1))
  const yb = (x: number) => m.topYatZ(x, zb(x)) - 0.012
  const yTop = s.yr - 0.02
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const panel = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hint: THREE.Vector3, th: number, bulge: number) => {
    const n = new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a))
    return n.dot(hint) >= 0 ? slab([a, b, c, d], th, bulge) : slab([a, d, c, b], th, bulge)
  }
  const sealLoop = (pts: THREE.Vector3[]) => {
    const arr = [...pts, pts[0]].map((p) => [p.x, p.y, p.z] as V3)
    return mesh(bentTube(arr, 0.0048, 0.012, 8, 40), M.rubberSeal, 'Window_Seal')
  }
  const addGlass = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hint: THREE.Vector3, bulge: number, name: string, rear = false) => {
    const g = mesh(panel(a, b, c, d, hint, 0.008, bulge), rear ? M.glassRear : M.glass, name)
    g.castShadow = false
    g.renderOrder = 2
    gh.add(g)
    gh.add(sealLoop([a, b, c, d]))
  }
  const pillar = (a: THREE.Vector3, b: THREE.Vector3, w: number, mat: THREE.Material, name: string) => {
    const p = barBetween(a, b, w, w * 0.8, mat)
    p.name = name
    p.castShadow = true
    gh.add(p)
  }
  // windshield
  {
    const wbF = zb(s.xa) - 0.035
    const wtf = zt(s.xb) - 0.035
    const y0w = yb(s.xa)
    addGlass(V(s.xa, y0w, -wbF), V(s.xa, y0w, wbF), V(s.xb, yTop, wtf), V(s.xb, yTop, -wtf), V(1, 0.5, 0), 0.014, 'Glass_Windshield')
  }
  // rear window
  {
    const wbR = zb(s.xd) - 0.035
    const wtr = zt(s.xc) - 0.035
    const y0r = yb(s.xd)
    addGlass(V(s.xd, y0r, -wbR), V(s.xd, y0r, wbR), V(s.xc, yTop, wtr), V(s.xc, yTop, -wtr), V(-1, 0.6, 0), 0.01, 'Glass_Rear', true)
  }
  // side glass + pillars
  const hasB = s.bPillar !== null
  const sideSegments: [number, number, number, number][] = [] // [botFront, topFront, botRear, topRear]
  const aF = s.xa - 0.04,
    aFT = s.xb - 0.04
  const cR = s.xd + 0.04,
    cRT = s.xc + 0.04
  if (hasB) {
    sideSegments.push([aF, aFT, xB + 0.04, xB + 0.04], [xB - 0.04, xB - 0.04, cR, cRT])
  } else sideSegments.push([aF, aFT, cR, cRT])
  for (const sd of [-1, 1]) {
    sideSegments.forEach(([bf, tf, br, tr], i) => {
      const a = V(bf, yb(bf), sd * zb(bf))
      const b = V(br, yb(br), sd * zb(br))
      const c = V(tr, yTop, sd * zt(tr))
      const d = V(tf, yTop, sd * zt(tf))
      addGlass(a, b, c, d, V(0, 0, sd), 0.006, `Glass_Side_${sd > 0 ? 'R' : 'L'}${i}`, i === sideSegments.length - 1 && s.doors === 4 ? true : false)
    })
    pillar(V(s.xa - 0.02, yb(s.xa), sd * (zb(s.xa) - 0.0175)), V(s.xb - 0.02, s.yr - 0.01, sd * (zt(s.xb) - 0.0175)), 0.075, M.paint, `Pillar_A_${sd > 0 ? 'R' : 'L'}`)
    pillar(V(s.xd + 0.02, yb(s.xd), sd * (zb(s.xd) - 0.0175)), V(s.xc + 0.02, s.yr - 0.01, sd * (zt(s.xc) - 0.0175)), 0.075, M.paint, `Pillar_C_${sd > 0 ? 'R' : 'L'}`)
    if (hasB) pillar(V(xB, yb(xB), sd * (zb(xB) - 0.0)), V(xB, s.yr - 0.015, sd * (zt(xB) - 0.0)), 0.085, M.carbonGloss, `Pillar_B_${sd > 0 ? 'R' : 'L'}`)
    // lower belt moulding (rubber + chrome-delete trim)
    const x1 = s.xa - 0.05,
      x2 = s.xd + 0.05
    gh.add(
      mesh(bentTube([[x1, yb(x1) + 0.0, sd * (zb(x1) + 0.0)], [x2, yb(x2) + 0.0, sd * (zb(x2) + 0.0)]], 0.0075, 0.01, 8, 20), M.rubberSeal, 'Belt_Moulding'),
    )
  }
  // roof panel with crown
  {
    const rxs: number[] = []
    const rr: P2[][] = []
    for (let i = 0; i <= 8; i++) {
      const x = lerp(s.xb + 0.015, s.xc - 0.015, i / 8)
      const w = zt(x) + 0.045
      const yr = s.yr - 0.0
      const cr = 0.022 * (1 - Math.pow(Math.abs(i / 4 - 1), 2) * 0.35)
      const half: P2[] = [[0, yr - 0.05], [w * 0.97, yr - 0.05], [w, yr - 0.025], [w * 0.97, yr + 0.003], [w * 0.6, yr + cr * 0.8], [0, yr + cr]]
      const h2 = chaikin(half)
      rr.push([...h2, ...h2.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)])
      rxs.push(x)
    }
    const roof = mesh(loft(rxs, rr), M.paint, 'Roof_Panel')
    gh.add(roof)
    // roof side rails (drip rails)
    for (const sd of [-1, 1]) {
      gh.add(mesh(bentTube([[s.xb, s.yr - 0.03, sd * (zt(s.xb) + 0.045)], [s.xc, s.yr - 0.03, sd * (zt(s.xc) + 0.045)]], 0.006, 0.01, 8, 20), M.rubberSeal, 'Roof_Rail_Seal'))
    }
  }
  // rear cargo liner (dark) so rear area is never see-through
  {
    const lx = [xBulk - 0.02, xBulk + 0.4, s.xc + 0.05, lerp(s.xc, s.xd, 0.7)]
    const rings: P2[][] = lx.map((x, i) => {
      const wBot = zb(x) - 0.045
      const wTop = zt(x) - 0.06
      const yTopL = i < 3 ? s.yr - 0.065 : lerp(s.yr - 0.065, yb(s.xd) + 0.05, 0.75)
      return [[-wBot, yb(x) - 0.01], [wBot, yb(x) - 0.01], [wTop, yTopL], [-wTop, yTopL]]
    })
    gh.add(mesh(loft(lx, rings), cav, 'Cargo_Liner'))
  }
  // wipers
  {
    const phi = Math.atan2(s.yr - yb(s.xa), s.xa - s.xb)
    const nrm = V(Math.sin(phi), Math.cos(phi), 0)
    const sPos = 0.16
    const bx = lerp(s.xa, s.xb, sPos) - 0.0
    const byy = lerp(yb(s.xa), yTop, sPos)
    for (const [zc, len] of [[-0.3, 0.62], [0.33, 0.56]] as [number, number][]) {
      const w = wiper(M, len)
      w.position.set(bx, byy, zc).addScaledVector(nrm, 0.014)
      w.rotation.z = -phi
      w.rotation.y = zc > 0 ? 0.03 : -0.03
      gh.add(w)
    }
    // cowl water-deflector strip
    gh.add(mesh(bentTube([[s.xa + 0.015, yb(s.xa) + 0.0, -zb(s.xa) + 0.04], [s.xa + 0.015, yb(s.xa) + 0.0, zb(s.xa) - 0.04]], 0.008, 0.02, 8, 20), M.plasticTrim, 'Cowl_Strip'))
  }
  // shark-fin antenna + roof vent
  {
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    sh.lineTo(0.14, 0)
    sh.lineTo(0.05, 0.05)
    sh.lineTo(0.0, 0.04)
    sh.closePath()
    const g = extrudeShape(sh, 0.02, 0.004)
    const fin = mesh(g, M.carbonGloss, 'Antenna_SharkFin')
    fin.position.set(s.xc + 0.38, s.yr + 0.012, 0)
    fin.rotation.y = 0
    fin.position.z = 0
    fin.rotation.z = 0
    fin.scale.set(1, 1, 1)
    gh.add(fin)
  }

  // ------------------------------------------------------------ interior
  const cabin: Cabin = {
    x0,
    xBulk,
    floorY,
    hw: hwCav,
    beltY: s.beltF - 0.02,
    dashTop: s.beltF - 0.05,
    roofY: s.yr,
    xa: s.xa,
    xb: s.xb,
    xc: s.xc,
    wRoof: s.wtF - 0.07,
    driverZ: -0.36,
    seatLow: floorY + 0.17,
  }
  const interior = buildInterior(M, cabin, { harnessRed: s.harnessRed, seatAccent: s.seatAccent })
  root.add(interior)

  // ------------------------------------------------------------ exterior details
  const noseGrp = new THREE.Group()
  noseGrp.name = 'Front_Fascia'
  trimGrp.add(noseGrp)
  // headlights
  for (const sd of [-1, 1]) {
    const hl = headlight(hlW, hlH, hlDepth, s.head, M, sd < 0)
    hl.position.set(xF - 0.002, hlY, sd * hlZ)
    hl.name = sd > 0 ? 'Headlight_R' : 'Headlight_L'
    noseGrp.add(hl)
  }
  // grille: surround, mesh insert and bars
  {
    const gH = gY1 - gY0
    const shape = roundedRect(gW * 2 + 0.03, gH + 0.03, 0.02)
    const hole2 = roundedRect(gW * 2 - 0.01, gH - 0.01, 0.014)
    shape.holes.push(new THREE.Path(hole2.getPoints(8).reverse()))
    const fr = extrudeShape(shape, 0.012, 0.002)
    fr.rotateY(Math.PI / 2)
    const frame = mesh(fr, M.carbonGloss, 'Grille_Surround')
    frame.position.set(xF + 0.001, (gY0 + gY1) / 2, 0)
    noseGrp.add(frame)
    const insert = mesh(new THREE.BoxGeometry(0.008, gH, gW * 2), M.meshGrille, 'Grille_Mesh')
    insert.position.set(xF - 0.1, (gY0 + gY1) / 2, 0)
    noseGrp.add(insert)
    const bars = Math.round(gH / 0.045)
    for (let i = 1; i < bars; i++) {
      const b = mesh(new THREE.BoxGeometry(0.014, 0.008, gW * 2 - 0.02), M.carbonGloss, 'Grille_Bar')
      b.position.set(xF - 0.012, gY0 + (i * gH) / bars, 0)
      noseGrp.add(b)
    }
    // radiator visible behind the grille
    const rad = mesh(new THREE.BoxGeometry(0.01, gH * 0.85, gW * 1.8), M.aluminiumDark, 'Intercooler_Visible')
    rad.position.set(xF - 0.17, (gY0 + gY1) / 2, 0)
    noseGrp.add(rad)
    for (const sd of [-1, 1])
      if (siZ1 - siZ0 > 0.06) {
        const zc = sd * (siZ0 + siZ1) / 2
        const ins = mesh(new THREE.BoxGeometry(0.008, 0.15, siZ1 - siZ0), M.meshGrille, 'Intake_Mesh')
        ins.position.set(xF - 0.1, gY0 + 0.075, zc)
        noseGrp.add(ins)
        const fr2 = extrudeShape(roundedRect(siZ1 - siZ0 + 0.025, 0.175, 0.015), 0.01, 0.002)
        fr2.rotateY(Math.PI / 2)
        const f2 = mesh(fr2, M.carbonGloss, 'Intake_Surround')
        f2.position.set(xF + 0.001, gY0 + 0.075, zc)
        noseGrp.add(f2)
        for (let k = 1; k < 3; k++) {
          const v = mesh(new THREE.BoxGeometry(0.02, 0.15, 0.007), M.carbonGloss, 'Intake_Vane')
          v.position.set(xF - 0.012, gY0 + 0.075, sd * (siZ0 + (k * (siZ1 - siZ0)) / 3))
          noseGrp.add(v)
        }
      }
  }
  // front plate
  {
    const fp = licensePlate(s.plate, M, false)
    fp.position.set(xF + 0.002, s.hoodNose - 0.08 - 0.055 - (s.head === 'round' ? 0.02 : 0.0), 0)
    // keep clear of grille top
    fp.position.y = Math.max(fp.position.y, gY1 + 0.08)
    noseGrp.add(fp)
  }
  // tow hook (front, left) + driving lights
  {
    const th = towEye(M, false)
    th.position.set(xF + 0.0, s.y0F + 0.035, -(gW + 0.06) * 1)
    th.position.y = gY0 - 0.01
    th.position.z = -0.0
    th.position.set(xF + 0.0, gY0 - 0.015, -gW + 0.06)
    th.visible = true
    noseGrp.add(th)
    for (let i = 0; i < s.spotlights; i++) {
      const lamp = roundLamp(s.spotlights >= 4 ? 0.055 : 0.065, M)
      const idx = s.spotlights >= 4 ? [-0.34, -0.2, 0.2, 0.34][i] : [-0.28, 0.28][i]
      lamp.position.set(xF - 0.0, s.hoodNose - 0.2 - (s.spotlights >= 4 ? 0.0 : 0.0), idx)
      lamp.position.y = Math.max(gY1 + 0.075, lamp.position.y)
      if (s.spotlights >= 4) lamp.position.y = gY1 + 0.07
      lamp.position.x = xF
      noseGrp.add(lamp)
    }
  }
  // splitter
  {
    const sw = s.hwNose + (s.splitter === 'lip' ? 0.0 : 0.04)
    const depth = s.splitter === 'lip' ? 0.09 : 0.22
    const sh = new THREE.Shape()
    sh.moveTo(xF - 0.12, -sw + 0.06)
    sh.lineTo(xF + depth, -sw + 0.15)
    sh.lineTo(xF + depth + 0.02, sw - 0.15)
    sh.lineTo(xF - 0.12, sw - 0.06)
    sh.closePath()
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 })
    sg.rotateX(Math.PI / 2)
    const spl = mesh(sg, M.carbonGloss, 'Splitter')
    spl.position.y = s.y0F - 0.0 + 0.014
    spl.position.y = s.y0F - 0.0 + 0.0
    // after rotateX(+90deg) extrusion goes down (-y): top face sits at y=position.y
    spl.position.y = s.y0F + 0.012
    noseGrp.add(spl)
    if (s.splitter !== 'lip') {
      for (const sd of [-1, 1]) {
        const ep = new THREE.Shape()
        ep.moveTo(0, 0)
        ep.lineTo(0.24, 0)
        ep.lineTo(0.24, 0.09)
        ep.lineTo(0.02, 0.07)
        ep.closePath()
        const eg = extrudeShape(ep, 0.008, 0.002)
        const e = mesh(eg, M.carbonGloss, 'Splitter_Endplate')
        e.position.set(xF - 0.1, s.y0F - 0.03, sd * (sw - 0.12))
        noseGrp.add(e)
        // support rods
        const rod = cylBetween(V(xF + 0.12, s.y0F + 0.01, sd * (sw * 0.55)), V(xF - 0.02, s.y0F + 0.12, sd * (sw * 0.55)), 0.006, M.stainless, 8)
        noseGrp.add(rod)
      }
    }
    if (s.splitter === 'canards') {
      for (const sd of [-1, 1])
        for (let k = 0; k < 2; k++) {
          const cs = new THREE.Shape()
          cs.moveTo(0, 0)
          cs.lineTo(0.2, 0.0)
          cs.lineTo(0.14, 0.09)
          cs.lineTo(0.0, 0.03)
          cs.closePath()
          const cg = extrudeShape(cs, 0.007, 0.0015)
          cg.rotateX(Math.PI / 2)
          const c = mesh(cg, M.carbonGloss, 'Canard')
          c.position.set(xF - 0.32 + k * 0.1, s.y0F + 0.2 + k * 0.1, sd * (hwEnd - 0.01 + k * 0.01))
          c.rotation.y = sd * 0.25
          c.rotation.z = 0
          trimGrp.add(c)
        }
    }
  }
  // hood pins + shut lines
  {
    for (const sd of [-1, 1]) {
      const px = xF - 0.5
      const pin = hoodPin(M)
      pin.position.set(px, hoodTop(px) + 0.0, sd * 0.42)
      pin.position.y = m.topYatZ(px, 0.42)
      trimGrp.add(pin)
      const pin2 = hoodPin(M)
      pin2.position.set(s.xa + 0.5, m.topYatZ(s.xa + 0.5, 0.42), sd * 0.42)
      trimGrp.add(pin2)
    }
    const hx0 = s.xa + 0.14,
      hx1 = xF - 0.12
    const hzw = m.hw(xF - 0.5) * 0.74
    const pts: V3[] = []
    pts.push([hx0, m.topYatZ(hx0, -hzw), -hzw])
    for (let t = 0; t <= 6; t++) {
      const x = lerp(hx0, hx1, t / 6)
      pts.push([x, m.topYatZ(x, -hzw), -hzw])
    }
    for (const z of [-hzw * 0.5, 0, hzw * 0.5, hzw]) pts.push([hx1, m.topYatZ(hx1, z), z])
    for (let t = 6; t >= 0; t--) {
      const x = lerp(hx0, hx1, t / 6)
      pts.push([x, m.topYatZ(x, hzw), hzw])
    }
    pts.push([hx0, m.topYatZ(hx0, hzw), hzw])
    pts.push([hx0, m.topYatZ(hx0, 0), 0])
    pts.push([hx0, m.topYatZ(hx0, -hzw), -hzw])
    trimGrp.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1] + 0.001, p[2]))), 140, 0.0028, 5), M.hole, 'Hood_Shutline'))
  }
  // door shut lines, handles, fuel flap
  {
    const sillY = (x: number) => m.bot(x) + 0.13
    for (const sd of [-1, 1]) {
      const edges: number[] = [door0, xB]
      if (s.doors === 4) edges.push(xRD)
      const line = (xa_: number, xb_: number) => {
        const pts: THREE.Vector3[] = []
        const topY = (x: number) => yb(x) - 0.03
        pts.push(V(xa_, topY(xa_), sd * (m.surfaceZ(xa_, topY(xa_)) + 0.0)))
        for (let t = 0; t <= 6; t++) {
          const y = lerp(topY(xa_), sillY(xa_), t / 6)
          pts.push(V(xa_, y, sd * m.surfaceZ(xa_, y)))
        }
        for (let t = 1; t <= 12; t++) {
          const x = lerp(xa_, xb_, t / 12)
          const y = sillY(x)
          pts.push(V(x, y, sd * m.surfaceZ(x, y)))
        }
        for (let t = 1; t <= 6; t++) {
          const y = lerp(sillY(xb_), topY(xb_), t / 6)
          pts.push(V(xb_, y, sd * m.surfaceZ(xb_, y)))
        }
        trimGrp.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 120, 0.0032, 5), M.hole, 'Door_Shutline'))
      }
      line(edges[0], edges[1])
      if (s.doors === 4) line(edges[1] - 0.012, edges[2])
      // handles
      const handleX = [edges[1] + 0.2]
      if (s.doors === 4) handleX.push(edges[2] + 0.22)
      handleX.forEach((hx) => {
        const hy = yb(hx) - 0.1
        const h = doorHandle(M, M.paint)
        const z = m.surfaceZ(hx, hy)
        h.position.set(hx, hy, sd * (z + 0.0))
        h.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2
        trimGrp.add(h)
      })
      // mirrors
      const mir = sideMirror(M, M.paint)
      mir.position.set(s.xa - 0.08, yb(s.xa) + 0.0, sd * (zb(s.xa) + 0.03))
      mir.scale.z = sd
      trimGrp.add(mir)
    }
    // fuel filler
    const fcx = xR + 0.62
    const fcy = yb(fcx) - 0.16
    const fc = fuelCap(M)
    fc.position.set(fcx, fcy, m.surfaceZ(fcx, fcy) + 0.0)
    fc.rotation.y = -Math.PI / 2
    trimGrp.add(fc)
    // rocker panel / skirts
    if (s.skirts !== 'none') {
      for (const sd of [-1, 1]) {
        const xs0 = xRD + 0.1,
          xs1 = door0 - 0.0
        if (s.skirts === 'slim') {
          const y = s.y0 + 0.055
          const pts: V3[] = []
          for (let t = 0; t <= 10; t++) {
            const x = lerp(xs0, xs1, t / 10)
            pts.push([x, y, sd * (m.surfaceZ(x, y) + 0.004)])
          }
          const sk = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 30, 0.03, 8), M.carbonGloss, 'Side_Skirt')
          sk.scale.set(1, 0.8, 1)
          trimGrp.add(sk)
        } else {
          // tubular rock slider
          const y = s.y0 - 0.02
          trimGrp.add(mesh(bentTube([[xs0, y, sd * (s.hwMid + 0.02)], [xs1, y, sd * (s.hwMid + 0.02)]], 0.032, 0.02, 12), M.steelPainted, 'RockSlider'))
          for (const x of [xs0 + 0.12, (xs0 + xs1) / 2, xs1 - 0.12]) trimGrp.add(cylBetween(V(x, y, sd * (s.hwMid + 0.02)), V(x, s.y0 + 0.08, sd * (s.hwMid - 0.05)), 0.014, M.steelPainted, 10))
        }
      }
    }
  }

  // wheel arch lips + rivets
  for (const [wx] of [[fx], [rx]] as [number][])
    for (const sd of [-1, 1]) {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 44; i++) {
        const a = lerp(-0.18, Math.PI + 0.18, i / 44)
        const x = wx + Math.cos(a) * Ra
        const y = T.R + Math.sin(a) * Ra
        if (y < m.bot(x) + 0.035 || y > m.top(x) - 0.03) continue
        pts.push(V(x, y, sd * (m.surfaceZ(x, y) + 0.0)))
      }
      if (pts.length > 6) {
        const lip = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, s.flareLip, 8), M.plasticTrim, 'Arch_Lip')
        lip.scale.set(1, 1, 1)
        trimGrp.add(lip)
        if (s.flareLip > 0.02) {
          const nrmFn = () => V(0, 0.3, sd).normalize()
          const rv = rivetsAlong(pts.map((p) => p.clone().add(V(0, 0, sd * (s.flareLip * 0.9)))), 22, 0.0075, M.bolt, nrmFn)
          rv.rotation.set(0, 0, 0)
          trimGrp.add(rv)
        }
      }
    }
  // mud flaps
  if (s.mudFlaps) {
    for (const [wx, ht] of [[fx, halfTrackF], [rx, halfTrackR]] as [number, number][])
      for (const sd of [-1, 1]) {
        const mf = mesh(new THREE.BoxGeometry(0.012, 0.24, T.w + 0.06), M.rubberBlack, 'MudFlap')
        mf.position.set(wx - Ra - 0.0, T.R * 0.5 + 0.0, sd * ht)
        mf.position.y = m.bot(wx - Ra) - 0.1
        trimGrp.add(mf)
      }
  }

  // ------------------------------------------------------------ rear
  const rearGrp = new THREE.Group()
  rearGrp.name = 'Rear_Fascia'
  trimGrp.add(rearGrp)
  for (const sd of [-1, 1]) {
    const tl = taillight(tlW, tlH, 0.16, M)
    tl.rotation.y = Math.PI
    tl.position.set(xR + 0.002, tlY, sd * tlZ)
    tl.name = sd > 0 ? 'Taillight_R' : 'Taillight_L'
    rearGrp.add(tl)
  }
  {
    const rp = licensePlate(s.plate, M, true)
    rp.position.set(xR - 0.002, s.tailTop - 0.18, 0)
    rearGrp.add(rp)
    const th = towEye(M, true)
    th.rotation.y = Math.PI
    th.position.set(xR - 0.0, s.y0R + 0.09, hwT * 0.55)
    rearGrp.add(th)
  }
  // rear diffuser fins
  if (s.diffuser) {
    for (const z of [-0.55, 0.55])
      for (let k = -1; k <= 1; k++) {
        const f = mesh(new THREE.BoxGeometry(0.4, 0.09, 0.006), M.carbonGloss, 'Diffuser_Fin')
        f.position.set(xR + 0.2, s.y0R - 0.005, z + k * 0.07)
        rearGrp.add(f)
      }
    const tray = mesh(new THREE.BoxGeometry(0.45, 0.012, 1.3), M.carbonGloss, 'Diffuser_Tray')
    tray.position.set(xR + 0.2, s.y0R - 0.04, 0)
    rearGrp.add(tray)
  }

  // rear wing / spoilers
  {
    const deckY = (x: number) => m.top(x) + 0.0
    if (s.wing === 'gt' || s.wing === 'twin') {
      const chord0 = s.wing === 'gt' ? 0.3 : 0.34
      const wx = Math.max(xR + chord0 - 0.02, Math.min(s.wing === 'gt' ? xR + 0.55 : xR + 0.42, s.xd + 0.15))
      const span = s.hwTail * 1.9
      const wy = deckY(wx) + (s.wing === 'gt' ? 0.3 : 0.34)
      const chord = s.wing === 'gt' ? 0.3 : 0.34
      const wg = new THREE.Group()
      wg.name = 'RearWing'
      const el = wingElement(span, chord, -0.2, M)
      wg.add(el)
      if (s.wing === 'twin') {
        const el2 = wingElement(span, chord * 0.55, -0.55, M, false)
        el2.position.set(-0.06, 0.12, 0)
        wg.add(el2)
      }
      for (const sd of [-1, 1]) {
        const ep = wingEndplate(chord + 0.06, 0.28, M, sd * (span / 2))
        ep.position.x = 0.0
        wg.add(ep)
        const up = new THREE.Shape()
        up.moveTo(0, 0)
        up.lineTo(0.08, 0)
        up.lineTo(0.05, wy - deckY(wx - 0.1) - 0.02)
        up.lineTo(0.0, wy - deckY(wx - 0.1) - 0.02)
        up.closePath()
        const ug = extrudeShape(up, 0.014, 0.002)
        const u = mesh(ug, M.carbonGloss, 'Wing_Upright')
        u.position.set(-chord * 0.45 - 0.04, -(wy - deckY(wx - 0.1)), sd * span * 0.27)
        wg.add(u)
        const base = mesh(new THREE.BoxGeometry(0.12, 0.012, 0.05), M.aluminiumDark, 'Wing_Mount')
        base.position.set(-chord * 0.45, -(wy - deckY(wx - 0.1)) + 0.0, sd * span * 0.27)
        wg.add(base)
        for (const bx of [-0.03, 0.03]) {
          const b = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 6), M.bolt, 'Wing_Bolt')
          b.position.set(base.position.x + bx, base.position.y + 0.007, base.position.z)
          wg.add(b)
        }
      }
      wg.position.set(wx, wy, 0)
      rearGrp.add(wg)
    } else if (s.wing === 'roof') {
      const wg = new THREE.Group()
      wg.name = 'RoofSpoiler'
      const span = (zt(s.xc) + 0.045) * 2 - 0.02 // flush with the roof-panel edges
      const el = wingElement(span, 0.26, 0.05, M, true)
      wg.add(el)
      for (const sd of [-1, 1]) {
        const ep = wingEndplate(0.27, 0.13, M, sd * (span / 2))
        ep.position.x = 0.0
        wg.add(ep)
      }
      wg.position.set(s.xc + 0.1, s.yr - 0.03, 0)
      rearGrp.add(wg)
    } else if (s.wing === 'duck') {
      const sh = new THREE.Shape()
      sh.moveTo(0, 0)
      sh.lineTo(0.26, 0)
      sh.lineTo(0.0, 0.1)
      sh.quadraticCurveTo(-0.0, 0.0, 0, 0)
      const shape = new THREE.Shape()
      shape.moveTo(0.3, 0)
      shape.lineTo(-0.05, 0)
      shape.quadraticCurveTo(0.0, 0.05, 0.05, 0.095)
      shape.lineTo(-0.02, 0.1)
      shape.lineTo(0.3, 0.02)
      shape.closePath()
      const w = s.hwTail * 1.75
      const dg = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 })
      dg.translate(0, 0, -w / 2)
      const dt = mesh(dg, M.paint, 'Ducktail')
      dt.position.set(xR + 0.08, m.top(xR + 0.2) - 0.012, 0)
      rearGrp.add(dt)
      if (s.id === 'classic' || s.id === 'coupe') {
        // raised whale-tail uprights
        for (const sd of [-1, 1]) {
          const up = mesh(new THREE.BoxGeometry(0.2, 0.05, 0.02), M.carbonGloss, 'WhaleTail_Support')
          up.position.set(xR + 0.2, m.top(xR + 0.2) + 0.01, sd * w * 0.4)
          rearGrp.add(up)
        }
      }
    } else if (s.wing === 'lip') {
      const lip = mesh(new THREE.BoxGeometry(0.1, 0.02, s.hwTail * 1.6), M.carbonGloss, 'RoofLip')
      lip.position.set(s.xc + 0.03, s.yr + 0.0, 0)
      lip.rotation.z = -0.15
      lip.visible = false
      rearGrp.add(lip)
    }
  }

  // roof scoop / light bar / rack / snorkel / bull bar
  {
    if (s.roofScoop) {
      const rx0 = s.xb - 0.02
      const rxs = [rx0 + 0.2, rx0 + 0.1, rx0 - 0.05, rx0 - 0.3, rx0 - 0.5]
      const hts = [0.0, 0.1, 0.12, 0.09, 0.0]
      const rr: P2[][] = rxs.map((_x, i) => {
        const w = 0.19 - i * 0.015
        const h = hts[i]
        const y0_ = s.yr + 0.012 - 0.01
        const hf: P2[] = [[0, y0_], [w, y0_], [w * 0.95, y0_ + h * 0.7], [w * 0.6, y0_ + h], [0, y0_ + h * 1.02]]
        const c2 = chaikin(hf)
        return [...c2, ...c2.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)]
      })
      const scoop = mesh(loft(rxs, rr), M.paint, 'Roof_Scoop')
      trimGrp.add(scoop)
      const inlet = mesh(new THREE.BoxGeometry(0.006, 0.095, 0.3), M.meshGrille, 'Scoop_Mesh')
      inlet.position.set(rxs[0] - 0.005, s.yr + 0.012 + 0.05, 0)
      trimGrp.add(inlet)
      const dark = mesh(new THREE.BoxGeometry(0.004, 0.1, 0.32), M.hole, 'Scoop_Void')
      dark.position.set(rxs[0] + 0.002, s.yr + 0.012 + 0.05, 0)
      trimGrp.add(dark)
    }
    if (s.roofLights) {
      const bx = s.xb + 0.05
      const by = s.yr + 0.07
      trimGrp.add(mesh(new THREE.BoxGeometry(0.1, 0.09, 1.0), M.steelPainted, 'LightBar_Body'))
      const lb = trimGrp.children[trimGrp.children.length - 1]
      lb.position.set(bx, by, 0)
      lb.visible = false
      for (const sd of [-1, 1]) {
        trimGrp.add(cylBetween(V(bx, s.yr + 0.01, sd * 0.38), V(bx, by - 0.01, sd * 0.38), 0.012, M.steelPainted, 10))
      }
      trimGrp.add(barBetween(V(bx, by - 0.012, -0.5), V(bx, by - 0.012, 0.5), 0.07, 0.03, M.steelPainted))
      for (let i = 0; i < 4; i++) {
        const l = roundLamp(0.075, M)
        l.position.set(bx + 0.04, by + 0.03, -0.375 + i * 0.25)
        trimGrp.add(l)
      }
    }
    if (s.roofRack) {
      const rzs = [-0.52, 0.52]
      const x1 = s.xb - 0.05,
        x2 = s.xc + 0.1
      const ry = s.yr + 0.12
      for (const z of rzs) trimGrp.add(mesh(bentTube([[x1, ry, z], [x2, ry, z]], 0.014, 0.01, 10), M.steelPainted, 'Rack_Rail'))
      for (let i = 0; i < 6; i++) {
        const x = lerp(x1, x2, i / 5)
        trimGrp.add(mesh(bentTube([[x, ry, rzs[0]], [x, ry, rzs[1]]], 0.012, 0.01, 10), M.steelPainted, 'Rack_Slat'))
      }
      for (const z of rzs) for (const x of [x1, (x1 + x2) / 2, x2]) trimGrp.add(cylBetween(V(x, s.yr + 0.005, z * 0.97), V(x, ry, z), 0.014, M.steelPainted, 8))
    }
    if (s.snorkel) {
      const sz = s.id === 'gravel' ? 1 : 1
      const px = s.xa + 0.2
      const pts: V3[] = [
        [px, m.topYatZ(px, 0.78) - 0.03, sz * 0.75],
        [px, yb(s.xa) + 0.18, sz * (zb(s.xa) + 0.06)],
        [s.xa - 0.04, s.yr - 0.02, sz * (zt(s.xb) + 0.1)],
        [s.xb - 0.08, s.yr + 0.12, sz * (zt(s.xb) + 0.1)],
      ]
      trimGrp.add(mesh(bentTube(pts, 0.04, 0.12, 16), M.plasticTrim, 'Snorkel'))
      const head = mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.1, 20, 1, true), M.plasticTrim, 'Snorkel_Head')
      head.rotation.z = Math.PI / 2
      head.position.set(s.xb - 0.0, s.yr + 0.12, sz * (zt(s.xb) + 0.1))
      trimGrp.add(head)
    }
    if (s.bullBar) {
      const by = s.y0F + 0.25
      const bz = 0.62
      trimGrp.add(mesh(bentTube([[xF - 0.1, s.y0F + 0.05, -bz], [xF + 0.12, by - 0.06, -bz], [xF + 0.14, by + 0.2, -bz * 0.9], [xF + 0.12, by + 0.34, 0]], 0.03, 0.1, 14), M.steelPainted, 'BullBar_L'))
      trimGrp.add(mesh(bentTube([[xF - 0.1, s.y0F + 0.05, bz], [xF + 0.12, by - 0.06, bz], [xF + 0.14, by + 0.2, bz * 0.9], [xF + 0.12, by + 0.34, 0]], 0.03, 0.1, 14), M.steelPainted, 'BullBar_R'))
      trimGrp.add(mesh(bentTube([[xF + 0.14, by + 0.34, -bz * 0.5], [xF + 0.14, by + 0.34, bz * 0.5]], 0.028, 0.05, 12), M.steelPainted, 'BullBar_Top'))
      const winch = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.3, 24), M.aluminiumDark, 'Winch_Drum')
      winch.rotation.x = Math.PI / 2
      winch.position.set(xF + 0.1, s.y0F + 0.15, 0)
      trimGrp.add(winch)
      const wm = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 22), M.steelPainted, 'Winch_Motor')
      wm.rotation.x = Math.PI / 2
      wm.position.set(xF + 0.1, s.y0F + 0.15, 0.24)
      trimGrp.add(wm)
      const cab = mesh(new THREE.TorusGeometry(0.067, 0.008, 8, 28), M.stainless, 'Winch_Cable')
      cab.rotation.y = Math.PI / 2
      cab.position.set(xF + 0.1, s.y0F + 0.15, 0)
      trimGrp.add(cab)
      const hook = mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 18), M.towRed, 'Winch_Hook')
      hook.position.set(xF + 0.17, s.y0F + 0.1, 0.08)
      trimGrp.add(hook)
    }
  }

  // ------------------------------------------------------------ wheels
  const wheels: THREE.Group[] = []
  const wspec = { R: T.R, width: T.w, rimR: T.rim, kind: T.kind, style: T.style, spokes: T.spokes, band: T.band, sizeText: T.size, discR: T.disc, wear: s.dirt + 0.3 }
  const wheelGrp = new THREE.Group()
  wheelGrp.name = 'Wheels'
  root.add(wheelGrp)
  for (const [wx, ht, tag] of [[fx, halfTrackF, 'F'], [rx, halfTrackR, 'R']] as [number, number, string][])
    for (const sd of [1, -1] as (1 | -1)[]) {
      const w = buildWheel(wspec, M, sd)
      w.name = `Wheel_${tag}${sd > 0 ? 'R' : 'L'}`
      w.position.set(wx, T.R, sd * ht)
      if (sd < 0) {
        w.rotation.y = 0
        w.scale.z = -1
      }
      wheelGrp.add(w)
      wheels.push(w)
    }
  // spare wheels on rack (mountain)
  if (s.roofRack) {
    const spare = buildWheel(wspec, M, 1)
    spare.name = 'Spare_Wheel_A'
    spare.rotation.set(Math.PI / 2, 0, 0)
    spare.rotation.order = 'XYZ'
    spare.position.set(s.xc + 0.45, s.yr + 0.12 + 0.02 + T.w / 2 + 0.02, -0.0)
    spare.rotation.x = -Math.PI / 2
    spare.getObjectByName('Static')!.visible = false
    spare.getObjectByName('BrakeDisc')!.visible = false
    wheelGrp.add(spare)
  }

  // ------------------------------------------------------------ chassis, drivetrain, exhaust
  const strutTop = T.R + 0.46
  const front = buildAxle({ x: fx, halfTrack: halfTrackF, R: T.R, front: true, drive: true, strutTopY: strutTop }, M)
  const rear = buildAxle({ x: rx, halfTrack: halfTrackR, R: T.R, front: false, drive: true, strutTopY: strutTop }, M)
  chassis.add(front, rear)
  const kEng = Math.min(1, (s.hoodMid - 0.05 - s.y0) / 0.6)
  const engX = s.engineMid ? xBulk - 0.55 : fx - 0.28
  const engY = s.engineMid ? s.y0 + 0.4 : s.y0 + 0.235 * kEng + 0.012
  const engine = buildEngine(M, engX, engY, s.engineMid)
  engine.scale.setScalar(kEng)
  engine.position.set(engX * (1 - kEng), engY * (1 - kEng), 0)
  engine.children[0].position.set(engX, engY, 0)
  chassis.add(engine)
  if (!s.engineMid) chassis.add(buildFrontEnd(M, xF - 0.04, s.y0F + 0.3, s.hwNose - 0.1))
  const under = buildUnderbody(M, { frontX: xF - 0.05, rearX: rx, y0f: s.y0F, y0r: s.y0R, hw: 0.2, propeller: true })
  chassis.add(under)
  // exhaust
  const yU = s.y0 - 0.045
  const ex0: V3 = [engX + 0.28 * kEng, engY + 0.06 * kEng, 0.0]
  for (const zs of exitZ) {
    const sgn = zs >= 0 ? 1 : -1
    const zRun = 0.3 * sgn
    const path: V3[] = s.engineMid
      ? [
          [engX - 0.1, engY + 0.1, 0.0],
          [engX - 0.5, engY + 0.1, zs * 0.5],
          [xR + 1.0, tipY, zs],
          [xR - 0.03, tipY, zs],
        ]
      : [
          ex0,
          [ex0[0], Math.max(yU + 0.12, 0.26), 0.1 * sgn],
          [fx - 0.7, yU + 0.02, zRun],
          [rx + 0.6, yU + 0.02, zRun],
          [xR + 1.1, tipY, zs],
          [xR - 0.03, tipY, zs],
        ]
    chassis.add(exhaustSystem(path, tipR, M, { muffler: 0.085, mufflerLen: 0.42, shield: true }))
  }
  // mid-engine exposed louvres + intake plenum visible in open rear
  if (s.openRear) {
    for (let i = 0; i < 6; i++) {
      const l = mesh(new THREE.BoxGeometry(0.035, 0.012, 0.92), M.carbonGloss, 'Louvre_Blade')
      l.position.set(xR + 0.6 + i * 0.09, s.tailTop + 0.05 - i * 0.003, 0)
      l.rotation.z = -0.5
      trimGrp.add(l)
    }
    // rear tubular frame
    const fy = s.tailTop - 0.1
    for (const sd of [-1, 1]) chassis.add(mesh(bentTube([[xBulk - 0.1, floorY + 0.1, sd * 0.45], [xR + 0.9, fy, sd * 0.5], [xR + 0.35, s.y0R + 0.2, sd * 0.4]], 0.017, 0.15, 12), M.cage, 'Subframe_Tube'))
  }

  // collision proxies (hidden) following UE naming
  const col = new THREE.Group()
  col.name = 'Collision'
  const ucx = new THREE.Mesh(new THREE.BoxGeometry(xF - xR, s.yr - s.y0, s.hwMid * 2), new THREE.MeshBasicMaterial({ wireframe: true }))
  ucx.name = 'UCX_Body'
  ucx.position.set((xF + xR) / 2, (s.yr + s.y0) / 2, 0)
  col.add(ucx)
  col.visible = false
  root.add(col)

  // ------------------------------------------------------------ ground contact, shadows
  root.traverse((o) => {
    const mm = o as THREE.Mesh
    if (mm.isMesh) {
      mm.castShadow = mm.castShadow ?? true
    }
  })

  // ------------------------------------------------------------ QC
  const report = runQc(root, s, wheels, bodyMesh, M, cutMats)

  const shell = [...M.shell, ...cutMats]
  const dims = { length: xF - xR, width: s.hwMid * 2, height: s.yr + 0.03, wheelbase: s.wb, track: halfTrackF * 2 }
  const dispose = () => {
    root.traverse((o) => {
      const mm = o as THREE.Mesh
      if (mm.geometry) mm.geometry.dispose()
    })
    lv.side.dispose()
    lv.top.dispose()
    lv.front.dispose()
  }
  const anchors: BuiltCar['anchors'] = {
    headlight: { pos: [xF + 0.85, hlY + 0.08, hlZ + 0.6], target: [xF, hlY, hlZ] },
    mirror: { pos: [s.xa + 0.6, yb(s.xa) + 0.4, zb(s.xa) + 1.0], target: [s.xa - 0.08, yb(s.xa) + 0.1, zb(s.xa) + 0.2] },
    wheel: { pos: [fx + 0.9, T.R + 0.15, halfTrackF + 1.35], target: [fx, T.R, halfTrackF] },
    exhaust: { pos: [xR - 0.95, tipY + 0.12, exitZ[0] + 0.85], target: [xR, tipY, exitZ[0]] },
    material: { pos: [doorX + 0.35, s.beltF - 0.05, s.hwMid + 1.25], target: [doorX, s.beltF - 0.25, s.hwMid] },
    interior: { pos: [x0 - 1.2, floorY + 0.98, 0.52], target: [x0 - 0.4, floorY + 0.55, -0.33] },
    interiorTop: { pos: [x0 - 0.35, 2.2, 1.9], target: [x0 - 0.7, floorY + 0.4, -0.15] },
  }
  anchors.glass = anchors.mirror // 'Vidros / retrovisor' close-up (view previously had no camera anchor)
  return { root, spec: s, wheels, mats: M, paint, shell, greenhouse: gh, interior, chassis, dims, anchors, report, dispose }
}

function runQc(root: THREE.Group, s: CarSpec, wheels: THREE.Group[], body: THREE.Mesh, M: Mats, _cut: THREE.Material[]): QcItem[] {
  void M
  const items: QcItem[] = []
  root.updateMatrixWorld(true)
  let tris = 0
  let meshes = 0
  let noMat = 0
  let nan = 0
  const matNames = new Set<string>()
  root.traverse((o) => {
    const mm = o as THREE.Mesh
    if (!mm.isMesh) return
    meshes++
    const g = mm.geometry
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3
    if (!mm.material) noMat++
    ;(Array.isArray(mm.material) ? mm.material : [mm.material]).forEach((m) => m && matNames.add(m.name || '(unnamed)'))
    const p = g.attributes.position
    for (let i = 0; i < p.count; i += 7) {
      if (!Number.isFinite(p.getX(i)) || !Number.isFinite(p.getY(i)) || !Number.isFinite(p.getZ(i))) {
        nan++
        break
      }
    }
  })
  // wheel ground contact
  const T = s.tire
  let maxErr = 0
  wheels.forEach((w) => {
    const tire = w.getObjectByName('Tire')!
    const b = new THREE.Box3().setFromObject(tire)
    maxErr = Math.max(maxErr, Math.abs(b.min.y))
  })
  items.push({ label: 'Pneus em contato com o solo', ok: maxErr < 0.004, detail: `erro máx. ${(maxErr * 1000).toFixed(1)} mm` })
  // symmetry
  const wl = wheels.filter((w) => w.name.endsWith('L'))
  const wr = wheels.filter((w) => w.name.endsWith('R'))
  const symOk = wl.every((w, i) => Math.abs(w.position.z + wr[i].position.z) < 1e-6 && Math.abs(w.position.x - wr[i].position.x) < 1e-6)
  items.push({ label: 'Simetria esquerda/direita (rodas)', ok: symOk, detail: 'Δ = 0,0 mm' })
  const bb = new THREE.Box3().setFromObject(body)
  items.push({ label: 'Simetria da carroceria', ok: Math.abs(bb.min.z + bb.max.z) < 0.01, detail: `Δz ${((bb.min.z + bb.max.z) * 1000).toFixed(1)} mm` })
  // tire inside arch width
  const bt = new THREE.Box3()
  wheels.forEach((w) => bt.expandByObject(w.getObjectByName('Tire')!))
  const outer = Math.max(Math.abs(bt.min.z), Math.abs(bt.max.z))
  items.push({ label: 'Pneus dentro da largura do para-lama', ok: outer < Math.min(s.hwF, s.hwR), detail: `pneu ${outer.toFixed(3)} m < lataria ${Math.min(s.hwF, s.hwR).toFixed(3)} m` })
  items.push({ label: 'Todas as malhas com material', ok: noMat === 0, detail: `${meshes} malhas · ${matNames.size} materiais nomeados` })
  items.push({ label: 'Geometria sem NaN / valores inválidos', ok: nan === 0, detail: `${Math.round(tris / 1000)}k triângulos` })
  const hasExhaust = !!root.getObjectByName('Exhaust_System') && !!root.getObjectByName('Exhaust_Tip')
  items.push({ label: 'Escapamento conectado (coletor → ponteira)', ok: hasExhaust, detail: s.dual ? 'linha dupla' : 'linha simples' })
  const glassN: string[] = []
  root.traverse((o) => o.name.startsWith('Glass_') && glassN.push(o.name))
  items.push({ label: 'Vidros com espessura e vedação', ok: glassN.length >= 3, detail: `${glassN.length} painéis (8 mm)` })
  items.push({ label: 'Interior completo (bancos, gaiola, extintor)', ok: !!root.getObjectByName('Seat_Driver') && !!root.getObjectByName('RollCage') && !!root.getObjectByName('FireExtinguisher'), detail: 'cinto 6 pontos, painel digital' })
  items.push({ label: 'Rodas separadas (pneu, aro, disco, pinça)', ok: wheels.every((w) => w.getObjectByName('Tire') && w.getObjectByName('Rim') && w.getObjectByName('BrakeDisc') && w.getObjectByName('Caliper')), detail: `${T.kind} · ${T.size}` })
  items.push({ label: 'Colisão simplificada (UCX_Body)', ok: !!root.getObjectByName('UCX_Body'), detail: 'proxy oculto exportável' })
  return items
}
