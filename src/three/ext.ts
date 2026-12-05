import * as THREE from 'three'
import type { Mats } from './materials'
import { barBetween, bentTube, cylBetween, extrudeShape, roundedRect, slab, type V3 } from './geo'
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

/** Corner-wrapping WRC headlamp. local +x is forward (outwards), width along z.
 *  NOTE: extrudeX rotates Y by +PI/2, mapping shape_X -> -local_Z!
 *  So shape_X = -zLocal guarantees 100% alignment between extruded lens/housing and internal projectors/LEDs!
 */
export function headlight(w: number, h: number, depth: number, kind: HeadKind, M: Mats, mirrored = false): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Headlight'
  // Front lamp sits at +xF with no 180° Y flip:
  // Right lamp (mirrored=false, world +z): outboard corner is local +z -> outSgn = +1.
  // Left lamp  (mirrored=true,  world -z): outboard corner is local -z -> outSgn = -1.
  const outSgn = mirrored ? -1 : 1
  const hw = w * 0.5
  const hh = h * 0.5

  const makeContour = (sw: number, sh: number) => {
    if (kind === 'round') {
      const r = Math.min(hw, hh) * sw
      return new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false)
    }
    // Swept aggressive eagle-eye corner contour: sharp lower-inboard nose, rising swept upper-outboard fender wing!
    // Remember: shape X = -local Z!
    const xIn = -(-outSgn * hw * sw)
    const xOut = -(outSgn * hw * sw)
    const yTop = hh * sh
    const yBot = -hh * sh
    const s = new THREE.Shape()
    s.moveTo(xIn, -yTop * 0.12)
    s.quadraticCurveTo(xIn * 0.85, yTop * 0.78, 0, yTop * 0.92)
    s.quadraticCurveTo(xOut * 0.75, yTop * 1.06, xOut * 1.02, yTop * 0.55)
    s.quadraticCurveTo(xOut * 1.06, -yTop * 0.25, xOut * 0.72, yBot * 0.95)
    s.quadraticCurveTo(0, yBot * 1.02, xIn * 0.88, yBot * 0.72)
    s.quadraticCurveTo(xIn * 1.04, yBot * 0.35, xIn, -yTop * 0.12)
    return s
  }

  // 1) Stealth dark carbon/black deep housing shell (replaces washed-out grey box!)
  const housingGeo = extrudeX(makeContour(1.06, 1.08), depth + 0.02, 0.006)
  housingGeo.translate(-depth * 0.5 - 0.008, 0, 0)
  g.add(mesh(housingGeo, M.carbonGloss, 'Headlight_Housing'))

  const innerVoid = extrudeX(makeContour(0.96, 0.96), 0.016, 0.002)
  innerVoid.translate(-0.014, 0, 0)
  g.add(mesh(innerVoid, M.hole, 'Headlight_DarkInterior'))

  // 2) Twin Bi-LED Crystal Projectors + Angel-Eye Halos
  const n = kind === 'round' ? 1 : 2
  const unitR = kind === 'round' ? Math.min(hw, hh) * 0.62 : Math.min(h * 0.31, w * 0.2)
  for (let i = 0; i < n; i++) {
    const zc = n === 1 ? 0 : (i === 0 ? -outSgn : outSgn) * (w * 0.21)
    const yc = n === 1 ? 0 : i === 1 ? hh * 0.05 : -hh * 0.04
    const u = new THREE.Group()
    u.name = 'Projector'

    const barrel = mesh(new THREE.CylinderGeometry(unitR * 0.68, unitR * 0.78, 0.045, 28), M.aluminiumDark, 'Projector_Shroud')
    barrel.rotation.z = Math.PI / 2
    barrel.position.x = -0.022
    u.add(barrel)

    const bezelRing = mesh(new THREE.TorusGeometry(unitR * 0.72, 0.0045, 10, 32), M.chrome, 'Projector_Ring')
    bezelRing.rotation.y = Math.PI / 2
    bezelRing.position.x = -0.002
    u.add(bezelRing)

    const halo = mesh(new THREE.TorusGeometry(unitR * 0.82, 0.004, 8, 32), M.ledWhite, 'LED_Halo')
    halo.rotation.y = Math.PI / 2
    halo.position.x = -0.004
    u.add(halo)

    // Glowing crystal projector dome
    const pl = mesh(new THREE.SphereGeometry(unitR * 0.56, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), M.ledWhite, 'Projector_Core')
    pl.rotation.z = -Math.PI / 2
    pl.position.x = -0.008
    u.add(pl)

    u.position.set(0.004, yc, zc)
    g.add(u)
  }

  // 3) WRC Corner-Hugging Ice-White LED DRL Boomerang Blade + Amber Turn Strip
  if (kind !== 'round') {
    const drlPts: V3[] = [
      [0.008, -hh * 0.46, -outSgn * hw * 0.78],
      [0.009, -hh * 0.66, 0],
      [0.01, -hh * 0.58, outSgn * hw * 0.68],
      [0.01, hh * 0.42, outSgn * hw * 0.88],
      [0.009, hh * 0.68, outSgn * hw * 0.35],
    ]
    g.add(mesh(bentTube(drlPts, 0.0075, 0.03, 10, 36), M.ledWhite, 'LED_DRL_Blade'))

    const turnPts: V3[] = [
      [0.008, hh * 0.52, -outSgn * hw * 0.72],
      [0.009, hh * 0.66, -outSgn * hw * 0.05],
    ]
    g.add(mesh(bentTube(turnPts, 0.006, 0.02, 8, 20), M.ledAmber, 'LED_Turn'))
  }

  // 4) Flush Clear Polycarbonate Aerodynamic Outer Lens Dome
  const lensGeo = extrudeX(makeContour(1.0, 1.0), 0.009, 0.004)
  lensGeo.translate(0.014, 0, 0)
  const lens = mesh(lensGeo, M.lensClear, 'Lens_Outer')
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(lens)

  return g
}

