import * as THREE from 'three'
import type { Mats } from './materials'
import { barBetween, bentTube, cylBetween, extrudeShape, roundedRect, slab, type V3, v3 } from './geo'
import { plateTex } from './tex'

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, name?: string) => {
  const o = new THREE.Mesh(g, m)
  if (name) o.name = name
  o.castShadow = true
  o.receiveShadow = true
  return o
}
/** extrude a shape along local +x (forward) */
function extrudeX(shape: THREE.Shape, depth: number, bevel = 0.002) {
  const g = extrudeShape(shape, depth, bevel)
  g.rotateY(Math.PI / 2)
  return g
}
function frameShape(w: number, h: number, r: number, t: number) {
  const s = roundedRect(w, h, r)
  const hole = roundedRect(w - 2 * t, h - 2 * t, Math.max(0.002, r - t))
  s.holes.push(new THREE.Path(hole.getPoints(10).reverse()))
  return s
}

export type HeadKind = 'dual' | 'round' | 'slim' | 'quad'

/** Multi-layer headlamp. local +x is forward (outwards), width along z, centred. */
export function headlight(w: number, h: number, depth: number, kind: HeadKind, M: Mats, mirrored = false): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Headlight'
  const rad = kind === 'round' ? Math.min(w, h) / 2 : 0.025
  const outer = kind === 'round' ? new THREE.Shape().absarc(0, 0, rad, 0, Math.PI * 2, false) : roundedRect(w, h, rad)
  // 1 outer lens with physical thickness
  const lens = mesh(extrudeX(outer, 0.012, 0.003), M.lensClear, 'Lens_Outer')
  lens.position.x = -0.006
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(lens)
  // 2 inner secondary lens (stepped, slightly smaller)
  const inner = kind === 'round' ? new THREE.Shape().absarc(0, 0, rad - 0.01, 0, Math.PI * 2, false) : roundedRect(w - 0.02, h - 0.02, rad * 0.8)
  const lens2 = mesh(extrudeX(inner, 0.004, 0.001), M.lensClear, 'Lens_Inner')
  lens2.position.x = -0.026
  lens2.castShadow = false
  lens2.renderOrder = 3
  g.add(lens2)
  // 3 seal gasket + bezel
  const gasket = mesh(extrudeX(frameShape(w + 0.012, h + 0.012, rad, 0.008), 0.006, 0.0008), M.rubberSeal, 'Gasket')
  gasket.position.x = -0.003
  g.add(gasket)
  const bezel = mesh(extrudeX(frameShape(w + 0.03, h + 0.03, rad + 0.008, 0.012), 0.008, 0.001), M.plasticTrim, 'Bezel')
  bezel.position.x = 0.0
  g.add(bezel)
  // 4 housing (rear carcass) - open box
  const wall = 0.006
  const hx = -depth / 2 - 0.02
  const back = mesh(new THREE.BoxGeometry(wall, h, w), M.plasticGrey, 'Housing_Back')
  back.position.x = -depth - 0.016
  g.add(back)
  for (const sy of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(depth, wall, w), M.plasticGrey, 'Housing_Wall')
    p.position.set(hx, (sy * h) / 2, 0)
    g.add(p)
  }
  for (const sz of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(depth, h, wall), M.plasticGrey, 'Housing_Wall')
    p.position.set(hx, 0, (sz * w) / 2)
    g.add(p)
  }
  // 5 chrome reflector backdrop (stepped panels)
  const refl = mesh(new THREE.BoxGeometry(0.004, h * 0.86, w * 0.94), M.reflector, 'Reflector_Backplate')
  refl.position.x = -depth - 0.008
  g.add(refl)
  // 6 projector units
  const n = kind === 'round' ? 1 : kind === 'slim' ? 2 : kind === 'quad' ? 2 : 2
  const unitR = kind === 'round' ? rad * 0.62 : Math.min(h * 0.36, w / (n * 2.2))
  for (let i = 0; i < n; i++) {
    const zc = n === 1 ? 0 : (i - (n - 1) / 2) * (w * 0.44)
    const yc = kind === 'slim' ? h * 0.05 : -h * 0.04
    const u = new THREE.Group()
    u.name = 'Projector'
    // parabolic reflector bowl (lathe)
    const pts: THREE.Vector2[] = []
    for (let k = 0; k <= 14; k++) {
      const t = k / 14
      pts.push(new THREE.Vector2(0.006 + unitR * t, -(1 - t * t) * (depth * 0.55)))
    }
    const bowl = new THREE.LatheGeometry(pts, 36)
    bowl.rotateZ(-Math.PI / 2)
    const bowlM = M.reflector.clone()
    bowlM.side = THREE.DoubleSide
    u.add(mesh(bowl, bowlM, 'Reflector_Bowl'))
    // barrel + shutter
    const barrel = mesh(new THREE.CylinderGeometry(unitR * 0.58, unitR * 0.66, depth * 0.45, 28), M.aluminiumDark, 'Projector_Barrel')
    barrel.rotation.z = Math.PI / 2
    barrel.position.x = -depth * 0.15
    u.add(barrel)
    // projector lens
    const pl = mesh(new THREE.SphereGeometry(unitR * 0.58, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.32), M.lensClear, 'Projector_Lens')
    pl.rotation.z = -Math.PI / 2
    pl.scale.set(0.9, 1, 1)
    pl.position.x = -depth * 0.2 + 0.006
    pl.renderOrder = 3
    u.add(pl)
    const ring = mesh(new THREE.TorusGeometry(unitR * 0.74, 0.0042, 8, 36), M.ledWhite, 'LED_Halo')
    ring.rotation.y = Math.PI / 2
    ring.position.x = -depth * 0.1
    u.add(ring)
    const ring2 = mesh(new THREE.TorusGeometry(unitR * 0.62, 0.003, 8, 36), M.stainless, 'Projector_Retainer')
    ring2.rotation.y = Math.PI / 2
    ring2.position.x = -depth * 0.1 + 0.008
    u.add(ring2)
    // bracket + screws
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const s = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.01, 8), M.bolt, 'Fixing_Screw')
      s.rotation.z = Math.PI / 2
      s.position.set(-depth * 0.26, Math.cos(a) * unitR * 0.84, Math.sin(a) * unitR * 0.84)
      u.add(s)
    }
    u.position.set(-0.022, yc, zc)
    g.add(u)
  }
  // 7 divider between projectors + LED DRL elements
  if (n > 1) {
    const div = mesh(new THREE.BoxGeometry(depth * 0.9, h * 0.8, 0.004), M.plasticTrim, 'Divider')
    div.position.set(-depth * 0.5 - 0.01, 0, 0)
    g.add(div)
  }
  const nLed = kind === 'round' ? 0 : 9
  for (let i = 0; i < nLed; i++) {
    const t = (i / (nLed - 1) - 0.5) * (w * 0.84)
    const led = mesh(new THREE.BoxGeometry(0.004, h * 0.065, w * 0.05), M.ledWhite, 'LED_DRL')
    led.position.set(-0.03, h * 0.38, t)
    g.add(led)
  }
  // turn signal strip (amber) + support rail
  if (kind !== 'round') {
    const rail = mesh(new THREE.BoxGeometry(0.006, 0.006, w * 0.88), M.chrome, 'Support_Rail')
    rail.position.set(-0.034, h * 0.3, 0)
    g.add(rail)
    const amber = mesh(new THREE.BoxGeometry(0.004, h * 0.07, w * 0.4), M.ledAmber, 'LED_Turn')
    amber.position.set(-0.034, -h * 0.4, mirrored ? w * 0.15 : -w * 0.15)
    g.add(amber)
  }
  return g
}

