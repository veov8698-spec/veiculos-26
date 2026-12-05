import * as THREE from 'three'
import type { Mats } from './materials'
import { bentTube, cylBetween, type V3, v3 } from './geo'

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, name?: string) => {
  const o = new THREE.Mesh(g, m)
  if (name) o.name = name
  o.castShadow = true
  o.receiveShadow = true
  return o
}

function coil(a: THREE.Vector3, b: THREE.Vector3, radius: number, wire: number, turns: number, M: Mats) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const pts: THREE.Vector3[] = []
  const n = turns * 18
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const ang = t * turns * Math.PI * 2
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, t * len, Math.sin(ang) * radius))
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, wire, 8, false)
  const m = mesh(geo, M.spring, 'Coil_Spring')
  const holder = new THREE.Group()
  holder.add(m)
  holder.position.copy(a)
  holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return holder
}

function cvBoot(a: THREE.Vector3, b: THREE.Vector3, M: Mats) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const pts: THREE.Vector2[] = []
  const folds = 7
  for (let i = 0; i <= folds * 2; i++) {
    const t = i / (folds * 2)
    const r = 0.024 + 0.02 * Math.sin(t * Math.PI) * 0.9 + (i % 2) * 0.007
    pts.push(new THREE.Vector2(r, t * len))
  }
  const m = mesh(new THREE.LatheGeometry(pts, 20), M.rubberBlack, 'CV_Boot')
  const h = new THREE.Group()
  h.add(m)
  h.position.copy(a)
  h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  for (const t of [0.0, 1.0]) {
    const clamp = mesh(new THREE.TorusGeometry(0.027, 0.0028, 8, 20), M.stainless, 'Boot_Clamp')
    clamp.rotation.x = Math.PI / 2
    clamp.position.y = t * len
    h.add(clamp)
  }
  return h
}

export interface AxleSpec {
  x: number
  halfTrack: number
  R: number
  front: boolean
  drive: boolean
  strutTopY: number
}