/** Organic WRC Rally1 swept almond / cat-eye tail lamp with 3D neon C-clamp light-pipe & smoked carbon housing.
 *  IMPORTANT: extrudeX maps shape_X -> -local_Z! Using -zLocal in makeAlmond guarantees 100% alignment with cPts!
 */
export function taillight(w: number, h: number, depth: number, M: Mats, mirrored = false): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Taillight'
  // After caller rotates Y by ~PI: local +z maps to world -z.
  // Right lamp (mirrored=true, sd=+1): outboard corner is world +z -> local -z -> outSgn = -1.
  // Left lamp  (mirrored=false, sd=-1): outboard corner is world -z -> local +z -> outSgn = +1.
  const outSgn = mirrored ? -1 : 1
  const hw = w * 0.52
  const hh = h * 0.54

  const makeAlmond = (scaleW: number, scaleH: number) => {
    const s = new THREE.Shape()
    // Negate local Z for shape X because extrudeX rotates Y by +PI/2 (Z_local = -X_shape)!
    const xOut = -(outSgn * hw * scaleW)
    const xIn = -(-outSgn * hw * scaleW)
    const yTop = hh * scaleH
    const yBot = -hh * scaleH
    s.moveTo(xIn, yTop * 0.14)
    s.quadraticCurveTo(xIn * 0.35, yTop * 1.02, xOut * 0.45, yTop * 0.98)
    s.quadraticCurveTo(xOut * 1.06, yTop * 0.92, xOut * 1.04, yTop * 0.08)
    s.quadraticCurveTo(xOut * 1.02, yBot * 0.96, xOut * 0.35, yBot * 0.96)
    s.quadraticCurveTo(xIn * 0.3, yBot * 0.78, xIn, yTop * 0.14)
    return s
  }

  // Deep sculpted gloss-carbon aerodynamic housing shell
  const housingGeo = extrudeX(makeAlmond(1.07, 1.1), depth + 0.024, 0.007)
  housingGeo.translate(-depth * 0.5 - 0.006, 0, 0)
  g.add(mesh(housingGeo, M.carbonGloss, 'Taillight_Housing'))

  // Dark inner cavity pocket (prevents any light leak from behind)
  const cavGeo = extrudeX(makeAlmond(0.96, 0.96), 0.016, 0.003)
  cavGeo.translate(0.004, 0, 0)
  g.add(mesh(cavGeo, M.hole, 'Taillight_Cavity'))

  const reflGeo = extrudeX(makeAlmond(0.86, 0.84), 0.006, 0.002)
  reflGeo.translate(0.008, 0, 0)
  g.add(mesh(reflGeo, M.reflector, 'Reflector'))

  // Iconic 3D Glowing Neon C-Clamp Light-Pipe (100% aligned inside makeAlmond!)
  const zOut = outSgn * hw * 0.8
  const zIn = -outSgn * hw * 0.7
  const cPts: V3[] = [
    [0.015, hh * 0.4, zIn * 0.62],
    [0.016, hh * 0.64, 0],
    [0.016, hh * 0.6, zOut * 0.8],
    [0.017, hh * 0.06, zOut * 0.94],
    [0.016, -hh * 0.56, zOut * 0.7],
    [0.016, -hh * 0.52, 0],
    [0.015, -hh * 0.14, zIn * 0.65],
  ]
  g.add(mesh(bentTube(cPts, 0.0095, 0.035, 12, 48), M.ledRed, 'LED_Brake'))
  g.add(mesh(bentTube(cPts.map(([x, y, z]) => [x + 0.003, y, z] as V3), 0.0042, 0.035, 8, 48), M.ledWhite, 'LED_SignatureCore'))

  // Central horizontal brake blade + inboard reverse & sequential amber turn indicator
  g.add(
    mesh(
      bentTube(
        [
          [0.014, hh * 0.06, zIn * 0.76],
          [0.015, hh * 0.04, zOut * 0.42],
        ],
        0.006,
        0.02,
        10,
        20,
      ),
      M.ledRed,
      'LED_Brake',
    ),
  )

  const revBulb = mesh(new THREE.BoxGeometry(0.008, hh * 0.2, hw * 0.36), M.ledWhite, 'LED_Reverse')
  revBulb.position.set(0.013, -hh * 0.16, zIn * 0.32)
  const turnStrip = mesh(new THREE.BoxGeometry(0.008, 0.009, hw * 0.48), M.ledAmber, 'LED_Turn')
  turnStrip.position.set(0.014, hh * 0.24, zIn * 0.22)
  g.add(revBulb, turnStrip)

  // Smoked clearcoat polycarbonate outer aerodynamic lens dome
  const lensGeo = extrudeX(makeAlmond(0.99, 0.99), 0.008, 0.004)
  lensGeo.translate(0.02, 0, 0)
  const lens = mesh(lensGeo, M.lensRed, 'Lens_Red')
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(lens)

  return g
}

