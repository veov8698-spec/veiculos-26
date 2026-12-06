import * as THREE from 'three'
import type { Mats } from './materials'
import { barBetween, bentTube, cylBetween, extrudeShape, roundedRect, v3, type V3 } from './geo'
import { keypadTex, labelTex, screenTex } from './tex'

export interface Cabin {
  x0: number // front of cabin cavity (firewall)
  xBulk: number // rear bulkhead
  floorY: number
  hw: number // cavity half width
  wBase?: number // windshield base inner half width (prevents front dash/pillars poking outside!)
  beltY: number
  dashTop: number
  roofY: number
  xa: number
  xb: number
  xc: number
  wRoof: number // roof half width (inner)
  driverZ: number
  seatLow: number
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, name?: string) => {
  const o = new THREE.Mesh(g, m)
  if (name) o.name = name
  o.castShadow = true
  o.receiveShadow = true
  return o
}

function tubeMesh(pts: V3[], r: number, mat: THREE.Material, bend = 0.09, name = 'Tube') {
  const m = mesh(bentTube(pts, r, bend, 12, 30), mat, name)
  return m
}

function bucketSeat(M: Mats, accent: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Seat_Bucket'
  // cushion
  const cush = extrudeShape(roundedRect(0.46, 0.5, 0.08), 0.085, 0.028, 8)
  cush.rotateX(-Math.PI / 2)
  cush.rotateY(Math.PI / 2)
  const c = mesh(cush, M.seatFabric, 'Seat_Cushion')
  c.position.set(0.02, 0.07, 0)
  g.add(c)
  // thigh bolsters
  for (const s of [-1, 1]) {
    const bol = mesh(new THREE.CapsuleGeometry(0.04, 0.34, 8, 16), accent, 'Seat_ThighBolster')
    bol.rotation.z = Math.PI / 2
    bol.rotation.y = Math.PI / 2
    bol.position.set(0.03, 0.13, s * 0.215)
    bol.scale.set(1, 1, 0.7)
    g.add(bol)
  }
  const lip = mesh(new THREE.CapsuleGeometry(0.035, 0.3, 8, 16), accent, 'Seat_FrontLip')
  lip.rotation.x = Math.PI / 2
  lip.position.set(0.26, 0.095, 0)
  g.add(lip)
  // back with harness slots
  const back = new THREE.Shape()
  const w = 0.5,
    h = 0.76
  back.moveTo(-w / 2 + 0.06, 0)
  back.lineTo(w / 2 - 0.06, 0)
  back.quadraticCurveTo(w / 2, 0, w / 2, 0.08)
  back.lineTo(w / 2 - 0.015, h * 0.62)
  back.quadraticCurveTo(w / 2 - 0.03, h, w / 2 - 0.11, h)
  back.lineTo(-w / 2 + 0.11, h)
  back.quadraticCurveTo(-w / 2 + 0.03, h, -w / 2 + 0.015, h * 0.62)
  back.lineTo(-w / 2, 0.08)
  back.quadraticCurveTo(-w / 2, 0, -w / 2 + 0.06, 0)
  for (const s of [-1, 1]) {
    const slot = roundedRect(0.06, 0.028, 0.012)
    const pts = slot.getPoints(8).map((p) => new THREE.Vector2(p.x + s * 0.14, p.y + h * 0.66))
    back.holes.push(new THREE.Path(pts.reverse()))
  }
  const bg = new THREE.ExtrudeGeometry(back, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 4, curveSegments: 10 })
  bg.translate(0, 0, -0.03)
  bg.rotateY(Math.PI / 2)
  const bm = mesh(bg, M.seatFabric, 'Seat_Backrest')
  bm.position.set(-0.24, 0.12, 0)
  bm.rotation.z = 0.2
  g.add(bm)
  // wing bolsters (accent fabric) along the back sides
  for (const s of [-1, 1]) {
    const pts: V3[] = [
      [-0.22, 0.2, s * 0.235],
      [-0.2, 0.42, s * 0.245],
      [-0.14, 0.6, s * 0.235],
    ]
    const bolster = tubeMesh([[-0.24, 0.17, s * 0.24], ...pts, [-0.13, 0.66, s * 0.225]] as V3[], 0.032, accent, 0.1, 'Seat_Bolster')
    bolster.rotation.z = 0
    g.add(bolster)
  }
  // carbon shell behind
  const shell = extrudeShape(roundedRect(0.44, 0.7, 0.07), 0.012, 0.005)
  shell.rotateY(Math.PI / 2)
  const sm = mesh(shell, M.carbonGloss, 'Seat_ShellRear')
  sm.position.set(-0.335, 0.52, 0)
  sm.rotation.z = 0.2
  g.add(sm)
  // headrest wings
  for (const s of [-1, 1]) {
    const wing = mesh(new THREE.CapsuleGeometry(0.045, 0.1, 8, 14), accent, 'Seat_HeadWing')
    wing.position.set(-0.1, 0.8, s * 0.2)
    wing.rotation.x = s * 0.2
    g.add(wing)
  }
  // yellow stitching (outline of back + cushion centre)
  const stitch = (pts: V3[], r = 0.0016) => g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v3)), 60, r, 5), M.thread, 'Stitch'))
  const cs = Math.cos(0.2),
    sn = Math.sin(0.2)
  const onBack = (z: number, hv: number): V3 => [-0.24 - hv * sn + 0.055 * cs, 0.12 + hv * cs + 0.055 * sn, z]
  for (const inset of [0.17, 0.12]) {
    const path: V3[] = []
    path.push(onBack(-inset, 0.1))
    path.push(onBack(-inset, 0.45))
    path.push(onBack(-inset + 0.02, 0.62))
    path.push(onBack(inset - 0.02, 0.62))
    path.push(onBack(inset, 0.45))
    path.push(onBack(inset, 0.1))
    stitch(path)
  }
  stitch([[0.2, 0.194, -0.19], [0.2, 0.194, 0.19]])
  stitch([[0.02, 0.194, -0.19], [0.02, 0.194, 0.19]])
  for (const s of [-1, 1]) stitch([[0.25, 0.194, s * 0.19], [-0.15, 0.194, s * 0.19]])
  // seat base + rails
  const base = mesh(new THREE.BoxGeometry(0.46, 0.018, 0.34), M.steelPainted, 'Seat_Frame')
  base.position.set(0.0, 0.0, 0)
  g.add(base)
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(0.5, 0.025, 0.03), M.aluminium, 'Seat_Rail')
    rail.position.set(0.0, -0.02, s * 0.15)
    g.add(rail)
    for (const bx of [-0.2, 0.2]) {
      const bolt = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 6), M.bolt, 'Seat_Bolt')
      bolt.position.set(bx, -0.003, s * 0.15)
      g.add(bolt)
    }
  }
  // label
  const l = labelTex(['STRADA', 'RACE SEAT', 'FIA 8855'], '#0e0e10', '#f2c200')
  const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshStandardMaterial({ map: l, roughness: 0.9 }))
  lm.position.set(-0.1 + 0.002, 0.88, 0)
  lm.rotation.y = Math.PI / 2
  lm.rotation.x = 0
  lm.visible = false
  g.add(lm)
  return g
}

function harness(M: Mats, seatX: number, seatY: number, z: number, barY: number, barX: number, red: boolean): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Harness_6pt'
  const mat = red ? M.harnessRed : M.harness
  const slotY = seatY + 0.5
  for (const s of [-1, 1]) {
    const a = new THREE.Vector3(seatX - 0.3, slotY, z + s * 0.14)
    const b = new THREE.Vector3(barX, barY, z + s * 0.1)
    g.add(barBetween(a, b, 0.05, 0.004, mat))
    // adjuster slider
    const mid = a.clone().lerp(b, 0.5)
    const adj = mesh(new THREE.BoxGeometry(0.03, 0.008, 0.055), M.aluminium, 'Harness_Adjuster')
    adj.position.copy(mid)
    adj.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).normalize())
    g.add(adj)
    // shoulder-to-buckle
    const d = new THREE.Vector3(seatX + 0.12, seatY + 0.06, z + s * 0.05)
    g.add(barBetween(new THREE.Vector3(seatX - 0.3, slotY, z + s * 0.14).add(new THREE.Vector3(0.01, 0.0, 0)), d, 0.05, 0.004, mat))
    // lap belt
    const lapA = new THREE.Vector3(seatX - 0.28, seatY + 0.06, z + s * 0.29)
    g.add(barBetween(lapA, d, 0.05, 0.004, mat))
    // anchor
    const bolt = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.006, 10), M.stainless, 'Harness_Anchor')
    bolt.position.copy(lapA)
    g.add(bolt)
  }
  // central cam-lock buckle
  const buckle = mesh(new THREE.BoxGeometry(0.085, 0.012, 0.085), M.aluminium, 'Buckle_Plate')
  buckle.position.set(seatX + 0.13, seatY + 0.065, z)
  g.add(buckle)
  const rel = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 24), M.towRed, 'Buckle_Release')
  rel.position.set(seatX + 0.13, seatY + 0.075, z)
  g.add(rel)
  const lever = mesh(new THREE.BoxGeometry(0.075, 0.007, 0.014), M.stainless, 'Buckle_Lever')
  lever.position.set(seatX + 0.13, seatY + 0.083, z)
  g.add(lever)
  return g
}