/** Tail lamp: translucent lens, chrome reflector, ribs, LED rows. local +x = outward (rearwards if rotated by caller) */
export function taillight(w: number, h: number, depth: number, M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Taillight'
  const outer = roundedRect(w, h, 0.02)
  const lens = mesh(extrudeX(outer, 0.012, 0.003), M.lensRed, 'Lens_Red')
  lens.position.x = -0.006
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(lens)
  const bezel = mesh(extrudeX(frameShape(w + 0.025, h + 0.025, 0.026, 0.01), 0.007, 0.001), M.plasticTrim, 'Bezel')
  g.add(bezel)
  const wall = 0.005
  const back = mesh(new THREE.BoxGeometry(wall, h, w), M.plasticGrey, 'Housing_Back')
  back.position.x = -depth - 0.012
  g.add(back)
  const refl = mesh(new THREE.BoxGeometry(0.004, h * 0.9, w * 0.94), M.reflector, 'Reflector')
  refl.position.x = -depth - 0.008
  g.add(refl)
  for (const sy of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(depth, wall, w), M.plasticGrey, 'Housing_Wall')
    p.position.set(-depth / 2 - 0.01, (sy * h) / 2, 0)
    g.add(p)
  }
  for (const sz of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(depth, h, wall), M.plasticGrey, 'Housing_Wall')
    p.position.set(-depth / 2 - 0.01, 0, (sz * w) / 2)
    g.add(p)
  }
  // dividers
  for (const k of [-0.18, 0.18]) {
    const d = mesh(new THREE.BoxGeometry(depth * 0.8, h * 0.9, 0.004), M.plasticTrim, 'Divider')
    d.position.set(-depth / 2 - 0.01, 0, k * w)
    g.add(d)
  }
  // LED rows
  const geo = new THREE.SphereGeometry(0.0055, 10, 8)
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 12; i++) {
      const led = mesh(geo, M.ledRed, 'LED_Brake')
      led.position.set(-depth * 0.5, (r - 1) * h * 0.22, (i / 11 - 0.5) * w * 0.8)
      g.add(led)
    }
  // reverse lamp (white) + turn (amber)
  const rev = mesh(new THREE.CylinderGeometry(h * 0.14, h * 0.14, 0.006, 20), M.lensClear, 'Reverse_Lens')
  rev.rotation.z = Math.PI / 2
  rev.position.set(-0.02, 0, w * 0.34)
  g.add(rev)
  const bulb = mesh(new THREE.SphereGeometry(h * 0.07, 12, 8), M.ledWhite, 'Reverse_Bulb')
  bulb.position.set(-0.05, 0, w * 0.34)
  g.add(bulb)
  return g
}