/** Side mirror: built natively for side (1 = right +z, -1 = left -z) with ZERO negative scaling and real silvered mirror glass! */
export function sideMirror(M: Mats, body: THREE.Material, side: 1 | -1 = 1): THREE.Group {
  const g = new THREE.Group()
  g.name = side > 0 ? 'Mirror_R' : 'Mirror_L'

  // Base mounting plate flush on door / A-pillar corner
  const basePlate = mesh(new THREE.BoxGeometry(0.11, 0.065, 0.018), M.plasticTrim, 'Mirror_Base')
  basePlate.position.set(0, 0.02, side * 0.006)
  basePlate.rotation.x = -side * 0.12
  g.add(basePlate)

  // Aerodynamic WRC twin-strut carbon/aluminium stalks
  g.add(cylBetween(new THREE.Vector3(0.02, 0.03, side * 0.01), new THREE.Vector3(0.005, 0.072, side * 0.125), 0.0105, M.carbonGloss))
  g.add(cylBetween(new THREE.Vector3(-0.02, 0.015, side * 0.01), new THREE.Vector3(-0.005, 0.062, side * 0.125), 0.0075, M.aluminiumDark))

  // Pivot group angled slightly inward toward rear so driver sees rear flank & environment reflections clearly
  const head = new THREE.Group()
  head.name = 'Mirror_Head'
  head.position.set(0.005, 0.082, side * 0.185)
  head.rotation.y = side * 0.14
  g.add(head)

  // Sculpted aerodynamic housing (nose towards +x, open rear face at x = -0.024)
  const shellGeo = extrudeShape(roundedRect(0.176, 0.104, 0.036), 0.064, 0.016)
  shellGeo.rotateY(Math.PI / 2)
  // After rotateY(PI/2), extrusion spans x in [-0.016, +0.080]. Shift forward so rear face is cleanly at x = -0.022
  shellGeo.translate(-0.006, 0, 0)
  const sh = mesh(shellGeo, M.carbonGloss, 'Mirror_Housing')
  head.add(sh)

  // Body-colored upper aero cap
  const capGeo = extrudeShape(roundedRect(0.172, 0.044, 0.02), 0.058, 0.012)
  capGeo.rotateY(Math.PI / 2)
  capGeo.translate(-0.002, 0.032, 0)
  const capM = mesh(capGeo, body, 'Mirror_Cap')
  head.add(capM)

  // Perimeter bezel frame around the rear opening (clear hollow window!)
  const fr = mesh(extrudeX(frameShape(0.172, 0.102, 0.032, 0.009), 0.01, 0.0015), M.plasticTrim, 'Mirror_Frame')
  fr.position.set(-0.026, 0, 0)
  head.add(fr)

  // Dark inner backing behind glass
  const backDisc = mesh(extrudeX(roundedRect(0.156, 0.086, 0.026), 0.004, 0.001), M.plasticTrim, 'Mirror_Backing')
  backDisc.position.set(-0.021, 0, 0)
  head.add(backDisc)

  // Real silvered convex reflective mirror glass sitting UNOBSTRUCTED at the rear opening (-x facing)!
  const gl = new THREE.CircleGeometry(0.5, 44)
  const p = gl.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i)
    p.setZ(i, 0.01 * (1 - (x * x + y * y) * 4))
  }
  gl.scale(0.154, 0.086, 1)
  gl.rotateY(-Math.PI / 2)
  gl.computeVertexNormals()
  const glass = mesh(gl, M.mirror, 'Mirror_Glass')
  glass.position.set(-0.0275, 0, 0)
  head.add(glass)

  // Outboard LED turn-signal repeater strip
  const rep = mesh(new THREE.BoxGeometry(0.036, 0.009, 0.012), M.ledAmber, 'Mirror_Repeater')
  rep.position.set(0.042, 0.006, side * 0.086)
  head.add(rep)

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