function steeringWheel(M: Mats, wrap?: string, accentHex = '#1b5be0'): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SteeringWheel'
  const R = 0.14
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2
    let y = Math.cos(a) * R
    const z = Math.sin(a) * R * 1.02
    if (y < -0.108) y = -0.108 + (y + 0.108) * 0.0 // flat bottom
    pts.push(new THREE.Vector3(0, y, z))
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2)
  // full-grain leather rim (pebbled grain + subtle sheen)
  const rim = mesh(new THREE.TubeGeometry(curve, 160, 0.0168, 20, true), M.wheelLeather, 'Wheel_Grip_Leather')
  g.add(rim)
  // perforated leather insert zones at 9 & 3 o'clock + thumb ridges
  for (const side of [-1, 1]) {
    const arcPts: THREE.Vector3[] = []
    for (let k = 0; k <= 14; k++) {
      const a = side * (Math.PI / 2) + (k / 14 - 0.5) * 0.9
      arcPts.push(new THREE.Vector3(0, Math.cos(a) * R, Math.sin(a) * R * 1.02))
    }
    const arc = new THREE.CatmullRomCurve3(arcPts, false, 'catmullrom', 0.2)
    g.add(mesh(new THREE.TubeGeometry(arc, 40, 0.01745, 18, false), M.wheelPerf, 'Wheel_Grip_Perforated'))
  }
  // 12 o'clock centre marker (yellow with white stripe)
  const mark = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(-3).concat(pts.slice(0, 4))), 16, 0.0172, 14, false)
  g.add(mesh(mark, M.extinguisher, 'Wheel_TopMarker'))
  const markStripe = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(-1).concat(pts.slice(0, 2))), 8, 0.0176, 12, false)
  g.add(mesh(markStripe, M.thread, 'Wheel_TopMarker_Stripe'))
  // contrast double stitching on both flanks of the rim
  for (const [off, rr] of [[-0.0175, 0.985], [-0.0161, 1.0]] as [number, number][]) {
    const stitchPts = pts.map((p) => new THREE.Vector3(off, p.y * rr, p.z * rr))
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stitchPts, true), 220, 0.0011, 4, true), M.thread, 'Wheel_Stitching'))
  }
  // FIA WRC Rally1 Carbon-Fiber Control Plate + Multi-Switch Rotary Encoders + Magnetic Paddle Shifters
  const spokeMat = M.carbonGloss
  for (const sz of [-1, 1]) {
    const sp = mesh(new THREE.BoxGeometry(0.01, 0.042, R * 0.88), spokeMat, 'Wheel_Spoke')
    sp.position.set(0, -0.004, sz * (R * 0.5 + 0.028))
    g.add(sp)
  }
  const spB = mesh(new THREE.BoxGeometry(0.01, 0.1, 0.048), spokeMat, 'Wheel_Spoke_Bottom')
  spB.position.set(0, -0.075, 0)
  g.add(spB)

  // Sculpted carbon-fiber switch-box faceplate across center hub (MoTeC / Cosworth WRC style)
  const plateSh = roundedRect(0.168, 0.108, 0.022)
  const plateGeo = extrudeShape(plateSh, 0.012, 0.003)
  plateGeo.rotateY(Math.PI / 2)
  const facePlate = mesh(plateGeo, M.carbonGloss, 'Wheel_CarbonSwitchPlate')
  facePlate.position.set(-0.009, -0.012, 0)
  g.add(facePlate)

  // Central billet hub boss + anodized lock ring
  const hub = mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.03, 36), M.aluminiumDark, 'Wheel_Hub')
  hub.rotation.z = Math.PI / 2
  hub.position.x = 0.004
  g.add(hub)
  const ring = mesh(new THREE.TorusGeometry(0.028, 0.0032, 10, 32), M.chrome, 'Wheel_Horn_Ring')
  ring.rotation.y = Math.PI / 2
  ring.position.x = -0.0175
  g.add(ring)
  const horn = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.008, 28), M.glossBlack, 'Wheel_CenterCrest')
  horn.rotation.z = Math.PI / 2
  horn.position.x = -0.0165
  g.add(horn)

  // 8 Backlit tactile motorsport push-buttons with raised CNC aluminum safety collars (4 per side)
  const btnSpecs: [number, number, number][] = [
    [-0.068, 0.026, 0x00e5a3], // RADIO
    [-0.068, -0.002, 0xff2438], // ALS
    [-0.044, 0.022, 0x00d4ff], // STAGE
    [-0.044, -0.006, 0xffb800], // LIMIT
    [0.068, 0.026, 0x00d4ff], // WIPER
    [0.068, -0.002, 0x00e5a3], // LAUNCH
    [0.044, 0.022, 0xffb800], // PAGE
    [0.044, -0.006, 0xf2f4f8], // ACK
  ]
  btnSpecs.forEach(([bz, by, col]) => {
    const guard = mesh(new THREE.CylinderGeometry(0.0092, 0.01, 0.008, 18), M.aluminiumDark, 'Wheel_BtnGuard')
    guard.rotation.z = Math.PI / 2
    guard.position.set(-0.017, by, bz)
    const btnMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.32, emissive: col, emissiveIntensity: 0.55 })
    btnMat.name = 'MI_Wheel_BacklitButton'
    const btn = mesh(new THREE.CylinderGeometry(0.0066, 0.0066, 0.01, 16), btnMat, 'Wheel_Button')
    btn.rotation.z = Math.PI / 2
    btn.position.set(-0.0185, by, bz)
    g.add(guard, btn)
  })

  // 3 Illuminated CNC Rotary Map Encoders (ALS / DIFF / HYBRID) along lower switch plate
  const rotSpecs: [number, number, number][] = [
    [-0.048, -0.042, 0xff2438],
    [0, -0.056, 0x00d4ff],
    [0.048, -0.042, 0x00e5a3],
  ]
  rotSpecs.forEach(([rz, ry, col]) => {
    const dialBase = mesh(new THREE.CylinderGeometry(0.0135, 0.0145, 0.006, 20), new THREE.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.6, emissive: col, emissiveIntensity: 0.35 }), 'Wheel_RotaryRing')
    dialBase.rotation.z = Math.PI / 2
    dialBase.position.set(-0.017, ry, rz)
    const knob = mesh(new THREE.CylinderGeometry(0.0105, 0.0115, 0.014, 16), M.aluminiumDark, 'Wheel_Rotary')
    knob.rotation.z = Math.PI / 2
    knob.position.set(-0.021, ry, rz)
    const pointer = mesh(new THREE.BoxGeometry(0.004, 0.009, 0.0022), M.ledWhite, 'Wheel_RotaryTick')
    pointer.position.set(-0.027, ry + 0.004, rz)
    g.add(dialBase, knob, pointer)
  })

  // Twin Carbon-Fiber Magnetic Gearshift Paddles behind the spokes (+ / -)
  for (const sz of [-1, 1]) {
    const padSh = roundedRect(0.036, 0.115, 0.01)
    const padGeo = extrudeShape(padSh, 0.005, 0.0015)
    padGeo.rotateY(Math.PI / 2)
    const paddle = mesh(padGeo, M.carbonGloss, sz > 0 ? 'Paddle_Upshift' : 'Paddle_Downshift')
    paddle.position.set(0.024, 0.012, sz * 0.098)
    paddle.rotation.y = -sz * 0.14
    const actuator = mesh(new THREE.BoxGeometry(0.022, 0.028, 0.032), M.aluminiumDark, 'Paddle_MagneticActuator')
    actuator.position.set(0.018, 0.005, sz * 0.072)
    g.add(paddle, actuator)
  }

  // Billet quick-release collar + column adapter
  const qr = mesh(new THREE.CylinderGeometry(0.031, 0.033, 0.034, 28), M.aluminium, 'QuickRelease')
  qr.rotation.z = Math.PI / 2
  qr.position.x = 0.032
  g.add(qr)
  void wrap
  void accentHex
  return g
}

function roundVent(M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Vent_Round'
  const bez = mesh(new THREE.TorusGeometry(0.043, 0.006, 10, 36), M.chrome, 'Vent_Bezel')
  const trim = mesh(new THREE.TorusGeometry(0.049, 0.005, 10, 36), M.carbonDash, 'Vent_Trim')
  g.add(bez, trim)
  const back = mesh(new THREE.CircleGeometry(0.042, 32), M.hole, 'Vent_Void')
  back.position.z = -0.02
  g.add(back)
  for (let i = -3; i <= 3; i++) {
    const s = mesh(new THREE.BoxGeometry(0.075, 0.005, 0.012), M.interiorPlastic, 'Vent_Slat')
    s.position.set(0, i * 0.0105, -0.008)
    s.scale.x = Math.sqrt(1 - Math.pow((i * 0.0105) / 0.043, 2))
    s.rotation.x = 0.35
    g.add(s)
  }
  const knob = mesh(new THREE.BoxGeometry(0.018, 0.008, 0.01), M.chrome, 'Vent_Knob')
  knob.position.set(0, 0, 0.0)
  g.add(knob)
  return g
}