/** Side mirror: attaches at origin (door), housing extends to +z. facing -x for glass. */
export function sideMirror(M: Mats, body: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Mirror'
  // base sail (triangular plastic)
  const sail = new THREE.Shape()
  sail.moveTo(-0.06, 0)
  sail.lineTo(0.06, 0)
  sail.lineTo(0.025, 0.07)
  sail.lineTo(-0.02, 0.07)
  sail.closePath()
  const sg = extrudeShape(sail, 0.022, 0.003)
  sg.rotateX(Math.PI / 2)
  sg.translate(0, 0.0, 0)
  const sailMesh = mesh(sg, M.plasticTrim, 'Mirror_Base')
  sailMesh.rotation.set(0, 0, 0)
  sailMesh.position.set(0, 0, 0.0)
  g.add(sailMesh)
  // stalk arm
  g.add(cylBetween(new THREE.Vector3(0.01, 0.02, 0.01), new THREE.Vector3(0.0, 0.06, 0.12), 0.011, M.plasticTrim))
  g.add(cylBetween(new THREE.Vector3(0.03, 0.015, 0.012), new THREE.Vector3(0.02, 0.055, 0.12), 0.007, M.aluminiumDark))
  // housing shell (painted upper, carbon lower)
  const shell = extrudeShape(roundedRect(0.19, 0.115, 0.05), 0.07, 0.022)
  shell.rotateY(Math.PI / 2)
  const sh = mesh(shell, M.carbonGloss, 'Mirror_Housing')
  sh.position.set(0.0, 0.085, 0.2)
  g.add(sh)
  const cap = extrudeShape(roundedRect(0.18, 0.045, 0.02), 0.064, 0.012)
  cap.rotateY(Math.PI / 2)
  const capM = mesh(cap, body, 'Mirror_Cap')
  capM.position.set(0.004, 0.118, 0.2)
  g.add(capM)
  // frame
  const fr = mesh(extrudeX(frameShape(0.168, 0.098, 0.034, 0.008), 0.01, 0.0015), M.plasticTrim, 'Mirror_Frame')
  fr.position.set(-0.034, 0.085, 0.2)
  g.add(fr)
  // convex smoked reflective glass
  const gl = new THREE.CircleGeometry(0.5, 40)
  const p = gl.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i)
    p.setZ(i, -0.012 * (x * x + y * y) * 4)
  }
  gl.computeVertexNormals()
  gl.scale(0.156, 0.087, 1)
  gl.rotateY(-Math.PI / 2)
  const glass = mesh(gl, M.mirror, 'Mirror_Glass')
  glass.position.set(-0.03, 0.085, 0.2)
  g.add(glass)
  // blinker repeater
  const rep = mesh(new THREE.BoxGeometry(0.01, 0.014, 0.05), M.ledAmber, 'Mirror_Repeater')
  rep.position.set(0.04, 0.085, 0.265)
  g.add(rep)
  return g
}