/** Exhaust tip: hollow, rolled lip, carbon-sleeve or slash-cut, heat-tinted. axis +x (pointing outward when rotated to -x) */
export function exhaustTip(radius: number, length: number, M: Mats, style: 'ti' | 'carbon' | 'slash' = 'ti'): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Exhaust_Tip'
  const wall = 0.004
  const pts = [
    [radius + wall, 0],
    [radius + wall, length - (style === 'slash' ? 0.003 : 0.009)],
    [radius + wall * 0.55, length],
    [radius - wall * 0.25, length - 0.002],
    [radius - wall, length - 0.007],
    [radius - wall, 0],
  ].map(([r, x]) => new THREE.Vector2(r, x))
  const lg = new THREE.LatheGeometry(pts, 44)
  lg.rotateZ(-Math.PI / 2)
  if (style === 'slash') {
    // Motorsport 18° slash-cut mouth
    const p = lg.attributes.position
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i),
        py = p.getY(i)
      if (px > length * 0.5) p.setX(i, px - py * 0.28)
    }
    lg.computeVertexNormals()
  }
  const cols: number[] = []
  const pos = lg.attributes.position
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getX(i) / length))
    if (style === 'slash') {
      c.setHSL(0.09, 0.18, 0.62 - t * 0.08)
    } else if (t > 0.52) {
      // Vivid burnt-titanium violet/cobalt near mouth -> gold -> brushed steel
      c.setHSL(0.62 - (1 - t) * 0.22, 0.72, 0.42 + (1 - t) * 0.08)
    } else {
      c.setHSL(0.11 + t * 0.08, 0.55, 0.46)
    }
    cols.push(c.r, c.g, c.b)
  }
  lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.add(mesh(lg, M.exhaust, 'Tip_Shell'))

  if (style === 'carbon') {
    // Gloss woven carbon outer aero shroud around the titanium core
    const sh = mesh(new THREE.CylinderGeometry(radius + wall + 0.006, radius + wall + 0.006, length * 0.76, 40, 1, true), M.carbonGloss, 'Tip_CarbonShroud')
    sh.rotation.z = Math.PI / 2
    sh.position.x = length * 0.42
    g.add(sh)
    const clamp = mesh(new THREE.TorusGeometry(radius + wall + 0.0065, 0.0025, 8, 36), M.stainless, 'Tip_Clamp')
    clamp.rotation.y = Math.PI / 2
    clamp.position.x = length * 0.08
    g.add(clamp)
  }

  const inner = mesh(new THREE.CylinderGeometry(radius - wall * 1.15, radius - wall * 1.15, length * 0.75, 32), M.hole, 'Tip_Interior_Soot')
  inner.rotation.z = Math.PI / 2
  inner.position.x = length * 0.5
  g.add(inner)
  const plug = mesh(new THREE.CircleGeometry(radius - wall, 32), M.hole, 'Tip_Bore_Dark')
  plug.rotation.y = -Math.PI / 2
  plug.position.x = length * 0.45
  g.add(plug)
  return g
}

