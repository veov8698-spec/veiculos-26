import * as THREE from 'three'
import type { Mats } from './materials'
import { barBetween, bentTube, cylBetween, extrudeShape, roundedRect, v3, type V3 } from './geo'
import { labelTex, screenTex } from './tex'

export interface Cabin {
  x0: number // front of cabin cavity (firewall)
  xBulk: number // rear bulkhead
  floorY: number
  hw: number // cavity half width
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

function steeringWheel(M: Mats): THREE.Group {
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
  const rim = mesh(new THREE.TubeGeometry(curve, 120, 0.0165, 16, true), M.gripSuede, 'Wheel_Grip_Suede')
  g.add(rim)
  // perforated leather inserts (carbon) + yellow 12 o'clock marker
  const mark = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(-3).concat(pts.slice(0, 4))), 16, 0.0172, 14, false)
  g.add(mesh(mark, M.extinguisher, 'Wheel_TopMarker'))
  // inner stitch ring
  const stitchPts = pts.map((p) => new THREE.Vector3(-0.0168, p.y * 0.985, p.z * 0.985))
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stitchPts, true), 140, 0.0013, 4, true), M.thread, 'Wheel_Stitching'))
  // spokes (carbon) - 3 spoke
  const spokeMat = M.carbonDash
  for (const sz of [-1, 1]) {
    const sp = mesh(new THREE.BoxGeometry(0.012, 0.036, R * 0.9), spokeMat, 'Wheel_Spoke')
    sp.position.set(0, -0.004, sz * (R * 0.5 + 0.03))
    g.add(sp)
  }
  const spB = mesh(new THREE.BoxGeometry(0.012, 0.1, 0.05), spokeMat, 'Wheel_Spoke_Bottom')
  spB.position.set(0, -0.075, 0)
  g.add(spB)
  // hub / boss
  const hub = mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.03, 36), M.aluminiumDark, 'Wheel_Hub')
  hub.rotation.z = Math.PI / 2
  hub.position.x = 0.0
  g.add(hub)
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a21b, metalness: 1, roughness: 0.28 })
  gold.name = 'MI_Anodised_Gold'
  const ring = mesh(new THREE.TorusGeometry(0.036, 0.0045, 10, 32), gold, 'Wheel_Horn_Ring')
  ring.rotation.y = Math.PI / 2
  ring.position.x = -0.017
  g.add(ring)
  const horn = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 28), M.leather, 'Wheel_Horn')
  horn.rotation.z = Math.PI / 2
  horn.position.x = -0.016
  g.add(horn)
  // buttons on spokes
  const bcol = [0xd11a1a, 0xf2b800, 0x1b5be0, 0x22a05a, 0xd11a1a, 0xdcdcdc]
  bcol.forEach((c, i) => {
    const b = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.009, 16), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: 0.15 }), 'Wheel_Button')
    b.rotation.z = Math.PI / 2
    b.position.set(-0.012, -0.002 + (i % 2) * 0.0, (i < 3 ? -1 : 1) * (0.07 + (i % 3) * 0.022))
    g.add(b)
  })
  const rot = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 20), M.stainless, 'Wheel_Rotary')
  rot.rotation.z = Math.PI / 2
  rot.position.set(-0.014, -0.075, 0)
  g.add(rot)
  // quick release + column
  const qr = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 28), M.aluminium, 'QuickRelease')
  qr.rotation.z = Math.PI / 2
  qr.position.x = 0.03
  g.add(qr)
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

function gauge(M: Mats, label: string): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Gauge_' + label
  const cup = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 28), M.interiorPlastic, 'Gauge_Cup')
  cup.rotation.x = Math.PI / 2
  cup.position.z = -0.02
  const bezel = mesh(new THREE.TorusGeometry(0.03, 0.0035, 10, 32), M.chrome, 'Gauge_Bezel')
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  x.fillStyle = '#07090b'
  x.fillRect(0, 0, 256, 256)
  x.strokeStyle = '#e8f1f5'
  x.lineWidth = 3
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.8 + (i / 10) * Math.PI * 1.4
    x.beginPath()
    x.moveTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94)
    x.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112)
    x.stroke()
  }
  x.fillStyle = '#e8f1f5'
  x.font = 'bold 30px Arial'
  x.textAlign = 'center'
  x.fillText(label, 128, 190)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.0285, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35 }))
  face.position.z = -0.001
  face.name = 'Gauge_Face'
  const needle = mesh(new THREE.BoxGeometry(0.022, 0.0016, 0.001), M.extinguisher, 'Gauge_Needle')
  needle.position.set(0.005, 0.005, 0.0)
  needle.rotation.z = 0.7
  const glass = mesh(new THREE.CircleGeometry(0.0285, 32), M.lensClear, 'Gauge_Glass')
  glass.position.z = 0.002
  glass.castShadow = false
  g.add(cup, bezel, face, needle, glass)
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