export function licensePlate(text: string, M: Mats, rearFacing: boolean): THREE.Group {
  const g = new THREE.Group()
  g.name = rearFacing ? 'Plate_Rear' : 'Plate_Front'
  const tex = plateTex(text)
  const pm = M.plate.clone()
  pm.map = tex
  pm.bumpMap = tex
  pm.bumpScale = 1.4
  pm.name = 'MI_Plate_Printed'
  const plate = mesh(extrudeX(roundedRect(0.52, 0.11, 0.006), 0.003, 0.0006), pm, 'Plate_Blank')
  // texture sits on front face of extrusion (+x); make a thin overlay plane for printing
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.514, 0.108), pm)
  face.rotation.y = Math.PI / 2
  face.position.x = 0.0025
  face.name = 'Plate_Print'
  const base = mesh(extrudeX(roundedRect(0.52, 0.11, 0.006), 0.003, 0.0006), M.aluminiumDark, 'Plate_Substrate')
  g.add(base, plate, face)
  const frame = mesh(extrudeX(frameShape(0.548, 0.138, 0.014, 0.012), 0.008, 0.001), M.plateFrame, 'Plate_Frame')
  frame.position.x = -0.001
  g.add(frame)
  for (const sx of [-0.235, 0.235])
    for (const sy of [-0.04, 0.04]) {
      const screw = mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 6), M.stainless, 'Plate_Screw')
      screw.rotation.z = Math.PI / 2
      screw.position.set(0.0075, sy, sx)
      g.add(screw)
    }
  if (rearFacing) g.rotation.y = Math.PI
  return g
}

/** Exhaust tip: hollow, rolled lip, dark inner, heat-tinted. axis +x */
export function exhaustTip(radius: number, length: number, M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Exhaust_Tip'
  const wall = 0.0035
  const pts = [
    [radius + wall, 0],
    [radius + wall, length - 0.008],
    [radius + wall * 0.6, length],
    [radius - wall * 0.2, length - 0.002],
    [radius - wall, length - 0.006],
    [radius - wall, 0],
  ].map(([r, x]) => new THREE.Vector2(r, x))
  const lg = new THREE.LatheGeometry(pts, 40)
  lg.rotateZ(-Math.PI / 2)
  const cols: number[] = []
  const pos = lg.attributes.position
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getX(i) / length))
    // titanium heat tint: blue near mouth -> gold -> steel
    if (t > 0.55) c.setHSL(0.6 - (1 - t) * 0.1, 0.55, 0.38 + (1 - t) * 0.1)
    else c.setHSL(0.11 + t * 0.1, 0.45, 0.42)
    cols.push(c.r, c.g, c.b)
  }
  lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.add(mesh(lg, M.exhaust, 'Tip_Shell'))
  const inner = mesh(new THREE.CylinderGeometry(radius - wall * 1.2, radius - wall * 1.2, length * 0.6, 32), M.hole, 'Tip_Interior_Soot')
  inner.rotation.z = Math.PI / 2
  inner.position.x = length * 0.55
  g.add(inner)
  const plug = mesh(new THREE.CircleGeometry(radius - wall, 32), M.hole, 'Tip_Bore_Dark')
  plug.rotation.y = -Math.PI / 2
  plug.position.x = length * 0.62
  g.add(plug)
  return g
}