/** Complete centered & symmetrical exhaust system tucked inside the floor tunnel with 5 distinct pro rear tip styles */
export function exhaustSystem(
  opts: {
    kind: 'centerDual' | 'wideDual' | 'quad' | 'centerOval' | 'classicTwin'
    engX: number
    engY: number
    xR: number
    yTunnel: number
    tipY: number
    tipZ: number
    engineMid: boolean
  },
  M: Mats,
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Exhaust_System'
  const { kind, engX, engY, xR, yTunnel, tipY, tipZ, engineMid } = opts

  // Transverse rear silencer box dead-center at z = 0 behind rear axle
  const muffX = xR + 0.36
  const muffY = tipY + 0.025
  const muffLen = 0.52
  const muffR = 0.078

  // 1) Central mid-pipe routed strictly down centerline z = 0 above floor pan (never hanging in mid-air!)
  const midPath: V3[] = engineMid
    ? [
        [engX - 0.08, engY + 0.04, 0],
        [engX - 0.38, Math.max(yTunnel, muffY + 0.04), 0],
        [muffX + 0.12, muffY, 0],
      ]
    : [
        [engX + 0.18, engY + 0.02, 0],
        [engX - 0.25, yTunnel, 0],
        [muffX + 0.55, yTunnel, 0],
        [muffX + 0.12, muffY, 0],
      ]
  const midGeo = bentTube(midPath, 0.028, 0.12, 14, 32)
  const mPos = midGeo.attributes.position
  const mCols: number[] = []
  const cc = new THREE.Color()
  for (let i = 0; i < mPos.count; i++) {
    const t = i / mPos.count
    cc.setHSL(t < 0.25 ? 0.09 + t * 0.3 : 0.58, t < 0.25 ? 0.45 : 0.06, 0.46 - t * 0.06)
    mCols.push(cc.r, cc.g, cc.b)
  }
  midGeo.setAttribute('color', new THREE.Float32BufferAttribute(mCols, 3))
  g.add(mesh(midGeo, M.exhaust, 'Exhaust_MidPipe'))

  // Center resonator + flex bellows along tunnel
  if (!engineMid) {
    const resX = (engX + muffX) * 0.5
    const res = mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.36, 24), M.stainless, 'Center_Resonator')
    res.rotation.z = Math.PI / 2
    res.position.set(resX, yTunnel, 0)
    g.add(res)
  }

  // 2) Transverse centered rear muffler canister (axis along Z, 100% symmetric!)
  const muff = mesh(new THREE.CylinderGeometry(muffR, muffR, muffLen, 36), M.stainless, 'Muffler')
  muff.rotation.x = Math.PI / 2
  muff.position.set(muffX, muffY, 0)
  g.add(muff)
  for (const sgn of [-1, 1]) {
    const cap = mesh(new THREE.SphereGeometry(muffR, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.stainless, 'Muffler_EndCap')
    cap.scale.set(1, 0.32, 1)
    cap.rotation.x = sgn > 0 ? Math.PI / 2 : -Math.PI / 2
    cap.position.set(muffX, muffY, (sgn * muffLen) / 2)
    g.add(cap)
    // Stainless band strap + rubber hanger
    const strap = mesh(new THREE.TorusGeometry(muffR + 0.003, 0.004, 8, 28), M.aluminiumDark, 'Muffler_Strap')
    strap.position.set(muffX, muffY, sgn * muffLen * 0.34)
    g.add(strap)
    g.add(cylBetween(new THREE.Vector3(muffX, muffY + muffR, sgn * muffLen * 0.34), new THREE.Vector3(muffX, muffY + muffR + 0.055, sgn * muffLen * 0.34), 0.008, M.rubberBlack))
  }
  const shield = mesh(new THREE.BoxGeometry(muffR * 2.4, 0.005, muffLen * 1.08), M.heatShield, 'HeatShield')
  shield.position.set(muffX, muffY + muffR + 0.022, 0)
  g.add(shield)

  // 3) Symmetrical horizontal tailpipes & pro tips exiting cleanly along -X with ZERO clipping!
  const addTailPipeAndTip = (zExit: number, rTip: number, tipStyle: 'ti' | 'carbon' | 'slash', xOut = 0.032) => {
    const zStart = Math.max(-muffLen * 0.44, Math.min(muffLen * 0.44, zExit * 0.75))
    // Keep tailpipe strictly horizontal at tipY for the final 22cm so it exits straight through the open bumper pocket!
    const tailPts: V3[] = [
      [muffX - 0.02, muffY, zStart],
      [xR + 0.18, tipY, zExit],
      [xR + 0.04, tipY, zExit],
    ]
    g.add(mesh(bentTube(tailPts, 0.024, 0.06, 12, 28), M.stainless, 'Exhaust_TailPipe'))
    const tip = exhaustTip(rTip, 0.135, M, tipStyle)
    tip.rotation.y = Math.PI
    // tip origin is back of tip; mouth is at tip.position.x - 0.135 = xR - xOut (cleanly 3.2cm past rear bumper!)
    tip.position.set(xR + 0.135 - xOut, tipY, zExit)
    g.add(tip)
  }

  if (kind === 'centerDual') {
    for (const sz of [-0.072, 0.072]) addTailPipeAndTip(sz, 0.046, 'ti', 0.032)
  } else if (kind === 'wideDual') {
    for (const sz of [-tipZ, tipZ]) addTailPipeAndTip(sz, 0.05, 'carbon', 0.032)
  } else if (kind === 'quad') {
    for (const sgn of [-1, 1]) {
      addTailPipeAndTip(sgn * (tipZ - 0.052), 0.039, 'ti', 0.036)
      addTailPipeAndTip(sgn * (tipZ + 0.052), 0.039, 'carbon', 0.022)
    }
  } else if (kind === 'classicTwin') {
    for (const sz of [-tipZ, tipZ]) addTailPipeAndTip(sz, 0.045, 'slash', 0.036)
  } else {
    for (const sz of [-0.056, 0.056]) addTailPipeAndTip(sz, 0.039, 'ti', 0.022)
    const ovOuter = roundedRect(0.26, 0.094, 0.034)
    const ovHole = roundedRect(0.232, 0.068, 0.024)
    ovOuter.holes.push(new THREE.Path(ovHole.getPoints(12).reverse()))
    const ovGeo = extrudeX(ovOuter, 0.06, 0.004)
    const ovRing = mesh(ovGeo, M.chrome, 'Exhaust_CenterOval_Housing')
    ovRing.rotation.y = Math.PI
    ovRing.position.set(xR + 0.022, tipY, 0)
    g.add(ovRing)
    const div = mesh(new THREE.BoxGeometry(0.045, 0.065, 0.005), M.aluminiumDark, 'Exhaust_CenterSplitter')
    div.position.set(xR - 0.006, tipY, 0)
    g.add(div)
  }

  return g
}