export function buildInterior(M: Mats, c: Cabin, opts: { harnessRed: boolean; seatAccent: number }): THREE.Group {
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

  // ------- dash
  const dh = c.dashTop
  const prof = new THREE.Shape()
  prof.moveTo(0, flo + 0.1)
  prof.lineTo(0, dh)
  prof.lineTo(-0.3, dh + 0.005)
  prof.quadraticCurveTo(-0.42, dh - 0.01, -0.45, dh - 0.12)
  prof.lineTo(-0.4, flo + 0.34)
  prof.lineTo(-0.2, flo + 0.1)
  prof.closePath()
  const dg = new THREE.ExtrudeGeometry(prof, { depth: c.hw * 2 - 0.06, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 10 })
  dg.translate(0, 0, -(c.hw - 0.03))
  const dash = mesh(dg, M.carbonDash, 'Dashboard')
  dash.position.set(x0 - 0.015, 0, 0)
  root.add(dash)
  // soft-touch upper pad
  const pad = mesh(new THREE.BoxGeometry(0.32, 0.01, c.hw * 2 - 0.1), M.interiorPlastic, 'Dash_TopPad')
  pad.position.set(x0 - 0.17, dh + 0.019, 0)
  root.add(pad)
  // lower knee panel
  const knee = mesh(new THREE.BoxGeometry(0.02, 0.2, c.hw * 2 - 0.2), M.interiorPlastic, 'Dash_KneePanel')
  knee.position.set(x0 - 0.44, flo + 0.36, 0)
  knee.rotation.z = 0.35
  root.add(knee)
  // instrument binnacle in front of driver
  const bin = new THREE.Shape()
  bin.moveTo(0, 0)
  bin.lineTo(0.22, 0)
  bin.lineTo(0.2, 0.12)
  bin.quadraticCurveTo(0.12, 0.15, 0, 0.1)
  bin.closePath()
  const bgm = new THREE.ExtrudeGeometry(bin, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 })
  bgm.translate(0, 0, -0.17)
  const binnacle = mesh(bgm, M.carbonDash, 'Binnacle')
  binnacle.position.set(x0 - 0.3, dh + 0.01, dz)
  root.add(binnacle)
  // cluster screen
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.105), new THREE.MeshStandardMaterial({ map: screenTex('cluster'), emissive: 0xffffff, emissiveMap: screenTex('cluster'), emissiveIntensity: 1.1, roughness: 0.3 }))
  scr.name = 'Cluster_Display'
  const scrHolder = new THREE.Group()
  scrHolder.position.set(x0 - 0.3 - 0.014, dh + 0.075, dz)
  scrHolder.rotation.z = -0.3
  scr.rotation.y = -Math.PI / 2
  const scrCover = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.105), M.lensClear)
  scrCover.rotation.y = -Math.PI / 2
  scrCover.position.x = -0.004
  scrCover.name = 'Cluster_Cover'
  scrHolder.add(scr, scrCover)
  root.add(scrHolder)
  // hmm: screen sits inside binnacle opening -> simple shroud
  const shroud = mesh(new THREE.BoxGeometry(0.1, 0.012, 0.31), M.interiorPlastic, 'Binnacle_Hood')
  shroud.position.set(x0 - 0.3 - 0.07, dh + 0.14, dz)
  shroud.rotation.z = -0.2
  root.add(shroud)

  // telemetry display (aftermarket) on a pillar mount
  const tel = new THREE.Group()
  tel.name = 'Telemetry_Display'
  const telBody = mesh(new THREE.BoxGeometry(0.03, 0.075, 0.12), M.plasticTrim, 'Telemetry_Body')
  const telScr = new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.062), new THREE.MeshStandardMaterial({ map: screenTex('telemetry'), emissive: 0xffffff, emissiveMap: screenTex('telemetry'), emissiveIntensity: 1.2 }))
  telScr.position.x = -0.0158
  telScr.rotation.y = -Math.PI / 2
  tel.add(telBody, telScr)
  tel.position.set(x0 - 0.33, dh + 0.1, dz - 0.3)
  tel.rotation.y = 0.35
  root.add(tel)
  root.add(cylBetween(new THREE.Vector3(x0 - 0.33, dh + 0.01, dz - 0.3), new THREE.Vector3(x0 - 0.33, dh + 0.07, dz - 0.3), 0.007, M.aluminium))

  // vents
  const ventZ = [dz - 0.4, 0.05, 0.22, 0.4].map((z) => Math.max(-c.hw + 0.12, Math.min(c.hw - 0.12, z)))
  ventZ.forEach((z, i) => {
    const v = roundVent(M)
    v.position.set(x0 - 0.435, dh - 0.07 + (i === 1 || i === 2 ? -0.02 : 0), z)
    v.rotation.y = -Math.PI / 2 - 0.0
    v.rotation.x = 0
    v.rotation.set(0, -Math.PI / 2, 0)
    v.rotateX(0)
    v.position.x = x0 - 0.43
    v.rotation.z = 0
    v.rotation.order = 'YXZ'
    v.rotation.x = -0.25
    root.add(v)
  })
  // gauge pod on passenger side
  const pod = mesh(new THREE.BoxGeometry(0.1, 0.075, 0.26), M.carbonDash, 'GaugePod')
  pod.position.set(x0 - 0.3, dh + 0.045, 0.25)
  root.add(pod)
  ;['OIL', 'TURBO', 'WATER'].forEach((l, i) => {
    const gg = gauge(M, l)
    gg.position.set(x0 - 0.352, dh + 0.045, 0.16 + i * 0.09)
    gg.rotation.y = -Math.PI / 2
    root.add(gg)
  })
  // switch panels
  const sp = switchPanel(M, 5)
  sp.position.set(x0 - 0.405, flo + 0.42, 0.0)
  sp.rotation.set(0, 0, -0.35)
  root.add(sp)
  const sp2 = switchPanel(M, 3)
  sp2.position.set(x0 - 0.37, dh - 0.145, dz - 0.5)
  sp2.rotation.set(0, 0, -0.1)
  root.add(sp2)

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
  const wheel = steeringWheel(M)
  wheel.name = 'Steering_Wheel'
  wheel.position.copy(swPos)
  wheel.rotation.z = -0.38
  root.add(wheel)

  // ------- Interior Rearview Mirror with real silvered reflective glass!
  {
    const rvm = new THREE.Group()
    rvm.name = 'Interior_RearviewMirror'
    const stalk = cylBetween(new THREE.Vector3(c.xb + 0.02, c.roofY - 0.025, 0), new THREE.Vector3(c.xb + 0.04, c.roofY - 0.105, 0), 0.006, M.plasticTrim)
    const bodyM = mesh(new THREE.BoxGeometry(0.026, 0.056, 0.215), M.plasticTrim, 'Rearview_Housing')
    bodyM.position.set(c.xb + 0.04, c.roofY - 0.115, 0)
    bodyM.rotation.y = 0.08 // angled slightly toward driver
    const glassM = mesh(new THREE.PlaneGeometry(0.202, 0.046), M.mirror, 'Rearview_MirrorGlass')
    glassM.rotation.y = -Math.PI / 2 + 0.08
    glassM.position.set(c.xb + 0.026, c.roofY - 0.115, 0)
    rvm.add(stalk, bodyM, glassM)
    root.add(rvm)
  }

  // ------- Co-Driver Rally Computer (Terratrip GPS/Pace-Note Display)
  {
    const trip = new THREE.Group()
    trip.name = 'CoDriver_RallyComputer'
    const caseM = mesh(new THREE.BoxGeometry(0.035, 0.085, 0.16), M.interiorPlastic, 'Trip_Body')
    const scrM = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.066),
      new THREE.MeshStandardMaterial({ map: screenTex('telemetry'), emissive: 0xffffff, emissiveMap: screenTex('telemetry'), emissiveIntensity: 0.95, roughness: 0.25 }),
    )
    scrM.name = 'Trip_Screen'
    scrM.rotation.y = -Math.PI / 2
    scrM.position.x = -0.0185
    trip.add(caseM, scrM)
    trip.position.set(x0 - 0.39, dh - 0.03, -dz * 0.92)
    trip.rotation.z = -0.15
    root.add(trip)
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
  const Ws = c.hw - 0.045
  const Wr = c.wRoof
  const seatX = c.x0 - 0.92
  const xh = seatX - 0.34 // main hoop
  const roof = c.roofY - 0.075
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
  const aBaseX = c.x0 - 0.05
  const roofF = c.xb - 0.03
  for (const s of [-1, 1]) {
    // main hoop legs + roof
    tube([[xh, flo, s * Ws], [xh, c.beltY + 0.1, s * Ws], [xh, roof, s * Wr]], 0.12)
    // A-pillar + roof rail
    tube([[aBaseX - 0.04, flo, s * Ws], [aBaseX, c.beltY - 0.02, s * (Ws - 0.02)], [roofF, roof, s * Wr], [xh, roof, s * Wr]], 0.14)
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
    joint([aBaseX, c.beltY - 0.02, s * (Ws - 0.02)])
    joint([roofF, roof, s * Wr])
    joint([xh, roof, s * Wr])
    joint([xh, c.beltY - 0.3, s * Ws])
    joint([xh, c.beltY - 0.1, s * Ws])
    joint([aBaseX - 0.04, c.beltY - 0.28, s * Ws])
    joint([aBaseX - 0.02, c.beltY - 0.05, s * Ws])
    // padding on driver-side door bars and roof
    const padL = 0.32
    const pad = mesh(new THREE.CylinderGeometry(0.034, 0.034, padL, 16), M.foam, 'Padding_DoorBar')
    pad.rotation.z = Math.PI / 2
    pad.position.set(c.x0 - 0.62, c.beltY - 0.1 - 0.0, s * (Ws - 0.0))
    pad.position.y = c.beltY - 0.07
    g.add(pad)
    const padR = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 16), M.foam, 'Padding_Roof')
    padR.rotation.z = Math.PI / 2
    padR.position.set(c.x0 - 0.75, roof - 0.015, s * Wr)
    g.add(padR)
  }
  // roof crossbars & hoop diagonal
  tube([[xh, roof, -Wr], [xh, roof, Wr]], 0.1)
  tube([[roofF, roof, -Wr], [roofF, roof, Wr]], 0.1)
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
  tube([[roofF, roof, -Wr], [xh, roof, Wr]], 0.1)
  return g
}