/** Complete exhaust line from header to tip with joints, muffler, hangers and heat shield. */
export function exhaustSystem(path: V3[], tipRadius: number, M: Mats, opts: { muffler: number; mufflerLen: number; shield?: boolean }): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Exhaust_System'
  const geo = bentTube(path, 0.03, 0.12, 14, 36)
  // heat tint along tube
  const pos = geo.attributes.position
  const cols: number[] = []
  const c = new THREE.Color()
  const rings = pos.count / 15
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / 15) / rings
    if (t < 0.2) c.setHSL(0.09 + t * 0.4, 0.5, 0.38)
    else c.setHSL(0.6, 0.04, 0.5 - t * 0.08)
    cols.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.add(mesh(geo, M.exhaust, 'Exhaust_Pipe'))
  // flex joint (bellows) near start
  const p1 = v3(path[1])
  const p2 = v3(path[2])
  const dir = p2.clone().sub(p1).normalize()
  const flexC = p1.clone().addScaledVector(dir, 0.15)
  for (let i = 0; i < 6; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 20), M.stainless)
    t.position.copy(flexC).addScaledVector(dir, i * 0.012)
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir)
    g.add(t)
  }
  // muffler canister
  const last = path.length - 1
  const a = v3(path[last - 1])
  const b = v3(path[last])
  const md = b.clone().sub(a)
  const mdir = md.clone().normalize()
  const mc = b.clone().addScaledVector(mdir, -0.2 - opts.mufflerLen / 2)
  const muff = new THREE.Mesh(new THREE.CylinderGeometry(opts.muffler, opts.muffler, opts.mufflerLen, 36), M.stainless)
  muff.position.copy(mc)
  muff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mdir)
  muff.name = 'Muffler'
  muff.castShadow = true
  g.add(muff)
  for (const e of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(opts.muffler, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.stainless)
    cap.scale.set(1, 0.35, 1)
    cap.position.copy(mc).addScaledVector(mdir, (e * opts.mufflerLen) / 2)
    cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mdir.clone().multiplyScalar(e))
    g.add(cap)
  }
  // band clamps + hangers
  for (const t of [-0.35, 0.35]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(opts.muffler + 0.003, 0.004, 8, 28), M.aluminiumDark)
    band.position.copy(mc).addScaledVector(mdir, t * opts.mufflerLen)
    band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mdir)
    g.add(band)
    const hang = cylBetween(band.position.clone().add(new THREE.Vector3(0, opts.muffler, 0)), band.position.clone().add(new THREE.Vector3(0, opts.muffler + 0.06, 0)), 0.008, M.rubberBlack)
    g.add(hang)
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.03), M.steelPainted)
    br.position.copy(band.position).add(new THREE.Vector3(0, opts.muffler + 0.062, 0))
    g.add(br)
  }
  if (opts.shield) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(opts.mufflerLen * 0.95, 0.004, opts.muffler * 2.5), M.heatShield)
    sh.position.copy(mc).add(new THREE.Vector3(0, opts.muffler + 0.02, 0))
    sh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(mdir.x, 0, mdir.z).normalize())
    sh.name = 'HeatShield'
    g.add(sh)
    for (const t of [-0.4, 0.4]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 6), M.bolt)
      bolt.position.copy(sh.position).add(new THREE.Vector3(mdir.x * t * opts.mufflerLen, 0.006, 0))
      g.add(bolt)
    }
  }
  // tip
  const tip = exhaustTip(tipRadius, 0.14, M)
  tip.position.copy(b).addScaledVector(mdir, -0.04)
  tip.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), mdir)
  g.add(tip)
  // pipe-to-tip step-down collar
  const col = mesh(new THREE.CylinderGeometry(tipRadius * 0.8, 0.034, 0.05, 24), M.stainless, 'Collar')
  col.position.copy(b).addScaledVector(mdir, -0.065)
  col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mdir)
  g.add(col)
  return g
}

function airfoil(chord: number, thick: number, camber: number) {
  const up: [number, number][] = []
  const lo: [number, number][] = []
  const N = 16
  for (let i = 0; i <= N; i++) {
    const x = Math.pow(i / N, 1.6)
    const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4)
    const yc = -camber * Math.sin(Math.PI * x) * 0.5 // inverted camber: belly convex, top face near-flat (downforce)
    up.push([x * chord, (yc + yt) * chord])
    lo.push([x * chord, (yc - yt) * chord])
  }
  const s = new THREE.Shape()
  up.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
  for (let i = lo.length - 2; i >= 0; i--) s.lineTo(lo[i][0], lo[i][1])
  return s
}

