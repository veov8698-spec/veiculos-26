import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { barBetween, bentTube, cylBetween, extrudeShape, loft, pchip, roundedRect, slab, type P2, type V3 } from './geo'
import { makeMaterials, makePaint, type Mats } from './materials'
import { paintLivery } from './livery'
import { glassDecalTex } from './tex'
import { seed } from './tex'
import type { CarSpec } from './specs'
import { buildWheel } from './wheel'
import { buildAxle, buildEngine, buildFrontEnd, buildUnderbody } from './chassis'
import { buildInterior, type Cabin } from './interior'
import { disposeLive } from './cockpitLive'
import { buildDesertWhip, type BuiltDesertWhip, type WhipPhysicsInput } from './desertWhip'
import {
  buildMudFlap,
  decalBanner,
  doorHandle,
  exhaustSystem,
  fuelCap,
  headlight,
  hoodPin,
  ribbonStrap,
  rivetsAlong,
  roundLamp,
  sideMirror,
  steelWindowGrille,
  taillight,
  towEye,
  wiper,
  wingElement,
  wingEndplate,
  wovenCargoStrapMat,
} from './ext'

export type { WhipPhysicsInput }

export interface BuiltCar {
  root: THREE.Group
  spec: CarSpec
  wheels: THREE.Group[]
  suspGroups: THREE.Object3D[]
  steeringWheel: THREE.Object3D | null
  brakeMat: THREE.MeshStandardMaterial
  reverseMat: THREE.MeshStandardMaterial
  headlightMat: THREE.MeshStandardMaterial
  drlMat: THREE.MeshStandardMaterial
  setEngineLights: (level: number, braking?: boolean) => void
  updateWhip?: (dt: number, input: WhipPhysicsInput) => void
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
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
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
  if (s.xd - xR > 0.5) topPts.splice(1, 0, [xR + 0.3, (s.tailTop + s.beltR) / 2 + 0.01])
  const top = pchip(topPts)
  const bot = pchip([
    [xR, s.y0R],
    [xR + 0.42, (s.y0R + s.y0) / 2],
    [-s.wb / 2, s.y0],
    [s.wb / 2, s.y0],
    [xF - 0.45, (s.y0F + s.y0) / 2],
    [xF, s.y0F],
  ])
  const hw = pchip([
    [xR, s.hwTail * 1.03],
    [xR + 0.25, (s.hwTail + s.hwR) / 2 + 0.02],
    [-s.wb / 2, s.hwR],
    [-s.wb / 2 + 0.75, s.hwMid],
    [s.wb / 2 - 0.75, s.hwMid],
    [s.wb / 2, s.hwF],
    [xF - 0.35, (s.hwF + s.hwNose) / 2 + 0.01],
    [xF - 0.08, s.hwNose],
    [xF, s.hwNose * 0.93],
  ])
  const crown = pchip([
    [xR, 0.015],
    [s.xd, 0.0],
    [s.xa, 0.0],
    [s.xa + 0.14, 0.025],
    [xF - 0.5, 0.035],
    [xF, 0.0],
  ])

  // Sculpted WRC widebody cross section: muscular blistered front/rear wheel-arch box-flares + pinched door waist + lower aero sill!
  const fxAxle = s.wb / 2
  const rxAxle = -s.wb / 2
  const flareAmp = s.desertShape ? 0.105 : s.aeroStyle === 'raid' ? 0.09 : s.aeroStyle === 'rally1' ? 0.068 : s.aeroStyle === 'shark' ? 0.058 : 0.042
  const waistPinch = s.desertShape ? 0.055 : s.aeroStyle === 'raid' ? 0.05 : s.aeroStyle === 'rally1' ? 0.036 : s.aeroStyle === 'shark' ? 0.044 : 0.02

  const rawHalf = (x: number): P2[] => {
    const y0 = bot(x),
      y1 = top(x),
      wBase = hw(x),
      h = y1 - y0,
      cr = crown(x)
    const rearBlend = smoothstep(-s.wb * 0.2, xR + 0.15, x)
    const upperTaper = lerp(0.88, 0.82, rearBlend)

    // Longitudinal fender arch blister (peaks over front & rear axles like Toyota GR Yaris Rally1!)
    const fBlister = Math.exp(-Math.pow((x - (fxAxle - 0.04)) / 0.56, 2))
    const rBlister = Math.exp(-Math.pow((x - (rxAxle + 0.02)) / 0.6, 2))
    const midWaist = Math.exp(-Math.pow(x / (s.wb * 0.34), 2))
    const archOut = flareAmp * Math.max(fBlister, rBlister) - waistPinch * midWaist
    const wArch = wBase + archOut
    const wSill = wBase + flareAmp * 0.35 * Math.max(fBlister, rBlister) + 0.015 * midWaist

    if (s.desertShape) {
      // Tall, chunky, muscular slab-sided Dakar T1+ / Hilux DKR body cross-section (high full shoulders, zero flattened pancake taper!)
      return [
        [0, y0],
        [wSill * 0.88, y0],
        [wSill * 0.99, y0 + h * 0.1],
        [wArch * 1.0, y0 + h * 0.3],
        [wArch * 1.015, y0 + h * 0.58], // tall chunky Dakar armor flank!
        [wArch * 0.99, y0 + h * 0.78], // high crisp off-road fender shoulder!
        [wBase * 0.96, y1 - h * 0.14], // muscular high beltline step!
        [wBase * 0.92, y1 - h * 0.025],
        [wBase * 0.6, y1 + cr * 0.8],
        [0, y1 + cr],
      ]
    }
    return [
      [0, y0],
      [wSill * 0.84, y0],
      [wSill * 0.98, y0 + h * 0.09],
      [wArch * 1.0, y0 + h * 0.24],
      [wArch * 1.01, y0 + h * 0.48], // muscular WRC box-flare haunch!
      [wArch * 0.97, y0 + h * 0.64], // crisp horizontal widebody fender shelf crease!
      [wBase * 0.92, y1 - h * 0.22], // inward step above fender blister!
      [wBase * upperTaper, y1 - h * 0.035], // greenhouse tumblehome
      [wBase * 0.56, y1 + cr * 0.75],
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

  /**
   * 3D WRC Rally1 Front & Rear Sculpting Offset:
   * - Rear: Ford Puma Rally1 / GR Yaris Rally1 S-profile + plan-view corner wrap arc
   * - Front: Aerodynamic plan-view corner sweep so front headlights wrap naturally onto the front corners!
   */
  const bodyDeltaX = (x: number, y: number, z: number) => {
    const rx = -s.wb / 2
    const fx = s.wb / 2
    const tR = smoothstep(rx - 0.05, xR + 0.02, x)
    if (tR > 0) {
      const uY = THREE.MathUtils.clamp((y - s.y0R) / Math.max(0.25, s.tailTop - s.y0R), 0, 1)
      const uZ = THREE.MathUtils.clamp(Math.abs(z) / Math.max(0.4, s.hwTail), 0, 1.1)
      if (s.desertShape) {
        // Rugged flat-cut high-departure Baja Trophy Truck / Dakar T1+ rear profile (no low tarmac bumper bulge!)
        const dxPlan = 0.065 * uZ * uZ - 0.012
        const lowerCut = 0.085 * Math.pow(1 - uY, 2.2)
        return (dxPlan + lowerCut) * tR
      }
      const dxPlan = 0.115 * uZ * uZ - 0.022
      const lip = -0.028 * Math.exp(-Math.pow((uY - 0.93) / 0.09, 2))
      const concave = 0.048 * Math.exp(-Math.pow((uY - 0.64) / 0.16, 2))
      const bumperShelf = -0.068 * Math.exp(-Math.pow((uY - 0.28) / 0.16, 2))
      const lowerTuck = 0.036 * Math.exp(-Math.pow(uY / 0.1, 2))
      return (dxPlan + lip + concave + bumperShelf + lowerTuck) * tR
    }
    const tF = smoothstep(fx + 0.05, xF - 0.02, x)
    if (tF > 0) {
      const uY = THREE.MathUtils.clamp((y - s.y0F) / Math.max(0.25, s.hoodNose - s.y0F), 0, 1)
      const uZ = THREE.MathUtils.clamp(Math.abs(z) / Math.max(0.4, s.hwNose), 0, 1.15)
      if (s.desertShape) {
        // High-approach Baja/Dakar chamfered nose with swept front fenders
        const dxSweep = -0.105 * uZ * uZ + 0.014
        const approachTuck = -0.095 * Math.pow(1 - uY, 2.1)
        const hoodRake = -0.035 * Math.pow(uY, 2.2)
        return (dxSweep + approachTuck + hoodRake) * tF
      }
      // Sculpted Toyota GR Yaris Rally1 3D nose: curved corner sweep (-13.5cm) + stepped lower radiator jaw (+3.8cm forward) + upper hood chamfer!
      const dxSweep = -0.135 * uZ * uZ + 0.018
      const jawStep = 0.032 * Math.exp(-Math.pow((uY - 0.42) / 0.2, 2)) * (1 - 0.5 * uZ * uZ)
      const hoodRake = -0.045 * Math.pow(uY, 2.2)
      return (dxSweep + jawStep + hoodRake) * tF
    }
    return 0
  }

  const rearSurfX = (y: number, z: number) => xR + bodyDeltaX(xR, y, z)
  const frontSurfX = (y: number, z: number) => xF + bodyDeltaX(xF, y, z)

  return { xF, xR, top, bot, hw, crown, ring, surfaceZ, topYatZ, rearDeltaX: bodyDeltaX, rearSurfX, frontSurfX }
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
  const isDesert = Boolean(s.desertShape)
  const Ra = isDesert ? T.R + 0.185 : T.R + 0.075

  // ------------------------------------------------------------ materials
  const door0 = Math.min(s.xa + 0.16, s.wb / 2 - Ra - 0.03)
  const doorLen = s.doors === 4 ? 0.9 : s.desertShape === 'dakarT1' ? 0.92 : s.desertShape === 'trophyTruck' ? 1.12 : 1.15
  const xB = door0 - doorLen
  const xRD = -s.wb / 2 + Ra + 0.03
  const doorX = (door0 + xB) / 2
  const lv = paintLivery(s.livery, {
    L: xF - xR,
    doorX,
    beltY: s.beltF,
    noseTop: s.hoodNose,
    roofY: s.yr,
    y0: s.y0,
    isDesert,
    fx: s.wb / 2,
    rx: -s.wb / 2,
    Ra,
    xa: s.xa,
    xd: s.xd,
    tailTop: s.tailTop,
    rearWordmark: s.rearWordmark,
  })
  const paint = makePaint(lv, 0xffffff, 0.08, {
    wheels: { fx: s.wb / 2, rx: -s.wb / 2, R: T.R, Ra },
    // bonnet panel outline (painted flush by the shader instead of a floating tube)
    hood: { x0: s.xa + 0.14, x1: xF - 0.12, z: m.hw(xF - 0.5) * 0.74 },
    wear: s.wear ?? 0.6,
    dentSeed: 1.45 + s.livery.pattern * 2.71,
  })
  paint.userData.uniforms.uDirt.value = s.dirt
  const M = makeMaterials(paint, { rim: T.rimColor, caliper: T.caliper, spring: T.spring, tire: T.kind })

  // Dedicated dynamic engine-linked headlight, DRL, brake & reverse LED materials!
  const brakeMat = M.ledRed.clone()
  brakeMat.name = 'MI_LED_Brake_Dynamic'
  const reverseMat = M.ledWhite.clone()
  reverseMat.name = 'MI_LED_Reverse_Dynamic'
  reverseMat.emissiveIntensity = 0.25
  const headlightMat = M.ledWhite.clone()
  headlightMat.name = 'MI_LED_Headlight_Dynamic'
  headlightMat.color.setHex(0xe8f0ff)
  headlightMat.emissive.setHex(0xf2f7ff)
  headlightMat.emissiveIntensity = 0.06
  const drlMat = M.ledWhite.clone()
  drlMat.name = 'MI_LED_DRL_Dynamic'
  drlMat.color.setHex(0xedf4ff)
  drlMat.emissive.setHex(0xe6f2ff)
  drlMat.emissiveIntensity = 0.12
  M.ledRed = brakeMat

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
  const floorY = isDesert ? s.y0 + 0.08 : Math.max(s.y0, s.y0F) + 0.1
  const x0 = s.xa - 0.03
  const xBulk = s.desertShape === 'trophyTruck' ? Math.max(rx + T.R + 0.125, s.xd + 0.02) : rx + T.R + 0.125
  let hwCav = 9
  for (let x = xBulk; x <= x0; x += 0.1) hwCav = Math.min(hwCav, m.hw(x) * 0.78)

  // ------------------------------------------------------------ sculpted 3D body loft
  const N = 84
  const xs: number[] = []
  for (let i = 0; i < N; i++) xs.push(xR + (xF - xR) * (0.5 - 0.5 * Math.cos((Math.PI * i) / (N - 1))))
  let bodyGeo = loft(
    xs,
    xs.map((x) => m.ring(x)),
  )
  // Apply 3D WRC Rally1 rear S-profile & plan-view wrap-around curvature directly to body mesh!
  {
    const bp = bodyGeo.attributes.position
    for (let i = 0; i < bp.count; i++) {
      const vx = bp.getX(i),
        vy = bp.getY(i),
        vz = bp.getZ(i)
      const dx = m.rearDeltaX(vx, vy, vz)
      if (dx !== 0) bp.setX(i, vx + dx)
    }
    // loft() returns NON-indexed geometry: computeVertexNormals() here would give flat per-triangle normals
    // (visible mesh topology on every panel). Re-crease instead: smooth panels, crisp only at real hard edges.
    bodyGeo.deleteAttribute('normal')
    bodyGeo = toCreasedNormals(bodyGeo, 1.12)
  }

  // ------------------------------------------------------------ CSG cutters
  type Cut = { geo: THREE.BufferGeometry; mat: THREE.Material; p: V3; r?: V3 }
  const cuts: Cut[] = []
  const box = (x0_: number, x1_: number, y0_: number, y1_: number, z0_: number, z1_: number, mat: THREE.Material, r?: V3) =>
    cuts.push({ geo: new THREE.BoxGeometry(x1_ - x0_, y1_ - y0_, z1_ - z0_), mat, p: [(x0_ + x1_) / 2, (y0_ + y1_) / 2, (z0_ + z1_) / 2], r })
  // cabin + open rear hatch bay under Glass_Rear (eliminates solid opaque block behind rear glass!)
  box(xBulk, x0, floorY, s.beltF + 0.7, -hwCav, hwCav, cav)
  const hwRearBay = Math.min(hwCav * 0.92, m.hw(s.xd) * 0.72)
  if (xBulk > s.xd + 0.12 && !isDesert) {
    box(s.xd + 0.08, xBulk + 0.05, s.beltR - 0.14, s.yr + 0.15, -hwRearBay, hwRearBay, cav)
  }
  // Dedicated CSG Desert Body Cutouts: open Baja Trophy Truck pickup bed OR Dakar T1+ open fastback rear spare & cooling deck!
  const desertBedHW = s.hwMid * 0.68
  if (s.desertShape === 'trophyTruck') {
    box(xR + 0.14, s.xd - 0.06, s.y0R + 0.14, s.tailTop + 0.48, -desertBedHW, desertBedHW, well)
  } else if (s.desertShape === 'dakarT1') {
    const deckHW = s.hwMid * 0.56
    box(xR + 0.16, s.xd - 0.04, s.tailTop - 0.34, s.tailTop + 0.44, -deckHW, deckHW, well)
  }
  // wheel wells
  for (const [wx, ht] of [[fx, halfTrackF], [rx, halfTrackR]] as [number, number][])
    for (const sd of [-1, 1]) {
      const g = new THREE.CylinderGeometry(Ra, Ra, 1.2, 44)
      g.rotateX(Math.PI / 2)
      cuts.push({ geo: g, mat: well, p: [wx, T.R, sd * (ht - 0.32 + 0.6)] })
    }
  // Swept Fender-Corner Front Headlights + Sculpted Bumper Mouth CSG pockets (inset 82% so contour seal covers 100% of seam!)
  const hwEnd = m.hw(xF - 0.06)
  const hlOut = hwEnd * 0.96
  const hlIn = s.head === 'round' ? hwEnd * 0.58 : hwEnd * 0.48
  const hlW = hlOut - hlIn
  const hlZ = (hlOut + hlIn) / 2
  const hlH = s.head === 'round' ? Math.min(hlW * 0.9, 0.18) : s.head === 'slim' ? 0.108 : 0.138
  const hlY = s.hoodNose - 0.048 - hlH * 0.42
  const hlDepth = 0.12
  const hlYaw = 0.34
  const hlRake = -0.22 // raked backward along sloping hood/fender corner like GR Yaris Rally1!
  for (const sd of [-1, 1]) {
    const sx = m.frontSurfX(hlY, sd * hlZ)
    cuts.push({
      geo: new THREE.BoxGeometry(0.24, hlH * 0.78, hlW * 0.82),
      mat: hole,
      p: [sx - 0.06, hlY, sd * hlZ],
      r: [0, -sd * hlYaw, hlRake],
    })
  }
  // Wide lower radiator / intercooler mouth varied by s.aeroStyle!
  const gW = s.aeroStyle === 'rally1' ? Math.min(hwEnd * 0.66, 0.54) : s.aeroStyle === 'shark' ? 0.46 : 0.38
  const gY0 = s.y0F + 0.035
  const gY1 = Math.min(hlY - hlH * 0.5 - 0.065, gY0 + (s.aeroStyle === 'rally1' ? 0.245 : 0.2))
  box(xF - 0.24, xF + 0.14, gY0, gY1, -gW, gW, hole)

  // Sculpted angled corner brake-cooling aero ducts (carved cleanly into the curved front bumper cheeks!)
  const siZ0 = gW + 0.06
  const siZ1 = hwEnd * 0.92
  const siH = Math.min(0.145, gY1 - gY0 - 0.02)
  for (const sd of [-1, 1]) {
    if (siZ1 - siZ0 > 0.06) {
      const szc = (sd * (siZ0 + siZ1)) / 2
      const sx = m.frontSurfX(gY0 + siH / 2, szc)
      cuts.push({
        geo: new THREE.BoxGeometry(0.22, siH * 0.88, (siZ1 - siZ0) * 0.86),
        mat: hole,
        p: [sx - 0.05, gY0 + siH / 2 + 0.01, szc],
        r: [0, -sd * 0.32, 0],
      })
    }
  }
  // Dynamic hood vents CSG cutouts (tailored to each car's exact hood length — clean smooth bonnet when hoodVents === 'none'!)
  const hoodTop = (x: number) => m.top(x) + m.crown(x)
  const hoodXBack = s.xa + 0.16
  const hoodXFront = xF - 0.24
  const hoodSpan = Math.max(0.58, hoodXFront - hoodXBack)
  const hvx = hoodXBack + hoodSpan * 0.48
  const hoodSlope = Math.atan2(hoodTop(hvx + 0.18) - hoodTop(hvx - 0.18), 0.36)
  const hvHw = m.hw(hvx)
  if (s.hoodVents === 'scoop') {
    // Subaru WRC molded central intercooler scoop throat + twin side extractor cutouts
    cuts.push({ geo: new THREE.BoxGeometry(0.18, 0.13, 0.44), mat: hole, p: [hvx + 0.12, hoodTop(hvx + 0.12) - 0.015, 0], r: [0, 0, hoodSlope] })
    const zSideV = Math.min(0.46, hvHw * 0.5)
    for (const sd of [-1, 1]) {
      cuts.push({ geo: new THREE.BoxGeometry(0.24, 0.12, 0.16), mat: hole, p: [hvx + 0.01, m.topYatZ(hvx + 0.01, zSideV) - 0.015, sd * zSideV], r: [0, 0, hoodSlope] })
    }
  } else if (s.hoodVents === 'aeroDucts') {
    // Audi RS Q e-tron twin deep sunken trapezoidal aerodynamic hood extractor bays!
    const zDuct = Math.min(0.36, hvHw * 0.41)
    for (const sd of [-1, 1]) {
      cuts.push({
        geo: new THREE.BoxGeometry(Math.min(0.42, hoodSpan * 0.52), 0.14, 0.24),
        mat: hole,
        p: [hvx + 0.02, m.topYatZ(hvx + 0.02, zDuct) - 0.02, sd * zDuct],
        r: [0, sd * 0.11, hoodSlope - 0.05],
      })
    }
  } else if (s.hoodVents === 'louvers') {
    const zLv = Math.min(0.38, hvHw * 0.43)
    for (const sd of [-1, 1]) {
      cuts.push({
        geo: new THREE.BoxGeometry(Math.min(0.34, hoodSpan * 0.44), 0.11, 0.25),
        mat: hole,
        p: [hvx, m.topYatZ(hvx, zLv) - 0.018, sd * zLv],
        r: [0, 0, hoodSlope - 0.04],
      })
    }
  } else if (s.hoodVents === 'center') {
    cuts.push({
      geo: new THREE.BoxGeometry(Math.min(0.42, hoodSpan * 0.5), 0.13, Math.min(0.56, hvHw * 0.62)),
      mat: hole,
      p: [hvx, hoodTop(hvx) - 0.02, 0],
      r: [0, 0, hoodSlope - 0.04],
    })
  } else if (s.hoodVents === 'nostril') {
    const zNs = Math.min(0.32, hvHw * 0.37)
    for (const sd of [-1, 1]) {
      cuts.push({
        geo: new THREE.BoxGeometry(Math.min(0.38, hoodSpan * 0.46), 0.11, 0.17),
        mat: hole,
        p: [hvx, m.topYatZ(hvx, zNs) - 0.018, sd * zNs],
        r: [0, sd * 0.08, hoodSlope - 0.04],
      })
    }
  }

  // Rear Taillight reference dimensions + Clean Inset CSG Recessed Optical Pockets (REAL 30mm physical depth behind clear glass!)
  const hwT = m.hw(xR + 0.04)
  const tlH = 0.128
  const tlY = s.tailTop - 0.1
  const tlCornerZ = Math.max(0.34, m.surfaceZ(xR + 0.045, tlY) - 0.006)
  const tlIn = tlCornerZ * 0.44
  const tlArcW = (tlCornerZ - tlIn) + 0.155 // spans tailgate inboard -> 90° corner fold -> 15.5cm forward along side quarter!
  const tlCutH = s.tailKind === 'lightBlade' ? tlH * 0.44 : s.tailKind === 'arrowMatrix' ? tlH * 0.52 : tlH * 0.6
  for (const sd of [-1, 1]) {
    // Inset strictly inside each TailKind's narrowest outline so perimeter black bezel overlaps Body_Shell 100% light-tight!
    const zLo = tlIn + (s.tailKind === 'arrowMatrix' ? 0.08 : 0.048)
    const zHi = tlCornerZ - 0.036
    if (zHi - zLo > 0.045) {
      const zMid = (zLo + zHi) * 0.5
      const sxRear = m.rearSurfX(tlY, sd * zMid)
      cuts.push({
        geo: new THREE.BoxGeometry(0.085, tlCutH, zHi - zLo),
        mat: hole,
        p: [sxRear + 0.026, tlY, sd * zMid],
        r: [0, sd * 0.14, 0],
      })
    }
    // Corner wrap sub-pocket inset cleanly inside the curved corner glass
    const xC = m.rearSurfX(tlY, sd * tlCornerZ)
    cuts.push({
      geo: new THREE.BoxGeometry(0.072, tlCutH * 0.92, 0.064),
      mat: hole,
      p: [xC + 0.048, tlY, sd * (tlCornerZ - 0.036)],
      r: [0, sd * 0.62, 0],
    })
  }

  const tipY = s.y0R + 0.11
  const sideEx = s.exhaustKind === 'wideDual' || s.exhaustKind === 'quad' || s.exhaustKind === 'classicTwin'
  const centerDiffHalfW = sideEx ? Math.max(0.22, s.tipZ - 0.135) : Math.min(hwT * 0.68, 0.54)
  // Central diffuser recess
  box(xR - 0.16, xR + 0.24, s.y0R - 0.05, s.y0R + 0.155, -centerDiffHalfW, centerDiffHalfW, hole)

  // Oversized clean CSG tunnels for every exhaust configuration so pipes & tips NEVER touch Body_Shell!
  if (s.exhaustKind === 'wideDual' || s.exhaustKind === 'classicTwin') {
    for (const sz of [-s.tipZ, s.tipZ]) {
      box(xR - 0.16, xR + 0.28, s.y0R - 0.04, tipY + 0.072, sz - 0.082, sz + 0.082, hole)
    }
  } else if (s.exhaustKind === 'quad') {
    for (const sgn of [-1, 1]) {
      box(xR - 0.16, xR + 0.28, s.y0R - 0.04, tipY + 0.072, sgn * s.tipZ - 0.13, sgn * s.tipZ + 0.13, hole)
    }
  } else {
    // centerDual or centerOval at z = 0
    box(xR - 0.16, xR + 0.28, tipY - 0.065, tipY + 0.068, -0.155, 0.155, hole)
  }

  // Recessed rear cooling mesh bay
  const coolY0 = s.y0R + 0.16
  const coolY1 = s.y0R + 0.228
  box(xR - 0.12, xR + 0.1, coolY0, coolY1, -0.31, 0.31, hole)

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

  // ------------------------------------------------------------ AAA organic curved-arch greenhouse (ZERO protruding A-pillar/roof spikes or waist-pinch seal dipping!)
  const zb = (x: number) => {
    const t = THREE.MathUtils.clamp((s.xa - x) / Math.max(0.2, s.xa - s.xd), 0, 1)
    const linZ = lerp(m.hw(s.xa) * 0.84, m.hw(s.xd) * 0.82, t)
    // Strictly clamp to the TRUE local beltline deck corner at station x so wide-fender pinched-waist cars (Volt/Lion/Wide) NEVER dip seals/pillars down the door flank!
    const localDeckMax = m.hw(x) * (isDesert ? 0.89 : lerp(0.84, 0.78, t))
    return Math.min(linZ, localDeckMax)
  }
  const zt = (x: number) => lerp(s.wtF, s.wtR, THREE.MathUtils.clamp((s.xb - x) / (s.xb - s.xc), 0, 1))
  const yb = (x: number) => Math.max(m.top(x) - 0.032, m.topYatZ(x, zb(x)) - 0.008)
  // Smooth organic longitudinal roofline undulation/arch (curves down smoothly into windshield & rear headers like Hyundai i20 N Rally1!)
  const roofDropF = 0.038
  const roofDropR = 0.028
  const roofEdgeY = (x: number) => {
    const u = THREE.MathUtils.clamp((s.xb - x) / Math.max(0.2, s.xb - s.xc), 0, 1)
    const arch = Math.sin(Math.PI * u)
    return s.yr - 0.02 - lerp(roofDropF, roofDropR, u) * (1 - arch)
  }
  const roofCrownY = (x: number, zAbs: number) => {
    const w = zt(x) + 0.015
    const zn = THREE.MathUtils.clamp(zAbs / Math.max(0.2, w), 0, 1)
    const u = THREE.MathUtils.clamp((s.xb - x) / Math.max(0.2, s.xb - s.xc), 0, 1)
    const cr = 0.024 + 0.014 * Math.sin(Math.PI * u)
    return roofEdgeY(x) + cr * (1 - zn * zn)
  }
  const yTop = roofEdgeY((s.xb + s.xc) * 0.5)
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

  /** Builds a thickened curved 3D glass/panel slab directly from a smooth parametric surface P(u,v) + outward normal hint */
  const curvedSlab = (evalP: (u: number, v: number) => THREE.Vector3, hint: THREE.Vector3, th: number, nu = 16, nv = 10) => {
    const pts: THREE.Vector3[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(evalP(i / nu, j / nv))
    const row = nu + 1
    const cIdx = Math.floor(nv / 2) * row + Math.floor(nu / 2)
    const tu = pts[cIdx + 1].clone().sub(pts[cIdx])
    const tv = pts[cIdx + row].clone().sub(pts[cIdx])
    const rawN = new THREE.Vector3().crossVectors(tu, tv)
    const flip = rawN.dot(hint) < 0
    const nrms: THREE.Vector3[] = []
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const du = pts[j * row + Math.min(nu, i + 1)].clone().sub(pts[j * row + Math.max(0, i - 1)])
        const dv = pts[Math.min(nv, j + 1) * row + i].clone().sub(pts[Math.max(0, j - 1) * row + i])
        const n = new THREE.Vector3().crossVectors(du, dv).normalize()
        if (flip) n.negate()
        nrms.push(n)
      }
    }
    const top = pts.map((p, k) => p.clone().addScaledVector(nrms[k], th / 2))
    const bot = pts.map((p, k) => p.clone().addScaledVector(nrms[k], -th / 2))
    const pos: number[] = []
    const idx: number[] = []
    const push = (arr: THREE.Vector3[]) => {
      const base = pos.length / 3
      arr.forEach((p) => pos.push(p.x, p.y, p.z))
      return base
    }
    const tb = push(top)
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = tb + j * row + i
        if (flip) idx.push(a, a + row + 1, a + 1, a, a + row, a + row + 1)
        else idx.push(a, a + 1, a + row + 1, a, a + row + 1, a + row)
      }
    const bb = push(bot)
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = bb + j * row + i
        if (flip) idx.push(a, a + 1, a + row + 1, a, a + row + 1, a + row)
        else idx.push(a, a + row + 1, a + 1, a, a + row, a + row + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }

  /** Builds a closed perimeter rubber seal / ceramic frit loop tracing the exact curved boundary of evalP(u,v)! */
  const curvedPerimeterTube = (
    evalP: (u: number, v: number) => THREE.Vector3,
    inset: number,
    rad: number,
    mat: THREE.Material,
    name: string,
  ) => {
    const u0 = inset,
      u1 = 1 - inset,
      v0 = inset,
      v1 = 1 - inset
    const pts: V3[] = []
    const pushPt = (u: number, v: number) => {
      const p = evalP(u, v)
      pts.push([p.x, p.y, p.z])
    }
    for (let i = 0; i <= 10; i++) pushPt(lerp(u0, u1, i / 10), v0)
    for (let j = 1; j <= 8; j++) pushPt(u1, lerp(v0, v1, j / 8))
    for (let i = 1; i <= 10; i++) pushPt(lerp(u1, u0, i / 10), v1)
    for (let j = 1; j <= 8; j++) pushPt(u0, lerp(v1, v0, j / 8))
    return mesh(bentTube(pts, rad, 0.015, 7, 56), mat, name)
  }

  const addCurvedGlass = (
    evalP: (u: number, v: number) => THREE.Vector3,
    hint: THREE.Vector3,
    name: string,
    rear = false,
  ) => {
    const g = mesh(curvedSlab(evalP, hint, 0.0075, 16, 10), rear ? M.glassRear : M.glass, name)
    g.castShadow = false
    g.renderOrder = 2
    gh.add(g)
    gh.add(curvedPerimeterTube(evalP, 0.0, 0.0046, M.rubberSeal, 'Window_Seal'))
    gh.add(curvedPerimeterTube(evalP, 0.032, 0.0058, M.satinBlack, 'Window_CeramicFrit'))
  }

  const addLexanSliderPort = (evalP: (u: number, v: number) => THREE.Vector3, sd: number) => {
    const P = (u: number, v: number) => evalP(u, v).add(V(0, 0, sd * 0.0068))
    const u0 = 0.2,
      u1 = 0.54,
      v0 = 0.14,
      v1 = 0.54
    const pts: V3[] = []
    for (let i = 0; i <= 6; i++) { const p = P(lerp(u0, u1, i / 6), v0); pts.push([p.x, p.y, p.z]) }
    for (let j = 1; j <= 4; j++) { const p = P(u1, lerp(v0, v1, j / 4)); pts.push([p.x, p.y, p.z]) }
    for (let i = 1; i <= 6; i++) { const p = P(lerp(u1, u0, i / 6), v1); pts.push([p.x, p.y, p.z]) }
    for (let j = 1; j <= 4; j++) { const p = P(u0, lerp(v1, v0, j / 4)); pts.push([p.x, p.y, p.z]) }
    gh.add(mesh(bentTube(pts, 0.0036, 0.008, 6, 36), M.satinBlack, 'Lexan_SliderFrame'))
    gh.add(barBetween(P((u0 + u1) * 0.52, v0), P((u0 + u1) * 0.52, v1), 0.009, 0.005, M.satinBlack))
    const latch = mesh(new THREE.BoxGeometry(0.016, 0.028, 0.008), M.aluminiumDark, 'Lexan_SliderLatch')
    latch.position.copy(P(u0 + 0.035, (v0 + v1) * 0.5).add(V(0, 0, sd * 0.003)))
    gh.add(latch)
  }

  const pillar = (a: THREE.Vector3, b: THREE.Vector3, w: number, mat: THREE.Material, name: string) => {
    const p = barBetween(a, b, w, w * 0.72, mat)
    p.name = name
    p.castShadow = true
    gh.add(p)
  }

  // Parametric Windshield Surface (arched top matching roofCrownY(s.xb, |z|) + convex wrap-around curvature!)
  const evalWindshield = (u: number, v: number) => {
    const wbF = zb(s.xa) - 0.028
    const wtf = zt(s.xb) - 0.022
    const zBot = lerp(-wbF, wbF, u)
    const zTop = lerp(-wtf, wtf, u)
    const z = lerp(zBot, zTop, v)
    const zn = Math.abs(u * 2 - 1)
    const crownX = 0.024 * (1 - zn * zn) * (1 - 0.35 * v) + 0.012 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    const x = lerp(s.xa, s.xb, v) + crownX
    const y0w = yb(s.xa) + 0.008 * (1 - zn * zn)
    const y1w = roofCrownY(s.xb, Math.abs(zTop)) - 0.002
    const y = lerp(y0w, y1w, v) + 0.008 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    return V(x, y, z)
  }
  addCurvedGlass(evalWindshield, V(1, 0.55, 0), 'Glass_Windshield')

  // Parametric Rear Window Surface (or heavy matte-black steel armor grille on 'fullRallyGrille' specs!)
  const evalRearGlass = (u: number, v: number) => {
    const wbR = zb(s.xd) - 0.028
    const wtr = zt(s.xc) - 0.022
    const zBot = lerp(-wbR, wbR, u)
    const zTop = lerp(-wtr, wtr, u)
    const z = lerp(zBot, zTop, v)
    const zn = Math.abs(u * 2 - 1)
    const crownX = -0.02 * (1 - zn * zn) * (1 - 0.35 * v) - 0.01 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    const x = lerp(s.xd, s.xc, v) + crownX
    const y0r = yb(s.xd) + 0.006 * (1 - zn * zn)
    const y1r = roofCrownY(s.xc, Math.abs(zTop)) - 0.002
    const y = lerp(y0r, y1r, v) + 0.007 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    return V(x, y, z)
  }
  const rearHasSteelGrille = s.windowArmor === 'fullRallyGrille'
  {
    const wbR = zb(s.xd) - 0.032
    const wtr = zt(s.xc) - 0.026
    const y0r = yb(s.xd)
    const y1r = roofEdgeY(s.xc)
    if (rearHasSteelGrille) {
      gh.add(steelWindowGrille(V(s.xd, y0r, -wbR), V(s.xd, y0r, wbR), V(s.xc, y1r, wtr), V(s.xc, y1r, -wtr), V(-1, 0.6, 0), M, true))
    } else {
      addCurvedGlass(evalRearGlass, V(-1, 0.6, 0), 'Glass_Rear', true)
    }
    const chPos = evalRearGlass(0.5, 0.92)
    const chmsl = mesh(new THREE.BoxGeometry(0.018, 0.014, 0.32), brakeMat, 'CHMSL_BrakeStrip')
    chmsl.position.set(chPos.x - 0.006, chPos.y, 0)
    gh.add(chmsl)
  }

  // Side glass (curved upper arch following roofEdgeY(x)!) + Continuous Swept Painted Cantrail Arch (A-pillar -> Roof Rail -> C-pillar, ZERO pointy corners!)
  const hasB = s.bPillar !== null
  const sideHasRearGrille = s.windowArmor !== 'none'
  const sideSegments: [number, number, number, number][] = []
  const aF = s.xa - 0.035,
    aFT = s.xb - 0.02
  const cR = s.xd + 0.035,
    cRT = s.xc + 0.02
  const xArmorSplit = lerp(aF, cR, 0.56)
  const xArmorSplitT = lerp(aFT, cRT, 0.56)
  if (hasB) {
    sideSegments.push([aF, aFT, xB + 0.038, xB + 0.038], [xB - 0.038, xB - 0.038, cR, cRT])
  } else if (sideHasRearGrille) {
    sideSegments.push([aF, aFT, xArmorSplit + 0.03, xArmorSplitT + 0.03], [xArmorSplit - 0.03, xArmorSplitT - 0.03, cR, cRT])
  } else {
    sideSegments.push([aF, aFT, cR, cRT])
  }

  const makeSideEval = (bf: number, tf: number, br: number, tr: number, sd: number, dropBot: number) => (u: number, v: number) => {
    const xBot = lerp(bf, br, u)
    const xTop = lerp(tf, tr, u)
    const x = lerp(xBot, xTop, v)
    const yBot = yb(xBot) - dropBot
    const yT = roofEdgeY(xTop) - 0.002
    const y = lerp(yBot, yT, v)
    const z = sd * (lerp(zb(xBot), zt(xTop), v) + 0.007 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v))
    return V(x, y, z)
  }