/** Contoured WRC flexible polyurethane rally mudflap with brushed aluminium arch bracket, hex bolts & livery stripe */
export function buildMudFlap(width: number, height: number, side: 1 | -1, accentHex: string, M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = side > 0 ? 'MudFlap_R' : 'MudFlap_L'
  const w = width
  const h = height
  const r = 0.022

  // Sculpted asymmetric rally apron shape in XY, then rotated to YZ plane (z = side * outboard)
  const sh = new THREE.Shape()
  sh.moveTo(-w * 0.42, 0) // inboard top (tucked inside arch)
  sh.lineTo(w * 0.48, 0) // outboard top (flush with fender arch lip)
  sh.lineTo(w * 0.52, -h * 0.68) // slight rally flare outward
  sh.lineTo(w * 0.44, -h + r) // angled race stone-cut corner
  sh.quadraticCurveTo(w * 0.42, -h, w * 0.34, -h)
  sh.lineTo(-w * 0.36 + r, -h)
  sh.quadraticCurveTo(-w * 0.44, -h, -w * 0.44, -h + r)
  sh.closePath()

  const flapGeo = new THREE.ExtrudeGeometry(sh, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 2,
  })
  // Rotate so shape X -> world Z * side, extrusion depth -> world X
  flapGeo.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2)
  if (side < 0) {
    // Preserve exact inboard/outboard profile on left side without negative scale!
    const shL = new THREE.Shape()
    shL.moveTo(w * 0.42, 0)
    shL.lineTo(-w * 0.48, 0)
    shL.lineTo(-w * 0.52, -h * 0.68)
    shL.lineTo(-w * 0.44, -h + r)
    shL.quadraticCurveTo(-w * 0.42, -h, -w * 0.34, -h)
    shL.lineTo(w * 0.36 - r, -h)
    shL.quadraticCurveTo(w * 0.44, -h, w * 0.44, -h + r)
    shL.closePath()
    const gL = new THREE.ExtrudeGeometry(shL, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0015,
      bevelSize: 0.0015,
      bevelSegments: 2,
    })
    gL.rotateY(Math.PI / 2)
    flapGeo.dispose()
    const flap = mesh(gL, M.rubberBlack, 'MudFlap_Apron')
    // Subtle rearward airflow flex
    const p = gL.attributes.position
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i)
      const t = Math.max(0, -py / h)
      p.setX(i, p.getX(i) - 0.022 * t * t)
    }
    gL.computeVertexNormals()
    g.add(flap)
  } else {
    const p = flapGeo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i)
      const t = Math.max(0, -py / h)
      p.setX(i, p.getX(i) - 0.022 * t * t)
    }
    flapGeo.computeVertexNormals()
    const flap = mesh(flapGeo, M.rubberBlack, 'MudFlap_Apron')
    g.add(flap)
  }

  // Brushed aluminium fender-arch mounting bracket + 4 stainless hex bolts
  const brk = mesh(new THREE.BoxGeometry(0.014, 0.042, w * 0.86), M.aluminium, 'MudFlap_Bracket')
  brk.position.set(0.002, -0.022, side * w * 0.02)
  g.add(brk)

  for (let i = 0; i < 4; i++) {
    const bz = side * (-w * 0.3 + (i / 3) * w * 0.64)
    const bolt = mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.018, 6), M.stainless, 'MudFlap_Bolt')
    bolt.rotation.z = Math.PI / 2
    bolt.position.set(-0.002, -0.024, bz)
    g.add(bolt)
  }

  // Colored motorsport lower corner accent stripe
  const stripeMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.1 })
  stripeMat.name = 'MI_MudFlap_Accent'
  const stripe = mesh(new THREE.BoxGeometry(0.0085, 0.018, w * 0.62), stripeMat, 'MudFlap_Stripe')
  stripe.position.set(-0.021, -h + 0.032, side * w * 0.04)
  g.add(stripe)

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