export function buildAxle(a: AxleSpec, M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = a.front ? 'Suspension_Front' : 'Suspension_Rear'
  const { x, R } = a
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'R' : 'L'
    const sg = new THREE.Group()
    sg.name = `Susp_${a.front ? 'F' : 'R'}${side}`
    const t = a.halfTrack
    const lowerBall = new THREE.Vector3(x, R - 0.12, s * (t - 0.115))
    const knuckleUp = new THREE.Vector3(x + 0.01, R + 0.14, s * (t - 0.125))
    // lower A-arm (two legs + bushings)
    for (const dx of [0.24, -0.26]) {
      const chassis = new THREE.Vector3(x + dx, R - 0.07, s * 0.3)
      sg.add(cylBetween(lowerBall, chassis, 0.0125, M.steelPainted, 10))
      const bush = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 14), M.rubberBlack, 'Arm_Bushing')
      bush.rotation.x = Math.PI / 2
      bush.position.copy(chassis)
      bush.rotation.z = 0
      sg.add(bush)
      const sleeve = mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.058, 12), M.aluminium, 'Arm_BushingSleeve')
      sleeve.rotation.x = Math.PI / 2
      sleeve.position.copy(chassis)
      sg.add(sleeve)
    }
    const ball = mesh(new THREE.SphereGeometry(0.02, 14, 10), M.chrome, 'Ball_Joint')
    ball.position.copy(lowerBall)
    sg.add(ball)
    // upper link (rear: wishbone; front: strut only)
    if (!a.front) {
      for (const dx of [0.2, -0.2]) sg.add(cylBetween(knuckleUp.clone().add(new THREE.Vector3(0, 0.02, 0)), new THREE.Vector3(x + dx, R + 0.27, s * 0.32), 0.011, M.steelPainted, 10))
    }
    // coilover
    const bot = new THREE.Vector3(x - 0.015, R - 0.04, s * (t - 0.145))
    const top = new THREE.Vector3(x + 0.015, a.strutTopY, s * (t - 0.275))
    const dir = top.clone().sub(bot)
    const L = dir.length()
    const damper = cylBetween(bot, bot.clone().addScaledVector(dir.clone().normalize(), L * 0.5), 0.03, M.damper)
    damper.name = 'Damper_Body'
    sg.add(damper)
    const rod = cylBetween(bot.clone().addScaledVector(dir.clone().normalize(), L * 0.5), top, 0.0095, M.damperRod)
    rod.name = 'Damper_Rod'
    sg.add(rod)
    sg.add(coil(bot.clone().addScaledVector(dir.clone().normalize(), L * 0.16), top.clone().addScaledVector(dir.clone().normalize(), -0.03), 0.052, 0.0052, 7.5, M))
    const seat = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.008, 24), M.aluminiumDark, 'Spring_Perch')
    seat.position.copy(bot).addScaledVector(dir.clone().normalize(), L * 0.15)
    seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    sg.add(seat)
    const topMount = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), M.aluminium, 'Strut_TopMount')
    topMount.position.copy(top)
    topMount.quaternion.copy(seat.quaternion)
    sg.add(topMount)
    // knuckle clamp to damper
    const clamp = mesh(new THREE.BoxGeometry(0.05, 0.07, 0.04), M.aluminiumDark, 'Strut_Clamp')
    clamp.position.copy(bot.clone().add(new THREE.Vector3(0.0, 0.06, 0.02 * s)))
    sg.add(clamp)
    // remote reservoir
    const resA = top.clone().add(new THREE.Vector3(-0.1, -0.08, 0.0))
    const res = cylBetween(resA, resA.clone().add(new THREE.Vector3(0, 0.12, 0)), 0.02, M.aluminiumDark)
    res.name = 'Damper_Reservoir'
    sg.add(res)
    const resCap = mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 16), M.caliper, 'Reservoir_Cap')
    resCap.position.copy(resA).add(new THREE.Vector3(0, 0.126, 0))
    sg.add(resCap)
    sg.add(mesh(bentTube([[bot.x - 0.01, bot.y + 0.2, bot.z], [resA.x, resA.y + 0.02, resA.z + 0.0]], 0.0055, 0.03, 8), M.rubberBlack, 'Damper_Hose'))
    // tie rod / toe link
    const tr = new THREE.Vector3(x - 0.14, R + 0.02, s * 0.2)
    sg.add(cylBetween(new THREE.Vector3(x - 0.13, R + 0.02, s * (t - 0.12)), tr, 0.008, M.stainless, 10))
    const rodEnd = mesh(new THREE.SphereGeometry(0.014, 12, 8), M.chrome, 'TieRod_End')
    rodEnd.position.set(x - 0.13, R + 0.02, s * (t - 0.12))
    sg.add(rodEnd)
    // driveshaft + CV boots
    if (a.drive) {
      const outerCv = new THREE.Vector3(x, R - 0.02, s * (t - 0.14))
      const innerCv = new THREE.Vector3(x, R - 0.045, s * 0.17)
      sg.add(cylBetween(innerCv, outerCv, 0.0165, M.stainless, 14))
      const boot1 = cvBoot(outerCv, outerCv.clone().lerp(innerCv, 0.18), M)
      const boot2 = cvBoot(innerCv, innerCv.clone().lerp(outerCv, 0.18), M)
      sg.add(boot1, boot2)
    }
    g.add(sg)
  }
  // anti-roll bar
  const arbY = R - 0.09
  const arbX = x + (a.front ? -0.3 : 0.3)
  const arb = bentTube(
    [
      [x - 0.02, arbY - 0.01, -(a.halfTrack - 0.25)],
      [arbX, arbY, -(a.halfTrack - 0.3)],
      [arbX, arbY, a.halfTrack - 0.3],
      [x - 0.02, arbY - 0.01, a.halfTrack - 0.25],
    ],
    0.013,
    0.07,
    12,
  )
  g.add(mesh(arb, M.steelPainted, 'AntiRollBar'))
  for (const s of [-1, 1]) {
    const b = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12), M.rubberBlack, 'ARB_Bushing')
    b.rotation.x = Math.PI / 2
    b.position.set(arbX, arbY, s * 0.25)
    g.add(b)
    g.add(cylBetween(new THREE.Vector3(arbX, arbY, s * (a.halfTrack - 0.3)), new THREE.Vector3(x + 0.02, R - 0.07, s * (a.halfTrack - 0.27)), 0.007, M.stainless, 8))
  }
  // steering rack / rear toe subframe + differential
  if (a.front) {
    const rack = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 18), M.aluminiumDark, 'SteeringRack')
    rack.rotation.x = Math.PI / 2
    rack.position.set(x - 0.14, R + 0.02, 0)
    g.add(rack)
  }
  if (a.drive) {
    const diff = new THREE.Group()
    diff.name = a.front ? 'Differential_Front' : 'Differential_Rear'
    const body = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 32), M.aluminiumDark, 'Diff_Case')
    body.rotation.x = Math.PI / 2
    const cover = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 32), M.cast, 'Diff_Cover')
    cover.rotation.z = Math.PI / 2
    cover.position.x = a.front ? 0.1 : -0.1
    const nose = mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.14, 20), M.aluminiumDark, 'Diff_Pinion_Housing')
    nose.rotation.z = Math.PI / 2
    nose.position.x = a.front ? -0.12 : 0.12
    diff.add(body, cover, nose)
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2
      const bolt = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 6), M.bolt, 'Diff_Bolt')
      bolt.rotation.z = Math.PI / 2
      bolt.position.set(a.front ? 0.108 : -0.108, Math.cos(ang) * 0.082, Math.sin(ang) * 0.082)
      diff.add(bolt)
    }
    for (let i = 0; i < 6; i++) {
      const fin = mesh(new THREE.BoxGeometry(0.17, 0.004, 0.2), M.aluminiumDark, 'Diff_Fin')
      fin.position.set(0, -0.098 + i * 0.0, (i - 2.5) * 0.045)
      fin.rotation.set(0, 0, 0)
      fin.scale.set(0.2, 4, 0.2)
      diff.add(fin)
    }
    diff.position.set(x, R - 0.045, 0)
    g.add(diff)
  }
  return g
}