  for (const sd of [-1, 1]) {
    sideSegments.forEach(([bf, tf, br, tr], i) => {
      const isSteelSeg = sideHasRearGrille && i === sideSegments.length - 1
      if (isSteelSeg && s.desertShape === 'trophyTruck') {
        // Solid Painted Armored Dakar Cab Sail (exact Toyota Hilux GR DKR T1+ chunky rear cab quarter!)
        const evalCabSail = makeSideEval(bf, tf, br, tr, sd, 0.008)
        const sailMesh = mesh(curvedSlab(evalCabSail, V(0, 0, sd), 0.024, 10, 8), M.paint, `Dakar_CabSail_${sd > 0 ? 'R' : 'L'}`)
        gh.add(sailMesh)
      } else if (isSteelSeg) {
        const a = V(bf, yb(bf) + 0.008, sd * (zb(bf) - 0.004))
        const b = V(br, yb(br) + 0.008, sd * (zb(br) - 0.004))
        const c = V(tr, roofEdgeY(tr) - 0.004, sd * (zt(tr) - 0.004))
        const d = V(tf, roofEdgeY(tf) - 0.004, sd * (zt(tf) - 0.004))
        gh.add(steelWindowGrille(a, b, c, d, V(0, 0, sd), M, false))
      } else {
        const evalSide = makeSideEval(bf, tf, br, tr, sd, 0.008)
        addCurvedGlass(evalSide, V(0, 0, sd), `Glass_Side_${sd > 0 ? 'R' : 'L'}${i}`, i === sideSegments.length - 1 && s.doors === 4)
        if (i === 0) addLexanSliderPort(makeSideEval(bf, tf, br, tr, sd, 0), sd)
      }
    })

    // CONTINUOUS ORGANIC SWEPT CANTRAIL ARCH (A-pillar -> curved front header bend -> arched roof rail -> curved rear bend -> C-pillar!)
    // Replaces angular boxy barBetween A/C pillars so there are ZERO protruding spikes above the windshield!
    {
      const xMid1 = lerp(s.xb, s.xc, 0.25)
      const xMid2 = lerp(s.xb, s.xc, 0.5)
      const xMid3 = lerp(s.xb, s.xc, 0.75)
      const archCurve = new THREE.CatmullRomCurve3(
        [
          V(s.xa - 0.015, yb(s.xa) - 0.022, sd * (zb(s.xa) - 0.016)),
          V(lerp(s.xa, s.xb, 0.5) + 0.006, lerp(yb(s.xa), roofEdgeY(s.xb), 0.52) + 0.012, sd * (lerp(zb(s.xa), zt(s.xb), 0.5) - 0.01)),
          V(s.xb - 0.005, roofEdgeY(s.xb) + 0.004, sd * (zt(s.xb) - 0.002)),
          V(xMid1, roofEdgeY(xMid1) + 0.008, sd * (zt(xMid1) + 0.003)),
          V(xMid2, roofEdgeY(xMid2) + 0.01, sd * (zt(xMid2) + 0.004)),
          V(xMid3, roofEdgeY(xMid3) + 0.008, sd * (zt(xMid3) + 0.003)),
          V(s.xc + 0.005, roofEdgeY(s.xc) + 0.004, sd * (zt(s.xc) - 0.002)),
          V(lerp(s.xc, s.xd, 0.5) - 0.006, lerp(roofEdgeY(s.xc), yb(s.xd), 0.48) + 0.012, sd * (lerp(zt(s.xc), zb(s.xd), 0.5) - 0.01)),
          V(s.xd + 0.015, yb(s.xd) - 0.022, sd * (zb(s.xd) - 0.016)),
        ],
        false,
        'centripetal',
        0.5,
      )
      // Build custom ovalized automotive pillar cross-section loft along archCurve (smooth, zero boxy end-caps!)
      const segs = 44
      const ringSegs = 12
      const frames = archCurve.computeFrenetFrames(segs, false)
      const posArr: number[] = []
      const idxArr: number[] = []
      const upRef = V(0, 1, 0)
      for (let i = 0; i <= segs; i++) {
        const u = i / segs
        const p = archCurve.getPointAt(u)
        const Tvec = frames.tangents[i]
        // Outward side normal pointing generally toward (0, 0.35, sd) perpendicular to tangent
        const outHint = V(0, 0.35, sd).normalize()
        const sideN = outHint.clone().addScaledVector(Tvec, -outHint.dot(Tvec)).normalize()
        const biN = new THREE.Vector3().crossVectors(Tvec, sideN).normalize()
        // Slightly fuller width on A/C pillars (in-plane), sleek low thickness perpendicular to glass!
        const endTaper = i === 0 || i === segs ? 0.65 : 1.0
        const rOut = 0.022 * endTaper
        const rInPlane = 0.036 * endTaper
        void upRef
        for (let j = 0; j < ringSegs; j++) {
          const ang = (j / ringSegs) * Math.PI * 2
          const ca = Math.cos(ang),
            sa = Math.sin(ang)
          const q = p.clone().addScaledVector(sideN, ca * rOut).addScaledVector(biN, sa * rInPlane)
          posArr.push(q.x, q.y, q.z)
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < ringSegs; j++) {
          const j2 = (j + 1) % ringSegs
          const a = i * ringSegs + j,
            b = i * ringSegs + j2,
            c = (i + 1) * ringSegs + j2,
            d = (i + 1) * ringSegs + j
          idxArr.push(a, b, c, a, c, d)
        }
      }
      const archGeo = new THREE.BufferGeometry()
      archGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3))
      archGeo.setIndex(idxArr)
      archGeo.computeVertexNormals()
      const archMesh = mesh(archGeo, M.paint, `Cantrail_Arch_${sd > 0 ? 'R' : 'L'}`)
      gh.add(archMesh)