/** Motorsport decal banner plane (for WRC rear wing underside, bumper HYBRID strip, tyre corner stickers) */
export function decalBanner(w: number, h: number, mainText: string, subText: string, bg: string, fg: string, accent: string): THREE.Mesh {
  const cw = 512,
    ch = Math.max(96, Math.round((512 * h) / Math.max(w, 0.05)))
  const cv = document.createElement('canvas')
  cv.width = cw
  cv.height = ch
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, cw, ch)
  // Diagonal accent bar on left & right edges
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(cw * 0.11, 0)
  ctx.lineTo(cw * 0.06, ch)
  ctx.lineTo(0, ch)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(cw, 0)
  ctx.lineTo(cw * 0.89, 0)
  ctx.lineTo(cw * 0.94, ch)
  ctx.lineTo(cw, ch)
  ctx.closePath()
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = fg
  if (subText) {
    ctx.font = `italic 900 ${Math.round(ch * 0.5)}px "Arial Black", Impact, Arial, sans-serif`
    ctx.fillText(mainText, cw * 0.5, ch * 0.42)
    ctx.fillStyle = accent === bg ? fg : accent
    ctx.font = `900 ${Math.round(ch * 0.24)}px Arial, sans-serif`
    ctx.fillText(subText, cw * 0.5, ch * 0.8)
  } else {
    ctx.font = `italic 900 ${Math.round(ch * 0.62)}px "Arial Black", Impact, Arial, sans-serif`
    ctx.fillText(mainText, cw * 0.5, ch * 0.54)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.1 })
  mat.name = 'MI_Motorsport_DecalBanner'
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
  m.name = 'Decal_Banner'
  return m
}