function switchPanel(M: Mats, n: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SwitchPanel'
  const plate = mesh(new THREE.BoxGeometry(0.012, 0.055, 0.025 + n * 0.034), M.aluminiumDark, 'Panel_Plate')
  g.add(plate)
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * 0.034
    const cover = mesh(new THREE.BoxGeometry(0.016, 0.028, 0.022), i % 2 ? M.switchRed : M.interiorPlastic, 'Switch_Cover')
    cover.position.set(-0.012, 0, z)
    g.add(cover)
    const tog = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.02, 8), M.stainless, 'Switch_Toggle')
    tog.rotation.z = Math.PI / 2 + 0.3
    tog.position.set(-0.018, 0.0, z)
    g.add(tog)
    for (const sy of [-1, 1]) {
      const sc = mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.004, 6), M.bolt, 'Panel_Screw')
      sc.rotation.z = Math.PI / 2
      sc.position.set(-0.008, sy * 0.022, z + 0.012)
      g.add(sc)
    }
  }
  return g
}

export function buildInterior(M: Mats, c: Cabin, opts: { harnessRed: boolean; seatAccent: number; wheelWrap?: string; ambient?: number }): THREE.Group {
  const root = new THREE.Group()
  root.name = 'Interior'
  const accent = new THREE.MeshStandardMaterial({ color: opts.seatAccent, roughness: 0.9, bumpMap: M.seatFabric.bumpMap, bumpScale: 1.4, envMapIntensity: 0.4 })
  accent.name = 'MI_Seat_Bolster_Suede'
  accent.map = M.seatSuede.map
  const flo = c.floorY
  const dz = c.driverZ
  const x0 = c.x0

  // ------- darkened floor pan + tailored BLACK FLOOR MATS (Tapetes Pretos) + heel pad
  const floorLen = x0 - c.xBulk - 0.02
  const floor = mesh(new THREE.BoxGeometry(floorLen, 0.006, c.hw * 2 - 0.04), M.interiorPlastic, 'Floor_AcousticLiner')
  floor.position.set((x0 + c.xBulk) / 2, flo + 0.004, 0)
  root.add(floor)

  // Tailored black motorsport ribbed rubber/velour floor mats on Driver & Co-Driver footwells!
  const matLen = Math.min(0.76, floorLen * 0.54)
  const matW = Math.max(0.36, c.hw - 0.22)
  const matX = x0 - 0.16 - matLen / 2
  const matBorderMat = opts.harnessRed ? M.harnessRed : M.thread
  for (const [sgn, tag] of [
    [-1, 'Driver'],
    [1, 'CoDriver'],
  ] as [number, string][]) {
    const mz = sgn * (0.16 + matW / 2)
    const matSh = roundedRect(matLen, matW, 0.035)
    const matGeo = extrudeShape(matSh, 0.007, 0.002)
    matGeo.rotateX(Math.PI / 2)
    const fmat = mesh(matGeo, M.floorMat, `FloorMat_${tag}`)
    fmat.position.set(matX, flo + 0.015, mz)
    root.add(fmat)

    // Stitched perimeter binding trim around each black mat
    const trimPts: V3[] = [
      [matX - matLen / 2 + 0.02, flo + 0.016, mz - matW / 2 + 0.02],
      [matX + matLen / 2 - 0.02, flo + 0.016, mz - matW / 2 + 0.02],
      [matX + matLen / 2 - 0.02, flo + 0.016, mz + matW / 2 - 0.02],
      [matX - matLen / 2 + 0.02, flo + 0.016, mz + matW / 2 - 0.02],
      [matX - matLen / 2 + 0.02, flo + 0.016, mz - matW / 2 + 0.02],
    ]
    root.add(mesh(bentTube(trimPts, 0.004, 0.02, 8, 24), matBorderMat, `FloorMat_Binding_${tag}`))

    // Floor retention grommets
    for (const gz of [-matW * 0.28, matW * 0.28]) {
      const clip = mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.005, 16), M.aluminiumDark, 'FloorMat_Clip')
      clip.position.set(matX - matLen * 0.36, flo + 0.018, mz + gz)
      root.add(clip)
    }
  }
  // Driver reinforced black rubber + brushed metal heel pad right below pedals
  const heelPad = mesh(new THREE.BoxGeometry(0.24, 0.005, 0.3), M.rubberBlack, 'Driver_HeelPad')
  heelPad.position.set(x0 - 0.34, flo + 0.018, dz)
  root.add(heelPad)
  for (let i = -2; i <= 2; i++) {
    const gripStrip = mesh(new THREE.BoxGeometry(0.19, 0.003, 0.012), M.aluminiumDark, 'HeelPad_Grip')
    gripStrip.position.set(x0 - 0.34, flo + 0.021, dz + i * 0.052)
    root.add(gripStrip)
  }

  // transmission tunnel + carbon side sill kick-plates
  const tun = mesh(new THREE.BoxGeometry(floorLen - 0.2, 0.11, 0.28), M.carbonDash, 'Tunnel')
  tun.position.set((x0 + c.xBulk) / 2 - 0.06, flo + 0.058, 0)
  root.add(tun)
  for (const sgn of [-1, 1]) {
    const sill = mesh(new THREE.BoxGeometry(floorLen * 0.85, 0.035, 0.045), M.carbonGloss, 'Sill_Cover')
    sill.position.set((x0 + c.xBulk) / 2, flo + 0.02, sgn * (c.hw - 0.025))
    root.add(sill)
  }
  // floor bolts
  const bg = new THREE.CylinderGeometry(0.006, 0.006, 0.004, 6)
  for (let i = 0; i < 28; i++) {
    const b = mesh(bg, M.bolt, 'Floor_Bolt')
    b.position.set(c.xBulk + 0.06 + (i % 7) * ((x0 - c.xBulk - 0.12) / 6), flo + 0.009, i < 14 ? -c.hw + 0.05 : c.hw - 0.05)
    root.add(b)
  }
  // Low waist-height rear firewall (leaves upper cabin & rear glass 100% open and see-through, NO dark block!)
  const bulkH = Math.max(0.24, (c.beltY - flo) * 0.5)
  const bulk = mesh(new THREE.BoxGeometry(0.014, bulkH, c.hw * 2 - 0.06), M.carbonDash, 'Bulkhead_Rear_Low')
  bulk.position.set(c.xBulk + 0.02, flo + bulkH / 2, 0)
  root.add(bulk)
  for (let i = -3; i <= 3; i++) {
    const rib = mesh(new THREE.BoxGeometry(0.016, bulkH - 0.04, 0.012), M.aluminiumDark, 'Bulkhead_Rib')
    rib.position.set(c.xBulk + 0.03, flo + bulkH / 2, i * 0.19)
    root.add(rib)
  }

  // ------- dash (strictly inset inside windshield base & A-pillar width so ZERO corner ever pokes outside!)
  const dh = c.dashTop
  const frontHw = Math.min(c.hw - 0.055, (c.wBase ?? c.hw) - 0.04)
  const prof = new THREE.Shape()
  prof.moveTo(-0.045, flo + 0.1)
  prof.lineTo(-0.055, dh - 0.012)
  prof.lineTo(-0.3, dh + 0.005)
  prof.quadraticCurveTo(-0.42, dh - 0.01, -0.45, dh - 0.12)
  prof.lineTo(-0.4, flo + 0.34)
  prof.lineTo(-0.2, flo + 0.1)
  prof.closePath()
  const dg = new THREE.ExtrudeGeometry(prof, { depth: frontHw * 2, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 3, curveSegments: 16 })
  dg.translate(0, 0, -frontHw)
  const dash = mesh(dg, M.carbonDash, 'Dashboard')
  dash.position.set(x0 - 0.02, 0, 0)
  root.add(dash)
  // Deep matte anti-glare flocked upper dash pad + dark under-dash occlusion liner
  const pad = mesh(new THREE.BoxGeometry(0.26, 0.01, frontHw * 2 - 0.04), M.seatSuede, 'Dash_FlockedPad')
  pad.position.set(x0 - 0.21, dh + 0.016, 0)
  root.add(pad)
  const knee = mesh(new THREE.BoxGeometry(0.02, 0.2, frontHw * 2 - 0.08), M.hole, 'Dash_ShadowCavity')
  knee.position.set(x0 - 0.425, flo + 0.34, 0)
  knee.rotation.z = 0.35
  root.add(knee)

  // Helper for Motorsport Deutsch Autosport circular connector + braided cable loom
  const addAutosportLoom = (parent: THREE.Object3D, plugPos: V3, grommetPos: V3, midPos: V3, bootCol = 0xe6b800) => {
    const plugBody = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 14), M.aluminiumDark, 'Autosport_Connector')
    plugBody.rotation.z = Math.PI / 2
    plugBody.position.set(...plugPos)
    const bootRing = mesh(new THREE.CylinderGeometry(0.0095, 0.0075, 0.012, 14), new THREE.MeshStandardMaterial({ color: bootCol, roughness: 0.55 }), 'Autosport_Boot')
    bootRing.rotation.z = Math.PI / 2
    bootRing.position.set(plugPos[0] + 0.012, plugPos[1], plugPos[2])
    const grom = mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.008, 16), M.rubberBlack, 'Dash_CableGrommet')
    grom.position.set(...grommetPos)
    const cable = tubeMesh([plugPos, midPos, grommetPos], 0.0048, M.rubberBlack, 0.035, 'Motorsport_BraidedLoom')
    parent.add(plugBody, bootRing, grom, cable)
  }

  // Smooth Sculpted Alcantara/Carbon Driver Instrument Binnacle + Detailed Rear Cowl, Heatsink, Base Flange & Autosport Loom!
  {
    const binGrp = new THREE.Group()
    binGrp.name = 'Driver_Binnacle_Assembly'
    // High-segment aerodynamic teardrop cowl profile (tapers smoothly forward toward windshield — ZERO boxy facets!)
    const bin = new THREE.Shape()
    bin.moveTo(-0.02, 0)
    bin.lineTo(0.22, 0)
    bin.bezierCurveTo(0.215, 0.038, 0.165, 0.098, 0.085, 0.126)
    bin.bezierCurveTo(0.035, 0.138, -0.005, 0.132, -0.028, 0.116)
    bin.closePath()
    const bgm = new THREE.ExtrudeGeometry(bin, {
      depth: 0.305,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 4,
      curveSegments: 36,
    })
    bgm.translate(0, 0, -0.1525)
    bgm.computeVertexNormals()
    const binnacle = mesh(bgm, M.seatSuede, 'Binnacle')
    binnacle.position.set(x0 - 0.325, dh + 0.012, dz)
    binGrp.add(binnacle)

    // Bolted CNC billet perimeter base flange anchoring binnacle cleanly onto the dashboard
    const binBase = mesh(extrudeShape(roundedRect(0.265, 0.335, 0.026), 0.009, 0.003, 12).rotateX(-Math.PI / 2), M.aluminiumDark, 'Binnacle_BaseFlange')
    binBase.position.set(x0 - 0.23, dh + 0.02, dz)
    binGrp.add(binBase)
    for (const bxOff of [-0.1, 0.0, 0.1]) {
      for (const bzOff of [-0.152, 0.152]) {
        const bBolt = mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.005, 6), M.bolt, 'Binnacle_BaseBolt')
        bBolt.position.set(x0 - 0.23 + bxOff, dh + 0.024, dz + bzOff)
        binGrp.add(bBolt)
      }
    }

    // Detailed Rear (+X, visible through windshield!): CNC anodized rear heatsink block + 7 cooling fins + twin Autosport looms!
    const rearPlate = mesh(new THREE.BoxGeometry(0.022, 0.068, 0.22), M.aluminiumDark, 'Binnacle_RearBackplate')
    rearPlate.position.set(x0 - 0.165, dh + 0.052, dz)
    rearPlate.rotation.z = -0.38
    binGrp.add(rearPlate)
    for (let f = -3; f <= 3; f++) {
      const fin = mesh(new THREE.BoxGeometry(0.032, 0.062, 0.004), M.aluminium, 'Binnacle_HeatsinkFin')
      fin.position.set(x0 - 0.154, dh + 0.052, dz + f * 0.028)
      fin.rotation.z = -0.38
      binGrp.add(fin)
    }
    addAutosportLoom(binGrp, [x0 - 0.148, dh + 0.046, dz - 0.055], [x0 - 0.115, dh + 0.02, dz - 0.065], [x0 - 0.118, dh + 0.042, dz - 0.06], 0xf2b800)
    addAutosportLoom(binGrp, [x0 - 0.148, dh + 0.046, dz + 0.055], [x0 - 0.115, dh + 0.02, dz + 0.065], [x0 - 0.118, dh + 0.042, dz + 0.06], 0xd91e2a)
    root.add(binGrp)
  }

  // Recessed shadow backing + crisp CNC bezel around Driver MoTeC C187 Display
  const scrHolder = new THREE.Group()
  scrHolder.name = 'Driver_MoTeC_Cluster'
  scrHolder.position.set(x0 - 0.348, dh + 0.072, dz)
  scrHolder.rotation.z = -0.22
  const bezelFrame = mesh(new THREE.BoxGeometry(0.018, 0.12, 0.282), M.glossBlack, 'Cluster_Bezel')
  const cavityBack = mesh(new THREE.PlaneGeometry(0.272, 0.11), M.hole, 'Cluster_AO_Back')
  cavityBack.rotation.y = -Math.PI / 2
  cavityBack.position.x = -0.0095
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.262, 0.104),
    new THREE.MeshStandardMaterial({
      map: screenTex('cluster'),
      emissive: 0xffffff,
      emissiveMap: screenTex('cluster'),
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.05,
    }),
  )
  scr.name = 'Cluster_Display'
  scr.rotation.y = -Math.PI / 2
  scr.position.x = -0.0102
  const scrCover = new THREE.Mesh(new THREE.PlaneGeometry(0.262, 0.104), M.lensClear)
  scrCover.rotation.y = -Math.PI / 2
  scrCover.position.x = -0.0125
  scrCover.name = 'Cluster_Cover'
  scrCover.castShadow = false
  scrHolder.add(bezelFrame, cavityBack, scr, scrCover)
  root.add(scrHolder)

  // Sculpted matte carbon anti-glare visor lip above driver cluster
  const shroud = mesh(new THREE.BoxGeometry(0.095, 0.008, 0.298), M.carbonDash, 'Binnacle_Hood')
  shroud.position.set(x0 - 0.375, dh + 0.136, dz)
  shroud.rotation.z = -0.16
  root.add(shroud)

  // Flush-mounted outer turbine vents (strictly inside frontHw!)
  for (const zRaw of [dz - 0.28, frontHw - 0.1]) {
    const z = Math.max(-frontHw + 0.095, Math.min(frontHw - 0.095, zRaw))
    const v = roundVent(M)
    v.position.set(x0 - 0.464, dh - 0.088, z)
    v.rotation.order = 'YXZ'
    v.rotation.set(0, -Math.PI / 2, -0.18)
    root.add(v)
  }

  // ======================================================================
  // SERIOUS WRC RALLY1 DIGITAL CENTER CONSOLE, MATTE CAN-BUS KEYPAD & CO-DRIVER DISPLAY
  // ======================================================================
  {
    const ambCol = new THREE.Color(opts.ambient ?? 0x1b5be0)
    const ledMat = (intensity = 2.0) => {
      const m = M.ledAmbient.clone()
      m.emissive = ambCol.clone()
      m.emissiveIntensity = intensity
      m.name = 'MI_Ambient_LED'
      return m
    }
    const dashW = frontHw * 2 - 0.02

    // 1) Leather-skinned upper dash (strictly inset inside frontHw & behind windshield base!)
    const skinDepth = 0.23
    const zoneW = Math.max(0.26, frontHw - 0.11)
    const zoneZc = frontHw * 0.5 + 0.015
    for (const [zc, zw, tag] of [
      [-zoneZc, zoneW, 'Driver'],
      [zoneZc, zoneW, 'Passenger'],
    ] as [number, number, string][]) {
      const sk = extrudeShape(roundedRect(skinDepth, zw, 0.04), 0.009, 0.005, 10)
      sk.rotateX(-Math.PI / 2)
      const skin = mesh(sk, M.dashLeather, `Dash_LeatherSkin_${tag}`)
      skin.position.set(x0 - 0.205, dh + 0.022, zc)
      root.add(skin)
      for (const inset of [0.016, 0.025]) {
        const hz = zw / 2 - inset
        const hx = skinDepth / 2 - inset
        const spPts: V3[] = [
          [x0 - 0.205 - hx, dh + 0.034, zc - hz],
          [x0 - 0.205 + hx, dh + 0.034, zc - hz],
          [x0 - 0.205 + hx, dh + 0.034, zc + hz],
          [x0 - 0.205 - hx, dh + 0.034, zc + hz],
          [x0 - 0.205 - hx, dh + 0.034, zc - hz],
        ]
        root.add(mesh(bentTube(spPts, 0.0011, 0.025, 4, 80), opts.harnessRed ? M.harnessRed : M.thread, `Dash_Stitch_${tag}`))
      }
    }
    const rib = mesh(new THREE.BoxGeometry(skinDepth + 0.02, 0.016, 0.068), M.carbonDash, 'Dash_CarbonRib')
    rib.position.set(x0 - 0.205, dh + 0.024, 0)
    root.add(rib)

    // 2) Sleek carbon lower dash trim + subtle recessed ambient LED fibre-optic line
    {
      const sw = new THREE.Shape()
      const hz = dashW / 2 - 0.03
      const N = 28
      for (let i = 0; i <= N; i++) {
        const u = i / N
        const z = -hz + 2 * hz * u
        const y = 0.018 + 0.01 * Math.sin(u * Math.PI * 2 + 0.6)
        if (i === 0) sw.moveTo(z, y)
        else sw.lineTo(z, y)
      }
      for (let i = N; i >= 0; i--) {
        const u = i / N
        const z = -hz + 2 * hz * u
        sw.lineTo(z, -0.018 + 0.008 * Math.sin(u * Math.PI * 2 + 0.6))
      }
      const swg = new THREE.ExtrudeGeometry(sw, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 6 })
      swg.rotateY(-Math.PI / 2)
      swg.translate(-0.006, 0, 0)
      const swoosh = mesh(swg, M.carbonGloss, 'Dash_CarbonSweep')
      swoosh.position.set(x0 - 0.456, dh - 0.168, 0)
      swoosh.rotation.z = 0.12
      root.add(swoosh)
      const led = mesh(new THREE.BoxGeometry(0.004, 0.004, dashW - 0.08), ledMat(1.6), 'Dash_AmbientLED')
      led.position.set(x0 - 0.466, dh - 0.194, 0)
      led.rotation.z = 0.12
      led.castShadow = false
      root.add(led)
      for (const sgn of [-1, 1]) {
        const fl = mesh(new THREE.BoxGeometry(0.24, 0.004, 0.007), ledMat(1.1), 'Footwell_AmbientLED')
        fl.position.set(x0 - 0.3, flo + 0.19, sgn * (frontHw - 0.08))
        fl.rotation.z = -0.5
        fl.castShadow = false
        root.add(fl)
      }
    }

    // 3) Alcantara-wrapped A-pillars + roof-header (strictly tucked INSIDE the curved arched cantrail & front roof drop!)
    for (const sgn of [-1, 1]) {
      const a0 = new THREE.Vector3(c.xa - 0.105, dh - 0.005, sgn * (frontHw - 0.02))
      const a1 = new THREE.Vector3(c.xb - 0.095, c.roofY - 0.082, sgn * (c.wRoof - 0.02))
      const ap = barBetween(a0, a1, 0.048, 0.022, M.seatSuede)
      ap.name = `Pillar_A_Alcantara_${sgn > 0 ? 'R' : 'L'}`
      root.add(ap)
    }
    const header = barBetween(
      new THREE.Vector3(c.xb - 0.075, c.roofY - 0.076, -(c.wRoof - 0.015)),
      new THREE.Vector3(c.xb - 0.075, c.roofY - 0.076, c.wRoof - 0.015),
      0.06,
      0.02,
      M.seatSuede,
    )
    header.name = 'Roof_Header_Alcantara'
    root.add(header)

    // 4) Integrated 12-LED FIA RPM Shift-Light Array housed inside a CNC aluminum bar on top of the driver binnacle!
    const shiftBarBody = mesh(new THREE.BoxGeometry(0.022, 0.017, 0.268), M.glossBlack, 'ShiftLight_Housing')
    shiftBarBody.position.set(x0 - 0.415, dh + 0.143, dz)
    shiftBarBody.rotation.z = -0.16
    root.add(shiftBarBody)
    const leds: { mat: THREE.MeshStandardMaterial; t: number }[] = []
    const colors = [0x00e5a3, 0x00e5a3, 0x00e5a3, 0x00e5a3, 0xffb800, 0xffb800, 0xffb800, 0xffb800, 0xff2028, 0xff2028, 0xff2028, 0x3898ff]
    colors.forEach((col, i) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x101318, emissive: col, emissiveIntensity: 0.12, roughness: 0.3 })
      m.name = 'MI_ShiftLight_LED'
      const l = mesh(new THREE.BoxGeometry(0.006, 0.009, 0.015), m, 'ShiftLight_LED')
      l.position.set(x0 - 0.425, dh + 0.143, dz + (i - (colors.length - 1) / 2) * 0.0205)
      l.rotation.z = -0.16
      l.castShadow = false
      root.add(l)
      leds.push({ mat: m, t: (i + 1) / colors.length })
    })
    root.userData.shiftLeds = leds

    // 5) Driver-Angled Center WRC Digital Console + Detailed CNC Rear Heatsinks, Pedestal Base, Spine Brace & Matte Keypad!
    {
      const tower = new THREE.Group()
      tower.name = 'Center_DigitalConsole'
      tower.position.set(x0 - 0.445, dh - 0.015, 0.025)
      tower.rotation.order = 'YXZ'
      tower.rotation.y = 0.22 // angled 12.6° toward driver!

      // Sculpted center bezel + CNC ribbed rear heatsink casing + top anti-glare sun hood
      const dispPod = mesh(new THREE.BoxGeometry(0.032, 0.145, 0.235), M.carbonDash, 'CenterDisplay_Housing')
      dispPod.position.set(0, 0.078, 0)
      dispPod.rotation.z = -0.18
      const dispHood = mesh(new THREE.BoxGeometry(0.048, 0.006, 0.242), M.carbonDash, 'CenterDisplay_Visor')
      dispHood.position.set(-0.016, 0.148, 0)
      dispHood.rotation.z = -0.18
      const dispBackPlate = mesh(new THREE.BoxGeometry(0.016, 0.122, 0.195), M.aluminiumDark, 'CenterDisplay_RearBackplate')
      dispBackPlate.position.set(0.022, 0.078, 0)
      dispBackPlate.rotation.z = -0.18
      tower.add(dispPod, dispHood, dispBackPlate)

      // 9 Vertical CNC Cooling Fins on the back (+X) of CenterDisplay_Housing!
      for (let f = -4; f <= 4; f++) {
        const fin = mesh(new THREE.BoxGeometry(0.018, 0.112, 0.0035), M.aluminium, 'CenterDisplay_HeatsinkFin')
        fin.position.set(0.034, 0.078, f * 0.021)
        fin.rotation.z = -0.18
        tower.add(fin)
      }

      // Sculpted CNC Billet Dash-Top Base Pedestal + Twin Triangulated A-Struts + Tunnel Spine Column!
      const baseFoot = mesh(extrudeShape(roundedRect(0.155, 0.185, 0.02), 0.012, 0.003, 10).rotateX(-Math.PI / 2), M.aluminiumDark, 'CenterConsole_BasePedestal')
      baseFoot.position.set(0.115, 0.035, 0)
      tower.add(baseFoot)
      for (const bz of [-0.072, 0.072]) {
        for (const bx of [0.06, 0.165]) {
          const bb = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 6), M.bolt, 'Console_BaseBolt')
          bb.position.set(bx, 0.041, bz)
          tower.add(bb)
        }
        // Billet swivel knuckle clamps + diagonal tubular struts from base pedestal into back of screen & keypad!
        const clamp = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 16), M.aluminium, 'Console_SwivelClamp')
        clamp.rotation.x = Math.PI / 2
        clamp.position.set(0.026, 0.068, bz * 0.85)
        tower.add(clamp)
        tower.add(cylBetween(new THREE.Vector3(0.135, 0.038, bz), new THREE.Vector3(0.026, 0.078, bz * 0.85), 0.0075, M.aluminiumDark, 12))
        tower.add(cylBetween(new THREE.Vector3(0.095, 0.038, bz * 0.85), new THREE.Vector3(0.005, -0.065, bz * 0.78), 0.007, M.aluminiumDark, 12))
      }
      // Structural lower carbon/billet spine column anchoring bottom of console down to transmission tunnel!
      const spineH = Math.max(0.14, dh - 0.18 - (flo + 0.11))
      const lowerSpine = mesh(new THREE.BoxGeometry(0.065, spineH, 0.135), M.carbonDash, 'CenterConsole_LowerSpine')
      lowerSpine.position.set(0.015, -0.18 - spineH * 0.42, 0)
      lowerSpine.rotation.z = 0.18
      tower.add(lowerSpine)
      addAutosportLoom(tower, [0.036, 0.052, -0.052], [0.155, 0.038, -0.048], [0.095, 0.062, -0.055], 0xf2b800)
      addAutosportLoom(tower, [0.008, -0.078, 0.048], [0.125, 0.038, 0.048], [0.068, -0.025, 0.052], 0x00b4ff)

      const dispFrame = mesh(new THREE.BoxGeometry(0.01, 0.136, 0.224), M.glossBlack, 'CenterDisplay_Bezel')
      dispFrame.position.set(-0.016, 0.078, 0)
      dispFrame.rotation.z = -0.18
      const dispScr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.208, 0.12),
        new THREE.MeshStandardMaterial({
          map: screenTex('center'),
          emissive: 0xffffff,
          emissiveMap: screenTex('center'),
          emissiveIntensity: 0.98,
          roughness: 0.22,
        }),
      )
      dispScr.name = 'CenterDisplay_Screen'
      dispScr.rotation.order = 'ZYX'
      dispScr.rotation.z = -0.18
      dispScr.rotation.y = -Math.PI / 2
      dispScr.position.set(-0.0218, 0.078, 0)
      const dispGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.208, 0.12), M.lensClear)
      dispGlass.rotation.copy(dispScr.rotation)
      dispGlass.position.set(-0.0235, 0.078, 0)
      dispGlass.castShadow = false
      tower.add(dispFrame, dispScr, dispGlass)

      // Matte Jet-Black Rubber/Carbon FIA CAN-Bus Membrane Keypad (ZERO white glare wash!) + 3D Raised Button Frames!
      const keyPod = new THREE.Group()
      keyPod.name = 'Center_SwitchgearBridge'
      keyPod.position.set(-0.028, -0.095, 0)
      keyPod.rotation.z = -0.44
      const keyHousing = mesh(new THREE.BoxGeometry(0.038, 0.175, 0.225), M.interiorPlastic, 'Keypad_CarbonBox')
      const keyBackAlu = mesh(new THREE.BoxGeometry(0.012, 0.158, 0.205), M.aluminiumDark, 'Keypad_RearPlate')
      keyBackAlu.position.set(0.024, 0, 0)
      // Recessed matte rubber bezel rim framing the keypad so overhead light never washes across the face
      const keyRimTop = mesh(new THREE.BoxGeometry(0.012, 0.008, 0.225), M.interiorPlastic, 'Keypad_BezelLip')
      keyRimTop.position.set(-0.022, 0.084, 0)
      const keyPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(0.195, 0.125),
        new THREE.MeshStandardMaterial({
          map: keypadTex(false),
          emissive: 0xffffff,
          emissiveMap: keypadTex(true),
          emissiveIntensity: 0.88,
          roughness: 0.86,
          metalness: 0.02,
          envMapIntensity: 0.18,
        }),
      )
      keyPanel.name = 'CANBus_MembraneKeypad'
      keyPanel.rotation.y = -Math.PI / 2
      keyPanel.position.set(-0.0198, 0.015, 0)
      keyPod.add(keyHousing, keyBackAlu, keyRimTop, keyPanel)

      // 12 Physical 3D Tactile Silicone Key Guard Dividers across the keypad grid
      for (let r = 0; r < 3; r++) {
        for (let colIdx = 0; colIdx < 4; colIdx++) {
          const kz = (colIdx - 1.5) * 0.0455
          const ky = 0.015 + (1 - r) * 0.038
          const btnCap = mesh(new THREE.BoxGeometry(0.0032, 0.003, 0.036), M.rubberSeal, 'Keypad_TactileRidge')
          btnCap.position.set(-0.0212, ky - 0.015, kz)
          keyPod.add(btnCap)
        }
      }

      // 3 Tactile CNC Anodized Rotary Map Dials + Red Guarded Master Battery Kill Switch along bottom of keypad
      for (const [rz, col] of [
        [-0.072, 0x00d4ff],
        [-0.024, 0xffb800],
        [0.024, 0x00e5a3],
      ] as [number, number][]) {
        const ring = mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.006, 20), new THREE.MeshStandardMaterial({ color: col, metalness: 0.6, roughness: 0.35, emissive: col, emissiveIntensity: 0.28 }), 'Console_RotaryRing')
        ring.rotation.z = Math.PI / 2
        ring.position.set(-0.02, -0.066, rz)
        const dial = mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.014, 16), M.aluminiumDark, 'Console_RotaryKnob')
        dial.rotation.z = Math.PI / 2
        dial.position.set(-0.025, -0.066, rz)
        keyPod.add(ring, dial)
      }
      const killGuard = mesh(new THREE.BoxGeometry(0.018, 0.028, 0.026), M.switchRed, 'FIA_MasterKill_Guard')
      killGuard.position.set(-0.023, -0.066, 0.074)
      const killToggle = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.022, 10), M.chrome, 'FIA_MasterKill_Toggle')
      killToggle.rotation.z = Math.PI / 2 + 0.25
      killToggle.position.set(-0.032, -0.066, 0.074)
      keyPod.add(killGuard, killToggle)

      tower.add(keyPod)
      root.add(tower)
    }

    // 6) Co-driver grab handle on the dash (leather strap on CNC alu mounts)
    {
      const z = Math.min(frontHw - 0.14, c.hw - 0.19)
      const strap = mesh(new THREE.BoxGeometry(0.024, 0.018, 0.18), M.wheelLeather, 'Dash_GripStrap')
      strap.position.set(x0 - 0.478, dh - 0.145, z)
      strap.rotation.z = 0.12
      root.add(strap)
      for (const dzz of [-0.085, 0.085]) {
        const mnt = mesh(new THREE.CylinderGeometry(0.01, 0.011, 0.028, 14), M.aluminiumDark, 'GripStrap_Mount')
        mnt.rotation.z = Math.PI / 2
        mnt.position.set(x0 - 0.462, dh - 0.145, z + dzz)
        root.add(mnt)
      }
    }
  }

  // ------- steering column + wheel
  const swPos = new THREE.Vector3(x0 - 0.5, flo + 0.62, dz)
  const col = cylBetween(new THREE.Vector3(x0 - 0.38, dh - 0.12, dz), swPos.clone().add(new THREE.Vector3(0.0, -0.04, 0)), 0.021, M.interiorPlastic)
  col.name = 'SteeringColumn'
  root.add(col)
  const shr = mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.17, 24), M.interiorPlastic, 'Column_Shroud')
  shr.position.set(x0 - 0.45, flo + 0.55, dz)
  shr.rotation.z = Math.PI / 2 - 0.45
  root.add(shr)
  for (const s of [-1, 1]) {
    const stalk = mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.1, 10), M.plasticTrim, 'Column_Stalk')
    stalk.position.set(x0 - 0.45, flo + 0.58, dz + s * 0.07)
    stalk.rotation.z = Math.PI / 2
    stalk.rotation.x = s * 0.5
    root.add(stalk)
  }
  const wheel = steeringWheel(M, opts.wheelWrap, '#' + (opts.ambient ?? 0x1b5be0).toString(16).padStart(6, '0'))
  wheel.name = 'Steering_Wheel'
  wheel.position.copy(swPos)
  wheel.rotation.z = -0.38
  root.add(wheel)

  // ------- Interior Rearview Mirror with real silvered reflective glass!
  {
    const rvm = new THREE.Group()
    rvm.name = 'Interior_RearviewMirror'
    const stalk = cylBetween(new THREE.Vector3(c.xb + 0.02, c.roofY - 0.025, 0), new THREE.Vector3(c.xb + 0.04, c.roofY - 0.105, 0), 0.006, M.plasticTrim)
    const bodyM = mesh(new THREE.BoxGeometry(0.026, 0.056, 0.215), M.glossBlack, 'Rearview_Housing')
    bodyM.position.set(c.xb + 0.04, c.roofY - 0.115, 0)
    bodyM.rotation.y = 0.08 // angled slightly toward driver
    const glassM = mesh(new THREE.PlaneGeometry(0.202, 0.046), M.mirror, 'Rearview_MirrorGlass')
    glassM.rotation.y = -Math.PI / 2 + 0.08
    glassM.position.set(c.xb + 0.026, c.roofY - 0.115, 0)
    rvm.add(stalk, bodyM, glassM)
    root.add(rvm)
  }

  // ------- Co-Driver FIA Rally Computer (detailed CNC finned rear housing, bolted base plate, cross-braced A-arms & Autosport looms!)
  {
    const trip = new THREE.Group()
    trip.name = 'CoDriver_RallyComputer'
    const caseM = mesh(new THREE.BoxGeometry(0.024, 0.105, 0.185), M.carbonDash, 'Trip_Body')
    const rearSink = mesh(new THREE.BoxGeometry(0.012, 0.088, 0.155), M.aluminiumDark, 'Trip_RearHeatsink')
    rearSink.position.x = 0.016
    for (let f = -3; f <= 3; f++) {
      const tFin = mesh(new THREE.BoxGeometry(0.014, 0.082, 0.003), M.aluminium, 'Trip_HeatsinkFin')
      tFin.position.set(0.024, 0, f * 0.021)
      trip.add(tFin)
    }
    const hoodM = mesh(new THREE.BoxGeometry(0.036, 0.005, 0.19), M.carbonDash, 'Trip_Visor')
    hoodM.position.set(-0.012, 0.052, 0)
    const bezelM = mesh(new THREE.BoxGeometry(0.008, 0.098, 0.176), M.glossBlack, 'Trip_Bezel')
    bezelM.position.x = -0.013
    const scrM = new THREE.Mesh(
      new THREE.PlaneGeometry(0.162, 0.084),
      new THREE.MeshStandardMaterial({
        map: screenTex('telemetry'),
        emissive: 0xffffff,
        emissiveMap: screenTex('telemetry'),
        emissiveIntensity: 0.95,
        roughness: 0.22,
      }),
    )
    scrM.name = 'Trip_Screen'
    scrM.rotation.y = -Math.PI / 2
    scrM.position.x = -0.0178
    const glassM = new THREE.Mesh(new THREE.PlaneGeometry(0.162, 0.084), M.lensClear)
    glassM.rotation.y = -Math.PI / 2
    glassM.position.x = -0.0192
    glassM.castShadow = false
    for (let k = 0; k < 4; k++) {
      const b = mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.006, 12), k === 0 ? M.switchRed : M.aluminium, 'Trip_Button')
      b.rotation.z = Math.PI / 2
      b.position.set(-0.018, 0.032 - k * 0.021, -0.084)
      trip.add(b)
    }
    trip.add(caseM, rearSink, hoodM, bezelM, scrM, glassM)
    const tripZ = Math.min(frontHw - 0.15, -dz * 0.84)
    trip.position.set(x0 - 0.486, dh + 0.038, tripZ)
    trip.rotation.order = 'YXZ'
    trip.rotation.y = -0.1
    trip.rotation.z = -0.16
    root.add(trip)

    // Bolted CNC Billet Dash Base Plate + Triangulated Twin Struts + Crossbar + Autosport Sensor Loom!
    const tripBase = mesh(extrudeShape(roundedRect(0.115, 0.148, 0.016), 0.009, 0.002, 10).rotateX(-Math.PI / 2), M.aluminiumDark, 'Trip_BasePlate')
    tripBase.position.set(x0 - 0.34, dh + 0.025, tripZ)
    root.add(tripBase)
    for (const szOff of [-0.056, 0.056]) {
      for (const sxOff of [-0.04, 0.04]) {
        const tb = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.005, 6), M.bolt, 'Trip_BaseBolt')
        tb.position.set(x0 - 0.34 + sxOff, dh + 0.03, tripZ + szOff)
        root.add(tb)
      }
      const knuckle = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.018, 14), M.aluminium, 'Trip_SwivelClamp')
      knuckle.rotation.x = Math.PI / 2
      knuckle.position.set(x0 - 0.456, dh + 0.038, tripZ + szOff)
      root.add(knuckle)
      root.add(cylBetween(new THREE.Vector3(x0 - 0.315, dh + 0.028, tripZ + szOff), new THREE.Vector3(x0 - 0.458, dh + 0.048, tripZ + szOff), 0.006, M.aluminiumDark, 12))
      root.add(cylBetween(new THREE.Vector3(x0 - 0.365, dh + 0.028, tripZ + szOff), new THREE.Vector3(x0 - 0.458, dh + 0.026, tripZ + szOff), 0.0055, M.aluminiumDark, 12))
    }
    root.add(cylBetween(new THREE.Vector3(x0 - 0.39, dh + 0.036, tripZ - 0.056), new THREE.Vector3(x0 - 0.39, dh + 0.036, tripZ + 0.056), 0.005, M.aluminium, 10))
    addAutosportLoom(root, [x0 - 0.454, dh + 0.032, tripZ - 0.025], [x0 - 0.325, dh + 0.028, tripZ - 0.02], [x0 - 0.39, dh + 0.054, tripZ - 0.025], 0xf2b800)
  }

  // ------- pedals
  const pedals: [number, string][] = [
    [-0.13, 'Clutch'],
    [0.02, 'Brake'],
    [0.16, 'Throttle'],
  ]
  pedals.forEach(([dzp, nm], i) => {
    const pz = dz + dzp
    const px = x0 - 0.22 - (i === 2 ? -0.02 : 0)
    const py = flo + 0.18
    const plate = mesh(new THREE.BoxGeometry(0.012, i === 2 ? 0.17 : 0.1, i === 2 ? 0.075 : 0.09), M.aluminium, 'Pedal_' + nm)
    plate.position.set(px, py + (i === 2 ? 0.0 : 0.02), pz)
    plate.rotation.z = -0.5
    root.add(plate)
    for (let k = 0; k < 6; k++) {
      const knob = mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.006, 8), M.stainless, 'Pedal_Grip')
      knob.position.set(px - 0.006, py + 0.02 + (k % 3) * 0.025 - 0.0, pz + (Math.floor(k / 3) - 0.5) * 0.04)
      knob.rotation.z = Math.PI / 2 - 0.5
      root.add(knob)
    }
    root.add(cylBetween(new THREE.Vector3(px + 0.08, py + 0.13, pz), new THREE.Vector3(px, py + 0.03, pz), 0.008, M.steelPainted))
    const pivot = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), M.aluminiumDark, 'Pedal_Pivot')
    pivot.rotation.x = Math.PI / 2
    pivot.position.set(px + 0.09, py + 0.15, pz)
    root.add(pivot)
  })
  const dead = mesh(new THREE.BoxGeometry(0.012, 0.14, 0.12), M.aluminiumDark, 'Footrest_Dead')
  dead.position.set(x0 - 0.2, flo + 0.1, dz - 0.34)
  dead.rotation.z = -0.8
  root.add(dead)
  const pedalBox = mesh(new THREE.BoxGeometry(0.16, 0.2, 0.5), M.steelPainted, 'PedalBox')
  pedalBox.position.set(x0 - 0.06, flo + 0.2, dz - 0.0)
  root.add(pedalBox)

  // ------- gear shifter + boot + handbrake (centre tunnel)
  const sx = c.x0 - 0.66
  const base = mesh(new THREE.BoxGeometry(0.2, 0.014, 0.19), M.aluminiumDark, 'Shifter_Base')
  base.position.set(sx, flo + 0.115, 0)
  root.add(base)
  const bootPts: THREE.Vector2[] = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    bootPts.push(new THREE.Vector2(0.052 * (1 - t * 0.8) + (i % 2) * 0.006, t * 0.1))
  }
  const boot = mesh(new THREE.LatheGeometry(bootPts, 24), M.boot, 'Shifter_Boot')
  boot.position.set(sx, flo + 0.122, 0)
  root.add(boot)
  const lever = bentTube([[sx, flo + 0.2, 0], [sx - 0.01, flo + 0.3, 0], [sx - 0.04, flo + 0.37, 0]], 0.0085, 0.05, 10)
  root.add(mesh(lever, M.stainless, 'Shifter_Lever'))
  const knob = mesh(new THREE.SphereGeometry(0.027, 28, 20), M.gearKnob, 'Shifter_Knob')
  knob.position.set(sx - 0.043, flo + 0.4, 0)
  root.add(knob)
  const kring = mesh(new THREE.TorusGeometry(0.0235, 0.0025, 8, 28), M.chrome, 'Shifter_Ring')
  kring.rotation.x = Math.PI / 2
  kring.position.set(sx - 0.043, flo + 0.385, 0)
  root.add(kring)
  // hydraulic handbrake
  const hb = new THREE.Group()
  hb.name = 'Handbrake_Hydraulic'
  const hbBase = mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), M.aluminium, 'Handbrake_Block')
  hbBase.position.set(0, 0.025, 0)
  const cyl = mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.1, 14), M.aluminiumDark, 'Handbrake_MasterCyl')
  cyl.rotation.z = Math.PI / 2
  cyl.position.set(0.07, 0.04, 0)
  const lev = bentTube([[0, 0.04, 0], [-0.03, 0.16, 0], [-0.12, 0.32, 0]], 0.0105, 0.07, 10)
  const grip = mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.1, 18), M.gripSuede, 'Handbrake_Grip')
  grip.position.set(-0.14, 0.355, 0)
  grip.rotation.z = 0.5
  const res = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 16), M.lensClear, 'Handbrake_Reservoir')
  res.position.set(0.1, 0.075, 0.0)
  hb.add(hbBase, cyl, mesh(lev, M.stainless, 'Handbrake_Lever'), grip, res)
  hb.position.set(sx - 0.05, flo + 0.12, dz > 0 ? 0.13 : -0.13)
  root.add(hb)
  // console switch plate
  const cons = mesh(new THREE.BoxGeometry(0.34, 0.012, 0.2), M.aluminiumDark, 'Console_Plate')
  cons.position.set(sx + 0.3, flo + 0.115, 0)
  root.add(cons)
  const cp = switchPanel(M, 4)
  cp.position.set(sx + 0.3, flo + 0.145, 0)
  cp.rotation.z = Math.PI / 2
  root.add(cp)

  // ------- seats + harness
  const seatX = x0 - 0.92
  const seatY = flo + 0.17
  const seatZ = [dz, -dz]
  seatZ.forEach((z, i) => {
    const s = bucketSeat(M, accent)
    s.position.set(seatX, seatY, z)
    s.name = i === 0 ? 'Seat_Driver' : 'Seat_CoDriver'
    root.add(s)
    root.add(harness(M, seatX, seatY, z, c.roofY - 0.35, seatX - 0.44, opts.harnessRed))
  })

  // ------- extinguisher on passenger footwell
  const ext = new THREE.Group()
  ext.name = 'FireExtinguisher'
  const body = mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.3, 28), M.extinguisher, 'Extinguisher_Body')
  const domeTop = mesh(new THREE.SphereGeometry(0.046, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.extinguisher, 'Extinguisher_Dome')
  domeTop.position.y = 0.15
  const head = mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.05, 16), M.aluminium, 'Extinguisher_Valve')
  head.position.y = 0.205
  const handle = mesh(new THREE.BoxGeometry(0.1, 0.01, 0.02), M.stainless, 'Extinguisher_Handle')
  handle.position.set(0.03, 0.235, 0)
  const gauge2 = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.014, 16), M.chrome, 'Extinguisher_Gauge')
  gauge2.rotation.x = Math.PI / 2
  gauge2.position.set(0, 0.2, 0.03)
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0465, 0.0465, 0.14, 28, 1, true, -0.9, 1.8), new THREE.MeshStandardMaterial({ map: labelTex(['FIRE', 'AFFF 2.4kg', 'INSPECTED', '2026']), roughness: 0.6 }))
  label.position.y = -0.02
  ext.add(body, domeTop, head, handle, gauge2, label)
  for (const y of [-0.08, 0.07]) {
    const strap = mesh(new THREE.CylinderGeometry(0.0485, 0.0485, 0.022, 28), M.aluminiumDark, 'Extinguisher_Strap')
    strap.position.y = y
    ext.add(strap)
  }
  const hose = tubeMesh([[0, 0.2, 0.035], [0.0, 0.2, 0.12], [-0.05, 0.1, 0.12], [-0.06, -0.1, 0.1]], 0.0065, M.rubberBlack, 0.04, 'Extinguisher_Hose')
  ext.add(hose)
  ext.position.set(x0 - 0.3, flo + 0.2, -dz * 1.0 + (dz < 0 ? 0.25 : -0.25))
  ext.rotation.z = 0.06
  root.add(ext)
  const mount = mesh(new THREE.BoxGeometry(0.06, 0.26, 0.012), M.steelPainted, 'Extinguisher_Bracket')
  mount.position.set(ext.position.x - 0.0, flo + 0.2, ext.position.z + (dz < 0 ? 0.0 : 0.0))
  mount.position.x -= 0.05
  root.add(mount)

  // ------- wiring + ECU
  const ecu = mesh(new THREE.BoxGeometry(0.09, 0.05, 0.16), M.aluminiumDark, 'ECU_Box')
  ecu.position.set(x0 - 0.12, flo + 0.45, -dz * 0.8)
  root.add(ecu)
  const ecuLbl = mesh(new THREE.BoxGeometry(0.002, 0.04, 0.09), M.extinguisher, 'ECU_Label')
  ecuLbl.position.set(x0 - 0.12 - 0.046, flo + 0.45, -dz * 0.8)
  root.add(ecuLbl)
  const wireMats = [M.wireBlue, M.wireRed, M.wireBlack, M.wireBlue, M.wireBlack, M.wireRed]
  wireMats.forEach((wm, i) => {
    const zz = -dz * 0.8 + (i - 2.5) * 0.02
    root.add(tubeMesh([[x0 - 0.12, flo + 0.43, zz], [x0 - 0.2, flo + 0.35 - i * 0.015, zz + 0.06], [x0 - 0.3, flo + 0.2, zz + 0.1], [x0 - 0.46, flo + 0.3 + i * 0.02, zz - 0.04]], 0.0038, wm, 0.05, 'Wire'))
  })

  // ------- Sculpted Full Carbon Door Cards, Impact Foam Pads, Armrests & Pull Straps
  for (const s of [-1, 1]) {
    const zDoor = s * (c.hw - 0.012)
    const dc = mesh(new THREE.BoxGeometry(0.92, c.beltY - flo - 0.1, 0.014), M.carbonDash, `DoorCard_${s > 0 ? 'R' : 'L'}`)
    dc.position.set(x0 - 0.58, (c.beltY + flo) / 2 - 0.02, zDoor)
    root.add(dc)
    // FIA Energy-absorbing door impact bolster + armrest
    const bolster = mesh(new THREE.BoxGeometry(0.68, 0.075, 0.045), M.interiorPlastic, 'Door_ArmrestBolster')
    bolster.position.set(x0 - 0.62, c.beltY - 0.24, zDoor - s * 0.022)
    root.add(bolster)
    // Door speaker mesh ring
    const spk = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.012, 24), M.meshGrille, 'Door_Speaker')
    spk.rotation.x = Math.PI / 2
    spk.position.set(x0 - 0.28, flo + 0.19, zDoor - s * 0.01)
    root.add(spk)
    // Red/Black motorsport nylon door pull strap
    const strap = tubeMesh(
      [
        [x0 - 0.68, c.beltY - 0.12, s * (c.hw - 0.025)],
        [x0 - 0.74, c.beltY - 0.21, s * (c.hw - 0.045)],
        [x0 - 0.86, c.beltY - 0.21, s * (c.hw - 0.045)],
        [x0 - 0.92, c.beltY - 0.12, s * (c.hw - 0.025)],
      ],
      0.011,
      opts.harnessRed ? M.harnessRed : M.strapYellow,
      0.03,
      'Door_Strap',
    )
    strap.scale.set(1, 1, 0.4)
    root.add(strap)
  }
  const ws = switchPanel(M, 2)
  ws.position.set(x0 - 0.56, c.beltY - 0.1, dz < 0 ? dz - 0.33 : dz + 0.33)
  ws.rotation.y = dz < 0 ? Math.PI / 2 : -Math.PI / 2
  ws.rotation.set(0, 0, 0)
  ws.scale.set(1, 1, 1)
  ws.visible = false
  root.add(ws)

  root.add(buildCage(M, c))
  return root
}