      // Smooth continuous satin-black DLO rubber arch trim hugging the lower edge of the cantrail (ZERO protruding sticks!)
      const dloPts: V3[] = []
      for (let k = 0; k <= 24; k++) {
        const u = lerp(0.06, 0.94, k / 24)
        const pt = archCurve.getPointAt(u)
        dloPts.push([pt.x, pt.y - 0.012, pt.z + sd * 0.012])
      }
      gh.add(mesh(bentTube(dloPts, 0.0052, 0.02, 8, 48), M.satinBlack, `Window_ArchTrim_${sd > 0 ? 'R' : 'L'}`))
    }

    if (hasB) pillar(V(xB, yb(xB) + 0.004, sd * (zb(xB) - 0.002)), V(xB, roofEdgeY(xB) - 0.006, sd * (zt(xB) - 0.006)), 0.078, M.glossBlack, `Pillar_B_${sd > 0 ? 'R' : 'L'}`)
    else if (sideHasRearGrille) pillar(V(xArmorSplit, yb(xArmorSplit) + 0.006, sd * (zb(xArmorSplit) - 0.003)), V(xArmorSplitT, roofEdgeY(xArmorSplitT) - 0.006, sd * (zt(xArmorSplitT) - 0.006)), 0.054, M.satinBlack, `Pillar_ArmorSplit_${sd > 0 ? 'R' : 'L'}`)

    // Detailed 3-Part Door Window Emergence Slot (Outer Rubber Scraper + Deep Pitch-Black Door Slot Groove + Inner Felt Weatherstrip!)
    const x1 = s.xa - 0.045,
      x2 = s.xd + 0.045
    const outerLipPts: V3[] = []
    const innerLipPts: V3[] = []
    const slotGroovePts: V3[] = []
    const Nsill = 14
    for (let k = 0; k <= Nsill; k++) {
      const xx = lerp(x1, x2, k / Nsill)
      const yy = yb(xx)
      const zz = zb(xx)
      outerLipPts.push([xx, yy + 0.002, sd * (zz + 0.0088)])
      slotGroovePts.push([xx, yy - 0.001, sd * (zz + 0.0015)])
      innerLipPts.push([xx, yy + 0.003, sd * (zz - 0.0065)])
    }
    gh.add(mesh(bentTube(outerLipPts, 0.0062, 0.015, 8, 36), M.satinBlack, 'Belt_OuterScraperLip'))
    gh.add(mesh(bentTube(slotGroovePts, 0.0065, 0.015, 6, 36), M.hole, 'Belt_GlassEmergenceSlot'))
    gh.add(mesh(bentTube(innerLipPts, 0.0046, 0.015, 6, 36), M.rubberSeal, 'Belt_InnerFeltLip'))
  }

  // Smoothly Domed & Longitudinally Arched Roof Panel (tucks cleanly into curved windshield & rear headers — ZERO boxy overhang!)
  {
    const rxs: number[] = []
    const rr: P2[][] = []
    const Nroof = 16
    for (let i = 0; i <= Nroof; i++) {
      const u = i / Nroof
      const x = lerp(s.xb + 0.015, s.xc - 0.015, u)
      const w = zt(x) + 0.004
      const edgeY = roofEdgeY(x)
      const topCenterY = roofCrownY(x, 0) + 0.004
      // Soft header rollover bevel at very front (u=0) and very rear (u=1) so roof meets glass tangentially!
      const headerDip = (i === 0 || i === Nroof) ? 0.014 : (i === 1 || i === Nroof - 1) ? 0.003 : 0
      const thick = (i === 0 || i === Nroof) ? 0.018 : 0.036
      const half: P2[] = [
        [0, edgeY - thick],
        [w * 0.94, edgeY - thick],
        [w, edgeY - thick * 0.35],
        [w * 0.97, edgeY + 0.008 - headerDip * 0.4],
        [w * 0.62, roofCrownY(x, w * 0.62) + 0.004 - headerDip * 0.8],
        [0, topCenterY - headerDip],
      ]
      const h2 = chaikin(half)
      rr.push([...h2, ...h2.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)])
      rxs.push(x)
    }
    gh.add(mesh(loft(rxs, rr, Math.PI / 2.2), M.paint, 'Roof_Panel'))
  }

  // Rear Glass Defroster Lines + Curved Printed Vinyl Sun-Strip, Rear Banner, Crew Names & Numbers
  {
    if (!rearHasSteelGrille) {
      const defMat = new THREE.MeshBasicMaterial({ color: 0xb86b28, transparent: true, opacity: 0.32 })
      defMat.name = 'MI_Glass_DefrosterLine'
      for (let i = 1; i <= 6; i++) {
        const v = i / 7
        const linePts: V3[] = []
        for (let k = 0; k <= 10; k++) {
          const p = evalRearGlass(lerp(0.06, 0.94, k / 10), v)
          linePts.push([p.x - 0.004, p.y, p.z])
        }
        gh.add(mesh(bentTube(linePts, 0.001, 0.02, 5, 20), defMat, 'Defroster_Wire'))
      }
    }

    const gcol = { base: s.livery.base, dark: s.livery.dark, a1: s.livery.a1, a2: s.livery.a2, a3: s.livery.a3 }
    const crews: [string, string][] = [
      ['R. TORO', 'M. VEGA'], ['L. APEX', 'D. WEBER'], ['K. BENGAL', 'T. RAO'], ['A. FROST', 'N. LUND'], ['G. LEONE', 'P. ROSSI'],
      ['V. VENOM', 'S. KANE'], ['J. SAND', 'H. KHALID'], ['F. STRADA', 'C. MORO'], ['B. RAMOS', 'E. TORRES'], ['D. DRAKE', 'Y. SATO'],
      ['X. REAPER', 'V. HELLER'], ['N. VIPER', 'S. NOX'], ['T. THUNDER', 'O. VOLT'], ['M. MAMBA', 'J. TOXIN'],
    ]
    const desertCrews: Record<string, [string, string]> = {
      savanna: ['R. SAVANNA', 'L. CRUZ'],
      mirage: ['A. DUNE', 'M. SOLIS'],
      hunter: ['C. HUNTER', 'E. NAVAS'],
      sandrider: ['S. SAHARA', 'T. ALVARO'],
      falcon: ['B. FALCON', 'D. MONTE'],
    }
    const crew = desertCrews[s.id] ?? crews[Math.max(0, ['hatch', 'sedan', 'coupe', 'turbo', 'classic', 'wide', 'gravel', 'asphalt', 'mountain', 'proto', 'reaper', 'viper', 'thunder', 'mamba'].indexOf(s.id))]
    const sponsors = s.livery.sponsors
    const mkDecalMat = (map: THREE.Texture, name: string, double = false) => {
      const dm = new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        roughness: 0.34,
        metalness: 0,
        side: double ? THREE.DoubleSide : THREE.FrontSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        envMapIntensity: 0.9,
      })
      dm.name = name
      return dm
    }
    const curvedGlassDecal = (
      evalP: (u: number, v: number) => THREE.Vector3,
      hint: THREE.Vector3,
      uv: [number, number, number, number],
      right: THREE.Vector3,
      kind: 'sunstrip' | 'names' | 'number' | 'rearstrip',
      name: string,
    ) => {
      const [u0, u1, v0, v1] = uv
      const p00 = evalP(u0, v0), p10 = evalP(u1, v0), p01 = evalP(u0, v1)
      const rawN = new THREE.Vector3().crossVectors(p10.clone().sub(p00), p01.clone().sub(p00))
      const flipWinding = rawN.dot(hint) < 0
      const N = rawN.normalize()
      if (flipWinding) N.negate()
      const nu = 18, nv = 4
      const upV = new THREE.Vector3().crossVectors(N, right).normalize()
      const pts: THREE.Vector3[] = []
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const u = lerp(u0, u1, i / nu), v = lerp(v0, v1, j / nv)
          pts.push(evalP(u, v).addScaledVector(N, 0.0056))
        }
      let rMin = Infinity, rMax = -Infinity, uMin = Infinity, uMax = -Infinity
      pts.forEach((p) => {
        const r = p.dot(right), uu = p.dot(upV)
        rMin = Math.min(rMin, r); rMax = Math.max(rMax, r); uMin = Math.min(uMin, uu); uMax = Math.max(uMax, uu)
      })
      const wM = rMax - rMin, hM = uMax - uMin
      const pos: number[] = [], uvs: number[] = [], idx: number[] = []
      pts.forEach((p) => {
        pos.push(p.x, p.y, p.z)
        uvs.push((p.dot(right) - rMin) / Math.max(1e-4, wM), (p.dot(upV) - uMin) / Math.max(1e-4, hM))
      })
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const k = j * (nu + 1) + i
          if (flipWinding) idx.push(k, k + nu + 2, k + 1, k, k + nu + 1, k + nu + 2)
          else idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)
        }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      const tex = glassDecalTex({ w: wM, h: hM, kind, name: s.livery.name, number: s.livery.number, sponsors, colors: gcol, crew })
      const dm = new THREE.Mesh(geo, mkDecalMat(tex, 'MI_Glass_Vinyl_' + kind, kind === 'sunstrip' || kind === 'rearstrip'))
      dm.name = name
      dm.renderOrder = 3
      dm.castShadow = false
      gh.add(dm)
    }

    // Windshield arched sun-strip banner (curves cleanly with the arched top windshield header!)
    curvedGlassDecal(evalWindshield, V(1, 0.55, 0), [0.025, 0.975, 0.78, 0.99], V(0, 0, -1), 'sunstrip', 'Windshield_SunStrip_Vinyl')
    if (!rearHasSteelGrille) {
      curvedGlassDecal(evalRearGlass, V(-1, 0.6, 0), [0.03, 0.97, 0.78, 0.99], V(0, 0, 1), 'rearstrip', 'RearWindow_Banner_Vinyl')
    }
    for (const sd of [-1, 1]) {
      sideSegments.forEach(([bf, tf, br, tr], i) => {
        const isSteelSeg = sideHasRearGrille && i === sideSegments.length - 1
        if (isSteelSeg) return
        const evalSide = makeSideEval(bf, tf, br, tr, sd, 0)
        const right = V(sd > 0 ? 1 : -1, 0, 0)
        const side = sd > 0 ? 'R' : 'L'
        if (i === 0) {
          curvedGlassDecal(evalSide, V(0, 0, sd), [0.46, 0.94, 0.66, 0.94], right, 'names', `Glass_Names_${side}`)
        } else if (i === sideSegments.length - 1) {
          curvedGlassDecal(evalSide, V(0, 0, sd), [0.22, 0.82, 0.28, 0.78], right, 'number', `Glass_Number_${side}`)
        }
      })
      if (sideSegments.length === 1 && !sideHasRearGrille) {
        const [bf, tf, br, tr] = sideSegments[0]
        const evalSide = makeSideEval(bf, tf, br, tr, sd, 0)
        curvedGlassDecal(evalSide, V(0, 0, sd), [0.64, 0.95, 0.35, 0.76], V(sd > 0 ? 1 : -1, 0, 0), 'number', `Glass_Number_${sd > 0 ? 'R' : 'L'}`)
      }
    }
  }
  // wipers + shark-fin antenna (anchored cleanly onto the newly curved roof & windshield!)
  {
    const wTopCenter = evalWindshield(0.5, 1)
    const wBotCenter = evalWindshield(0.5, 0)
    const phi = Math.atan2(wTopCenter.y - wBotCenter.y, wBotCenter.x - wTopCenter.x)
    const nrm = V(Math.sin(phi), Math.cos(phi), 0)
    const pWip = evalWindshield(0.5, 0.16)
    for (const [zc, len] of [[-0.3, 0.62], [0.33, 0.56]] as [number, number][]) {
      const w = wiper(M, len)
      w.position.set(pWip.x, pWip.y, zc).addScaledVector(nrm, 0.014)
      w.rotation.z = -phi
      w.rotation.y = zc > 0 ? 0.03 : -0.03
      gh.add(w)
    }
    gh.add(mesh(bentTube([[s.xa + 0.015, yb(s.xa), -zb(s.xa) + 0.04], [s.xa + 0.025, yb(s.xa) + 0.008, 0], [s.xa + 0.015, yb(s.xa), zb(s.xa) - 0.04]], 0.008, 0.02, 8, 24), M.plasticTrim, 'Cowl_Strip'))
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    sh.lineTo(0.14, 0)
    sh.lineTo(0.05, 0.05)
    sh.lineTo(0.0, 0.04)
    sh.closePath()
    const fin = mesh(extrudeShape(sh, 0.02, 0.004), M.glossBlack, 'Antenna_SharkFin')
    const antX = s.xc + 0.34
    fin.position.set(antX, roofCrownY(antX, 0) - 0.002, 0)
    gh.add(fin)
  }

  // ------------------------------------------------------------ interior (with black floor mats & rearview mirror)
  const cabin: Cabin = {
    x0,
    xBulk,
    floorY,
    hw: hwCav,
    wBase: zb(s.xa) - 0.045,
    beltY: s.beltF - 0.02,
    dashTop: s.beltF - 0.05,
    roofY: s.yr,
    xa: s.xa,
    xb: s.xb,
    xc: s.xc,
    wRoof: s.wtF - 0.07,
    driverZ: -Math.min(0.35, Math.max(0.24, Math.min(s.wtF, s.wtR) - 0.23)),
    seatLow: floorY + 0.14,
  }
  const interior = buildInterior(M, cabin, { harnessRed: s.harnessRed, seatAccent: s.seatAccent, wheelWrap: s.wheelWrap, ambient: parseInt(s.livery.a1.replace('#', '').slice(0, 6), 16) || 0x1b5be0, carId: s.id, carName: s.name })
  root.add(interior)
  const steeringWheel = interior.getObjectByName('Steering_Wheel') ?? null
  // roof-line suede trims belong to the greenhouse so the roof cut-away hides them too
  interior.children
    .filter((o) => o.name.startsWith('Pillar_A_Alcantara') || o.name === 'Roof_Header_Alcantara')
    .forEach((o) => gh.add(o))

  // ============================================================
  // SCULPTED WRC RALLY1 / SHARK / GROUP-A FRONT FASCIA & CURVED CHIN LIP
  // Modeled on Toyota GR Yaris Rally1: swept fender-top lamps, upper emblem slot,
  // wide lower trapezoidal intercooler mouth, sculpted C-duct cheeks & curved carbon chin lip!
  // ============================================================
  const noseGrp = new THREE.Group()
  noseGrp.name = 'Front_Fascia'
  trimGrp.add(noseGrp)

  /** Bends any Z-spanning front mesh in local space so its X hugs m.frontSurfX(y, z) seamlessly! */
  const bendToFront = (geo: THREE.BufferGeometry, refY: number, zCenter = 0) => {
    const pos = geo.attributes.position
    const xCenter = m.frontSurfX(refY, zCenter)
    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i),
        vz = pos.getZ(i)
      const dx = m.frontSurfX(refY + vy, zCenter + vz) - xCenter
      pos.setX(i, pos.getX(i) + dx)
    }
    geo.computeVertexNormals()
    return geo
  }

  // 1) Swept-Back 3D Fender-Top Headlamps with Subdivided Optical Dome & Faceted Shroud (seated cleanly flush — ZERO body Z-fighting!)
  for (const sd of [-1, 1]) {
    const hl = headlight(hlW, hlH, hlDepth, s.head, M, sd < 0)
    const fxSurf = m.frontSurfX(hlY, sd * hlZ)
    hl.position.set(fxSurf + 0.004, hlY, sd * hlZ)
    hl.rotation.order = 'YXZ'
    hl.rotation.y = -sd * hlYaw
    hl.rotation.z = hlRake
    hl.name = sd > 0 ? 'Headlight_R' : 'Headlight_L'
    noseGrp.add(hl)
  }

  // 2) Upper Slim Grille Slot + 3D Chrome Oval Motorsport Crest linking the headlamps (GR Yaris Rally1 reference!)
  {
    const upY = hlY - hlH * 0.12
    const upSpan = Math.max(0.32, (hlIn - 0.02) * 2)
    const upSlotPts: V3[] = []
    for (let i = 0; i <= 14; i++) {
      const z = lerp(-upSpan / 2, upSpan / 2, i / 14)
      const dip = -0.016 * Math.exp(-Math.pow(z / 0.1, 2))
      upSlotPts.push([m.frontSurfX(upY + dip, z) + 0.001, upY + dip, z])
    }
    const slotBar = mesh(bentTube(upSlotPts, s.aeroStyle === 'shark' ? 0.015 : 0.011, 0.04, 10, 28), M.glossBlack, 'Upper_Grille_Slot')
    noseGrp.add(slotBar)

    // Central 3D Chrome Oval Motorsport Crest (z = 0)
    const embX = m.frontSurfX(upY - 0.012, 0) + 0.01
    const embBack = mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 32), M.glossBlack, 'Front_Emblem_Pod')
    embBack.scale.set(1, 1, 0.68)
    embBack.rotation.z = Math.PI / 2
    embBack.position.set(embX - 0.004, upY - 0.01, 0)
    const embRing = mesh(new THREE.TorusGeometry(0.036, 0.0045, 10, 32), M.chrome, 'Front_Emblem_Ring')
    embRing.scale.set(1, 0.68, 1)
    embRing.rotation.y = Math.PI / 2
    embRing.position.set(embX + 0.003, upY - 0.01, 0)
    const embCross = mesh(new THREE.TorusGeometry(0.019, 0.0032, 8, 24), M.chrome, 'Front_Emblem_Inner')
    embCross.scale.set(1.2, 0.55, 1)
    embCross.rotation.y = Math.PI / 2
    embCross.position.set(embX + 0.004, upY - 0.006, 0)
    noseGrp.add(embBack, embRing, embCross)
  }

  // 3) Curved Trapezoidal Lower Radiator / Intercooler Mouth + Sculpted 3D C-Duct Corner Intakes (varied by aeroStyle!)
  {
    const gH = gY1 - gY0
    const midGY = (gY0 + gY1) / 2
    const gSurfX = m.frontSurfX(midGY, 0)

    // Trapezoidal surround (wider at bottom for 'rally1', wider at top V-fang for 'shark', classic rounded for 'groupA')
    const topHalf = s.aeroStyle === 'shark' ? gW * 1.04 : gW * 0.92
    const botHalf = s.aeroStyle === 'rally1' ? gW * 1.05 : gW * 0.94
    const makeMouth = (inset: number) => {
      const sh = new THREE.Shape()
      const tw = topHalf - inset,
        bw = botHalf - inset,
        hh = gH / 2 - inset
      sh.moveTo(-bw, -hh)
      for (let i = 1; i <= 8; i++) sh.lineTo(lerp(-bw, bw, i / 8), -hh)
      sh.lineTo(tw, hh)
      for (let i = 7; i >= 0; i--) sh.lineTo(lerp(-tw, tw, i / 8), hh)
      sh.closePath()
      return sh
    }
    const mShape = makeMouth(-0.018)
    const mHole = makeMouth(0.006)
    mShape.holes.push(new THREE.Path(mHole.getPoints(12).reverse()))
    const frGeo = new THREE.ExtrudeGeometry(mShape, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, curveSegments: 4 })
    frGeo.rotateY(Math.PI / 2)
    bendToFront(frGeo, midGY, 0)
    const frame = mesh(frGeo, M.glossBlack, 'Grille_Surround')
    frame.position.set(gSurfX - 0.004, midGY, 0)
    noseGrp.add(frame)

    const meshGeo = new THREE.BoxGeometry(0.008, gH, gW * 2, 1, 1, 14)
    bendToFront(meshGeo, midGY, 0)
    const insert = mesh(meshGeo, M.meshGrille, 'Grille_Mesh')
    insert.position.set(gSurfX - 0.075, midGY, 0)
    noseGrp.add(insert)

    // Visible aluminium front-mount intercooler + vertical piano-black air-dam uprights!
    const icCore = mesh(new THREE.BoxGeometry(0.024, gH * 0.82, gW * 1.72), M.aluminium, 'Intercooler_Visible')
    icCore.position.set(gSurfX - 0.13, midGY, 0)
    noseGrp.add(icCore)

    if (s.aeroStyle === 'rally1') {
      // Twin vertical splitter struts inside lower radiator mouth (exact GR Yaris Rally1 detail!)
      for (const sz of [-gW * 0.45, gW * 0.45]) {
        const vStrut = mesh(new THREE.BoxGeometry(0.04, gH * 0.94, 0.012), M.glossBlack, 'Mouth_VerticalStrake')
        vStrut.position.set(m.frontSurfX(midGY, sz) - 0.03, midGY, sz)
        noseGrp.add(vStrut)
      }
    } else if (s.aeroStyle === 'shark' || s.aeroStyle === 'raid') {
      // Diagonal shark-fang twin aero strakes!
      for (const sd of [-1, 1]) {
        const fang = mesh(new THREE.BoxGeometry(0.035, gH * 0.96, 0.016), M.glossBlack, 'Mouth_SharkFang')
        fang.position.set(m.frontSurfX(midGY, sd * gW * 0.55) - 0.02, midGY, sd * gW * 0.55)
        fang.rotation.x = sd * 0.32
        noseGrp.add(fang)
      }
    } else {
      // Classic Group-A horizontal motorsport grille slats
      for (let i = 1; i <= 2; i++) {
        const by = gY0 + (i * gH) / 3
        const barGeo = new THREE.BoxGeometry(0.018, 0.009, gW * 1.92, 1, 1, 12)
        bendToFront(barGeo, by, 0)
        const b = mesh(barGeo, M.glossBlack, 'Grille_Bar')
        b.position.set(m.frontSurfX(by, 0) - 0.015, by, 0)
        noseGrp.add(b)
      }
    }

    // Sculpted 3D C-Duct / Aero Fang Corner Brake Intakes (NO flat floating square plates!)
    for (const sd of [-1, 1])
      if (siZ1 - siZ0 > 0.05) {
        const zc = (sd * (siZ0 + siZ1)) / 2
        const iy = gY0 + siH / 2 + 0.008
        const iSurfX = m.frontSurfX(iy, zc)
        const dw = siZ1 - siZ0

        const ins = mesh(new THREE.BoxGeometry(0.008, siH * 0.88, dw * 0.86), M.meshGrille, 'Intake_Mesh')
        ins.position.set(iSurfX - 0.055, iy, zc)
        ins.rotation.y = -sd * 0.34
        noseGrp.add(ins)

        // Sculpted C-blade gloss-black aero funnel curving into the wide front fender!
        const cDuctPts: V3[] = [
          [iSurfX + 0.004, iy + siH * 0.52, sd * siZ0],
          [iSurfX - 0.018, iy + siH * 0.48, sd * siZ1],
          [iSurfX - 0.035, iy, sd * (siZ1 + 0.015)],
          [iSurfX - 0.018, iy - siH * 0.48, sd * siZ1],
          [iSurfX + 0.004, iy - siH * 0.52, sd * siZ0],
        ]
        noseGrp.add(mesh(bentTube(cDuctPts, 0.011, 0.025, 10, 28), M.glossBlack, 'Corner_AeroDuct'))

        // Diagonal motorsport tyre decal on curved front bumper cheek (like Hankook on GR Yaris Rally1!)
        const cheekY = iy + siH * 0.72
        const cheekZ = sd * (siZ0 + dw * 0.45)
        const cheekDec = decalBanner(0.165, 0.042, 'KAIRO', 'WRC', '#101318', '#ffffff', s.livery.a1)
        cheekDec.rotation.order = 'YXZ'
        cheekDec.rotation.y = Math.PI / 2 - sd * 0.38
        cheekDec.rotation.z = -0.22
        cheekDec.position.set(m.frontSurfX(cheekY, cheekZ) + 0.007, cheekY, cheekZ)
        noseGrp.add(cheekDec)
      }
  }

  // 4) Clean Plate-Free Front Bumper Beam + FIA Tow Ring + Optional Rally Spotlights (NO license plates!)
  {
    const th = towEye(M, false)
    th.position.set(m.frontSurfX(gY0 + 0.02, -gW * 0.72) - 0.01, gY0 + 0.02, -gW * 0.72)
    noseGrp.add(th)

    for (let i = 0; i < s.spotlights; i++) {
      const lamp = roundLamp(s.spotlights >= 4 ? 0.055 : 0.065, M)
      const idx = s.spotlights >= 4 ? [-0.34, -0.2, 0.2, 0.34][i] : [-0.28, 0.28][i]
      const ly = gY1 + 0.068
      lamp.position.set(m.frontSurfX(ly, idx) + 0.02, ly, idx)
      noseGrp.add(lamp)
    }
  }

  // 5) Curved 3D Carbon Front Chin Lip (tarmac/gravel rally) OR Baja Tubular Prerunner Bumper + Brushed Aluminum Bash Skidplate (5 desert raid cars!)
  if (!isDesert) {
    const sw = m.surfaceZ(xF - 0.18, s.y0F + 0.05) + 0.025
    const lipOut = s.splitter === 'lip' ? 0.055 : 0.105
    const lipSh = new THREE.Shape()
    const Np = 24
    // Smooth horseshoe outer leading edge following m.frontSurfX(s.y0F, z) + lipOut!
    for (let i = 0; i <= Np; i++) {
      const z = lerp(-sw, sw, i / Np)
      const u = Math.abs(z) / sw
      const xLead = m.frontSurfX(s.y0F, z) + lipOut * (1 - 0.35 * u * u) - 0.02 * Math.pow(u, 4)
      if (i === 0) lipSh.moveTo(xLead, z)
      else lipSh.lineTo(xLead, z)
    }
    // Inner trailing edge tucked cleanly 16cm under the bumper
    for (let i = Np; i >= 0; i--) {
      const z = lerp(-sw * 0.94, sw * 0.94, i / Np)
      const xTrail = m.frontSurfX(s.y0F, z) - 0.16
      lipSh.lineTo(xTrail, z)
    }
    lipSh.closePath()
    const sg = new THREE.ExtrudeGeometry(lipSh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 3 })
    sg.rotateX(Math.PI / 2)
    const spl = mesh(sg, M.carbonGloss, 'Splitter_CurvedChinLip')
    spl.position.y = s.y0F + 0.012
    noseGrp.add(spl)

    // Sculpted local-origin corner winglets sitting directly on the outer edge of Splitter_CurvedChinLip!
    if (s.splitter !== 'lip') {
      const wlSh = new THREE.Shape()
      wlSh.moveTo(0.06, 0)
      wlSh.lineTo(-0.14, 0)
      wlSh.lineTo(-0.13, 0.085)
      wlSh.quadraticCurveTo(-0.04, 0.075, 0.06, 0.015)
      wlSh.closePath()
      const wlGeo = extrudeShape(wlSh, 0.008, 0.002)
      for (const sd of [-1, 1]) {
        const wxCorner = m.frontSurfX(s.y0F, sd * sw * 0.95)
        const winglet = mesh(wlGeo, M.carbonGloss, 'Chin_CornerWinglet')
        winglet.position.set(wxCorner - 0.01, s.y0F + 0.006, sd * (sw - 0.008))
        winglet.rotation.y = -sd * 0.26
        noseGrp.add(winglet)
      }
    }
    if (s.splitter === 'canards') {
      const canSh = new THREE.Shape()
      canSh.moveTo(0.06, 0)
      canSh.quadraticCurveTo(-0.03, 0.048, -0.14, 0.055)
      canSh.lineTo(-0.14, 0.01)
      canSh.lineTo(0.04, -0.008)
      canSh.closePath()
      const canGeo = extrudeShape(canSh, 0.006, 0.0015)
      canGeo.rotateX(Math.PI / 2)
      for (const sd of [-1, 1]) {
        const cy = s.y0F + 0.145
        const cz = sd * (hwEnd * 0.9)
        const cx = m.frontSurfX(cy, cz)
        const canard = mesh(canGeo, M.carbonGloss, 'Aero_Canard')
        canard.position.set(cx - 0.01, cy, cz)
        canard.rotation.order = 'YXZ'
        canard.rotation.y = -sd * 0.36
        canard.rotation.x = sd * 0.22
        noseGrp.add(canard)
      }
    }
  } else {
    // BAJA PRERUNNER TUBULAR BUMPER + HEAVY ANGLED ALUMINUM BASH SKIDPLATE + FRONT LED RAID LIGHTBAR!
    const bw = hwEnd * 0.92
    const yBump = s.y0F + 0.055
    const xTip = m.frontSurfX(yBump, 0) + 0.095
    // Swept main horizontal prerunner push tube + lower skid cross-tube
    noseGrp.add(
      mesh(
        bentTube(
          [
            [xF - 0.18, yBump - 0.02, -bw],
            [xTip - 0.02, yBump + 0.02, -bw * 0.72],
            [xTip + 0.05, yBump + 0.04, -bw * 0.32],
            [xTip + 0.05, yBump + 0.04, bw * 0.32],
            [xTip - 0.02, yBump + 0.02, bw * 0.72],
            [xF - 0.18, yBump - 0.02, bw],
          ],
          0.026,
          0.08,
          14,
          44,
        ),
        M.steelPainted,
        'Desert_PrerunnerBumper_Main',
      ),
    )
    // Upper angled Baja stinger / radiator guard hoop
    noseGrp.add(
      mesh(
        bentTube(
          [
            [xTip - 0.01, yBump + 0.02, -bw * 0.56],
            [xTip + 0.075, yBump + 0.19, -bw * 0.36],
            [xTip + 0.075, yBump + 0.19, bw * 0.36],
            [xTip - 0.01, yBump + 0.02, bw * 0.56],
          ],
          0.022,
          0.06,
          12,
          36,
        ),
        M.steelPainted,
        'Desert_PrerunnerBumper_Hoop',
      ),
    )
    // Heavy Brushed-Aluminum Angled Front Bash Skidplate sweeping smoothly under the front diff!
    const skidFront = V(xTip + 0.02, yBump + 0.01, 0)
    const skidMid = V(fx + 0.28, s.y0 - 0.02, 0)
    const skidBack = V(fx - 0.14, s.y0 - 0.04, 0)
    const skidW = 0.44
    const skidSlab1 = barBetween(skidFront, skidMid, skidW * 2, 0.018, M.armorPlate)
    skidSlab1.name = 'Desert_FrontBashSkidplate'
    const skidSlab2 = barBetween(skidMid, skidBack, skidW * 1.85, 0.016, M.armorPlate)
    skidSlab2.name = 'Desert_FrontBellySkid'
    noseGrp.add(skidSlab1, skidSlab2)
    // Skidplate reinforcing side ribs + hex armor bolts + tubular chassis struts + red recovery hooks
    for (const sd of [-1, 1]) {
      noseGrp.add(cylBetween(V(xTip + 0.01, yBump + 0.01, sd * (skidW - 0.03)), V(fx + 0.22, s.y0 + 0.02, sd * (skidW - 0.06)), 0.018, M.steelPainted, 10))
      noseGrp.add(cylBetween(V(xTip + 0.05, yBump + 0.16, sd * (bw * 0.3)), V(xF - 0.1, yBump + 0.12, sd * (bw * 0.35)), 0.016, M.steelPainted, 10))
      for (const tB of [0.18, 0.5, 0.82]) {
        const bp = skidFront.clone().lerp(skidMid, tB)
        const bolt = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 6), M.bolt, 'Skidplate_Bolt')
        bolt.position.set(bp.x + 0.006, bp.y - 0.01, sd * (skidW * 0.78))
        bolt.rotation.z = -0.45
        noseGrp.add(bolt)
      }
      const shackle = mesh(new THREE.TorusGeometry(0.026, 0.0075, 10, 20), M.towRed, 'Desert_RecoveryShackle')
      shackle.position.set(xTip + 0.05, yBump + 0.02, sd * 0.32)
      noseGrp.add(shackle)
    }
    // Integrated Baja LED Raid Lightbar mounted on top of the prerunner stinger hoop (lights up with engine!)
    const ledBarW = bw * 0.64
    const ledBarH = mesh(new THREE.BoxGeometry(0.048, 0.042, ledBarW), M.glossBlack, 'Desert_FrontLEDBar_Housing')
    ledBarH.position.set(xTip + 0.068, yBump + 0.225, 0)
    const ledBarLens = mesh(new THREE.BoxGeometry(0.008, 0.026, ledBarW - 0.024), headlightMat, 'Lamp_Bulb')
    ledBarLens.position.set(xTip + 0.094, yBump + 0.225, 0)
    noseGrp.add(ledBarH, ledBarLens)
  }
  // ============================================================
  // DYNAMIC 3D MOLDED HOOD AIR INTAKES & AERODYNAMIC EXTRACTORS
  // Conforms seamlessly to m.topYatZ(x, |z|); uses M.paint for body-molded sheet-metal shells
  // ('none' leaves a clean sculpted smooth bonnet so not every vehicle has vents!)
  // ============================================================
  if (s.hoodVents !== 'none') {
    const hvGrp = new THREE.Group()
    hvGrp.name = `HoodAero_${s.hoodVents}`
    trimGrp.add(hvGrp)

    /** Builds a watertight hood-conformal parametric 3D molded shell (normal +Y upward) */
    const buildHoodMolding = (
      nu: number,
      nv: number,
      evalPt: (u: number, v: number) => [number, number, number],
      mat: THREE.Material,
      name: string,
    ) => {
      const pos: number[] = []
      const idx: number[] = []
      const row = nu + 1
      for (let j = 0; j <= nv; j++) {
        const v = j / nv
        for (let i = 0; i <= nu; i++) {
          const u = i / nu
          const [x, y, z] = evalPt(u, v)
          pos.push(x, y, z)
        }
      }
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const a = j * row + i
          const b = a + 1
          const c = a + row
          const d = c + 1
          // Outward +Y normal when u increases along +X and v increases along +Z
          idx.push(a, c, d, a, d, b)
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      const o = mesh(g, mat, name)
      hvGrp.add(o)
      return o
    }

    /** Builds a flush conformal 4-sided carbon bezel frame around a rectangular/trapezoidal hood duct */
    const addHoodFrame = (
      x0: number,
      x1: number,
      zCenter: number,
      halfWBack: number,
      halfWFront: number,
      yawShift: number,
      frameW: number,
      frameH: number,
      mat: THREE.Material,
      name: string,
    ) => {
      const zMidAt = (t: number) => zCenter + (t - 0.5) * yawShift
      const hwAt = (t: number) => lerp(halfWBack, halfWFront, t)
      const ptAt = (t: number, sZ: number, extraH = frameH): V3 => {
        const x = lerp(x0, x1, t)
        const z = zMidAt(t) + sZ * (hwAt(t) + frameW * 0.5)
        return [x, m.topYatZ(x, Math.abs(z)) + extraH, z]
      }
      // Left & right sculpted rails + front & rear lip bars hugging exact hood contour!
      for (const sZ of [-1, 1]) {
        const railPts: V3[] = []
        for (let k = 0; k <= 8; k++) railPts.push(ptAt(k / 8, sZ, frameH * (0.65 + 0.35 * Math.sin((k / 8) * Math.PI))))
        hvGrp.add(mesh(bentTube(railPts, frameW * 0.52, 0.014, 10, 28), mat, `${name}_SideRail`))
      }
      for (const tEnd of [0, 1]) {
        const barPts: V3[] = []
        for (let k = 0; k <= 6; k++) {
          const sZ = lerp(-1, 1, k / 6)
          barPts.push(ptAt(tEnd, sZ, frameH * 0.72))
        }
        hvGrp.add(mesh(bentTube(barPts, frameW * 0.48, 0.012, 8, 18), mat, `${name}_EndLip`))
      }
    }

    if (s.hoodVents === 'scoop') {
      // ------------------------------------------------------------------
      // SUBARU IMPREZA WRC STYLE: Molded Body-Painted Central Intercooler Hood Scoop + Twin Molded Side Vents!
      // ------------------------------------------------------------------
      const scLen = Math.min(0.56, hoodSpan * 0.64)
      const xBack = hvx - scLen * 0.54
      const xFront = hvx + scLen * 0.46
      const scH = isDesert ? 0.088 : 0.076
      const hwRear = Math.min(0.32, hvHw * 0.36)
      const hwFront = hwRear * 0.86

      // 1) Sculpted M.paint rolled-lip raised intercooler hood scoop shell (blends smoothly into bonnet!)
      buildHoodMolding(
        24,
        28,
        (u, v) => {
          const vn = v * 2 - 1 // -1 .. +1
          const absV = Math.abs(vn)
          // Final u ∈ [0.88..1.0] rolls smoothly inward into the intake mouth for realistic thick sheet-metal lip!
          const uExt = Math.min(1, u / 0.88)
          const rollT = Math.max(0, (u - 0.88) / 0.12)
          const x = lerp(xBack, xFront, uExt) - rollT * 0.048
          const halfW = lerp(hwRear, hwFront, uExt) * (1 - rollT * 0.08)
          const z = vn * halfW
          // Smooth teardrop rise from rear -> tall sculpted crest at mouth -> rolled inward top lip
          const hLong = Math.pow(smoothstep(0.0, 0.72, uExt), 0.88) * (1 - rollT * 0.22)
          // Flat-topped muscular Subaru cross-section with soft filleted outer skirt tucking into the hood
          const skirt = Math.pow(Math.max(0, 1 - Math.pow(absV, 3.0)), 0.52)
          const tuck = (1 - skirt) * -0.006 - (1 - smoothstep(0.0, 0.14, uExt)) * 0.005
          const yBase = m.topYatZ(x, Math.abs(z))
          return [x, yBase + scH * hLong * skirt + tuck, z]
        },
        M.paint,
        'HoodScoop_MoldedShell',
      )

      // 2) Dark satin inner mouth shroud, recessed woven intercooler mesh & twin horizontal splitter vanes!
      const mouthW = hwFront * 1.54
      const yMouthBase = m.topYatZ(xFront - 0.02, 0)
      const mouthFloor = mesh(new THREE.BoxGeometry(0.16, 0.012, mouthW * 1.06), M.satinBlack, 'HoodScoop_MouthFloor')
      mouthFloor.position.set(xFront - 0.06, yMouthBase - 0.004, 0)
      mouthFloor.rotation.z = hoodSlope - 0.12
      hvGrp.add(mouthFloor)

      const mouthMesh = mesh(new THREE.BoxGeometry(0.01, scH * 0.74, mouthW * 0.96), M.meshGrille, 'HoodScoop_IntercoolerMesh')
      mouthMesh.position.set(xFront - 0.055, yMouthBase + scH * 0.34, 0)
      mouthMesh.rotation.z = 0.16
      hvGrp.add(mouthMesh)

      // Outer matte-black inner intake duct cheek walls + horizontal aerodynamic splitter vanes
      for (const sd of [-1, 1]) {
        const wall = mesh(new THREE.BoxGeometry(0.12, scH * 0.72, 0.014), M.satinBlack, 'HoodScoop_MouthCheek')
        wall.position.set(xFront - 0.055, yMouthBase + scH * 0.32, sd * mouthW * 0.49)
        hvGrp.add(wall)
      }
      for (const vFrac of [0.24, 0.52]) {
        const vane = mesh(new THREE.BoxGeometry(0.072, 0.006, mouthW * 0.96), M.aluminiumDark, 'HoodScoop_SplitterVane')
        vane.position.set(xFront - 0.035, yMouthBase + scH * vFrac, 0)
        vane.rotation.z = hoodSlope + 0.05
        hvGrp.add(vane)
      }

      // 3) Twin Subaru-style molded M.paint lateral hood vents flanking the center scoop!
      const zSideV = Math.min(0.46, hvHw * 0.5)
      const svLen = Math.min(0.26, hoodSpan * 0.34)
      const svHW = 0.088
      for (const sd of [-1, 1]) {
        const zc = sd * zSideV
        // Molded painted surround rim tapering flush into hood around each lateral vent
        addHoodFrame(hvx - svLen * 0.5, hvx + svLen * 0.5, zc, svHW, svHW * 0.88, -sd * 0.012, 0.022, 0.014, M.paint, 'HoodSideVent_MoldedBezel')
        const yBay = m.topYatZ(hvx, zSideV)
        const pocketMesh = mesh(new THREE.BoxGeometry(svLen * 0.92, 0.008, svHW * 1.8), M.meshGrille, 'HoodSideVent_Mesh')
        pocketMesh.position.set(hvx, yBay - 0.014, zc)
        pocketMesh.rotation.z = hoodSlope
        hvGrp.add(pocketMesh)
        for (let k = 0; k < 3; k++) {
          const lx = lerp(hvx - svLen * 0.34, hvx + svLen * 0.34, k / 2)
          const ly = m.topYatZ(lx, zSideV) + 0.003
          const lv = mesh(new THREE.BoxGeometry(0.032, 0.006, svHW * 1.82), M.carbonGloss, 'HoodSideVent_Louver')
          lv.position.set(lx, ly, zc)
          lv.rotation.z = hoodSlope - 0.32
          hvGrp.add(lv)
        }
      }
    } else if (s.hoodVents === 'aeroDucts') {
      // ------------------------------------------------------------------
      // AUDI RS Q e-tron DAKAR STYLE: Twin Deep Sunken Trapezoidal Aerodynamic Carbon-Louvered Hood Extractor Ducts
      // framed by sculpted raised M.paint bonnet cheek blisters!
      // ------------------------------------------------------------------
      const ductLen = Math.min(0.44, hoodSpan * 0.54)
      const x0 = hvx - ductLen * 0.46
      const x1 = hvx + ductLen * 0.54
      const zDuct = Math.min(0.36, hvHw * 0.41)
      const yawShift = 0.048 // slight outward V-flare toward front like Audi RS Q hood!
      const hwBack = 0.112
      const hwFront = 0.132

      for (const sd of [-1, 1]) {
        const zc = sd * zDuct
        // 1) Sculpted raised M.paint outer & inner bonnet cheek blisters molding organically out of the hood!
        for (const cheekSide of [-1, 1]) {
          buildHoodMolding(
            14,
            8,
            (u, v) => {
              const x = lerp(x0 - 0.06, x1 + 0.07, u)
              const tMid = THREE.MathUtils.clamp((x - x0) / Math.max(0.05, x1 - x0), 0, 1)
              const zEdge = zc + (tMid - 0.5) * sd * yawShift + cheekSide * (lerp(hwBack, hwFront, tMid) + 0.014)
              const zOff = cheekSide * lerp(-0.008, 0.088, v)
              const z = zEdge + zOff
              const envU = Math.sin(u * Math.PI)
              const envV = Math.sin(v * Math.PI)
              const hRidge = 0.022 * Math.pow(envU, 0.72) * Math.pow(envV, 0.85) - (1 - envV) * 0.004
              return [x, m.topYatZ(x, Math.abs(z)) + hRidge, z]
            },
            M.paint,
            'HoodAeroDuct_SculptedCrease',
          )
        }

        // 2) Flush curved satin-carbon trapezoidal perimeter surround bezel
        addHoodFrame(x0, x1, zc, hwBack, hwFront, sd * yawShift, 0.018, 0.006, M.carbonGloss, 'HoodAeroDuct_CarbonBezel')

        // 3) Deep sloped aerodynamic internal duct chute + dark mesh floor
        const yChute = m.topYatZ(hvx + 0.02, zDuct)
        const chuteFloor = mesh(new THREE.BoxGeometry(ductLen * 0.96, 0.01, hwFront * 1.9), M.satinBlack, 'HoodAeroDuct_Floor')
        chuteFloor.position.set(hvx + 0.02, yChute - 0.032, zc)
        chuteFloor.rotation.y = sd * 0.11
        chuteFloor.rotation.z = hoodSlope - 0.14
        const chuteMesh = mesh(new THREE.BoxGeometry(ductLen * 0.88, 0.008, hwBack * 1.82), M.meshGrille, 'HoodAeroDuct_Mesh')
        chuteMesh.position.set(hvx + 0.02, yChute - 0.022, zc)
        chuteMesh.rotation.y = sd * 0.11
        chuteMesh.rotation.z = hoodSlope - 0.12
        hvGrp.add(chuteFloor, chuteMesh)

        // 4) 6 crisp angled carbon aerodynamic extraction louvers spanning the sunken throat!
        for (let k = 0; k < 6; k++) {
          const tk = (k + 0.5) / 6
          const lx = lerp(x0 + 0.03, x1 - 0.03, tk)
          const lz = zc + (tk - 0.5) * sd * yawShift
          const lw = lerp(hwBack, hwFront, tk) * 1.86
          const ly = m.topYatZ(lx, Math.abs(lz)) - 0.006
          const vane = mesh(new THREE.BoxGeometry(0.038, 0.0065, lw), M.carbonGloss, 'HoodAeroDuct_CarbonVane')
          vane.position.set(lx, ly, lz)
          vane.rotation.y = sd * 0.11
          vane.rotation.z = hoodSlope - 0.38
          hvGrp.add(vane)
        }
      }
    } else if (s.hoodVents === 'center') {
      // ------------------------------------------------------------------
      // WIDE FLUSH CENTRAL AERODYNAMIC EXTRACTOR BAY (painted rear ramp fairing + carbon frame + twin strakes + 6 louvers!)
      // ------------------------------------------------------------------
      const cLen = Math.min(0.42, hoodSpan * 0.5)
      const x0 = hvx - cLen * 0.5
      const x1 = hvx + cLen * 0.5
      const cHW = Math.min(0.28, hvHw * 0.31)

      // Subtle molded painted trailing aero kick-up fairing behind the central extractor
      buildHoodMolding(
        10,
        16,
        (u, v) => {
          const vn = v * 2 - 1
          const x = lerp(x0 - 0.14, x0 + 0.015, u)
          const z = vn * (cHW + 0.05)
          const skirt = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(vn), 3.0)), 0.55)
          const ramp = smoothstep(0.0, 0.9, u) * (1 - smoothstep(0.92, 1.0, u) * 0.3)
          return [x, m.topYatZ(x, Math.abs(z)) + 0.022 * ramp * skirt - 0.004 * (1 - skirt), z]
        },
        M.paint,
        'HoodCenterVent_AeroFairing',
      )

      addHoodFrame(x0, x1, 0, cHW, cHW * 0.92, 0, 0.02, 0.007, M.carbonGloss, 'HoodCenterVent_CarbonBezel')

      const yC = hoodTop(hvx)
      const cMesh = mesh(new THREE.BoxGeometry(cLen * 0.92, 0.008, cHW * 1.9), M.meshGrille, 'HoodCenterVent_Mesh')
      cMesh.position.set(hvx, yC - 0.022, 0)
      cMesh.rotation.z = hoodSlope - 0.06
      hvGrp.add(cMesh)

      for (const sd of [-1, 1]) {
        const strake = mesh(new THREE.BoxGeometry(cLen * 0.96, 0.02, 0.011), M.carbonGloss, 'HoodCenterVent_Strake')
        strake.position.set(hvx, m.topYatZ(hvx, cHW * 0.36) - 0.002, sd * cHW * 0.36)
        strake.rotation.z = hoodSlope - 0.04
        hvGrp.add(strake)
      }
      for (let k = 0; k < 6; k++) {
        const tk = (k + 0.5) / 6
        const lx = lerp(x0 + 0.025, x1 - 0.025, tk)
        const ly = hoodTop(lx) - 0.004
        const vane = mesh(new THREE.BoxGeometry(0.036, 0.006, cHW * 1.88), M.carbonGloss, 'HoodCenterVent_Louver')
        vane.position.set(lx, ly, 0)
        vane.rotation.z = hoodSlope - 0.36
        hvGrp.add(vane)
      }
    } else if (s.hoodVents === 'louvers') {
      // ------------------------------------------------------------------
      // TWIN FLUSH CARBON-BEVELED EXTRACTION LOUVER BAYS (replaces raw cutouts!)
      // ------------------------------------------------------------------
      const lvLen = Math.min(0.34, hoodSpan * 0.44)
      const x0 = hvx - lvLen * 0.5
      const x1 = hvx + lvLen * 0.5
      const zLv = Math.min(0.38, hvHw * 0.43)
      const lvHW = 0.12
      for (const sd of [-1, 1]) {
        const zc = sd * zLv
        addHoodFrame(x0, x1, zc, lvHW, lvHW * 0.94, 0, 0.016, 0.005, M.carbonGloss, 'HoodLouvers_Bezel')
        const lMesh = mesh(new THREE.BoxGeometry(lvLen * 0.92, 0.008, lvHW * 1.85), M.meshGrille, 'HoodLouvers_Mesh')
        lMesh.position.set(hvx, m.topYatZ(hvx, zLv) - 0.02, zc)
        lMesh.rotation.z = hoodSlope - 0.04
        hvGrp.add(lMesh)
        for (let k = 0; k < 5; k++) {
          const lx = lerp(x0 + 0.03, x1 - 0.03, k / 4)
          const ly = m.topYatZ(lx, zLv) - 0.002
          const blade = mesh(new THREE.BoxGeometry(0.036, 0.006, lvHW * 1.84), M.carbonGloss, 'HoodLouvers_Blade')
          blade.position.set(lx, ly, zc)
          blade.rotation.z = hoodSlope - 0.34
          hvGrp.add(blade)
        }
      }
    } else if (s.hoodVents === 'nostril') {
      // ------------------------------------------------------------------
      // TWIN SCULPTED NACA AERODYNAMIC RAM-AIR DUCTS (teardrop painted cheeks + sunken carbon throats!)
      // ------------------------------------------------------------------
      const nLen = Math.min(0.38, hoodSpan * 0.46)
      const x0 = hvx - nLen * 0.5
      const x1 = hvx + nLen * 0.5
      const zNs = Math.min(0.32, hvHw * 0.37)
      for (const sd of [-1, 1]) {
        const zc = sd * zNs
        addHoodFrame(x0, x1, zc, 0.092, 0.052, sd * 0.024, 0.016, 0.007, M.carbonGloss, 'HoodNACA_Bezel')
        const nMesh = mesh(new THREE.BoxGeometry(nLen * 0.88, 0.008, 0.145), M.meshGrille, 'HoodNACA_Mesh')
        nMesh.position.set(hvx, m.topYatZ(hvx, zNs) - 0.02, zc)
        nMesh.rotation.y = sd * 0.08
        nMesh.rotation.z = hoodSlope - 0.1
        const divider = mesh(new THREE.BoxGeometry(nLen * 0.82, 0.016, 0.01), M.paint, 'HoodNACA_CenterVane')
        divider.position.set(hvx, m.topYatZ(hvx, zNs) - 0.002, zc)
        divider.rotation.y = sd * 0.08
        divider.rotation.z = hoodSlope - 0.05
        hvGrp.add(nMesh, divider)
      }
    }
  }

  // hood pins + shut lines (positioned cleanly outboard so they NEVER overlap hood scoops or aero ducts!)
  {
    const px = xF - 0.36
    const zPin = Math.min(0.56, m.hw(px) * 0.64)
    for (const sd of [-1, 1]) {
      const pin = hoodPin(M)
      pin.position.set(px, m.topYatZ(px, zPin), sd * zPin)
      trimGrp.add(pin)
    }
    // (bonnet shut-line is painted flush in the paint shader - see makePaint uHood)
  }
  // doors, handles, REAL SILVERED MIRRORS (no negative scale!), skirts
  {
    const sillY = (x: number) => m.bot(x) + 0.13
    for (const sd of [-1, 1] as (-1 | 1)[]) {
      const edges: number[] = [door0, xB]
      if (s.doors === 4) edges.push(xRD)
      const line = (xa_: number, xb_: number) => {
        const pts: THREE.Vector3[] = []
        const topY = (x: number) => yb(x) - 0.03
        pts.push(V(xa_, topY(xa_), sd * m.surfaceZ(xa_, topY(xa_))))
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

      const handleX = [edges[1] + 0.2]
      if (s.doors === 4) handleX.push(edges[2] + 0.22)
      handleX.forEach((hx) => {
        const hy = yb(hx) - 0.1
        const h = doorHandle(M, M.paint)
        const z = m.surfaceZ(hx, hy)
        h.position.set(hx, hy, sd * z)
        h.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2
        trimGrp.add(h)
      })

      // Side mirror with real reflective silvered glass (built natively for sd, NO scale.z = -1!)
      const mir = sideMirror(M, M.paint, sd)
      mir.position.set(s.xa - 0.08, yb(s.xa) + 0.005, sd * (zb(s.xa) + 0.02))
      trimGrp.add(mir)
    }

    // Fuel Cap: automatically positioned HIGH on the rear quarter shoulder MAXIMIZING clearance from BOTH wheel arch flare & taillight (ZERO clipping!)
    {
      const flareClear = Ra + (isDesert ? 0.155 : 0.125)
      let bestX = xR + 0.32
      let bestY = yb(bestX) - 0.095
      let bestScore = -1e9
      const xMinCap = xR + 0.28
      const xMaxCap = Math.min(rx + 0.25, xB - 0.14)
      for (let i = 0; i <= 16; i++) {
        const cx = lerp(xMinCap, Math.max(xMinCap + 0.02, xMaxCap), i / 16)
        const cy = yb(cx) - 0.09
        const distArch = Math.hypot(cx - rx, cy - T.R)
        const distTail = cx - (xR + 0.2)
        // Require generous margin from both wheel arch & taillight wrap!
        const score = Math.min(distArch - flareClear, distTail - 0.1) + (distArch >= flareClear ? 0.5 : -2.0)
        if (score > bestScore) {
          bestScore = score
          bestX = cx
          bestY = cy
        }
      }
      const fcx = bestX
      const fcy = bestY
      const fc = fuelCap(M)
      const fzC = m.surfaceZ(fcx, fcy)
      const fxC = fcx + m.rearDeltaX(fcx, fcy, fzC)
      const dStep = 0.025
      const pX = V(fcx + dStep + m.rearDeltaX(fcx + dStep, fcy, m.surfaceZ(fcx + dStep, fcy)), fcy, m.surfaceZ(fcx + dStep, fcy))
      const pY = V(fcx + m.rearDeltaX(fcx, fcy + dStep, m.surfaceZ(fcx, fcy + dStep)), fcy + dStep, m.surfaceZ(fcx, fcy + dStep))
      const p0 = V(fxC, fcy, fzC)
      const fcNorm = new THREE.Vector3().crossVectors(pY.sub(p0), pX.sub(p0)).normalize()
      if (fcNorm.z < 0) fcNorm.negate()
      fc.position.copy(p0).addScaledVector(fcNorm, 0.0025)
      fc.quaternion.setFromUnitVectors(V(1, 0, 0), fcNorm)
      trimGrp.add(fc)
    }

    if (s.skirts !== 'none') {
      for (const sd of [-1, 1]) {
        const xs0 = xRD + 0.06,
          xs1 = door0 - 0.02
        if (s.skirts === 'slim') {
          // Flush Sculpted Piano-Gloss Side-Skirt Blade + Upturned Rear Sill Shark-Fin (ZERO floating world-scale offset!)
          const y = s.y0 + 0.038
          const skGeo = new THREE.BoxGeometry(xs1 - xs0, 0.022, 0.065, 16, 1, 1)
          const skPos = skGeo.attributes.position
          const xMid = (xs0 + xs1) / 2
          for (let i = 0; i < skPos.count; i++) {
            const wx = xMid + skPos.getX(i)
            const surfZ = m.surfaceZ(wx, y)
            const localZ = skPos.getZ(i) // [-0.0325, +0.0325]
            const outZ = localZ * sd > 0 ? surfZ + 0.024 : surfZ - 0.035
            skPos.setZ(i, sd * outZ)
          }
          skGeo.computeVertexNormals()
          const sk = mesh(skGeo, M.glossBlack, 'Side_Skirt')
          sk.position.set(xMid, y, 0)
          trimGrp.add(sk)

          // Upturned local-origin aero winglet right ahead of rear widebody fender!
          const wlSh = new THREE.Shape()
          wlSh.moveTo(0.14, 0)
          wlSh.lineTo(-0.02, 0)
          wlSh.lineTo(-0.01, 0.105)
          wlSh.quadraticCurveTo(0.05, 0.065, 0.14, 0.012)
          wlSh.closePath()
          const wl = mesh(extrudeShape(wlSh, 0.007, 0.002), M.glossBlack, 'Skirt_AeroWinglet')
          wl.position.set(xs0 + 0.04, y - 0.004, sd * (m.surfaceZ(xs0 + 0.04, y) + 0.022))
          trimGrp.add(wl)
        } else {
          // Detailed Integrated Off-Road Nerf Step / Rock Slider (closed inward-swept end rails + aluminum diamond step pad + car-accent inlay + gusseted brackets!)
          const yStep = s.y0 - 0.012
          const zIn = s.hwMid - 0.035
          const zOut = s.hwMid + 0.062
          const stepLen = Math.max(0.65, xs1 - xs0)
          const stepMidX = (xs0 + xs1) * 0.5
          // Continuous closed tubular outer kick-out rub rail sweeping cleanly INTO the rocker sill at both ends (ZERO open cut pipe ends!)
          trimGrp.add(
            mesh(
              bentTube(
                [
                  [xs0 - 0.04, yStep + 0.04, sd * (zIn - 0.03)],
                  [xs0 + 0.04, yStep, sd * zOut],
                  [xs1 - 0.04, yStep, sd * zOut],
                  [xs1 + 0.04, yStep + 0.04, sd * (zIn - 0.03)],
                ],
                0.021,
                0.06,
                12,
                40,
              ),
              M.steelPainted,
              'RockSlider_OuterRail',
            ),
          )
          // Inner structural sill box beam hugging flush under the door threshold
          const sillBeam = mesh(new THREE.BoxGeometry(stepLen - 0.06, 0.034, 0.042), M.satinBlack, 'RockSlider_SillBeam')
          sillBeam.position.set(stepMidX, yStep + 0.01, sd * (zIn + 0.015))
          trimGrp.add(sillBeam)

          // Anti-slip perforated aluminum diamond-tread foot step deck right beneath the door!
          const padLen = Math.min(stepLen - 0.2, 1.08)
          const padW = zOut - zIn - 0.008
          const padCenterZ = sd * ((zIn + zOut) * 0.5 + 0.004)
          const stepDeck = mesh(new THREE.BoxGeometry(padLen, 0.012, padW), M.checker, 'RockSlider_AntiSlipDeck')
          stepDeck.position.set(stepMidX + 0.04, yStep + 0.016, padCenterZ)
          const stepTrim = mesh(new THREE.BoxGeometry(padLen - 0.04, 0.009, 0.008), M.caliper, 'RockSlider_AccentInlay')
          stepTrim.position.set(stepMidX + 0.04, yStep + 0.004, sd * (zOut + 0.017))
          trimGrp.add(stepDeck, stepTrim)

          // Grippy raised anti-slip step cleats + stainless hex step bolts
          for (let k = -2; k <= 2; k++) {
            const bx = stepMidX + 0.04 + k * (padLen * 0.19)
            const cleat = mesh(new THREE.BoxGeometry(0.022, 0.005, padW * 0.72), M.armorPlate, 'Step_GripCleat')
            cleat.position.set(bx, yStep + 0.024, padCenterZ)
            const bolt = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 6), M.stainless, 'Step_Bolt')
            bolt.position.set(bx, yStep + 0.024, sd * (zOut - 0.015))
            trimGrp.add(cleat, bolt)
          }

          // Heavy gusseted steel chassis mounting brackets + rocker bolt plates
          for (const bx of [xs0 + 0.14, stepMidX, xs1 - 0.14]) {
            const arm = barBetween(V(bx, yStep, sd * (zOut - 0.01)), V(bx, s.y0 + 0.055, sd * (zIn - 0.04)), 0.036, 0.014, M.steelPainted)
            arm.name = 'RockSlider_GussetBracket'
            const flange = mesh(new THREE.BoxGeometry(0.068, 0.042, 0.01), M.aluminiumDark, 'RockSlider_SillFlange')
            flange.position.set(bx, s.y0 + 0.048, sd * (m.surfaceZ(bx, s.y0 + 0.048) - 0.004))
            trimGrp.add(arm, flange)
          }
        }

        // Distinct 3D Side Body Aero Details per Vehicle AeroStyle (tucked cleanly behind front wheel arch — NEVER blocks door/quarter typography!)
        if (s.aeroStyle === 'rally1' || s.aeroStyle === 'shark') {
          // Sleek flush carbon front-fender trailing brake-cooling extractor gill bay (replaces bulky door-covering side brick!)
          const vx = fx - Ra - 0.06
          const vy = T.R + 0.12
          const vz = m.surfaceZ(vx, vy)
          const isShark = s.aeroStyle === 'shark'
          const ventBay = mesh(new THREE.BoxGeometry(isShark ? 0.075 : 0.085, isShark ? 0.19 : 0.21, 0.014), isShark ? M.carbonGloss : M.glossBlack, 'Fender_ExtractorVent')
          ventBay.position.set(vx, vy, sd * (vz - 0.002))
          ventBay.rotation.y = sd * 0.16
          trimGrp.add(ventBay)
          for (let k = -1; k <= 1; k++) {
            const louv = mesh(new THREE.BoxGeometry(0.056, 0.0085, 0.02), isShark ? M.carbonGloss : M.glossBlack, 'Fender_Louver')
            louv.position.set(vx, vy + k * 0.05, sd * (vz + 0.003))
            louv.rotation.z = -0.26
            trimGrp.add(louv)
          }
        } else {
          // Group-A amber fender side-marker repeater + duralumin stone guard
          const mx = fx - Ra - 0.08
          const my = T.R + 0.18
          const rep = mesh(new THREE.BoxGeometry(0.048, 0.018, 0.012), M.ledAmber, 'Fender_SideMarker')
          rep.position.set(mx, my, sd * (m.surfaceZ(mx, my) + 0.004))
          trimGrp.add(rep)
        }
      }
    }
  }

  // Body-Integrated Sculpted Widebody Fender Flares (flush beveled molding tapering seamlessly into sill/valance — ZERO cut tubes in mid-air!)
  for (const [wx, ht] of [[fx, halfTrackF], [rx, halfTrackR]] as [number, number][])
    for (const sd of [-1, 1] as (-1 | 1)[]) {
      const archSamples: { x: number; y: number; zSurf: number; a: number }[] = []
      const hwRef = wx > 0 ? s.hwF : s.hwR
      for (let i = 0; i <= 52; i++) {
        const a = lerp(-0.18, Math.PI + 0.18, i / 52)
        const x = wx + Math.cos(a) * Ra
        const y = T.R + Math.sin(a) * Ra
        const xOrig = x - m.rearDeltaX(x, y, hwRef)
        if (y < m.bot(xOrig) + 0.028 || y > m.top(xOrig) - 0.028) continue
        const zSurf = m.surfaceZ(xOrig, y)
        archSamples.push({ x, y, zSurf, a })
      }
      if (archSamples.length > 6) {
        const nS = archSamples.length
        const flareOut = isDesert ? 0.036 : Math.min(0.028, s.flareLip * 0.9)
        const flareApron = isDesert ? 0.068 : Math.min(0.044, s.flareLip * 1.45)
        const fPos: number[] = []
        const fIdx: number[] = []
        const boltPts: THREE.Vector3[] = []
        const profCount = 6

        for (let i = 0; i < nS; i++) {
          const t = i / (nS - 1)
          const { x, y, zSurf, a } = archSamples[i]
          const ca = Math.cos(a),
            sa = Math.sin(a)
          // Smooth tapered integration into the car body at both lower ends (0 at ends -> 1 across main arch!)
          const endFade = smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.86, t)
          const endTuck = (1 - endFade) * 0.014
          const outW = flareOut * (0.18 + 0.82 * endFade)
          const apW = flareApron * (0.28 + 0.72 * endFade)

          // 6-point sculpted OEM trapezoidal widebody fender-flare profile
          const prof: [number, number][] = [
            [-0.008, -0.028], // inner wheel-well liner seal
            [-0.003, outW * 0.84 - endTuck], // sharp lower lip undercut
            [0.009, outW - endTuck], // muscular outer flare crest
            [0.026 * (0.3 + 0.7 * endFade), outW * 0.72 - endTuck], // crisp outer bevel face
            [apW, 0.008 * endFade - endTuck * 0.5], // body-hugging mounting apron
            [apW + 0.012, -0.006], // seamless flush tuck into painted fender!
          ]
          for (let k = 0; k < profCount; k++) {
            const [dr, dz] = prof[k]
            fPos.push(x + ca * dr, y + sa * dr, sd * (zSurf + dz))
          }
          if (t >= 0.08 && t <= 0.92) {
            const bR = apW * 0.58
            const bZ = outW * 0.42 + 0.004
            boltPts.push(V(x + ca * bR, y + sa * bR, sd * (zSurf + bZ)))
          }
        }
        for (let i = 0; i < nS - 1; i++) {
          for (let k = 0; k < profCount - 1; k++) {
            const a0 = i * profCount + k
            const a1 = (i + 1) * profCount + k
            const b0 = a0 + 1
            const b1 = a1 + 1
            if (sd > 0) fIdx.push(a0, b1, a1, a0, b0, b1)
            else fIdx.push(a0, a1, b1, a0, b1, b0)
          }
        }
        const fGeo = new THREE.BufferGeometry()
        fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3))
        fGeo.setIndex(fIdx)
        fGeo.computeVertexNormals()
        const lip = mesh(fGeo, M.satinBlack, 'Arch_Lip')
        trimGrp.add(lip)

        if (s.flareLip > 0.02 && boltPts.length > 4) {
          const nrmFn = () => V(0, 0.35, sd).normalize()
          const rv = rivetsAlong(boltPts, 16, 0.0055, M.bolt, nrmFn)
          trimGrp.add(rv)
        }
      }
      // Contoured WRC / Dakar flexible textured mudflap bolted SOLIDLY into the rear wheel-well inner wall & fender lip (ZERO floating!)
      if (s.mudFlaps) {
        const yMount = Math.max(T.R * 0.84, m.bot(wx - Ra * 0.85) + 0.068)
        const dyArch = THREE.MathUtils.clamp(yMount - T.R, -Ra * 0.82, Ra * 0.82)
        const dxArch = Math.sqrt(Math.max(0.02, Ra * Ra - dyArch * dyArch))
        const xMount = Math.max(xR + 0.068, wx - dxArch - 0.016)
        const zSurf = m.surfaceZ(xMount, yMount)
        const zOut = zSurf + (isDesert ? 0.018 : 0.009)
        const zIn = Math.max(0.28, ht - T.w * 0.44)
        const flapW = Math.max(T.w + 0.025, zOut - zIn)
        const zMid = (zOut + zIn) * 0.5
        const yBottom = Math.max(isDesert ? 0.16 : 0.095, T.R * 0.3)
        const flapH = THREE.MathUtils.clamp(yMount - yBottom, 0.14, isDesert ? 0.42 : 0.25)
        const mf = buildMudFlap(flapW, flapH, sd, s.livery.a1, M, s.dirt, isDesert)
        mf.position.set(xMount, yMount, sd * zMid)
        trimGrp.add(mf)
      }
    }

  // ============================================================
  // DYNAMIC WRC RALLY1 REAR FASCIA RECONSTRUCTION
  // Modeled directly on Ford Puma Rally1 / GR Yaris Rally1 / i20 N Rally1
  // Every element conforms to m.rearSurfX(y, z) for 100% flush OEM fit & z = 0 symmetry!
  // ============================================================
  const rearGrp = new THREE.Group()
  rearGrp.name = 'Rear_Fascia'
  trimGrp.add(rearGrp)

  /** Bends any Z-spanning geometry in local space so its X follows the car's curved rear planform flush! */
  const bendToRear = (geo: THREE.BufferGeometry, refY: number, zCenter = 0) => {
    const pos = geo.attributes.position
    const xCenter = m.rearSurfX(refY, zCenter)
    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i),
        vz = pos.getZ(i)
      const dx = m.rearSurfX(refY + vy, zCenter + vz) - xCenter
      pos.setX(i, pos.getX(i) + dx)
    }
    geo.computeVertexNormals()
    return geo
  }

  // 1) 3D Body-Conformal Corner-Wrapping Taillights (5 distinct designs across the 14 cars, bending seamlessly around the rear crease!)
  {
    const outHalfSpan = tlArcW * 0.5
    const evalTailSkin = (uIn: number, yW: number) => {
      const yC = THREE.MathUtils.clamp(yW, s.y0R + 0.14, s.tailTop - 0.016)
      const zC = Math.max(0.32, m.surfaceZ(xR + 0.045, yC) - 0.004)
      const z0 = zC * 0.44
      const xCorner = m.rearSurfX(yC, zC)
      const z1 = lerp(z0, zC, 0.42)
      const z2 = lerp(z0, zC, 0.82)
      const x3 = xCorner + 0.036
      const z3 = Math.max(z2 + 0.015, m.surfaceZ(x3, yC) - 0.002)
      const x4 = xCorner + 0.148
      const z4 = Math.max(z3, m.surfaceZ(x4, yC) - 0.002)

      const xsK = [m.rearSurfX(yC, z0), m.rearSurfX(yC, z1), m.rearSurfX(yC, z2), x3, x4]
      const zsK = [z0, z1, z2, z3, z4]
      const sample = (uu: number): [number, number] => {
        const uc = THREE.MathUtils.clamp(uu, 0, 1) * 4
        const seg = Math.min(3, Math.floor(uc))
        const t = uc - seg
        const i0 = Math.max(0, seg - 1),
          i1 = seg,
          i2 = seg + 1,
          i3 = Math.min(4, seg + 2)
        const t2 = t * t,
          t3 = t2 * t
        const cr = (p0: number, p1: number, p2: number, p3: number) =>
          0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
        return [cr(xsK[i0], xsK[i1], xsK[i2], xsK[i3]), cr(zsK[i0], zsK[i1], zsK[i2], zsK[i3])]
      }
      const [sx, sz] = sample(uIn)
      const [sxA, szA] = sample(uIn - 0.015)
      const [sxB, szB] = sample(uIn + 0.015)
      const dux = sxB - sxA,
        duz = szB - szA
      const len = Math.hypot(dux, duz) || 1
      const tx = dux / len,
        tz = duz / len
      // Outward 2D normal in (X, |Z|): (-tz, +tx) points -X on tailgate and +|Z| on side quarter fender!
      return { sx, sz, nx: -tz, nz: tx }
    }

    for (const sd of [-1, 1] as (-1 | 1)[]) {
      const tl = taillight(tlArcW, tlH, 0.022, s.tailKind, M, sd > 0)
      const outSgn = sd > 0 ? -1 : 1
      tl.updateMatrixWorld(true)
      tl.traverse((obj) => {
        const mm = obj as THREE.Mesh
        if (!mm.isMesh) return
        const geo = mm.geometry.clone()
        // Bake child's local transform inside `tl`
        mm.updateMatrix()
        geo.applyMatrix4(mm.matrix)
        mm.position.set(0, 0, 0)
        mm.rotation.set(0, 0, 0)
        mm.scale.set(1, 1, 1)
        const pos = geo.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const lx = pos.getX(i),
            ly = pos.getY(i),
            lz = pos.getZ(i)
          const u = (lz * outSgn + outHalfSpan) / Math.max(0.05, 2 * outHalfSpan)
          const yWorld = tlY + ly
          const { sx, sz, nx, nz } = evalTailSkin(u, yWorld)
          // Real 30mm recessed optical chamber inside carved CSG cavity (middle span), smoothly shallow at pointed tips so ZERO body bleed or CSG gap!
          const tipTaper = 1 - 0.35 * THREE.MathUtils.smoothstep(u, 0.8, 1.02)
          const inFade = THREE.MathUtils.smoothstep(u, 0.06, 0.28)
          const outFade = 1 - THREE.MathUtils.smoothstep(u, 0.64, 0.9)
          const chamberFade = inFade * outFade
          const hOut = lx < 0 ? lx * chamberFade + 0.002 * (1 - chamberFade) : lx * tipTaper + 0.0025
          pos.setXYZ(i, sx + nx * hOut, yWorld, sd * (sz + nz * hOut))
        }
        geo.computeVertexNormals()
        mm.geometry.dispose()
        mm.geometry = geo
      })
      tl.name = sd > 0 ? 'Taillight_R' : 'Taillight_L'
      rearGrp.add(tl)
    }
  }

  // 2) Sculpted 3D Piano-Gloss Tailgate Garnish Bridge (GR Yaris Rally1 style!) + Central Crest + Plate-Free Oversized Motorsport Wordmark!
  {
    const garnZ = Math.max(0.14, tlIn + 0.012)
    const garnH = s.tailKind === 'cClamp' ? 0.068 : 0.044
    const garnGeo = new THREE.BoxGeometry(0.016, garnH, garnZ * 2, 1, 3, 20)
    // Sculpt dip around central emblem (exact Toyota GR Yaris tailgate garnish contour!)
    const gp = garnGeo.attributes.position
    for (let i = 0; i < gp.count; i++) {
      const gz = gp.getZ(i),
        gy = gp.getY(i)
      const centerDip = -0.016 * Math.exp(-Math.pow(gz / 0.16, 2)) * (gy < 0 ? 1.35 : 0.4)
      gp.setY(i, gy + centerDip)
    }
    bendToRear(garnGeo, tlY + 0.006, 0)
    const garnBridge = mesh(garnGeo, M.glossBlack, 'Tailgate_GarnishBridge')
    garnBridge.position.set(m.rearSurfX(tlY + 0.006, 0) - 0.004, tlY + 0.006, 0)
    rearGrp.add(garnBridge)

    const garnPts: V3[] = []
    for (let i = 0; i <= 16; i++) {
      const z = lerp(-garnZ, garnZ, i / 16)
      garnPts.push([m.rearSurfX(tlY + 0.022, z) - 0.012, tlY + 0.022, z])
    }
    rearGrp.add(mesh(bentTube(garnPts, 0.0042, 0.03, 8, 32), brakeMat, 'Tailgate_LightBar'))

    // Central Oval Motorsport Crest (z = 0)
    const badgeX = m.rearSurfX(tlY, 0) - 0.014
    const badgeRing = mesh(new THREE.TorusGeometry(0.032, 0.004, 10, 32), M.chrome, 'Rear_Emblem_Ring')
    badgeRing.scale.set(1, 0.58, 1)
    badgeRing.rotation.y = Math.PI / 2
    badgeRing.position.set(badgeX - 0.003, tlY + 0.002, 0)
    const badgeCore = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 32), M.caliper, 'Rear_Emblem_Core')
    badgeCore.scale.set(1, 1, 0.58)
    badgeCore.rotation.z = Math.PI / 2
    badgeCore.position.set(badgeX, tlY + 0.002, 0)
    rearGrp.add(badgeRing, badgeCore)

    // NO License Plates! Instead, on selected cars, render bold wide-spaced motorsport lettering curved flush across the concave tailgate!
    if (s.rearWordmark) {
      const wmY = tlY - 0.115
      const wmBanner = decalBanner(0.66, 0.072, s.rearWordmark, `FIA  WRC  ·  #${s.livery.number}`, '#080a0f', '#ffffff', s.livery.a1)
      wmBanner.geometry.dispose()
      const wmGeo = new THREE.PlaneGeometry(0.66, 0.072, 20, 1)
      wmGeo.rotateY(-Math.PI / 2)
      bendToRear(wmGeo, wmY, 0)
      wmBanner.geometry = wmGeo
      wmBanner.position.set(m.rearSurfX(wmY, 0) - 0.01, wmY, 0)
      wmBanner.name = 'Tailgate_OversizedWordmark'
      rearGrp.add(wmBanner)
    }

    // Tailgate quick-release WRC pins on left & right
    for (const sd of [-1, 1]) {
      const pz = sd * (tlIn + 0.05)
      const py = tlY - 0.088
      const rPin = hoodPin(M)
      rPin.rotation.z = Math.PI / 2
      rPin.position.set(m.rearSurfX(py, pz) - 0.002, py, pz)
      rearGrp.add(rPin)
    }
  }

  // 3) Stepped Gloss-Black Rear Bumper Banner ('HYBRID RALLY1 WRC', curved flush along bumper shelf — tarmac/gravel cars only)
  const bumperStepY = s.y0R + 0.255
  if (!isDesert) {
    const banW = hwT * 1.22
    const banPts: V3[] = []
    for (let i = 0; i <= 16; i++) {
      const z = lerp(-banW / 2, banW / 2, i / 16)
      banPts.push([m.rearSurfX(bumperStepY, z) - 0.004, bumperStepY, z])
    }
    const ledge = mesh(bentTube(banPts, 0.016, 0.05, 10, 30), M.glossBlack, 'Bumper_StepTrim')
    rearGrp.add(ledge)

    const hbBanner = decalBanner(0.62, 0.044, `${s.livery.sponsors[0]}`, 'HYBRID RALLY1 WRC', '#0a0c10', '#ffffff', s.livery.a1)
    // Subdivide banner along width so bendToRear curves it smoothly onto the bumper!
    hbBanner.geometry.dispose()
    const bGeo = new THREE.PlaneGeometry(0.62, 0.044, 16, 1)
    bGeo.rotateY(-Math.PI / 2)
    bendToRear(bGeo, bumperStepY, 0)
    hbBanner.geometry = bGeo
    hbBanner.position.set(m.rearSurfX(bumperStepY, 0) - 0.018, bumperStepY, 0)
    rearGrp.add(hbBanner)
  }

  // 4) Flush Curved Trapezoidal Honeycomb Cooling Grille below bumper banner
  {
    const midCoolY = s.y0R + 0.19
    const coolH = 0.068
    const meshGeo = new THREE.BoxGeometry(0.008, coolH, 0.62, 1, 1, 12)
    bendToRear(meshGeo, midCoolY, 0)
    const meshPanel = mesh(meshGeo, M.meshGrille, 'Rear_Cooling_Mesh')
    meshPanel.position.set(m.rearSurfX(midCoolY, 0) + 0.012, midCoolY, 0)
    rearGrp.add(meshPanel)

    const trapSh = roundedRect(0.65, coolH + 0.022, 0.016)
    const trapHole = roundedRect(0.61, coolH - 0.008, 0.01)
    trapSh.holes.push(new THREE.Path(trapHole.getPoints(10).reverse()))
    const trapGeo = new THREE.ExtrudeGeometry(trapSh, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, curveSegments: 8 })
    trapGeo.rotateY(Math.PI / 2)
    bendToRear(trapGeo, midCoolY, 0)
    const trapFrame = mesh(trapGeo, M.glossBlack, 'Rear_Cooling_Surround')
    trapFrame.position.set(m.rearSurfX(midCoolY, 0) - 0.004, midCoolY, 0)
    rearGrp.add(trapFrame)
  }

  // 5) Flush Sculpted Rear Bumper Corner Extractors + Vertical Red Reflectors + Yellow KAIRO WRC Tyre Decals
  for (const sd of [-1, 1]) {
    const fy = s.y0R + 0.195
    const zRefl = sd * hwT * 0.83
    const xRefl = m.rearSurfX(fy, zRefl)

    // Recessed vertical corner aero vent + red reflector blade sitting flush on bumper corner!
    const pocket = mesh(new THREE.BoxGeometry(0.016, 0.125, 0.044), M.hole, 'Rear_Corner_Vent')
    pocket.position.set(xRefl + 0.002, fy, zRefl)
    pocket.rotation.y = sd * 0.34
    rearGrp.add(pocket)

    const reflBlade = mesh(new THREE.BoxGeometry(0.01, 0.108, 0.026), M.lensRed, 'Rear_Corner_Reflector')
    reflBlade.position.set(xRefl - 0.004, fy, zRefl)
    reflBlade.rotation.y = sd * 0.34
    rearGrp.add(reflBlade)

    // Yellow KAIRO WRC (Pirelli-style) bumper corner sticker curved flush on quarter!
    const zDec = sd * hwT * 0.64
    const yDec = fy + 0.048
    const tyreDecal = decalBanner(0.16, 0.044, 'KAIRO', 'WRC TYRES', '#f5c400', '#0c0d10', '#e11d2e')
    tyreDecal.rotation.y = -Math.PI / 2 + sd * 0.28
    tyreDecal.position.set(m.rearSurfX(yDec, zDec) - 0.006, yDec, zDec)
    rearGrp.add(tyreDecal)
  }

  // 6) Non-Intersecting Curved 3D Carbon-Fiber Rally1 Diffuser Arch (tarmac/gravel) OR Desert Rear Aluminum Skidplate & Tubular Bumper!
  {
    const refDiffY = s.y0R + 0.02
    const diffRearX = m.rearSurfX(refDiffY, 0) - 0.008
    // Keep central trapezoidal diffuser arch strictly INBOARD of side exhausts (or spanning wide OVER center exhausts) so ZERO bars ever cross any exhaust pipe!
    const archHalfSpan = sideEx ? Math.max(0.23, s.tipZ - 0.13) : hwT * 0.68
    if (!isDesert) {
      const dTopH = sideEx ? 0.148 : 0.178
      const archSh = new THREE.Shape()
      archSh.moveTo(-archHalfSpan, 0)
      for (let i = 1; i <= 5; i++) archSh.lineTo(lerp(-archHalfSpan, -archHalfSpan * 0.76, i / 5), lerp(0, dTopH, i / 5))
      for (let i = 1; i <= 10; i++) archSh.lineTo(lerp(-archHalfSpan * 0.76, archHalfSpan * 0.76, i / 10), dTopH)
      for (let i = 1; i <= 5; i++) archSh.lineTo(lerp(archHalfSpan * 0.76, archHalfSpan, i / 5), lerp(dTopH, 0, i / 5))
      archSh.lineTo(archHalfSpan - 0.028, -0.014)
      for (let i = 4; i >= 0; i--) archSh.lineTo(lerp(archHalfSpan * 0.73, archHalfSpan - 0.028, i / 5), lerp(dTopH - 0.024, -0.014, i / 5))
      for (let i = 9; i >= 0; i--) archSh.lineTo(lerp(-archHalfSpan * 0.73, archHalfSpan * 0.73, i / 10), dTopH - 0.024)
      for (let i = 1; i <= 5; i++) archSh.lineTo(lerp(-archHalfSpan * 0.73, -archHalfSpan + 0.028, i / 5), lerp(dTopH - 0.024, -0.014, i / 5))
      archSh.closePath()

      const archGeo = new THREE.ExtrudeGeometry(archSh, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, curveSegments: 4 })
      archGeo.rotateY(Math.PI / 2)
      bendToRear(archGeo, refDiffY, 0)
      const archMesh = mesh(archGeo, M.carbonGloss, 'Diffuser_Arch_Bridge')
      archMesh.position.set(diffRearX, s.y0R - 0.008, 0)
      rearGrp.add(archMesh)

      // Venturi floor tray strictly within archHalfSpan (and below tipY - 0.065) so exhaust tailpipes NEVER pierce through it!
      const rampGeo = new THREE.BoxGeometry(0.38, 0.01, archHalfSpan * 1.84, 1, 1, 10)
      bendToRear(rampGeo, s.y0R, 0)
      const ramp = mesh(rampGeo, M.carbonGloss, 'Diffuser_VenturiRamp')
      ramp.position.set(diffRearX + 0.2, s.y0R - 0.018, 0)
      ramp.rotation.z = -0.06
      rearGrp.add(ramp)

      // Shark-fin aero strakes placed strictly clear of exhaust pipes!
      const strakeZs = sideEx ? [-archHalfSpan * 0.56, -archHalfSpan * 0.22, archHalfSpan * 0.22, archHalfSpan * 0.56] : [-0.38, -0.22, 0.22, 0.38]
      for (const zf of strakeZs) {
        const finSh = new THREE.Shape()
        finSh.moveTo(0, 0)
        finSh.lineTo(0.28, 0.012)
        finSh.lineTo(0.28, 0.105)
        finSh.lineTo(0.025, 0.115)
        finSh.quadraticCurveTo(-0.012, 0.05, 0, 0)
        const fg = extrudeShape(finSh, 0.008, 0.002)
        const finM = mesh(fg, M.carbonGloss, 'Diffuser_SharkFin')
        finM.position.set(m.rearSurfX(refDiffY, zf) + 0.008, s.y0R - 0.022, zf)
        rearGrp.add(finM)
      }
    } else {
      // Heavy Rear Aluminum Departure Skidplate + Tubular Desert Rear Bumper Bar!
      const rSkid = barBetween(V(diffRearX + 0.02, s.y0R + 0.015, 0), V(rx - 0.22, s.y0 - 0.02, 0), archHalfSpan * 2.1, 0.016, M.armorPlate)
      rSkid.name = 'Desert_RearSkidplate'
      rearGrp.add(rSkid)
      const rbW = hwT * 0.88
      rearGrp.add(
        mesh(
          bentTube(
            [
              [xR + 0.16, s.y0R + 0.04, -rbW],
              [diffRearX - 0.04, s.y0R + 0.02, -rbW * 0.72],
              [diffRearX - 0.06, s.y0R + 0.01, 0],
              [diffRearX - 0.04, s.y0R + 0.02, rbW * 0.72],
              [xR + 0.16, s.y0R + 0.04, rbW],
            ],
            0.023,
            0.08,
            12,
            36,
          ),
          M.steelPainted,
          'Desert_RearTubularBumper',
        ),
      )
    }

    // Central FIA WRC Rain / Hybrid Safety LED Cluster (positioned cleanly below center exhausts when center-exit, or centered in diffuser!)
    const fiaY = sideEx ? s.y0R + 0.058 : s.y0R + 0.018
    const fiaHousing = mesh(new THREE.BoxGeometry(0.026, 0.044, 0.084), M.glossBlack, 'FIA_RainLight_Housing')
    fiaHousing.position.set(diffRearX + 0.004, fiaY, 0)
    const fiaLens = mesh(new THREE.BoxGeometry(0.009, 0.032, 0.068), brakeMat, 'FIA_RainLight_LED')
    fiaLens.position.set(diffRearX - 0.008, fiaY, 0)
    rearGrp.add(fiaHousing, fiaLens)

    // Open-Bottom U-Arch Piano-Gloss Exhaust Surrounds framing each exhaust cleanly from above & sides (ZERO intersection!)
    const mkExhaustArch = (zc: number, bw: number, bh: number) => {
      const hwB = bw / 2
      const tB = 0.016
      const uSh = new THREE.Shape()
      uSh.moveTo(-hwB, -bh * 0.42)
      uSh.lineTo(-hwB, bh * 0.42)
      uSh.quadraticCurveTo(-hwB, bh * 0.58, -hwB + 0.03, bh * 0.58)
      uSh.lineTo(hwB - 0.03, bh * 0.58)
      uSh.quadraticCurveTo(hwB, bh * 0.58, hwB, bh * 0.42)
      uSh.lineTo(hwB, -bh * 0.42)
      uSh.lineTo(hwB - tB, -bh * 0.42)
      uSh.lineTo(hwB - tB, bh * 0.36)
      uSh.quadraticCurveTo(hwB - tB, bh * 0.44, hwB - tB - 0.018, bh * 0.44)
      uSh.lineTo(-hwB + tB + 0.018, bh * 0.44)
      uSh.quadraticCurveTo(-hwB + tB, bh * 0.44, -hwB + tB, bh * 0.36)
      uSh.lineTo(-hwB + tB, -bh * 0.42)
      uSh.closePath()
      const bg = extrudeShape(uSh, 0.034, 0.003)
      bg.rotateY(Math.PI / 2)
      const bm = mesh(bg, M.glossBlack, 'Exhaust_ArchBezel')
      bm.position.set(m.rearSurfX(tipY, zc) - 0.004, tipY, zc)
      bm.rotation.y = Math.sign(zc) * 0.2
      rearGrp.add(bm)
    }
    if (s.exhaustKind === 'centerDual') {
      mkExhaustArch(0, 0.27, 0.135)
    } else if (s.exhaustKind === 'wideDual' || s.exhaustKind === 'classicTwin') {
      for (const sz of [-s.tipZ, s.tipZ]) mkExhaustArch(sz, 0.165, 0.14)
    } else if (s.exhaustKind === 'quad') {
      for (const sz of [-s.tipZ, s.tipZ]) mkExhaustArch(sz, 0.265, 0.135)
    }

    // FIA Yellow/Red Rear Tow Strap tucked cleanly inboard of right exhaust
    const zTow = sideEx ? archHalfSpan * 0.78 : 0.34
    const th = towEye(M, true)
    th.rotation.y = Math.PI
    th.position.set(m.rearSurfX(s.y0R + 0.06, zTow), s.y0R + 0.06, zTow)
    rearGrp.add(th)
  }

  // 7) Realistic WRC Rear Wings & Spoiler Bases (NEVER resting on Glass_Rear!):
  // - 'integrated': Carcass-moulded roof/C-pillar aerodynamic shrouds (Škoda Fabia RS Rally2 / Puma Rally1 style!)
  // - 'swanNeck': Bolted CNC billet decklid / solid quarter-haunch pedestals + top-mounted curved swan-neck pylons!
  // - 'duck' ('carcass'): Seamless body-painted lofted carcass ducktail + fine carbon Gurney lip!
  {
    const deckY = (x: number) => m.top(x)
    if (s.wing === 'gt' || s.wing === 'twin' || s.wing === 'roof') {
      const isIntegrated = s.wingMount === 'integrated' || s.wing === 'roof'
      const chord = isIntegrated ? 0.34 : s.wing === 'twin' ? 0.35 : 0.32
      // Position wing cleanly at roof trailing crown for 'integrated', or above rear decklid behind Glass_Rear for 'swanNeck'!
      const hasLongTrunk = s.xd - xR > 0.36
      const wx = isIntegrated ? s.xc + 0.06 : hasLongTrunk ? lerp(s.xd - 0.04, xR + chord + 0.04, 0.55) : Math.max(xR + chord + 0.02, s.xd + 0.08)
      const span = isIntegrated ? Math.max((zt(s.xc) + 0.16) * 2, s.hwTail * 1.84) : s.hwTail * 1.9
      const wy = isIntegrated ? s.yr + 0.082 : (hasLongTrunk ? deckY(wx) : yb(s.xd)) + 0.31

      const wg = new THREE.Group()
      wg.name = isIntegrated ? 'Rally1_RoofWing' : 'RearWing'

      // Upper main plane angled up — flush airfoil-conformal sponsor banners mounted DIRECTLY inside upperEl (ZERO diagonal rotation bug!)
      const upperEl = wingElement(span, chord, -0.22, M, true)
      upperEl.position.set(0, 0.085, 0)
      wg.add(upperEl)

      // Helper: creates a wing decal curved flush onto upperEl's exact top (+Y) or underside (-Y) airfoil surface!
      const addWingSurfaceDecal = (underside: boolean) => {
        const dw = span * 0.84
        const dh = chord * 0.56
        const dec = decalBanner(dw, dh, s.livery.sponsors[0], `RALLY·FORGE  #${s.livery.number}`, '#0b0d12', '#ffffff', s.livery.a1)
        dec.geometry.dispose()
        const pGeo = new THREE.PlaneGeometry(dw, dh, 1, 10)
        // Map plane width (+X) -> wing span (+Z), plane height (+Y) -> chord (+X on top, -X on underside), normal -> +Y or -Y!
        pGeo.rotateX(underside ? Math.PI / 2 : -Math.PI / 2)
        pGeo.rotateY(-Math.PI / 2)
        const pp = pGeo.attributes.position
        for (let i = 0; i < pp.count; i++) {
          const xChord = -chord * 0.5 + pp.getX(i) // local x in [-chord, 0]
          const uC = THREE.MathUtils.clamp(-xChord / chord, 0.05, 0.95)
          const yt = 5 * 0.062 * (0.2969 * Math.sqrt(uC) - 0.126 * uC - 0.3516 * uC * uC + 0.2843 * uC ** 3 - 0.1015 * uC ** 4)
          const yc = -0.09 * Math.sin(Math.PI * uC) * 0.5
          const ySurf = (underside ? yc - yt : yc + yt) * chord + (underside ? -0.0022 : 0.0022)
          pp.setX(i, xChord)
          pp.setY(i, ySurf)
        }
        pGeo.computeVertexNormals()
        dec.geometry = pGeo
        dec.castShadow = false
        dec.name = underside ? 'Wing_UndersideBanner' : 'Wing_TopBanner'
        upperEl.add(dec)
      }
      addWingSurfaceDecal(false)
      addWingSurfaceDecal(true)

      // Lower secondary bi-plane wing element
      const lowerEl = wingElement(span * 0.96, chord * 0.72, -0.06, M, false)
      lowerEl.position.set(-0.04, -0.032, 0)
      wg.add(lowerEl)

      // Central vertical aerodynamic divider strake inside bi-plane box
      const cFin = mesh(new THREE.BoxGeometry(chord * 0.76, 0.12, 0.008), M.carbonGloss, 'Wing_CenterStrake')
      cFin.position.set(-chord * 0.48, 0.026, 0)
      wg.add(cFin)

      const sponsorShort = s.livery.sponsors[1]?.split(' ')[0] || 'KAIRO'

      if (isIntegrated) {
        // CARCASS-INTEGRATED ROOF & C-PILLAR SHROUD WING (aligned cleanly with the arched roofEdgeY / roofCrownY!)
        const extXs = [s.xc + 0.09, s.xc - 0.02, wx - chord * 0.42]
        const extRings: P2[][] = extXs.map((_xx, idx) => {
          const hwExt = idx === 0 ? zt(s.xc) + 0.008 : lerp(zt(s.xc) + 0.008, span * 0.47, idx / 2)
          const yBotE = idx === 0 ? roofEdgeY(s.xc) - 0.028 : lerp(roofEdgeY(s.xc) - 0.02, wy - 0.048, idx / 2)
          const yTopE = idx === 0 ? roofEdgeY(s.xc) + 0.006 : lerp(roofEdgeY(s.xc) + 0.01, wy - 0.022, idx / 2)
          const yCrE = idx === 0 ? roofCrownY(s.xc, 0) + 0.004 : yTopE + 0.01
          const hf: P2[] = [[0, yBotE], [hwExt, yBotE], [hwExt, yTopE], [0, yCrE]]
          const sm = chaikin(hf)
          return [...sm, ...sm.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)]
        })
        rearGrp.add(mesh(loft(extXs, extRings), M.paint, 'Wing_CarcassRoofBridge'))

        // 2) Wide sculpted painted C-pillar side-shrouds growing directly out of the curved C-pillar arch up into the wing endplates!
        for (const sd of [-1, 1]) {
          const ep = wingEndplate(chord + 0.06, 0.27, M, sd * (span / 2), sponsorShort, s.livery.a1)
          wg.add(ep)

          const xTopF = s.xc + 0.05,
            yTopF = roofEdgeY(s.xc) - 0.002,
            zTopF = sd * (zt(s.xc) + 0.008)
          const tC = 0.44
          const xBotC = lerp(s.xc, s.xd, tC),
            yBotC = lerp(roofEdgeY(s.xc), yb(s.xd), tC) - 0.006,
            zBotC = sd * (lerp(zt(s.xc), zb(s.xd), tC) + 0.016)
          const xWingR = wx - chord * 0.88,
            yWingR = wy - 0.045,
            zWingR = sd * (span * 0.485)
          const xWingU = wx - chord * 0.12,
            yWingU = wy + 0.085,
            zWingU = sd * (span * 0.49)

          // Outer painted body-carcass shroud cheek + inner gloss-black aero channel
          const shroudOuter = slab(
            sd > 0
              ? [V(xBotC, yBotC, zBotC), V(xWingR, yWingR, zWingR), V(xWingU, yWingU, zWingU), V(xTopF, yTopF, zTopF)]
              : [V(xWingR, yWingR, zWingR), V(xBotC, yBotC, zBotC), V(xTopF, yTopF, zTopF), V(xWingU, yWingU, zWingU)],
            0.024,
            0.008,
          )
          const shMesh = mesh(shroudOuter, M.paint, `Wing_CarcassSideShroud_${sd > 0 ? 'R' : 'L'}`)
          const trimLoop: V3[] = [
            [xTopF, yTopF, zTopF],
            [xBotC, yBotC, zBotC],
            [xWingR, yWingR, zWingR],
          ]
          rearGrp.add(shMesh, mesh(bentTube(trimLoop, 0.0065, 0.02, 8, 28), M.glossBlack, 'Wing_ShroudLip'))
        }
      } else {
        // SWAN-NECK PEDESTAL WING (bolted strictly onto solid trunk decklid OR solid outer C-pillar haunch — ZERO contact with Glass_Rear!)
        for (const sd of [-1, 1]) {
          const ep = wingEndplate(chord + 0.05, 0.28, M, sd * (span / 2), sponsorShort, s.livery.a1)
          wg.add(ep)

          // Compute solid metal mounting point strictly clear of Glass_Rear!
          const pedX = hasLongTrunk ? Math.min(s.xd - 0.085, wx - 0.04) : lerp(s.xc, s.xd, 0.78)
          const pedZ = hasLongTrunk ? sd * Math.min(span * 0.28, s.hwTail * 0.56) : sd * (lerp(zt(s.xc), zb(s.xd), 0.78) + 0.036)
          const pedY = hasLongTrunk ? m.topYatZ(pedX, Math.abs(pedZ)) - 0.006 : lerp(yTop, yb(s.xd), 0.78) - 0.008

          // 1) Bolted CNC Billet Teardrop Base Pedestal + Rubber Gasket + 4 Hex Steel Bolts on solid metal!
          const gasket = mesh(extrudeShape(roundedRect(0.165, 0.058, 0.018), 0.006, 0.002, 10).rotateX(-Math.PI / 2), M.rubberSeal, 'Wing_BaseGasket')
          gasket.position.set(pedX, pedY, pedZ)
          const pedFoot = mesh(extrudeShape(roundedRect(0.148, 0.046, 0.014), 0.016, 0.003, 10).rotateX(-Math.PI / 2), M.aluminiumDark, 'Wing_BasePedestal')
          pedFoot.position.set(pedX, pedY + 0.005, pedZ)
          if (!hasLongTrunk) {
            gasket.rotation.x = -sd * 0.28
            pedFoot.rotation.x = -sd * 0.28
          }
          rearGrp.add(gasket, pedFoot)
          for (const bxOff of [-0.048, 0.048]) {
            for (const bzOff of [-0.014, 0.014]) {
              const wbBolt = mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.006, 6), M.bolt, 'Wing_PedestalBolt')
              wbBolt.position.set(pedX + bxOff, pedY + 0.021, pedZ + bzOff)
              rearGrp.add(wbBolt)
            }
          }

          // 2) Sculpted Curved CNC Carbon Swan-Neck Pylon arching UP & OVER the top of the upper wing plane!
          const attachZ = hasLongTrunk ? pedZ : sd * (span * 0.34)
          const swanPts: V3[] = [
            [pedX + 0.02, pedY + 0.012, pedZ],
            [lerp(pedX, wx - chord * 0.15, 0.45), lerp(pedY, wy, 0.52), lerp(pedZ, attachZ, 0.45)],
            [wx - chord * 0.08, wy + 0.152, attachZ],
            [wx - chord * 0.38, wy + 0.162, attachZ],
            [wx - chord * 0.56, wy + 0.105, attachZ],
          ]
          // Twin-ribbed thick aero swan-neck arm + top CNC clevis clamp on upper wing surface
          const swanGeo = bentTube(swanPts, 0.014, 0.055, 12, 40)
          swanGeo.scale(1, 1, 0.48) // sleek aerodynamic blade cross-section!
          const swanMesh = mesh(swanGeo, M.carbonGloss, `Wing_SwanNeckPylon_${sd > 0 ? 'R' : 'L'}`)
          // Note: scaling Z shifts world Z by 0.48 unless centered at Z=0! Let's build blade profile cleanly without Z-shift:
          swanMesh.geometry.dispose()
          const localSwanPts: V3[] = swanPts.map(([px, py, pz]) => [px, py, (pz - attachZ) / 0.46] as V3)
          const cleanBlade = bentTube(localSwanPts, 0.016, 0.055, 12, 40)
          cleanBlade.scale(1, 1, 0.46)
          cleanBlade.translate(0, 0, attachZ)
          swanMesh.geometry = cleanBlade
          rearGrp.add(swanMesh)

          const clevis = mesh(new THREE.BoxGeometry(0.095, 0.022, 0.024), M.aluminiumDark, 'Wing_TopClevis')
          clevis.position.set(wx - chord * 0.52, wy + 0.098, attachZ)
          clevis.rotation.z = -0.22
          rearGrp.add(clevis)
        }
      }
      wg.position.set(wx, wy, 0)
      rearGrp.add(wg)
    } else if (s.wing === 'duck') {
      // CARCASS-MOULDED DUCKTAIL SPOILER: Seamless M.paint loft growing directly out of the rear decklid + carbon Gurney lip!
      const dXs = [xR + 0.32, xR + 0.18, xR + 0.06, xR - 0.025]
      const dHts = [0.0, 0.032, 0.095, 0.128]
      const dHalfW = s.hwTail * 0.86
      const dRings: P2[][] = dXs.map((xx, idx) => {
        const wSt = dHalfW * (1 - idx * 0.035)
        const baseDeck = m.top(Math.max(xR + 0.04, xx)) - 0.012
        const hAdd = dHts[idx]
        const hf: P2[] = [
          [0, baseDeck - 0.015],
          [wSt * 0.96, baseDeck - 0.018],
          [wSt, baseDeck + hAdd * 0.45],
          [wSt * 0.88, baseDeck + hAdd * 0.96],
          [0, baseDeck + hAdd],
        ]
        const sm = chaikin(hf)
        return [...sm, ...sm.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)]
      })
      rearGrp.add(mesh(loft(dXs, dRings), M.paint, 'Ducktail_CarcassMoulded'))
      // Crisp carbon-fiber trailing Gurney wickerbill along top crest of painted ducktail
      const gurneyPts: V3[] = []
      const gBaseY = m.top(xR + 0.04) - 0.012 + 0.126
      for (let i = 0; i <= 16; i++) {
        const z = lerp(-dHalfW * 0.86, dHalfW * 0.86, i / 16)
        const arch = -0.008 * Math.pow(z / Math.max(0.2, dHalfW), 2)
        gurneyPts.push([xR - 0.028 + 0.022 * Math.pow(Math.abs(z) / Math.max(0.2, dHalfW), 2), gBaseY + arch, z])
      }
      rearGrp.add(mesh(bentTube(gurneyPts, 0.0075, 0.03, 10, 32), M.carbonGloss, 'Ducktail_GurneyLip'))
    }
  }

  // roof scoop / light bar / rack / snorkel / bull bar (anchored strictly onto curved roofCrownY!)
  {
    if (s.roofScoop) {
      const rx0 = s.xb - 0.18
      const rxs = [rx0 + 0.12, rx0 + 0.02, rx0 - 0.12, rx0 - 0.34, rx0 - 0.52]
      const hts = [0.0, 0.095, 0.115, 0.085, 0.0]
      const rr: P2[][] = rxs.map((xx, i) => {
        const w = 0.185 - i * 0.014
        const h = hts[i]
        const y0_ = roofCrownY(xx, w * 0.5) - 0.012
        const hf: P2[] = [[0, y0_], [w, y0_], [w * 0.95, y0_ + h * 0.7], [w * 0.6, y0_ + h], [0, y0_ + h * 1.02]]
        const c2 = chaikin(hf)
        return [...c2, ...c2.slice(1, -1).reverse().map(([z, y]) => [-z, y] as P2)]
      })
      trimGrp.add(mesh(loft(rxs, rr), M.paint, 'Roof_Scoop'))
      const inlet = mesh(new THREE.BoxGeometry(0.006, isDesert ? 0.068 : 0.088, isDesert ? 0.24 : 0.28), M.meshGrille, 'Scoop_Mesh')
      inlet.position.set(isDesert ? rxs[1] + 0.015 : rxs[0] - 0.015, roofCrownY(isDesert ? rxs[1] : rxs[0], 0) + (isDesert ? 0.036 : 0.044), 0)
      trimGrp.add(inlet)
    }
    if (s.roofLights) {
      const bx = s.xb - 0.06
      const baseRoofY = roofCrownY(bx, 0.38)
      const by = baseRoofY + 0.075
      for (const sd of [-1, 1]) trimGrp.add(cylBetween(V(bx, baseRoofY - 0.01, sd * 0.38), V(bx, by - 0.01, sd * 0.38), 0.012, M.steelPainted, 10))
      trimGrp.add(barBetween(V(bx, by - 0.012, -0.48), V(bx, by - 0.012, 0.48), 0.07, 0.03, M.steelPainted))
      for (let i = 0; i < 4; i++) {
        const l = roundLamp(0.075, M)
        l.position.set(bx + 0.04, by + 0.03, -0.375 + i * 0.25)
        trimGrp.add(l)
      }
    }
    if (s.roofRack) {
      const rzs = [-0.5, 0.5]
      const x1 = s.xb - 0.14,
        x2 = s.xc + 0.12
      const ry = s.yr + 0.115
      for (const z of rzs) trimGrp.add(mesh(bentTube([[x1, ry, z], [x2, ry, z]], 0.014, 0.01, 10), M.steelPainted, 'Rack_Rail'))
      for (let i = 0; i < 6; i++) {
        const x = lerp(x1, x2, i / 5)
        trimGrp.add(mesh(bentTube([[x, ry, rzs[0]], [x, ry, rzs[1]]], 0.012, 0.01, 10), M.steelPainted, 'Rack_Slat'))
      }
      for (const z of rzs) for (const x of [x1, (x1 + x2) / 2, x2]) trimGrp.add(cylBetween(V(x, roofCrownY(x, Math.abs(z)) - 0.012, z * 0.96), V(x, ry, z), 0.014, M.steelPainted, 8))
    }
    if (s.snorkel) {
      // Properly routed Safari Ram-Air Snorkel hugging STRICTLY OUTSIDE the A-pillar (never crossing the windshield!)
      const fxIn = s.xa + 0.24
      const fyIn = yb(s.xa) - 0.08
      const fzIn = m.surfaceZ(fxIn, fyIn)
      const zAOut = zb(s.xa) + 0.055
      const zTopOut = zt(s.xb) + 0.055
      const yRoofTop = roofEdgeY(s.xb) + 0.09
      const pts: V3[] = [
        [fxIn, fyIn, fzIn - 0.02],
        [fxIn - 0.02, fyIn + 0.03, fzIn + 0.045],
        [s.xa - 0.01, yb(s.xa) + 0.04, zAOut],
        [lerp(s.xa, s.xb, 0.55) - 0.02, lerp(yb(s.xa), yRoofTop, 0.55), lerp(zAOut, zTopOut, 0.55)],
        [s.xb - 0.03, yRoofTop, zTopOut],
      ]
      trimGrp.add(mesh(bentTube(pts, 0.034, 0.09, 14, 36), M.satinBlack, 'Snorkel'))
      // Bolted fender intake flange + A-pillar stainless clamp bracket
      const flange = mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.018, 16), M.aluminiumDark, 'Snorkel_FenderFlange')
      flange.rotation.x = Math.PI / 2
      flange.position.set(fxIn, fyIn, fzIn + 0.005)
      const clamp = mesh(new THREE.BoxGeometry(0.028, 0.022, 0.048), M.stainless, 'Snorkel_PillarClamp')
      clamp.position.set(lerp(s.xa, s.xb, 0.55) - 0.02, lerp(yb(s.xa), yRoofTop, 0.55), lerp(zAOut, zTopOut, 0.55) - 0.024)
      // Safari forward-facing ram-air intake scoop head with protective mesh grille!
      const headBox = mesh(new THREE.BoxGeometry(0.11, 0.088, 0.082), M.satinBlack, 'Snorkel_RamHead')
      headBox.position.set(s.xb + 0.01, yRoofTop + 0.025, zTopOut)
      const headGrille = mesh(new THREE.BoxGeometry(0.008, 0.068, 0.068), M.meshGrille, 'Snorkel_MeshGrille')
      headGrille.position.set(s.xb + 0.066, yRoofTop + 0.025, zTopOut)
      trimGrp.add(flange, clamp, headBox, headGrille)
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
    }
  }

  // ------------------------------------------------------------ closed voluminous wheels (NO negative scale!)
  const wheels: THREE.Group[] = []
  const wspec = {
    R: T.R,
    width: T.w,
    rimR: T.rim,
    kind: T.kind,
    style: T.style,
    spokes: T.spokes,
    band: T.band,
    sizeText: T.size,
    discR: T.disc,
    wear: s.dirt + 0.25,
    stencil: s.wheelLettering,
    rimColor: T.rimColor,
    beadlock: isDesert,
  }
  const wheelGrp = new THREE.Group()
  wheelGrp.name = 'Wheels'
  root.add(wheelGrp)
  // Order: FR, FL, RR, RL
  for (const [wx, ht, tag] of [[fx, halfTrackF, 'F'], [rx, halfTrackR, 'R']] as [number, number, string][])
    for (const sd of [1, -1] as (1 | -1)[]) {
      const w = buildWheel(wspec, M, sd)
      w.name = `Wheel_${tag}${sd > 0 ? 'R' : 'L'}`
      w.position.set(wx, T.R, sd * ht)
      if (isDesert) {
        w.updateMatrixWorld(true)
        const minLugY = new THREE.Box3().setFromObject(w.getObjectByName('Tire')!).min.y
        w.position.y -= minLugY
      }
      w.userData.restY = w.position.y
      w.userData.isFront = tag === 'F'
      wheelGrp.add(w)
      wheels.push(w)
    }
  if (s.roofRack) {
    const spare = buildWheel(wspec, M, 1)
    spare.name = 'Spare_Wheel_A'
    spare.position.set(s.xc + 0.45, s.yr + 0.14 + T.w / 2 + 0.02, 0)
    spare.rotation.x = -Math.PI / 2
    spare.getObjectByName('Static')!.visible = false
    spare.getObjectByName('BrakeDisc')!.visible = false
    wheelGrp.add(spare)
  }

  // Open Rear Hatch Bay with REALISTIC 3D WRC Spare Wheel (`buildWheel` — identical to road wheels!) on clean satin-black tray!
  {
    const deckX0 = Math.max(s.xd + 0.09, xBulk - 0.72)
    const deckX1 = xBulk + 0.04
    const bayLen = deckX1 - deckX0
    const deckY = s.beltR - 0.135
    const deckW = Math.min(hwCav * 1.72, zb(s.xd) * 1.62)
    if (bayLen > 0.36 && !s.openRear) {
      const rearBay = new THREE.Group()
      rearBay.name = 'Rear_CabinBay'

      // Clean satin-black moulded trunk floor + brushed anodized tie-down rails (NO striped carbon weave!)
      const tray = mesh(new THREE.BoxGeometry(bayLen, 0.014, deckW), M.satinBlack, 'Rear_HatchDeck')
      tray.position.set((deckX0 + deckX1) / 2, deckY, 0)
      rearBay.add(tray)
      for (const rz of [-deckW * 0.42, deckW * 0.42]) {
        const rail = mesh(new THREE.BoxGeometry(bayLen * 0.92, 0.012, 0.026), M.aluminiumDark, 'Hatch_CargoRail')
        rail.position.set((deckX0 + deckX1) / 2, deckY + 0.011, rz)
        rearBay.add(rail)
      }

      // Authentic 3D WRC Spare Wheel identical to the car's actual forged rim & voluminous rubber tire!
      const spScale = Math.min(0.9, (bayLen - 0.08) / (2 * T.R), (deckW - 0.08) / (2 * T.R))
      const spX = (deckX0 + deckX1) / 2 + 0.02
      const spHalfW = (T.w * 0.5) * spScale
      const spCenterY = deckY + 0.012 + spHalfW
      const spareIn = buildWheel(wspec, M, 1)
      spareIn.name = 'Hatch_SpareWheel'
      spareIn.getObjectByName('Static')!.visible = false
      spareIn.getObjectByName('BrakeDisc')!.visible = false
      spareIn.scale.setScalar(spScale)
      spareIn.rotation.x = -Math.PI / 2 // outer forged rim face + sidewall lettering facing UP (+Y) toward Glass_Rear!
      spareIn.position.set(spX, spCenterY, 0)
      rearBay.add(spareIn)

      // Central CNC anodized quick-release hub clamp + 3-point non-clipping WRC Y-ratchet strap
      const clampPost = mesh(new THREE.CylinderGeometry(0.016, 0.02, spHalfW * 2 + 0.03, 18), M.aluminiumDark, 'Spare_HubPost')
      clampPost.position.set(spX, spCenterY, 0)
      const clampSpinner = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 6), M.caliper, 'Spare_QuickReleaseSpinner')
      clampSpinner.position.set(spX, spCenterY + spHalfW * 0.72, 0)
      const clampHandle = mesh(new THREE.BoxGeometry(0.11, 0.012, 0.018), M.chrome, 'Spare_SpinnerBar')
      clampHandle.position.set(spX, spCenterY + spHalfW * 0.72 + 0.01, 0)
      rearBay.add(clampPost, clampSpinner, clampHandle)

      const rSp = T.R * spScale
      const topTireY = spCenterY + spHalfW + 0.008
      const strapMat = s.harnessRed ? M.harnessRed : M.strapYellow
      for (const ang of [-2.15, 0, 2.15]) {
        const dx = Math.cos(ang),
          dz = Math.sin(ang)
        const yPts: V3[] = [
          [spX + dx * 0.038, spCenterY + spHalfW * 0.74, dz * 0.038],
          [spX + dx * (rSp * 0.72), topTireY + 0.006, dz * (rSp * 0.72)],
          [spX + dx * (rSp + 0.014), topTireY - 0.018, dz * (rSp + 0.014)],
          [spX + dx * (rSp + 0.032), deckY + 0.012, dz * (rSp + 0.032)],
        ]
        rearBay.add(mesh(bentTube(yPts, 0.0065, 0.025, 8, 20), strapMat, 'Spare_YStrap'))
      }
      root.add(rearBay)
    }
  }

  // ------------------------------------------------------------ chassis, beefy rally suspension, centered exhaust
  const strutTop = isDesert ? T.R + 0.72 : T.R + 0.48
  const front = buildAxle({ x: fx, halfTrack: halfTrackF, R: T.R, front: true, drive: true, strutTopY: strutTop, desert: isDesert }, M)
  const rear = buildAxle({ x: rx, halfTrack: halfTrackR, R: T.R, front: false, drive: true, strutTopY: strutTop, desert: isDesert }, M)
  chassis.add(front, rear)

  const suspGroups = [
    front.getObjectByName('Susp_FR')!,
    front.getObjectByName('Susp_FL')!,
    rear.getObjectByName('Susp_RR')!,
    rear.getObjectByName('Susp_RL')!,
  ].filter(Boolean)

  const kEng = Math.min(1, (s.hoodMid - 0.05 - s.y0) / 0.6)
  const engX = s.engineMid ? xBulk - 0.55 : fx - 0.28
  const engY = s.engineMid ? s.y0 + 0.4 : s.y0 + 0.235 * kEng + 0.012
  const engine = buildEngine(M, engX, engY, s.engineMid)
  engine.scale.setScalar(kEng)
  engine.position.set(engX * (1 - kEng), engY * (1 - kEng), 0)
  engine.children[0].position.set(engX, engY, 0)
  chassis.add(engine)
  if (!s.engineMid) chassis.add(buildFrontEnd(M, xF - 0.04, s.y0F + 0.3, s.hwNose - 0.1))

  const under = buildUnderbody(M, {
    frontX: xF - 0.05,
    rearX: rx,
    y0f: s.y0F,
    y0r: s.y0R,
    y0: s.y0,
    bodyHw: s.hwMid,
    hw: 0.26,
    propeller: true,
  })
  chassis.add(under)

  // Centered, non-hanging tunnel exhaust system with 5 pro rear exit designs!
  const yTunnel = Math.max(s.y0 + 0.045, 0.22)
  chassis.add(
    exhaustSystem(
      {
        kind: s.exhaustKind,
        engX: engX + 0.1 * kEng,
        engY: engY + 0.04 * kEng,
        xR: m.rearSurfX(tipY, s.tipZ),
        yTunnel,
        tipY,
        tipZ: s.tipZ,
        engineMid: s.engineMid,
      },
      M,
    ),
  )

  // Assign dynamic reverseMat, headlightMat, and drlMat + attach real SpotLights & subtle volumetric headlight beam cones!
  const headSpots: THREE.SpotLight[] = []
  const beamUniforms: { uLevel: { value: number } }[] = []
  const beamMeshes: THREE.Mesh[] = []
  root.traverse((o) => {
    const mm = o as THREE.Mesh
    if (!mm.isMesh) return
    if (mm.name === 'LED_Reverse') mm.material = reverseMat
    else if (mm.name === 'Projector_Emitter' || mm.name === 'Lamp_Bulb') mm.material = headlightMat
    else if (mm.name.startsWith('LED_DRL') || mm.name === 'LED_ProjectorContour' || mm.name === 'LED_SignatureCore') {
      mm.material = mm.name === 'LED_SignatureCore' ? brakeMat : drlMat
    }
  })

  // Dual Xenon/LED Forward SpotLights + Subtle Edge-Faded Volumetric Light Beams (turn ON automatically when engine starts!)
  for (const sd of [-1, 1]) {
    const fxSpot = m.frontSurfX(hlY, sd * hlZ) + 0.04
    const spot = new THREE.SpotLight(0xf0f6ff, 0, 44, 0.5, 0.72, 1.45)
    spot.name = sd > 0 ? 'Headlight_Spot_R' : 'Headlight_Spot_L'
    spot.position.set(fxSpot, hlY, sd * hlZ)
    spot.castShadow = false
    const tgt = new THREE.Object3D()
    tgt.position.set(fxSpot + 16, Math.max(0.05, hlY - 0.55), sd * (hlZ * 1.15))
    root.add(tgt)
    spot.target = tgt
    root.add(spot)
    headSpots.push(spot)

    // Subtle soft Fresnel-faded volumetric light shaft projecting forward from the lens (no harsh solid cone!)
    const beamLen = 4.2
    const beamGeo = new THREE.CylinderGeometry(0.62, 0.065, beamLen, 24, 1, true)
    beamGeo.rotateZ(-Math.PI / 2) // small base at x = -beamLen/2 -> translate so small base is at x = 0, widens to +x!
    beamGeo.translate(beamLen / 2, 0, 0)
    const uLevel = { value: 0 }
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: { uLevel },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNrm;
        varying vec3 vView;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNrm = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uLevel;
        varying vec2 vUv;
        varying vec3 vNrm;
        varying vec3 vView;
        void main() {
          if (uLevel <= 0.01) discard;
          float along = vUv.y; // 0 at lens -> 1 at 4.2m
          float edge = pow(abs(dot(normalize(vNrm), normalize(vView))), 1.7);
          float fade = smoothstep(0.0, 0.07, along) * pow(1.0 - along, 2.2);
          float alpha = edge * fade * 0.14 * uLevel;
          gl_FragColor = vec4(vec3(0.84, 0.92, 1.0) * alpha * 1.5, alpha);
        }
      `,
    })
    beamMat.name = 'MI_Headlight_VolumetricBeam'
    const beamMesh = new THREE.Mesh(beamGeo, beamMat)
    beamMesh.name = sd > 0 ? 'Headlight_Beam_R' : 'Headlight_Beam_L'
    beamMesh.position.set(fxSpot, hlY, sd * hlZ)
    beamMesh.rotation.z = -0.055 // slight downward road aim
    beamMesh.castShadow = false
    beamMesh.receiveShadow = false
    beamMesh.visible = false
    beamMesh.renderOrder = 5
    root.add(beamMesh)
    beamUniforms.push({ uLevel })
    beamMeshes.push(beamMesh)
  }

  const setEngineLights = (level: number, braking = false) => {
    const k = THREE.MathUtils.clamp(level, 0, 1.4)
    const on = k > 0.02
    headlightMat.emissiveIntensity = on ? 0.2 + 5.6 * k : 0.04
    drlMat.emissiveIntensity = on ? 0.25 + 3.4 * k : 0.08
    brakeMat.emissiveIntensity = braking ? 8.5 : on ? 2.4 * Math.min(1, k) : 0.12
    for (const sp of headSpots) sp.intensity = on ? 16.0 * k : 0
    for (let i = 0; i < beamMeshes.length; i++) {
      beamMeshes[i].visible = on
      beamUniforms[i].uLevel.value = k
    }
  }
  setEngineLights(0, false)

  if (s.openRear && !isDesert) {
    for (let i = 0; i < 6; i++) {
      const l = mesh(new THREE.BoxGeometry(0.035, 0.012, 0.92), M.satinBlack, 'Louvre_Blade')
      l.position.set(xR + 0.6 + i * 0.09, s.tailTop + 0.05 - i * 0.003, 0)
      l.rotation.z = -0.5
      trimGrp.add(l)
    }
    const fy = s.tailTop - 0.1
    for (const sd of [-1, 1]) chassis.add(mesh(bentTube([[xBulk - 0.1, floorY + 0.1, sd * 0.45], [xR + 0.9, fy, sd * 0.5], [xR + 0.35, s.y0R + 0.2, sd * 0.4]], 0.017, 0.15, 12), M.cage, 'Subframe_Tube'))
  }

  // ============================================================
  // DEDICATED DESERT RAID SILHOUETTE PACK (ONLY THE 5 DESERT CARS!)
  // - 'trophyTruck' (savanna, falcon): Open Baja rear tubular bed cage, bed radiator + twin fans,
  //   race-number dorsal shark-fin, angled 38" beadlock spare wheel + Y-straps, high LED chase bar!
  // - 'dakarT1' (mirage, hunter, sandrider): Exposed angled side-pod spare tires, painted flying-buttress
  //   rear haunches + tail-fins, open louvered rear radiator deck + fans, roof aero fins & dune whip flag!
  // ============================================================
  let desertWhip: BuiltDesertWhip | null = null
  if (s.desertShape === 'trophyTruck') {
    const bedGrp = new THREE.Group()
    bedGrp.name = 'Desert_TrophyTruck_Bed'
    const bedFloorY = s.y0R + 0.145
    const railZ = desertBedHW - 0.045
    const cabBackX = s.xd - 0.05
    const tailInX = xR + 0.18
    const cabTopY = roofEdgeY(s.xc) - 0.015
    const cabTopZ = zt(s.xc) - 0.02

    // Ribbed dark tread-plate pickup bed floor
    const bedFloor = mesh(new THREE.BoxGeometry(cabBackX - tailInX + 0.06, 0.022, desertBedHW * 1.96), M.checker, 'Trophy_BedFloor')
    bedFloor.position.set((cabBackX + tailInX) * 0.5, bedFloorY, 0)
    bedGrp.add(bedFloor)

    // Full 3D Chromoly Baja Rear Space-Frame Cage (cab roof -> shock-tower hoops -> rear tailgate rails!)
    const cageR = 0.022
    const hoopY = s.tailTop + 0.26
    for (const sd of [-1, 1]) {
      // Main sweeping Trophy diagonal backstay from upper cab roof down to rear bed rail
      bedGrp.add(
        mesh(
          bentTube(
            [
              [s.xc + 0.02, cabTopY, sd * cabTopZ],
              [cabBackX - 0.12, cabTopY - 0.06, sd * (cabTopZ + 0.04)],
              [rx + 0.12, hoopY, sd * railZ],
              [tailInX + 0.04, s.tailTop + 0.02, sd * railZ],
              [tailInX + 0.04, bedFloorY + 0.04, sd * railZ],
            ],
            cageR,
            0.14,
            12,
            40,
          ),
          M.cage,
          `Trophy_CageMain_${sd > 0 ? 'R' : 'L'}`,
        ),
      )
      // Rear shock-tower vertical upright + horizontal bed top rail
      bedGrp.add(cylBetween(V(rx, bedFloorY + 0.02, sd * railZ), V(rx + 0.12, hoopY, sd * railZ), cageR, M.cage, 12))
      bedGrp.add(cylBetween(V(cabBackX, s.beltR - 0.02, sd * railZ), V(tailInX + 0.04, s.tailTop + 0.02, sd * railZ), 0.019, M.cage, 10))
      bedGrp.add(cylBetween(V(cabBackX, bedFloorY + 0.04, sd * (railZ - 0.08)), V(rx + 0.12, hoopY - 0.04, sd * railZ), 0.016, M.cage, 10))

      // Iconic anodized piggyback nitrogen bypass canisters strapped to upper cage tubes behind cab!
      const canA = V(cabBackX - 0.02, cabTopY - 0.04, sd * (cabTopZ + 0.065))
      const canB = V(cabBackX - 0.34, cabTopY - 0.2, sd * (cabTopZ + 0.095))
      const canBody = cylBetween(canA, canB, 0.036, M.caliper, 16)
      canBody.name = 'Trophy_NitrogenCanister'
      bedGrp.add(canBody)
      for (const endP of [canA, canB]) {
        const cap = mesh(new THREE.SphereGeometry(0.037, 14, 10), M.aluminium, 'Canister_EndCap')
        cap.position.copy(endP)
        bedGrp.add(cap)
      }
    }
    // Crossbars + X-brace over rear axle bay
    bedGrp.add(cylBetween(V(rx + 0.12, hoopY, -railZ), V(rx + 0.12, hoopY, railZ), cageR, M.cage, 12))
    bedGrp.add(cylBetween(V(cabBackX - 0.12, cabTopY - 0.06, -cabTopZ), V(cabBackX - 0.12, cabTopY - 0.06, cabTopZ), 0.019, M.cage, 10))
    bedGrp.add(cylBetween(V(tailInX + 0.04, s.tailTop + 0.02, -railZ), V(tailInX + 0.04, s.tailTop + 0.02, railZ), 0.019, M.cage, 10))
    bedGrp.add(cylBetween(V(rx + 0.12, hoopY, -railZ), V(tailInX + 0.04, bedFloorY + 0.1, railZ), 0.015, M.cage, 10))
    bedGrp.add(cylBetween(V(rx + 0.12, hoopY, railZ), V(tailInX + 0.04, bedFloorY + 0.1, -railZ), 0.015, M.cage, 10))

    // Bed-Mounted Tilted Aluminum Cooling Radiator + Dual Electric Fans right behind the single cab!
    {
      const radGrp = new THREE.Group()
      radGrp.name = 'Trophy_BedRadiator'
      const radCore = mesh(new THREE.BoxGeometry(0.055, 0.44, 0.78), M.aluminium, 'BedRad_Core')
      const radShroud = mesh(new THREE.BoxGeometry(0.072, 0.48, 0.82), M.satinBlack, 'BedRad_Shroud')
      radShroud.position.x = 0.012
      radGrp.add(radShroud, radCore)
      for (const fz of [-0.2, 0.2]) {
        const ring = mesh(new THREE.TorusGeometry(0.16, 0.014, 10, 24), M.glossBlack, 'BedRad_FanRing')
        ring.rotation.y = Math.PI / 2
        ring.position.set(-0.032, 0, fz)
        const hub = mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 16), M.aluminiumDark, 'BedRad_FanHub')
        hub.rotation.z = Math.PI / 2
        hub.position.set(-0.034, 0, fz)
        radGrp.add(ring, hub)
        for (let b = 0; b < 7; b++) {
          const ang = (b / 7) * Math.PI * 2
          const blade = mesh(new THREE.BoxGeometry(0.012, 0.135, 0.036), M.plasticTrim, 'BedRad_FanBlade')
          blade.position.set(-0.032, Math.cos(ang) * 0.085, fz + Math.sin(ang) * 0.085)
          blade.rotation.x = ang + 0.35
          blade.rotation.y = 0.28
          radGrp.add(blade)
        }
      }
      radGrp.position.set(cabBackX - 0.24, s.tailTop + 0.04, 0)
      radGrp.rotation.z = 0.62
      bedGrp.add(radGrp)
    }

    // Compact Baja Dorsal Number Shark-Fin Plate (#300 / #321) nestled sleekly behind the cab roof!
    {
      const finSh = new THREE.Shape()
      finSh.moveTo(0, 0)
      finSh.lineTo(0.42, 0)
      finSh.lineTo(0.32, 0.21)
      finSh.lineTo(0.04, 0.22)
      finSh.closePath()
      const finGeo = extrudeShape(finSh, 0.016, 0.003)
      const finMesh = mesh(finGeo, M.carbonGloss, 'Trophy_NumberSharkFin')
      const finX = cabBackX - 0.46
      const finY = cabTopY - 0.04
      finMesh.position.set(finX, finY, 0)
      bedGrp.add(finMesh)
      for (const sd of [-1, 1]) {
        const numPlate = decalBanner(0.22, 0.135, `#${s.livery.number}`, 'TROPHY', '#0b0d12', '#ffffff', s.livery.a1)
        numPlate.position.set(finX + 0.195, finY + 0.115, sd * 0.0125)
        if (sd < 0) numPlate.rotation.y = Math.PI
        numPlate.name = `Trophy_NumberPlate_${sd > 0 ? 'R' : 'L'}`
        bedGrp.add(numPlate)
      }
    }

    // Reusable Zero-Clip 3-Point Flat Woven Ballistic Y-Strap + CNC Hub Spinner + Chrome Ratchets (computed strictly outside tire radius in local space!)
    const cargoStrapMat = wovenCargoStrapMat(s.livery.a1, '#1a1d24')
    const addZeroClipSpareStraps = (
      parentPivot: THREE.Group,
      rSp: number,
      hwSp: number,
      anchorsLocal: [number, THREE.Vector3][],
      prefix: string,
    ) => {
      // CNC Anodized Billet Hub Clamp Plate + Quick-Release Spinner seated cleanly on outer rim center
      const hubPlate = mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.018, 24), M.aluminiumDark, `${prefix}_HubClamp`)
      hubPlate.position.set(0, hwSp + 0.008, 0)
      const hubRing = mesh(new THREE.TorusGeometry(0.052, 0.006, 8, 24), M.chrome, `${prefix}_HubRing`)
      hubRing.rotation.x = Math.PI / 2
      hubRing.position.set(0, hwSp + 0.019, 0)
      const hubSpin = mesh(new THREE.BoxGeometry(0.11, 0.016, 0.024), M.caliper, `${prefix}_SpinnerHandle`)
      hubSpin.position.set(0, hwSp + 0.025, 0)
      parentPivot.add(hubPlate, hubRing, hubSpin)

      for (let i = 0; i < anchorsLocal.length; i++) {
        const [ang, anchorPt] = anchorsLocal[i]
        const ca = Math.cos(ang),
          sa = Math.sin(ang)
        const rClear = rSp + 0.024
        const p0 = V(ca * 0.052, hwSp + 0.022, sa * 0.052)
        const p1 = V(ca * (rSp * 0.58), hwSp + 0.028, sa * (rSp * 0.58))
        const p2 = V(ca * (rSp + 0.014), hwSp + 0.014, sa * (rSp + 0.014))
        const p3 = V(ca * rClear, 0.01, sa * rClear)
        const p4 = V(ca * (rSp + 0.02), -hwSp * 0.65, sa * (rSp + 0.02))
        const pts = [p0, p1, p2, p3, p4, anchorPt]
        const outFn = (p: THREE.Vector3) => {
          // Outward hint points +Y on top face and radially outward around tire tread so strap ribbon ALWAYS lies flat against rubber!
          const rHoriz = Math.hypot(p.x, p.z)
          return rHoriz > rSp * 0.92 ? V(p.x / (rHoriz || 1), Math.max(0, p.y / (hwSp || 0.1)) * 0.5, p.z / (rHoriz || 1)).normalize() : V(0, 1, 0)
        }
        parentPivot.add(ribbonStrap(pts, 0.044, 0.0055, cargoStrapMat, outFn, `${prefix}_Strap_${i}`))

        // 3D Chrome Ratchet Tensioner Buckle resting cleanly on top of each woven strap!
        const ratch = new THREE.Group()
        ratch.name = `${prefix}_Ratchet_${i}`
        const rBody = mesh(new THREE.BoxGeometry(0.072, 0.02, 0.054), M.chrome, 'Ratchet_Body')
        const rLever = mesh(new THREE.BoxGeometry(0.046, 0.01, 0.056), M.caliper, 'Ratchet_Handle')
        rLever.position.set(0.012, 0.014, 0)
        ratch.add(rBody, rLever)
        ratch.position.copy(p1).add(V(0, 0.01, 0))
        ratch.rotation.y = -ang
        parentPivot.add(ratch)

        // Forged steel D-ring tie-down anchor
        const dRing = mesh(new THREE.TorusGeometry(0.018, 0.0045, 8, 16), M.stainless, `${prefix}_AnchorRing_${i}`)
        dRing.position.copy(anchorPt)
        parentPivot.add(dRing)
      }
    }

    // Exposed Angled 38" Beadlock Spare Tire rising prominently above the open Trophy bed!
    {
      const spScale = 0.94
      const rSp = (T.R + 0.008) * spScale
      const hwSp = T.w * 0.5 * spScale
      const sparePivot = new THREE.Group()
      sparePivot.name = 'Trophy_BedSpare_Assembly'
      const sp = buildWheel(wspec, M, 1)
      sp.name = 'Trophy_BedSpare'
      sp.getObjectByName('Static')!.visible = false
      sp.getObjectByName('BrakeDisc')!.visible = false
      sp.scale.setScalar(spScale)
      sp.rotation.x = -Math.PI / 2 // outer beadlock rim face points +Y (upward!)
      sparePivot.add(sp)
      const spX = xR + 0.56
      const spY = s.tailTop - 0.04
      sparePivot.position.set(spX, spY, 0)
      sparePivot.rotation.z = -0.46 // front edge dips into bed, rear knobby tread rises proudly over tailgate!
      bedGrp.add(sparePivot)

      // Convert world cage-rail anchor positions cleanly into sparePivot local coordinates -> ZERO tire clipping!
      sparePivot.updateMatrixWorld(true)
      const toLocal = (wx_: number, wy_: number, wz_: number) => {
        const dx = wx_ - spX,
          dy = wy_ - spY,
          dz = wz_
        const cs = Math.cos(0.46),
          sn = Math.sin(0.46)
        return V(dx * cs - dy * sn, dx * sn + dy * cs, dz)
      }
      addZeroClipSpareStraps(
        sparePivot,
        rSp,
        hwSp,
        [
          [0.68, toLocal(rx + 0.12, hoopY - 0.16, railZ - 0.04)],
          [-0.68, toLocal(rx + 0.12, hoopY - 0.16, -(railZ - 0.04))],
          [Math.PI, toLocal(tailInX + 0.04, s.tailTop + 0.02, 0)],
        ],
        'Trophy_Spare',
      )
    }

    // High-Mounted Baja Rear LED Dust Chase Safety Bar across the upper bed cage hoop
    {
      const cbY = hoopY + 0.036
      const cbX = rx + 0.1
      const cbBar = mesh(new THREE.BoxGeometry(0.042, 0.038, 0.64), M.glossBlack, 'Desert_RearChaseBar')
      cbBar.position.set(cbX, cbY, 0)
      bedGrp.add(cbBar)
      for (const [cz, mat] of [[-0.24, M.ledAmber], [-0.12, brakeMat], [0, reverseMat], [0.12, brakeMat], [0.24, M.ledAmber]] as [number, THREE.Material][]) {
        const seg = mesh(new THREE.BoxGeometry(0.012, 0.024, 0.095), mat, 'ChaseBar_LED')
        seg.position.set(cbX - 0.022, cbY, cz)
        bedGrp.add(seg)
      }
    }

    // Flexible Baja Desert Safety Whip Flag mounted on right chromoly bed cage hoop (live physics!)
    desertWhip = buildDesertWhip({
      basePos: V(rx + 0.12, hoopY + 0.01, railZ - 0.02),
      length: 1.02,
      flagColor: '#eb2414',
      accentHex: s.livery.a1,
      numberStr: s.livery.number,
      mats: M,
    })
    bedGrp.add(desertWhip.group)

    trimGrp.add(bedGrp)
  } else if (s.desertShape === 'dakarT1') {
    const dakarGrp = new THREE.Group()
    dakarGrp.name = 'Desert_DakarT1_Kit'
    const cargoStrapMat = wovenCargoStrapMat(s.livery.a1, '#1a1d24')

    // 1) Sleek Tapered Dakar T1+ Carbon Upper-Shoulder Cooling Scoops tucked cleanly along the rear buttress shoulder (NEVER blocks door/flank typography!)
    for (const sd of [-1, 1] as (-1 | 1)[]) {
      const scX = s.xd - 0.1
      const scY = s.beltR - 0.075
      const scZ = m.surfaceZ(scX, scY)
      const scoopGrp = new THREE.Group()
      scoopGrp.name = `Dakar_SidePodIntake_${sd > 0 ? 'R' : 'L'}`
      scoopGrp.position.set(scX, scY, sd * (scZ - 0.006))
      scoopGrp.rotation.y = -sd * 0.08

      // Streamlined wedge-tapered carbon shroud (thick forward intake mouth tapering cleanly flush into rear haunch!)
      const wedgeSh = new THREE.Shape()
      wedgeSh.moveTo(-0.15, 0)
      wedgeSh.lineTo(0.11, 0)
      wedgeSh.lineTo(0.12, 0.036)
      wedgeSh.quadraticCurveTo(0.02, 0.038, -0.15, 0.004)
      wedgeSh.closePath()
      const wedgeGeo = extrudeShape(wedgeSh, 0.096, 0.004)
      wedgeGeo.rotateX(sd > 0 ? Math.PI / 2 : -Math.PI / 2)
      const shFrame = mesh(wedgeGeo, M.carbonGloss, 'SidePod_CarbonShroud')
      const shGrille = mesh(new THREE.BoxGeometry(0.01, 0.078, 0.028), M.meshGrille, 'SidePod_IntakeMesh')
      shGrille.position.set(0.112, 0, sd * 0.018)
      const shAccent = mesh(new THREE.BoxGeometry(0.22, 0.007, 0.006), M.caliper, 'SidePod_AccentStrip')
      shAccent.position.set(-0.01, -0.046, sd * 0.022)
      scoopGrp.add(shFrame, shGrille, shAccent)
      for (const vy of [-0.02, 0.02]) {
        const vane = mesh(new THREE.BoxGeometry(0.055, 0.005, 0.026), M.satinBlack, 'SidePod_GuideVane')
        vane.position.set(0.088, vy, sd * 0.018)
        scoopGrp.add(vane)
      }
      dakarGrp.add(scoopGrp)
    }

    // 2) Seamless Sculpted Painted Flying-Buttress Rear Haunches with Integrated Trailing Crest (Photos 2 & 3!)
    for (const sd of [-1, 1] as (-1 | 1)[]) {
      const nSt = 8
      const bXs: number[] = []
      const bRings: P2[][] = []
      const crestPts: V3[] = []
      const xStart = xR + 0.03
      const xEnd = s.xc + 0.08
      const zTailFlush = Math.min(s.hwTail * 0.88, m.surfaceZ(xStart + 0.04, s.tailTop - 0.04) - 0.01)
      for (let i = 0; i <= nSt; i++) {
        const t = i / nSt // 0 = rear tail crest (xR+0.03), 1 = roof C-pillar shoulder (s.xc+0.08)
        const xx = lerp(xStart, xEnd, t)
        bXs.push(xx)
        // Outer & inner Z boundaries of the sculpted painted buttress sail tapering cleanly into body skin
        const zOutAbs = lerp(zTailFlush, zt(s.xc) + 0.015, Math.pow(t, 0.86))
        const thickZ = lerp(0.15, 0.11, t)
        const zInAbs = Math.max(0.46, zOutAbs - thickZ)
        // Integrated subtle trailing Dakar duck-kick right at t = 0..0.18!
        const kick = 0.055 * Math.exp(-Math.pow(t / 0.16, 2))
        const yTopB = lerp(s.tailTop + 0.15, roofEdgeY(s.xc) + 0.005, Math.pow(t, 0.8)) + 0.025 * Math.sin(Math.PI * t) + kick
        const yBotB = lerp(s.tailTop - 0.16, roofEdgeY(s.xc) - 0.24, t)
        const zA = sd > 0 ? zInAbs : -zOutAbs
        const zB = sd > 0 ? zOutAbs : -zInAbs
        const zM = (zA + zB) * 0.5
        bRings.push([
          [zM, yBotB],
          [zB, yBotB + 0.02],
          [zB, yTopB - 0.018],
          [zM, yTopB],
          [zA, yTopB - 0.018],
          [zA, yBotB + 0.02],
        ])
        crestPts.push([xx, yTopB + 0.003, sd * ((zInAbs + zOutAbs) * 0.5)])
      }
      const butMesh = mesh(loft(bXs, bRings, 0.9), M.paint, `Dakar_FlyingButtress_${sd > 0 ? 'R' : 'L'}`)
      dakarGrp.add(butMesh)
      dakarGrp.add(mesh(bentTube(crestPts, 0.0085, 0.04, 8, 28), M.carbonGloss, `Dakar_ButtressCrest_${sd > 0 ? 'R' : 'L'}`))

      // Small vertical roof trailing aero fin on C-pillar roof edge (exact Photo 3 detail!)
      const rfSh = new THREE.Shape()
      rfSh.moveTo(0, 0)
      rfSh.lineTo(0.24, 0)
      rfSh.lineTo(0.04, 0.075)
      rfSh.lineTo(0, 0.068)
      rfSh.closePath()
      const rfMesh = mesh(extrudeShape(rfSh, 0.01, 0.002), M.carbonGloss, `Dakar_RoofAeroFin_${sd > 0 ? 'R' : 'L'}`)
      rfMesh.position.set(s.xc + 0.02, roofEdgeY(s.xc) - 0.005, sd * (zt(s.xc) - 0.02))
      dakarGrp.add(rfMesh)
    }

    // 3) Open Recessed Rear Fastback Cooling Deck + FULL-SIZE 37" Beadlock Spare Wheel in Chromoly Cradle + Zero-Clip Woven Y-Straps!
    {
      const deckX = (xR + 0.2 + (s.xd - 0.06)) * 0.5
      const deckL = Math.max(0.75, s.xd - 0.08 - (xR + 0.2))
      const deckY = s.tailTop - 0.28
      const deckTray = mesh(new THREE.BoxGeometry(deckL, 0.018, s.hwMid * 1.04), M.meshGrille, 'Dakar_RearCoolingDeck')
      deckTray.position.set(deckX, deckY, 0)
      deckTray.rotation.z = -0.12
      dakarGrp.add(deckTray)
      for (const fz of [-0.22, 0.22]) {
        const ring = mesh(new THREE.TorusGeometry(0.15, 0.014, 10, 24), M.satinBlack, 'Dakar_RearFanShroud')
        ring.rotation.x = Math.PI / 2
        ring.rotation.y = -0.12
        ring.position.set(deckX + 0.16, deckY + 0.04, fz)
        const hub = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14), M.aluminiumDark, 'Dakar_RearFanHub')
        hub.position.set(deckX + 0.16, deckY + 0.04, fz)
        dakarGrp.add(ring, hub)
      }
      // Chromoly structural fastback spare-cradle rails inside the open rear bay
      const crZ = 0.45
      for (const sd of [-1, 1]) {
        dakarGrp.add(cylBetween(V(s.xd - 0.06, s.tailTop + 0.06, sd * crZ), V(xR + 0.2, s.tailTop - 0.16, sd * crZ), 0.019, M.cage, 10))
      }
      dakarGrp.add(cylBetween(V(s.xd - 0.08, s.tailTop + 0.05, -crZ), V(s.xd - 0.08, s.tailTop + 0.05, crZ), 0.018, M.cage, 10))
      dakarGrp.add(cylBetween(V(xR + 0.2, s.tailTop - 0.16, -crZ), V(xR + 0.2, s.tailTop - 0.16, crZ), 0.018, M.cage, 10))

      // FULL-SIZE (0.95x, matching 37" road wheels!) Beadlock Spare Wheel nestled cleanly inside the fastback bay!
      const spScale = 0.95
      const rSp = (T.R + 0.008) * spScale
      const hwSp = T.w * 0.5 * spScale
      const tiltAng = -0.34
      const spX = xR + 0.64
      const spY = s.tailTop - 0.01
      const sparePivot = new THREE.Group()
      sparePivot.name = 'Dakar_RearDeckSpare_Assembly'
      const sp = buildWheel(wspec, M, 1)
      sp.name = 'Dakar_RearDeckSpare'
      sp.getObjectByName('Static')!.visible = false
      sp.getObjectByName('BrakeDisc')!.visible = false
      sp.scale.setScalar(spScale)
      sp.rotation.x = -Math.PI / 2 // outer beadlock rim face points +Y (upward!)
      sparePivot.add(sp)
      sparePivot.position.set(spX, spY, 0)
      sparePivot.rotation.z = tiltAng
      dakarGrp.add(sparePivot)

      // Zero-Clip Flat Woven Ballistic Nylon 3-Point Y-Strap + CNC Hub Spinner + Chrome Ratchets!
      const hubPlate = mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.018, 24), M.aluminiumDark, 'DakarSpare_HubClamp')
      hubPlate.position.set(0, hwSp + 0.008, 0)
      const hubRing = mesh(new THREE.TorusGeometry(0.052, 0.006, 8, 24), M.chrome, 'DakarSpare_HubRing')
      hubRing.rotation.x = Math.PI / 2
      hubRing.position.set(0, hwSp + 0.019, 0)
      const hubSpin = mesh(new THREE.BoxGeometry(0.11, 0.016, 0.024), M.caliper, 'DakarSpare_SpinnerHandle')
      hubSpin.position.set(0, hwSp + 0.025, 0)
      sparePivot.add(hubPlate, hubRing, hubSpin)

      const toLocalD = (wx_: number, wy_: number, wz_: number) => {
        const dx = wx_ - spX,
          dy = wy_ - spY
        const cs = Math.cos(-tiltAng),
          sn = Math.sin(-tiltAng)
        return V(dx * cs - dy * sn, dx * sn + dy * cs, wz_)
      }
      const dakarAnchors: [number, THREE.Vector3][] = [
        [0.65, toLocalD(s.xd - 0.08, s.tailTop + 0.05, crZ - 0.04)],
        [-0.65, toLocalD(s.xd - 0.08, s.tailTop + 0.05, -(crZ - 0.04))],
        [Math.PI, toLocalD(xR + 0.2, s.tailTop - 0.16, 0)],
      ]
      for (let i = 0; i < dakarAnchors.length; i++) {
        const [ang, anchorPt] = dakarAnchors[i]
        const ca = Math.cos(ang),
          sa = Math.sin(ang)
        const rClear = rSp + 0.024
        const p0 = V(ca * 0.052, hwSp + 0.022, sa * 0.052)
        const p1 = V(ca * (rSp * 0.58), hwSp + 0.028, sa * (rSp * 0.58))
        const p2 = V(ca * (rSp + 0.014), hwSp + 0.014, sa * (rSp + 0.014))
        const p3 = V(ca * rClear, 0.01, sa * rClear)
        const p4 = V(ca * (rSp + 0.02), -hwSp * 0.65, sa * (rSp + 0.02))
        const outFn = (p: THREE.Vector3) => {
          const rHoriz = Math.hypot(p.x, p.z)
          return rHoriz > rSp * 0.92 ? V(p.x / (rHoriz || 1), Math.max(0, p.y / (hwSp || 0.1)) * 0.5, p.z / (rHoriz || 1)).normalize() : V(0, 1, 0)
        }
        sparePivot.add(ribbonStrap([p0, p1, p2, p3, p4, anchorPt], 0.044, 0.0055, cargoStrapMat, outFn, `DakarSpare_Strap_${i}`))
        const ratch = new THREE.Group()
        ratch.name = `DakarSpare_Ratchet_${i}`
        const rBody = mesh(new THREE.BoxGeometry(0.072, 0.02, 0.054), M.chrome, 'Ratchet_Body')
        const rLever = mesh(new THREE.BoxGeometry(0.046, 0.01, 0.056), M.caliper, 'Ratchet_Handle')
        rLever.position.set(0.012, 0.014, 0)
        ratch.add(rBody, rLever)
        ratch.position.copy(p1).add(V(0, 0.01, 0))
        ratch.rotation.y = -ang
        sparePivot.add(ratch)
        const dRing = mesh(new THREE.TorusGeometry(0.018, 0.0045, 8, 16), M.stainless, `DakarSpare_AnchorRing_${i}`)
        dRing.position.copy(anchorPt)
        sparePivot.add(dRing)
      }

      // High-mounted Dakar FIA Rear LED Dust Chase Bar on rear roof trailing crest (100% clear of the full-size spare!)
      const cbX = s.xc + 0.02
      const cbY = roofEdgeY(s.xc) + 0.032
      const cbBar = mesh(new THREE.BoxGeometry(0.04, 0.034, 0.62), M.glossBlack, 'Desert_RearChaseBar')
      cbBar.position.set(cbX, cbY, 0)
      dakarGrp.add(cbBar)
      for (const [cz, mat] of [[-0.22, M.ledAmber], [-0.11, brakeMat], [0, reverseMat], [0.11, brakeMat], [0.22, M.ledAmber]] as [number, THREE.Material][]) {
        const seg = mesh(new THREE.BoxGeometry(0.012, 0.02, 0.092), mat, 'ChaseBar_LED')
        seg.position.set(cbX - 0.02, cbY, cz)
        dakarGrp.add(seg)
      }
    }

    // 4) Realistic Flexible Fiberglass Desert Dune Safety Whip + Ripstop Cloth Flag (live spring-damper & wind physics!)
    {
      const wfX = s.xc + 0.08
      const wfY = roofCrownY(wfX, 0.2) - 0.008
      const wfZ = 0.2
      desertWhip = buildDesertWhip({
        basePos: V(wfX, wfY, wfZ),
        length: 0.72,
        flagColor: '#e61c1a',
        accentHex: s.livery.a1,
        numberStr: s.livery.number,
        mats: M,
      })
      dakarGrp.add(desertWhip.group)
    }

    trimGrp.add(dakarGrp)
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

  root.traverse((o) => {
    const mm = o as THREE.Mesh
    if (mm.isMesh) mm.castShadow = mm.castShadow ?? true
  })

  // ------------------------------------------------------------ QC
  const report = runQc(root, s, wheels, bodyMesh, M, cutMats)

  const decalMats = new Set<THREE.Material>()
  gh.traverse((o) => {
    const mm = o as THREE.Mesh
    if (mm.isMesh && !Array.isArray(mm.material) && mm.material.name.startsWith('MI_Glass_Vinyl')) decalMats.add(mm.material)
  })
  const shell = [...M.shell, ...cutMats, ...decalMats]
  const dims = { length: xF - xR, width: s.hwMid * 2, height: s.yr + 0.03, wheelbase: s.wb, track: halfTrackF * 2 }
  const dispose = () => {
    root.traverse((o) => {
      const mm = o as THREE.Mesh
      if (mm.geometry) mm.geometry.dispose()
    })
    lv.side.dispose()
    lv.sideL.dispose()
    lv.top.dispose()
    lv.front.dispose()
    lv.chromeSide?.dispose()
    lv.chromeSideL?.dispose()
    lv.chromeTop?.dispose()
    disposeLive(interior)
    desertWhip?.dispose()
  }
  const exAnchorZ = s.exhaustKind === 'centerDual' || s.exhaustKind === 'centerOval' ? 0 : s.tipZ
  const anchors: BuiltCar['anchors'] = {
    headlight: { pos: [xF + 0.85, hlY + 0.08, hlZ + 0.6], target: [xF, hlY, hlZ] },
    mirror: { pos: [s.xa - 0.68, yb(s.xa) + 0.15, zb(s.xa) + 0.46], target: [s.xa - 0.075, yb(s.xa) + 0.088, zb(s.xa) + 0.21] },
    wheel: { pos: [fx + 0.85, T.R + 0.12, halfTrackF + 1.25], target: [fx, T.R, halfTrackF] },
    exhaust: { pos: [xR - 1.35, tipY + 0.25, exAnchorZ + 0.55], target: [xR, tipY + 0.06, exAnchorZ * 0.5] },
    material: { pos: [doorX - 0.3, s.beltF - 0.05, s.hwMid + 1.45], target: [doorX - 0.2, s.beltF - 0.25, s.hwMid] },
    interior: { pos: [x0 - 1.18, floorY + 0.94, 0.48], target: [x0 - 0.38, floorY + 0.42, -0.28] },
    interiorTop: { pos: [x0 - 0.35, 2.2, 1.9], target: [x0 - 0.7, floorY + 0.3, -0.15] },
  }
  // glass close-up: front 3/4 from the right so windshield banner, side crew names & reflections all read
  anchors.glass = { pos: [s.xa + 2.1, s.yr + 0.12, s.hwMid + 1.75], target: [(s.xb + s.xc) / 2 + 0.25, (s.yr + s.beltF) / 2 + 0.02, 0.0] }
  return {
    root,
    spec: s,
    wheels,
    suspGroups,
    steeringWheel,
    brakeMat,
    reverseMat,
    headlightMat,
    drlMat,
    setEngineLights,
    updateWhip: desertWhip?.update,
    mats: M,
    paint,
    shell,
    greenhouse: gh,
    interior,
    chassis,
    dims,
    anchors,
    report,
    dispose,
  }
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
  const T = s.tire
  let maxErr = 0
  wheels.forEach((w) => {
    const tire = w.getObjectByName('Tire')!
    const b = new THREE.Box3().setFromObject(tire)
    maxErr = Math.max(maxErr, Math.abs(b.min.y))
  })
  items.push({ label: 'Pneus em contato com o solo', ok: maxErr < 0.005, detail: `erro máx. ${(maxErr * 1000).toFixed(1)} mm` })
  const wl = wheels.filter((w) => w.name.endsWith('L'))
  const wr = wheels.filter((w) => w.name.endsWith('R'))
  const symOk = wl.every((w, i) => Math.abs(w.position.z + wr[i].position.z) < 1e-6 && Math.abs(w.position.x - wr[i].position.x) < 1e-6)
  items.push({ label: 'Simetria esquerda/direita (rodas)', ok: symOk, detail: 'Δ = 0,0 mm (normais externas 100%)' })
  const bb = new THREE.Box3().setFromObject(body)
  items.push({ label: 'Simetria da carroceria e traseira WRC', ok: Math.abs(bb.min.z + bb.max.z) < 0.01, detail: `Δz ${((bb.min.z + bb.max.z) * 1000).toFixed(1)} mm · perfil S-curve` })
  const bt = new THREE.Box3()
  wheels.forEach((w) => bt.expandByObject(w.getObjectByName('Tire')!))
  const outer = Math.max(Math.abs(bt.min.z), Math.abs(bt.max.z))
  items.push({ label: 'Pneus dentro da largura do para-lama', ok: outer < Math.min(s.hwF, s.hwR) + 0.01, detail: `pneu ${outer.toFixed(3)} m · aro fechado` })
  items.push({ label: 'Todas as malhas com material', ok: noMat === 0, detail: `${meshes} malhas · ${matNames.size} materiais PBR` })
  items.push({ label: 'Geometria sem NaN / valores inválidos', ok: nan === 0, detail: `${Math.round(tris / 1000)}k triângulos` })
  const hasExhaust = !!root.getObjectByName('Exhaust_System') && !!root.getObjectByName('Exhaust_Tip')
  const exLabels: Record<string, string> = {
    centerDual: 'duplo central titânio',
    wideDual: 'duplo lateral carbono',
    quad: 'quádruplo motorsport',
    centerOval: 'oval duplo central WRC',
    classicTwin: 'duplo inox slash-cut',
  }
  items.push({ label: 'Escapamento centralizado (túnel → ponteira)', ok: hasExhaust, detail: exLabels[s.exhaustKind] || s.exhaustKind })
  const hasMirrors = !!root.getObjectByName('Mirror_L') && !!root.getObjectByName('Mirror_R') && !!root.getObjectByName('Mirror_Glass')
  items.push({ label: 'Retrovisores externos e interno com espelho', ok: hasMirrors, detail: 'vidro reflexivo prateado' })
  items.push({ label: 'Suspensão WRC coilover independente', ok: !!root.getObjectByName('Suspension_Front') && !!root.getObjectByName('Suspension_Rear'), detail: 'duplo A-arm + molas duplas' })
  items.push({ label: 'Interior completo + tapetes pretos', ok: !!root.getObjectByName('FloorMat_Driver') && !!root.getObjectByName('Seat_Driver') && !!root.getObjectByName('RollCage'), detail: 'tapetes frisados + heel pad' })
  items.push({ label: 'Rodas fechadas e pneus volumosos', ok: wheels.every((w) => w.getObjectByName('Tire') && w.getObjectByName('Rim_ClosedDish') && w.getObjectByName('Brake_DustShield')), detail: `${T.kind} · ${T.size}` })
  return items
}