export function buildEngine(M: Mats, x: number, y: number, mid: boolean): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Engine_Bay'
  const E = new THREE.Group()
  E.name = 'Engine_2.0T'
  const block = mesh(new THREE.BoxGeometry(0.34, 0.34, 0.6), M.aluminiumDark, 'Engine_Block')
  const sump = mesh(new THREE.BoxGeometry(0.3, 0.07, 0.5), M.cast, 'Engine_OilPan')
  sump.position.y = -0.2
  const head = mesh(new THREE.BoxGeometry(0.32, 0.12, 0.58), M.aluminiumDark, 'Cylinder_Head')
  head.position.y = 0.23
  const cover = mesh(new THREE.BoxGeometry(0.26, 0.05, 0.5), M.caliper, 'Cam_Cover')
  cover.position.y = 0.3
  E.add(block, sump, head, cover)
  for (let i = 0; i < 12; i++) {
    const b = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6), M.bolt, 'Cover_Bolt')
    b.position.set((i % 2 ? 1 : -1) * 0.1, 0.327, -0.21 + Math.floor(i / 2) * 0.084)
    E.add(b)
  }
  for (let i = 0; i < 6; i++) {
    const rib = mesh(new THREE.BoxGeometry(0.24, 0.01, 0.012), M.caliper, 'Cover_Rib')
    rib.position.set(0, 0.33, -0.21 + i * 0.084)
    E.add(rib)
  }
  // intake plenum + runners
  const plenum = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 24), M.aluminium, 'Intake_Plenum')
  plenum.rotation.x = Math.PI / 2
  plenum.position.set(-0.19, 0.28, 0)
  E.add(plenum)
  for (let i = 0; i < 4; i++) {
    const z = -0.19 + i * 0.127
    E.add(mesh(bentTube([[-0.19, 0.28, z], [-0.17, 0.27, z], [-0.1, 0.24, z]], 0.024, 0.04, 12), M.aluminium, 'Intake_Runner'))
  }
  // exhaust manifold + turbo
  const man = bentTube([[0.17, 0.17, -0.19], [0.22, 0.12, -0.19], [0.22, 0.06, 0.0]], 0.022, 0.05, 12)
  E.add(mesh(man, M.exhaustRaw, 'Exhaust_Manifold'))
  for (let i = 1; i < 4; i++) E.add(mesh(bentTube([[0.17, 0.17, -0.19 + i * 0.127], [0.22, 0.12, -0.19 + i * 0.127], [0.22, 0.06, 0.0]], 0.022, 0.05, 12), M.exhaustRaw, 'Exhaust_Runner'))
  const turbo = new THREE.Group()
  turbo.name = 'Turbocharger'
  const hot = mesh(new THREE.SphereGeometry(0.07, 24, 16), M.exhaustRaw, 'Turbo_Hot_Housing')
  const cold = mesh(new THREE.CylinderGeometry(0.065, 0.045, 0.07, 24), M.aluminium, 'Turbo_Compressor')
  cold.position.set(0, 0, 0.1)
  cold.rotation.x = Math.PI / 2
  const inlet = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 20), M.aluminiumDark, 'Turbo_Inlet')
  inlet.rotation.x = Math.PI / 2
  inlet.position.z = 0.155
  turbo.add(hot, cold, inlet)
  turbo.position.set(0.28, 0.06, 0.0)
  E.add(turbo)
  // alternator, belt cover
  const alt = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 22), M.aluminiumDark, 'Alternator')
  alt.rotation.z = Math.PI / 2
  alt.position.set(-0.05, -0.05, 0.36)
  E.add(alt)
  const beltCover = mesh(new THREE.BoxGeometry(0.3, 0.3, 0.02), M.plasticTrim, 'Belt_Cover')
  beltCover.position.set(0, 0.0, -0.31)
  E.add(beltCover)
  // gearbox bell
  const gb = mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.4, 28), M.aluminiumDark, 'Gearbox')
  gb.rotation.x = Math.PI / 2
  gb.position.set(0.0, -0.08, 0.5)
  E.add(gb)
  E.position.set(x, y, 0)
  if (mid) {
    E.rotation.y = Math.PI / 2
  }
  g.add(E)
  return g
}