export function buildCage(M: Mats, c: Cabin): THREE.Group {
  const g = new THREE.Group()
  g.name = 'RollCage'
  const flo = c.floorY + 0.03
  const Ws = Math.min(c.hw - 0.055, (c.wBase ?? c.hw) - 0.035)
  const Wr = c.wRoof - 0.025
  const seatX = c.x0 - 0.92
  const xh = seatX - 0.34 // main hoop
  const roof = c.roofY - 0.082
  const tr = 0.0185
  const tube = (pts: V3[], bend = 0.1, r = tr) => g.add(tubeMesh(pts, r, M.cage, bend, 'CageTube'))
  const joint = (p: V3, r = tr * 1.2) => {
    const s = mesh(new THREE.SphereGeometry(r, 12, 10), M.weld, 'Weld_Node')
    s.position.set(...p)
    g.add(s)
  }
  const foot = (p: V3) => {
    const pl = mesh(new THREE.BoxGeometry(0.1, 0.006, 0.1), M.steelPainted, 'Mount_Plate')
    pl.position.set(p[0], c.floorY + 0.008, p[2])
    g.add(pl)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const b = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6), M.bolt, 'Mount_Bolt')
        b.position.set(p[0] + sx * 0.037, c.floorY + 0.014, p[2] + sz * 0.037)
        g.add(b)
      }
  }
  const aBaseX = Math.min(c.x0 - 0.11, c.xa - 0.14)
  const roofF = c.xb - 0.09
  const roofFrontY = roof - 0.024
  // Clamp roof padding strictly between roofF - 0.04 and xh + 0.05 so it NEVER pokes through the arched windshield header!
  const padFrontX = Math.min(roofF - 0.04, c.x0 - 0.56)
  const padRearX = Math.max(xh + 0.05, padFrontX - 0.34)
  const padRoofLen = Math.max(0.16, padFrontX - padRearX)
  const padRoofMidX = (padFrontX + padRearX) * 0.5

  for (const s of [-1, 1]) {
    // main hoop legs + roof
    tube([[xh, flo, s * Ws], [xh, c.beltY + 0.1, s * Ws], [xh, roof, s * Wr]], 0.12)
    // A-pillar + roof rail
    tube([[aBaseX - 0.04, flo, s * Ws], [aBaseX, c.beltY - 0.03, s * (Ws - 0.02)], [roofF, roofFrontY, s * Wr], [xh, roof, s * Wr]], 0.14)
    // door bars (two + X)
    tube([[aBaseX - 0.04, c.beltY - 0.28, s * Ws], [xh, c.beltY - 0.3, s * Ws]], 0.1)
    tube([[aBaseX - 0.02, c.beltY - 0.05, s * Ws], [xh, c.beltY - 0.1, s * Ws]], 0.1)
    tube([[aBaseX - 0.04, c.beltY - 0.28, s * Ws], [xh, c.beltY - 0.1, s * Ws]], 0.1)
    tube([[aBaseX - 0.02, c.beltY - 0.05, s * Ws], [xh, c.beltY - 0.3, s * Ws]], 0.1)
    // rear stays
    tube([[xh, roof, s * Wr], [c.xBulk + 0.08, c.beltY - 0.1, s * (Ws - 0.1)], [c.xBulk + 0.08, flo, s * (Ws - 0.1)]], 0.1)
    // sill bar
    tube([[aBaseX - 0.04, flo, s * Ws], [xh, flo, s * Ws]], 0.1)
    foot([aBaseX - 0.04, 0, s * Ws])
    foot([xh, 0, s * Ws])
    foot([c.xBulk + 0.08, 0, s * (Ws - 0.1)])
    joint([xh, c.beltY + 0.1, s * Ws])
    joint([aBaseX, c.beltY - 0.03, s * (Ws - 0.02)])
    joint([roofF, roofFrontY, s * Wr])
    joint([xh, roof, s * Wr])
    joint([xh, c.beltY - 0.3, s * Ws])
    joint([xh, c.beltY - 0.1, s * Ws])
    joint([aBaseX - 0.04, c.beltY - 0.28, s * Ws])
    joint([aBaseX - 0.02, c.beltY - 0.05, s * Ws])
    // padding on driver-side door bars and roof (strictly contained inside roof rail!)
    const padL = 0.32
    const pad = mesh(new THREE.CylinderGeometry(0.032, 0.032, padL, 16), M.foam, 'Padding_DoorBar')
    pad.rotation.z = Math.PI / 2
    pad.position.set(c.x0 - 0.62, c.beltY - 0.075, s * Ws)
    g.add(pad)
    const padR = mesh(new THREE.CylinderGeometry(0.026, 0.026, padRoofLen, 16), M.foam, 'Padding_Roof')
    padR.rotation.z = Math.PI / 2
    padR.position.set(padRoofMidX, roof - 0.016, s * Wr)
    g.add(padR)
  }
  // roof crossbars & hoop diagonal
  tube([[xh, roof, -Wr], [xh, roof, Wr]], 0.1)
  tube([[roofF, roofFrontY, -Wr], [roofF, roofFrontY, Wr]], 0.1)
  tube([[xh, c.beltY + 0.1, -Ws], [xh, roof, Wr]], 0.05)
  tube([[xh, c.beltY + 0.1, Ws], [xh, roof, -Wr]], 0.05)
  // harness bar
  tube([[xh + 0.02, c.roofY - 0.35, -Ws], [xh + 0.02, c.roofY - 0.35, Ws]], 0.1)
  // dash hoop
  tube([[aBaseX - 0.02, c.beltY - 0.02, -Ws + 0.02], [aBaseX - 0.02, c.beltY - 0.02, Ws - 0.02]], 0.1)
  // Rear X-brace between rear stays + anodized rear strut-tower bar (visible through clear rear glass!)
  const rxBack = c.xBulk + 0.08
  tube([[xh, roof, -Wr], [rxBack, flo + 0.08, Ws - 0.1]], 0.05)
  tube([[xh, roof, Wr], [rxBack, flo + 0.08, -(Ws - 0.1)]], 0.05)
  const rearBrace = cylBetween(new THREE.Vector3(rxBack, flo + 0.22, -(Ws - 0.08)), new THREE.Vector3(rxBack, flo + 0.22, Ws - 0.08), 0.016, M.aluminium, 14)
  rearBrace.name = 'Rear_StrutBrace'
  g.add(rearBrace)
  // roof diagonal
  tube([[roofF, roofFrontY, -Wr], [xh, roof, Wr]], 0.1)
  return g
}