/** Wing element: leading edge at origin, chord along -x, span along z */
export function wingElement(span: number, chord: number, aoa: number, M: Mats, gurney = true) {
  const g = new THREE.Group()
  g.name = 'Wing_Element'
  const shape = airfoil(chord, 0.062, 0.09)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, curveSegments: 1, steps: 1 })
  geo.translate(0, 0, -span / 2)
  geo.rotateY(Math.PI)
  const m = mesh(geo, M.carbonGloss, 'Wing_Blade')
  g.add(m)
  if (gurney) {
    const gf = mesh(new THREE.BoxGeometry(0.012, 0.03, span), M.carbonGloss, 'Gurney_Flap')
    gf.position.set(-chord + 0.006, 0.012, 0)
    g.add(gf)
  }
  g.rotation.z = aoa
  return g
}

/**
 * Wing endplate: slim rally-style plate. Lower edge rises toward the rear, upper edge is raked
 * (low at the leading edge, tallest at the trailing edge) with softened corners and a rolled edge.
 * Local +x forward, wing leading edge at x = 0; plate is centred on the blade tip (z = side).
 */
export function wingEndplate(chordLen: number, h: number, M: Mats, side: 1 | -1 | number) {
  const L = chordLen
  const s = new THREE.Shape()
  s.moveTo(0.028, -0.2 * h)
  s.lineTo(-L * 0.55, -0.26 * h)
  s.quadraticCurveTo(-L * 0.9, -0.3 * h, -L - 0.012, -0.12 * h)
  s.quadraticCurveTo(-L - 0.026, 0.0, -L - 0.022, 0.5 * h)
  s.quadraticCurveTo(-L - 0.02, 0.66 * h, -L * 0.93, 0.66 * h)
  s.lineTo(-L * 0.45, 0.42 * h)
  s.lineTo(0.0, 0.2 * h)
  s.quadraticCurveTo(0.036, 0.14 * h, 0.028, -0.2 * h)
  const g = extrudeShape(s, 0.006, 0.0016)
  const m = mesh(g, M.carbonGloss, 'Wing_Endplate')
  const holder = new THREE.Group()
  holder.add(m)
  holder.position.z = typeof side === 'number' ? side + Math.sign(side) * 0.0 : side
  return holder
}

/** Door handle with pocket */
export function doorHandle(M: Mats, body: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  g.name = 'DoorHandle'
  const pocket = mesh(new THREE.BoxGeometry(0.012, 0.05, 0.17), M.hole, 'Handle_Pocket')
  pocket.position.x = 0.0
  g.add(pocket)
  const lever = new THREE.Group()
  const lg = mesh(extrudeShape(roundedRect(0.14, 0.024, 0.01), 0.02, 0.004), body, 'Handle_Lever')
  lg.rotation.y = Math.PI / 2
  lg.position.x = 0.006
  lever.add(lg)
  g.add(lever)
  const lock = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 16), M.stainless, 'Keyhole')
  lock.rotation.x = Math.PI / 2
  lock.position.set(0.0, 0.0, 0.0)
  lock.visible = false
  g.add(lock)
  return g
}

/** Windshield wiper pair parked on glass plane */
export function wiper(M: Mats, len: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Wiper'
  const blade = mesh(new THREE.BoxGeometry(0.014, 0.012, len), M.rubberBlack, 'Wiper_Blade_Rubber')
  const spine = mesh(new THREE.BoxGeometry(0.016, 0.006, len * 0.97), M.steelPainted, 'Wiper_Spine')
  spine.position.y = 0.009
  const arm = mesh(new THREE.BoxGeometry(0.012, 0.006, len * 0.62), M.steelPainted, 'Wiper_Arm')
  arm.position.set(0.0, 0.016, len * 0.3)
  const pivot = mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.03, 14), M.aluminiumDark, 'Wiper_Pivot')
  pivot.position.set(0, 0.01, len * 0.62)
  g.add(blade, spine, arm, pivot)
  return g
}