export function buildFrontEnd(M: Mats, frontX: number, y: number, hw: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'CoolingPack'
  const rad = mesh(new THREE.BoxGeometry(0.06, 0.38, hw * 1.2), M.aluminiumDark, 'Radiator_Core')
  rad.position.set(frontX - 0.18, y, 0)
  g.add(rad)
  // fin pattern
  const finMat = M.meshGrille.clone()
  finMat.map = M.meshGrille.map!.clone()
  finMat.map.repeat.set(8, 3)
  const fins = mesh(new THREE.BoxGeometry(0.004, 0.36, hw * 1.15), finMat, 'Radiator_Fins')
  fins.position.set(frontX - 0.145, y, 0)
  g.add(fins)
  const tankL = mesh(new THREE.BoxGeometry(0.07, 0.4, 0.05), M.plasticTrim, 'Radiator_Tank')
  tankL.position.set(frontX - 0.18, y, -hw * 0.6)
  const tankR = tankL.clone()
  tankR.position.z = hw * 0.6
  g.add(tankL, tankR)
  // intercooler
  const ic = mesh(new THREE.BoxGeometry(0.08, 0.2, hw * 1.0), M.aluminium, 'Intercooler')
  ic.position.set(frontX - 0.07, y - 0.1, 0)
  g.add(ic)
  // fan ring
  const fan = new THREE.Group()
  fan.name = 'Cooling_Fan'
  fan.add(mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 36), M.plasticTrim, 'Fan_Shroud'))
  for (let i = 0; i < 9; i++) {
    const b = mesh(new THREE.BoxGeometry(0.01, 0.13, 0.04), M.plasticTrim, 'Fan_Blade')
    b.position.set(0, 0.08 * Math.cos((i / 9) * Math.PI * 2 + Math.PI / 2) * 0 + Math.sin((i / 9) * Math.PI * 2) * 0.08, Math.cos((i / 9) * Math.PI * 2) * 0.08)
    b.rotation.x = (i / 9) * Math.PI * 2
    fan.add(b)
  }
  fan.rotation.y = Math.PI / 2
  fan.position.set(frontX - 0.26, y + 0.0, 0.0)
  g.add(fan)
  // hoses
  g.add(mesh(bentTube([[frontX - 0.24, y + 0.15, hw * 0.6], [frontX - 0.4, y + 0.2, hw * 0.4], [frontX - 0.6, y + 0.18, 0.2]], 0.021, 0.06, 12), M.wireBlue, 'Hose_Coolant_Upper'))
  g.add(mesh(bentTube([[frontX - 0.24, y - 0.15, -hw * 0.6], [frontX - 0.4, y - 0.16, -hw * 0.4], [frontX - 0.6, y - 0.1, -0.1]], 0.021, 0.06, 12), M.wireBlue, 'Hose_Coolant_Lower'))
  g.add(mesh(bentTube([[frontX - 0.07, y - 0.12, hw * 0.5], [frontX - 0.1, y + 0.1, hw * 0.62], [frontX - 0.4, y + 0.2, hw * 0.5]], 0.025, 0.06, 12), M.rubberBlack, 'Hose_Charge_Pipe'))
  const res = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 20), M.lensClear, 'Coolant_Reservoir')
  res.position.set(frontX - 0.55, y + 0.2, -hw * 0.8)
  const cap = mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.025, 20), M.aluminiumDark, 'Reservoir_Cap')
  cap.position.set(frontX - 0.55, y + 0.29, -hw * 0.8)
  g.add(res, cap)
  // battery-less: strut tower brace
  g.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, hw * 1.45, 12), M.aluminium, 'StrutBrace')).children.at(-1)!.rotation.x = Math.PI / 2
  g.children.at(-1)!.position.set(frontX - 0.85, y + 0.3, 0)
  // air filter
  const filt = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 20), M.rubberBlack, 'AirFilter')
  filt.position.set(frontX - 0.6, y + 0.12, hw * 0.78)
  g.add(filt)
  return g
}