/**
 * WRC Rally1 Aggressive Boxed Wing Endplate (M-Sport Puma / GR Yaris Rally1 style)
 * Swept forward leading edge, stepped top profile, outer sponsor graphic plate.
 */
export function wingEndplate(chordLen: number, h: number, M: Mats, side: 1 | -1 | number, sponsorText = 'WRC', accentHex = '#e11d2e') {
  const L = chordLen
  const s = new THREE.Shape()
  // Squared WRC Rally1 endplate silhouette (M-Sport Puma / GR Yaris style) so decal sits 100% inside carbon border!
  s.moveTo(0.03, -0.28 * h)
  s.lineTo(-L * 0.82, -0.32 * h)
  s.quadraticCurveTo(-L - 0.03, -0.3 * h, -L - 0.035, -0.06 * h)
  s.lineTo(-L - 0.035, 0.64 * h)
  s.quadraticCurveTo(-L - 0.03, 0.74 * h, -L * 0.85, 0.74 * h)
  s.lineTo(-0.04, 0.64 * h)
  s.quadraticCurveTo(0.035, 0.6 * h, 0.035, 0.36 * h)
  s.closePath()
  const g = extrudeShape(s, 0.008, 0.002)
  const m = mesh(g, M.carbonGloss, 'Wing_Endplate')
  const holder = new THREE.Group()
  holder.name = 'Wing_Endplate_Assembly'
  holder.add(m)

  const sgn = Math.sign(typeof side === 'number' ? side : 1) || 1
  const dec = decalBanner(L * 0.72, h * 0.36, sponsorText, 'RALLY1 WRC', '#0c0f16', '#ffffff', accentHex)
  dec.rotation.y = sgn > 0 ? 0 : Math.PI
  dec.position.set(-L * 0.48, h * 0.2, sgn * 0.0068)
  holder.add(dec)

  holder.position.z = side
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