export function towEye(M: Mats, strap: boolean): THREE.Group {
  const g = new THREE.Group()
  g.name = strap ? 'Tow_Strap_Loop' : 'Tow_Hook'
  const plate = mesh(new THREE.BoxGeometry(0.012, 0.075, 0.075), M.steelPainted, 'Tow_Bracket')
  plate.position.x = -0.006
  g.add(plate)
  const loop = mesh(new THREE.TorusGeometry(0.036, strap ? 0.011 : 0.0085, 10, 28), strap ? M.strapYellow : M.towRed, 'Tow_Loop')
  loop.position.x = 0.02
  loop.rotation.y = Math.PI / 2
  loop.scale.set(1, 0.8, 1)
  g.add(loop)
  const stem = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), M.steelPainted, 'Tow_Stem')
  stem.rotation.z = Math.PI / 2
  stem.position.x = 0.004
  g.add(stem)
  for (const sy of [-0.025, 0.025]) {
    const b = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6), M.bolt, 'Tow_Bolt')
    b.rotation.z = Math.PI / 2
    b.position.set(0.001, sy, 0.03)
    g.add(b)
  }
  return g
}

export function fuelCap(M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'FuelCap'
  const ring = mesh(new THREE.CylinderGeometry(0.06, 0.062, 0.008, 36), M.aluminium, 'Fuel_Ring')
  ring.rotation.z = Math.PI / 2
  const cap = mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 36), M.aluminiumDark, 'Fuel_Cap')
  cap.rotation.z = Math.PI / 2
  cap.position.x = 0.004
  const lever = mesh(new THREE.BoxGeometry(0.01, 0.012, 0.075), M.towRed, 'Fuel_Lever')
  lever.position.x = 0.012
  g.add(ring, cap, lever)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const b = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.006, 6), M.bolt, 'Fuel_Bolt')
    b.rotation.z = Math.PI / 2
    b.position.set(0.006, Math.cos(a) * 0.053, Math.sin(a) * 0.053)
    g.add(b)
  }
  return g
}

export function hoodPin(M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'HoodPin'
  const base = mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.006, 20), M.aluminiumDark, 'HoodPin_Base')
  const pin = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.04, 10), M.stainless, 'HoodPin_Shaft')
  pin.position.y = 0.02
  const loop = mesh(new THREE.TorusGeometry(0.014, 0.0022, 6, 20, Math.PI * 1.5), M.stainless, 'HoodPin_Clip')
  loop.position.y = 0.032
  loop.rotation.x = Math.PI / 2
  g.add(base, pin, loop)
  return g
}

export function roundLamp(r: number, M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'DrivingLamp'
  const body = mesh(new THREE.CylinderGeometry(r, r * 0.92, 0.07, 36), M.steelPainted, 'Lamp_Housing')
  body.rotation.z = Math.PI / 2
  body.position.x = -0.035
  const rim = mesh(new THREE.TorusGeometry(r, 0.006, 10, 40), M.chrome, 'Lamp_Rim')
  rim.rotation.y = Math.PI / 2
  const refl = mesh(new THREE.SphereGeometry(r * 0.94, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.reflector, 'Lamp_Reflector')
  refl.rotation.z = Math.PI / 2
  refl.scale.set(0.5, 1, 1)
  refl.position.x = -0.03
  const bulb = mesh(new THREE.SphereGeometry(r * 0.28, 16, 12), M.ledWhite, 'Lamp_Bulb')
  bulb.position.x = -0.035
  const lens = mesh(new THREE.CylinderGeometry(r, r, 0.008, 40), M.lensClear, 'Lamp_Lens')
  lens.rotation.z = Math.PI / 2
  lens.position.x = -0.002
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(body, rim, refl, bulb, lens)
  return g
}

/** row of rivets/bolts along a 3D curve */
export function rivetsAlong(pts: THREE.Vector3[], count: number, r: number, mat: THREE.Material, normal: (p: THREE.Vector3) => THREE.Vector3) {
  const curve = new THREE.CatmullRomCurve3(pts)
  const geo = new THREE.CylinderGeometry(r, r * 1.15, r * 0.9, 8)
  const inst = new THREE.InstancedMesh(geo, mat, count)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt(i / Math.max(1, count - 1))
    const n = normal(p)
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
    m4.compose(p, q, new THREE.Vector3(1, 1, 1))
    inst.setMatrixAt(i, m4)
  }
  inst.name = 'Rivets'
  inst.castShadow = true
  return inst
}

export { barBetween, slab }