export function buildUnderbody(M: Mats, opts: { frontX: number; rearX: number; y0f: number; y0r: number; hw: number; propeller: boolean }): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Underbody'
  const { frontX, rearX, y0f, y0r, hw } = opts
  // skid plates
  const mk = (x0: number, x1: number, y: number, w: number, name: string) => {
    const L = x1 - x0
    const plate = mesh(new THREE.BoxGeometry(L, 0.008, w), M.armorPlate, name)
    plate.position.set((x0 + x1) / 2, y, 0)
    g.add(plate)
    const rib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, w * 0.9), M.armorPlate, 6)
    const m4 = new THREE.Matrix4()
    for (let i = 0; i < 6; i++) {
      m4.setPosition(x0 + 0.1 + (i * (L - 0.2)) / 5, y - 0.008, 0)
      rib.setMatrixAt(i, m4)
    }
    rib.name = name + '_Ribs'
    g.add(rib)
    const boltG = new THREE.CylinderGeometry(0.008, 0.008, 0.006, 6)
    const bolts = new THREE.InstancedMesh(boltG, M.bolt, 16)
    for (let i = 0; i < 16; i++) {
      m4.setPosition(x0 + 0.05 + (i % 8) * ((L - 0.1) / 7), y - 0.007, (i < 8 ? -1 : 1) * (w / 2 - 0.04))
      bolts.setMatrixAt(i, m4)
    }
    g.add(bolts)
  }
  mk(frontX - 0.55, frontX + 0.45 - 0.5, y0f - 0.012, hw * 1.15, 'SkidPlate_Front')
  mk(rearX - 0.3, rearX + 0.55, y0r - 0.012, hw * 1.05, 'SkidPlate_Rear')
  // prop-shaft with centre bearing and u-joints
  if (opts.propeller) {
    const y = 0.26
    const p = cylBetween(new THREE.Vector3(frontX - 0.2, y, 0), new THREE.Vector3(rearX + 0.1, y, 0), 0.04, M.steelPainted, 20)
    p.rotation.set(0, 0, 0)
    p.name = 'Propshaft'
    p.rotation.z = Math.PI / 2
    p.position.set((frontX + rearX) / 2 - 0.05, y, 0)
    p.scale.y = 1
    g.add(p)
    const L = frontX - rearX - 0.3
    p.geometry = new THREE.CylinderGeometry(0.04, 0.04, L, 20)
    for (const px of [frontX - 0.2, rearX + 0.1]) {
      const uj = mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), M.aluminiumDark, 'UniversalJoint')
      uj.position.set(px, y, 0)
      g.add(uj)
    }
    const cb = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20), M.rubberBlack, 'CentreBearing')
    cb.rotation.z = Math.PI / 2
    cb.position.set((frontX + rearX) / 2 - 0.05, y, 0)
    g.add(cb)
  }
  // fuel tank (rear) + straps
  const tank = mesh(new THREE.BoxGeometry(0.62, 0.18, hw * 1.0), M.steelPainted, 'FuelTank')
  tank.position.set(rearX + 0.1, y0r + 0.1, 0)
  g.add(tank)
  for (const dx of [-0.2, 0.2]) {
    const strap = mesh(new THREE.BoxGeometry(0.035, 0.2, hw * 1.02), M.aluminiumDark, 'TankStrap')
    strap.position.set(rearX + 0.1 + dx, y0r + 0.1, 0)
    g.add(strap)
  }
  return g
}

export { v3 }
export type { V3 }
