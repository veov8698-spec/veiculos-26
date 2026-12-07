import * as THREE from 'three'
import type { Mats } from './materials'
import { canvas, labelTex, toTex } from './tex'
import { cylBetween } from './geo'
import { aiTextures, buildKeyStrip, dentedBox, filmGeo, framedScreen, knurledKnob, mk, vnoise, type CK } from './cockpitKit'

// =====================================================================================
//  Cockpit parts: gear-shift zone (leather boots / numbered knobs / gate), pedals,
//  hanging race harness, wet floor mats, wall-mounted extinguisher, rear live display.
// =====================================================================================

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** orientation for panels lying flat on the console: x̂ → +Z (right), ŷ → +X (forward), ẑ(normal) → +Y */
export function orientFlat(o: THREE.Object3D) {
  const m = new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0))
  o.quaternion.setFromRotationMatrix(m)
}

export function variantOf(id: string): number {
  const map: Record<string, number> = { hatch: 0, sedan: 1, coupe: 0, turbo: 2, classic: 3, wide: 1, gravel: 0, asphalt: 2, mountain: 3, proto: 2, reaper: 1, viper: 0 }
  if (id in map) return map[id]
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 4
}

// ------------------------------------------------------------------------------------------ gear zone

function gateTex(sequential: boolean) {
  const S = 768
  const c = canvas(S, S)
  const g = c.getContext('2d')!
  const gr = g.createLinearGradient(0, 0, S, S)
  gr.addColorStop(0, '#1b1d21')
  gr.addColorStop(1, '#0c0d10')
  g.fillStyle = gr
  g.fillRect(0, 0, S, S)
  // brushed grain
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`
    g.fillRect(0, Math.random() * S, S, 1)
  }
  const slot = (pts: [number, number][]) => {
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = '#9aa1ab'
    g.lineWidth = 46
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * S, y * S) : g.moveTo(x * S, y * S)))
    g.stroke()
    g.strokeStyle = '#020203'
    g.lineWidth = 34
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * S, y * S) : g.moveTo(x * S, y * S)))
    g.stroke()
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (!sequential) {
    slot([[0.3, 0.26], [0.3, 0.74]])
    slot([[0.5, 0.26], [0.5, 0.74]])
    slot([[0.7, 0.26], [0.7, 0.7], [0.8, 0.82]])
    slot([[0.3, 0.5], [0.7, 0.5]])
    g.font = '900 64px "Arial Black", Arial, sans-serif'
    g.fillStyle = '#eef2f8'
    ;[['1', 0.3, 0.14], ['2', 0.3, 0.87], ['3', 0.5, 0.14], ['4', 0.5, 0.87], ['5', 0.7, 0.14], ['6', 0.7, 0.87]].forEach(([t, x, y]) => g.fillText(t as string, (x as number) * S, (y as number) * S))
    g.fillStyle = '#ff3b30'
    g.fillText('R', 0.88 * S, 0.9 * S)
  } else {
    slot([[0.5, 0.2], [0.5, 0.8]])
    g.font = '900 120px "Arial Black", Arial, sans-serif'
    g.fillStyle = '#00e5a3'
    g.fillText('−', 0.5 * S, 0.1 * S)
    g.fillStyle = '#ff3b30'
    g.fillText('+', 0.5 * S, 0.9 * S)
    g.fillStyle = '#eef2f8'
    g.font = '900 54px "Arial Black", Arial, sans-serif'
    g.fillText('N', 0.28 * S, 0.5 * S)
    g.fillText('R', 0.72 * S, 0.8 * S)
  }
  // chamfered frame + screws
  g.strokeStyle = '#555b64'
  g.lineWidth = 6
  g.strokeRect(10, 10, S - 20, S - 20)
  g.fillStyle = '#868d97'
  for (const [x, y] of [[40, 40], [S - 40, 40], [40, S - 40], [S - 40, S - 40]]) {
    g.beginPath()
    g.arc(x, y, 15, 0, 7)
    g.fill()
    g.fillStyle = '#111'
    g.fillRect(x - 11, y - 2, 22, 4)
    g.fillStyle = '#868d97'
  }
  return toTex(c, { aniso: 16 })
}

/** engraved gear diagram on a polished disc (chrome / billet knob tops) */
function patternDiscTex(sequential: boolean, base = '#d6d9df', ink = '#14161a') {
  const S = 512
  const c = canvas(S, S)
  const g = c.getContext('2d')!
  const rg = g.createRadialGradient(S * 0.4, S * 0.35, 20, S / 2, S / 2, S * 0.52)
  rg.addColorStop(0, '#ffffff')
  rg.addColorStop(1, base)
  g.fillStyle = rg
  g.fillRect(0, 0, S, S)
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineWidth = 8
  g.lineCap = 'round'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const L = (a: number, b: number, c2: number, d: number) => {
    g.beginPath()
    g.moveTo(a * S, b * S)
    g.lineTo(c2 * S, d * S)
    g.stroke()
  }
  if (!sequential) {
    L(0.32, 0.36, 0.32, 0.66)
    L(0.5, 0.36, 0.5, 0.66)
    L(0.68, 0.36, 0.68, 0.62)
    L(0.68, 0.62, 0.75, 0.7)
    L(0.32, 0.5, 0.68, 0.5)
    g.font = '900 54px Arial, sans-serif'
    ;[['1', 0.32, 0.27], ['2', 0.32, 0.75], ['3', 0.5, 0.27], ['4', 0.5, 0.75], ['5', 0.68, 0.27], ['6', 0.66, 0.75]].forEach(([t, x, y]) => g.fillText(t as string, (x as number) * S, (y as number) * S))
    g.font = '900 40px Arial, sans-serif'
    g.fillText('R', 0.8 * S, 0.77 * S)
  } else {
    L(0.5, 0.3, 0.5, 0.7)
    g.font = '900 90px Arial, sans-serif'
    g.fillText('+', 0.5 * S, 0.22 * S)
    g.fillText('−', 0.5 * S, 0.78 * S)
    g.font = '900 44px Arial, sans-serif'
    g.fillText('N', 0.28 * S, 0.5 * S)
  }
  return toTex(c, { aniso: 16 })
}

function bandTex(base = '#1a1c20') {
  const w = 1024,
    h = 128
  const c = canvas(w, h)
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#d8dbe2'
  g.font = '900 78px Arial, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const t = ['N', '1', '2', '3', '4', '5', '6', 'R']
  t.forEach((s, i) => {
    g.fillStyle = s === 'R' ? '#ff4b3e' : '#d8dbe2'
    g.fillText(s, (i + 0.5) * (w / t.length), h / 2 + 4)
  })
  return toTex(c, { aniso: 16 })
}

function planarDome(R: number, top: boolean, mapR: number, flip = false) {
  const g = new THREE.SphereGeometry(R, 56, 28, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2)
  const p = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    uv.setXY(i, 0.5 + (z / R) * mapR * (flip ? -1 : 1), 0.5 + (x / R) * mapR)
  }
  return g
}

export function roundButton(K: CK, M: Mats, r: number, hex: number, name: string) {
  const g = new THREE.Group()
  g.name = name
  const ring = mk(new THREE.TorusGeometry(r * 1.12, r * 0.14, 12, 40), M.aluminiumDark, 'Btn_Bezel')
  ring.position.z = 0.002
  const prof: [number, number][] = [
    [0.0001, 0.0],
    [r * 0.98, 0.0],
    [r * 1.0, 0.0025],
    [r * 0.96, 0.0058],
    [r * 0.82, 0.0074],
    [r * 0.45, 0.0086],
    [0.0001, 0.0089],
  ]
  const lg = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 36)
  lg.rotateX(Math.PI / 2)
  const p = lg.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const rim = Math.hypot(x, y) / r
    if (rim > 0.85) p.setZ(i, z - 0.0006 * vnoise(x * 600, y * 600, 2))
  }
  lg.computeVertexNormals()
  const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9, roughness: 0.38, metalness: 0.1 })
  const cap = mk(lg, m, 'Btn_Cap')
  cap.position.z = 0.0008
  const film = new THREE.Mesh(filmGeo(r * 2.6, r * 2.6, { seed: 5, band: r * 0.6, lift: 0.0012, amp: 0.0005 }), K.filmCap)
  film.position.z = 0.0115
  film.renderOrder = 3
  g.add(ring, cap, film)
  return g
}

export function buildShifterZone(M: Mats, K: CK, sx: number, flo: number, variant: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Shifter_Zone'
  const seq = variant === 2
  const tint = [0xffffff, 0xff8a7a, 0xffffff, 0xc4ffd8][variant]
  const yTunnel = flo + 0.113

  // dented plastic console plate + forward switch plate
  const plate = mk(dentedBox(0.27, 0.25, 0.012, { amp: 0.0016, band: 0.012, radius: 0.012, bevel: 0.003, step: 0.0055, seed: 21 }), K.plasticDark, 'Shifter_ConsolePlate')
  plate.rotation.x = -Math.PI / 2
  plate.position.set(sx, yTunnel + 0.006, 0)
  g.add(plate)
  const plate2 = mk(dentedBox(0.34, 0.27, 0.012, { amp: 0.0016, band: 0.012, radius: 0.012, bevel: 0.003, step: 0.0055, seed: 33 }), K.plasticDark, 'Console_SwitchPlate')
  plate2.rotation.x = -Math.PI / 2
  plate2.position.set(sx + 0.3, yTunnel + 0.006, 0)
  g.add(plate2)
  const yp = yTunnel + 0.012

  // numbered shift gate (H-pattern or sequential) with machined bezel
  const gateBezel = mk(dentedBox(0.158, 0.158, 0.006, { amp: 0.0008, band: 0.006, radius: 0.008, bevel: 0.0022, step: 0.004, seed: 4 }), M.aluminiumDark, 'Gate_Bezel')
  gateBezel.rotation.x = -Math.PI / 2
  gateBezel.position.set(sx, yp + 0.003, 0)
  g.add(gateBezel)
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshStandardMaterial({ map: gateTex(seq), roughness: 0.45, metalness: 0.4, envMapIntensity: 0.8 }))
  gate.name = 'Gate_Numbered'
  orientFlat(gate)
  gate.position.set(sx, yp + 0.0066, 0)
  g.add(gate)
  // leather bellows boot (AI quilted leather, folds + contrast stitching) + retaining frame
  const leather = new THREE.MeshPhysicalMaterial({ color: tint, map: aiTextures.leather([3, 1]), bumpMap: aiTextures.leatherBump([3, 1]), bumpScale: 2.4, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4, sheen: 0.5, sheenRoughness: 0.5, envMapIntensity: 0.8 })
  leather.name = 'MI_Shifter_Boot_Leather'
  const bp: THREE.Vector2[] = []
  for (let i = 0; i <= 28; i++) {
    const t = i / 28
    const r = (0.062 + (0.02 - 0.062) * Math.pow(t, 0.85)) * (1 + 0.06 * Math.cos(t * Math.PI * 7) * (1 - t * 0.5))
    bp.push(new THREE.Vector2(r, t * 0.088))
  }
  const boot = mk(new THREE.LatheGeometry(bp, 56), leather, 'Shifter_Boot')
  boot.position.set(sx, yp + 0.008, 0)
  g.add(boot)
  const frame = mk(new THREE.TorusGeometry(0.066, 0.0055, 12, 56), M.stainless, 'Boot_RetainRing')
  frame.rotation.x = Math.PI / 2
  frame.position.set(sx, yp + 0.012, 0)
  g.add(frame)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const sc = mk(new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 10), M.bolt, 'Boot_Screw')
    sc.position.set(sx + Math.cos(a) * 0.066, yp + 0.0175, Math.sin(a) * 0.066)
    g.add(sc)
  }
  const topRing = mk(new THREE.TorusGeometry(0.0215, 0.0035, 10, 28), M.chrome, 'Boot_TopClamp')
  topRing.rotation.x = Math.PI / 2
  topRing.position.set(sx, yp + 0.096, 0)
  g.add(topRing)

  // lever (tilted toward the driver)
  const base = V(sx, yp + 0.09, 0)
  const top = V(sx - 0.032, yp + 0.29, 0)
  const lean = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), top.clone().sub(base).normalize())
  g.add(cylBetween(base, top, 0.0088, M.stainless, 16))
  const ball = mk(new THREE.SphereGeometry(0.0105, 16, 12), M.chrome, 'Lever_Collar')
  ball.position.copy(base).lerp(top, 0.04)
  g.add(ball)

  const knob = new THREE.Group()
  knob.name = 'Shifter_Knob_Assembly'
  knob.position.copy(top)
  knob.quaternion.copy(lean)
  // keep the numbering pointing forward (+X) irrespective of lean: counter-rotate nothing, lean is small about Z.

  if (variant === 0) {
    // leather ball with AI embossed gear pattern and yellow stitching
    const topMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: aiTextures.knobTop(), roughness: 0.46, clearcoat: 0.3, clearcoatRoughness: 0.35, envMapIntensity: 0.9 })
    topMat.name = 'MI_Knob_Leather_AIGate'
    const d = mk(planarDome(0.0295, true, 0.39), topMat, 'Knob_LeatherDome')
    d.scale.y = 0.86
    d.position.y = 0.012
    const lowMat = leather.clone()
    lowMat.map = aiTextures.leather([2, 1])
    const lo = mk(planarDome(0.0295, false, 0.39), lowMat, 'Knob_LeatherLower')
    lo.scale.y = 0.9
    lo.position.y = 0.012
    knob.add(d, lo)
    const collar = mk(new THREE.CylinderGeometry(0.0165, 0.0125, 0.02, 24), M.stainless, 'Knob_Collar')
    collar.position.y = -0.0035
    knob.add(collar)
    knob.position.y += 0.0
  } else if (variant === 1) {
    // polished chrome ball with engraved numbers
    const topMat = new THREE.MeshStandardMaterial({ map: patternDiscTex(false), metalness: 1, roughness: 0.18, envMapIntensity: 1.8 })
    topMat.name = 'MI_Knob_Chrome_Engraved'
    const d = mk(planarDome(0.0285, true, 0.46), topMat, 'Knob_ChromeDome')
    d.position.y = 0.012
    const lo = mk(new THREE.SphereGeometry(0.0285, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.chrome, 'Knob_ChromeLower')
    lo.position.y = 0.012
    knob.add(d, lo)
    const collar = mk(new THREE.CylinderGeometry(0.0155, 0.0115, 0.022, 24), M.aluminiumDark, 'Knob_Collar')
    collar.position.y = -0.004
    knob.add(collar)
  } else if (variant === 2) {
    // sequential: long leather-wrapped grip with stitched quilting + +/- cap and sleeve over the lever
    const gripMat = leather.clone()
    gripMat.map = aiTextures.leather([1, 1.4])
    gripMat.bumpMap = aiTextures.leatherBump([1, 1.4])
    const grip = mk(new THREE.CylinderGeometry(0.0185, 0.0165, 0.12, 40, 4), gripMat, 'Knob_LeatherGrip')
    grip.position.y = 0.05
    const capTop = new THREE.MeshStandardMaterial({ map: patternDiscTex(true, '#cfd2d8'), metalness: 0.9, roughness: 0.28, envMapIntensity: 1.5 })
    const cap = mk(new THREE.CircleGeometry(0.0172, 40), capTop, 'Knob_SeqCap')
    cap.rotation.x = -Math.PI / 2
    cap.position.y = 0.1108
    const capRim = mk(new THREE.TorusGeometry(0.0178, 0.0022, 8, 36), M.chrome, 'Knob_SeqRim')
    capRim.rotation.x = Math.PI / 2
    capRim.position.y = 0.1105
    const band = mk(new THREE.TorusGeometry(0.0172, 0.0018, 8, 36), new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.6 }), 'Knob_StitchBand')
    band.rotation.x = Math.PI / 2
    band.position.y = 0.0
    knob.add(grip, cap, capRim, band)
    knob.position.y -= 0.0
    // leather sleeve around the lever shaft
    const sleeveMat = leather.clone()
    sleeveMat.map = aiTextures.leather([1, 3])
    sleeveMat.bumpMap = aiTextures.leatherBump([1, 3])
    const a = base.clone().lerp(top, 0.25),
      b = base.clone().lerp(top, 0.82)
    g.add(cylBetween(a, b, 0.0155, sleeveMat, 32, 0.0135))
    for (const tt of [0.25, 0.82]) {
      const rg = mk(new THREE.TorusGeometry(0.0145, 0.0022, 8, 28), M.chrome, 'Sleeve_Ring')
      rg.position.copy(base).lerp(top, tt)
      rg.quaternion.copy(lean).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)))
      g.add(rg)
    }
  } else {
    // billet cone knob with laser-numbered band, rubber crown and engraved pattern
    const pr: [number, number][] = [
      [0.0001, 0.0],
      [0.0155, 0.0],
      [0.0175, 0.01],
      [0.0235, 0.034],
      [0.0285, 0.052],
      [0.0285, 0.062],
      [0.0265, 0.07],
      [0.0001, 0.0705],
    ]
    const lg = new THREE.LatheGeometry(pr.map(([r, y]) => new THREE.Vector2(r, y)), 64)
    const kb = mk(lg, M.aluminiumDark, 'Knob_BilletCone')
    kb.position.y = -0.012
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0289, 0.0289, 0.0125, 64, 1, true), new THREE.MeshStandardMaterial({ map: bandTex(), roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }))
    band.position.y = 0.0415
    const crown = mk(new THREE.CircleGeometry(0.0255, 48), new THREE.MeshStandardMaterial({ map: patternDiscTex(false, '#2a2c30', '#e9edf3'), roughness: 0.55, metalness: 0.2 }), 'Knob_Crown')
    crown.rotation.x = -Math.PI / 2
    crown.rotation.z = Math.PI / 2
    crown.position.y = 0.0584
    const rim = mk(new THREE.TorusGeometry(0.0268, 0.0026, 8, 48), K.rubber, 'Knob_RubberRim')
    rim.rotation.x = Math.PI / 2
    rim.position.y = 0.0578
    knob.add(kb, band, crown, rim)
  }
  g.add(knob)

  // console buttons: volumetric label keys with crumpled cling film + knurled map dials + start button
  const items: [string, string, string, boolean][] = [
    ['HAZARD', 'FLASH', '#ff3b30', false],
    ['TC', 'OFF', '#ffb800', true],
    ['LAUNCH', 'READY', '#00e5a3', true],
    ['PIT', 'LIMIT', '#00d4ff', false],
    ['DIFF F', 'LOCK', '#00d4ff', true],
    ['DIFF R', 'LOCK', '#00d4ff', false],
    ['FOG', 'REAR', '#ffb800', false],
    ['DEMIST', 'AUTO', '#9ab0c8', false],
  ]
  const strip = buildKeyStrip(K, items, 4, { kw: 0.03, kh: 0.022, gap: 0.006, seed: 40 })
  orientFlat(strip.group)
  strip.group.position.set(sx + 0.2, yp, 0)
  g.add(strip.group)
  const dials: [number, number][] = [
    [-0.055, 0x2fd8f0],
    [0, 0xffc400],
    [0.055, 0x2bdc68],
  ]
  dials.forEach(([zz, hex]) => {
    const k = knurledKnob(K, M, 0.0105, 0.009, hex, 22)
    orientFlat(k)
    k.position.set(sx + 0.285, yp, zz)
    g.add(k)
  })
  const start = roundButton(K, M, 0.0125, 0xe0121c, 'EngineStart_Button')
  orientFlat(start)
  start.position.set(sx + 0.285, yp, 0.115)
  g.add(start)
  const guardBar = mk(new THREE.TorusGeometry(0.0172, 0.0021, 8, 24, Math.PI), M.switchRed, 'Start_Guard')
  guardBar.rotation.x = -Math.PI / 2
  guardBar.position.set(sx + 0.285, yp + 0.0085, 0.115)
  g.add(guardBar)
  return g
}

/** hydraulic handbrake with leather grip, red release button and ratchet teeth */
export function buildHandbrake(M: Mats, K: CK, variant: number): THREE.Group {
  const hb = new THREE.Group()
  hb.name = 'Handbrake_Hydraulic'
  const frame = mk(dentedBox(0.095, 0.05, 0.012, { amp: 0.0009, band: 0.006, radius: 0.006, bevel: 0.002, step: 0.005, seed: 8 }), K.plasticDark, 'Handbrake_Plinth')
  frame.rotation.x = -Math.PI / 2
  frame.position.set(0.03, 0.004, 0)
  const block = mk(new THREE.BoxGeometry(0.07, 0.05, 0.05), M.aluminium, 'Handbrake_Block')
  block.position.set(0, 0.03, 0)
  const cyl = mk(new THREE.CylinderGeometry(0.013, 0.013, 0.1, 20), M.aluminiumDark, 'Handbrake_MasterCyl')
  cyl.rotation.z = Math.PI / 2
  cyl.position.set(0.07, 0.045, 0)
  const cap = mk(new THREE.CylinderGeometry(0.0145, 0.0145, 0.014, 20), new THREE.MeshStandardMaterial({ color: variant % 2 ? 0xd02020 : 0x1e5be0, metalness: 0.8, roughness: 0.3 }), 'Handbrake_Cap')
  cap.rotation.z = Math.PI / 2
  cap.position.set(0.123, 0.045, 0)
  const res = mk(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 20), M.lensClear, 'Handbrake_Reservoir')
  res.position.set(0.1, 0.085, 0.0)
  const leverA = V(0, 0.045, 0),
    leverB = V(-0.12, 0.32, 0)
  const lev = cylBetween(leverA, leverB, 0.0105, M.stainless, 16)
  const gm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: aiTextures.leather([1, 1.2]), bumpMap: aiTextures.leatherBump([1, 1.2]), bumpScale: 2, roughness: 0.5, clearcoat: 0.2 })
  const grip = mk(new THREE.CylinderGeometry(0.0185, 0.0185, 0.11, 32), gm, 'Handbrake_LeatherGrip')
  grip.position.set(-0.14, 0.355, 0)
  grip.rotation.z = 0.5
  const gcap = mk(new THREE.SphereGeometry(0.0185, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), gm, 'Handbrake_GripEnd')
  gcap.position.set(-0.14 - Math.sin(0.5) * 0.055, 0.355 + Math.cos(0.5) * 0.055, 0)
  gcap.rotation.z = 0.5
  const btn = mk(new THREE.CylinderGeometry(0.0085, 0.0092, 0.011, 20), new THREE.MeshStandardMaterial({ color: 0xcc1018, roughness: 0.4, emissive: 0x330004 }), 'Handbrake_ReleaseButton')
  btn.position.set(-0.14 + Math.sin(0.5) * 0.056, 0.355 - Math.cos(0.5) * 0.056, 0)
  btn.rotation.z = 0.5 + Math.PI
  hb.add(frame, block, cyl, cap, res, lev, grip, gcap, btn)
  // ratchet rack
  const rack = mk(new THREE.BoxGeometry(0.1, 0.012, 0.01), M.stainless, 'Handbrake_Rack')
  rack.position.set(-0.04, 0.14, -0.02)
  rack.rotation.z = 1.2
  hb.add(rack)
  for (let i = 0; i < 9; i++) {
    const t = mk(new THREE.BoxGeometry(0.004, 0.006, 0.01), M.stainless, 'Rack_Tooth')
    const s = -0.044 + i * 0.0105
    t.position.set(-0.04 + Math.cos(1.2) * s - 0.005, 0.14 + Math.sin(1.2) * s, -0.02)
    t.rotation.z = 1.2
    hb.add(t)
  }
  return hb
}

// ------------------------------------------------------------------------------------------ pedals

function pedalPad(M: Mats, K: CK, w: number, len: number, kind: 'alu' | 'rubber' | 'throttle', seed: number) {
  const g = new THREE.Group()
  const plate = mk(dentedBox(w, len, 0.012, { amp: 0.0007, band: 0.006, radius: 0.008, bevel: 0.002, step: 0.005, seed }), kind === 'throttle' ? M.glossBlack : M.aluminium, 'Pedal_Plate')
  plate.rotation.y = -Math.PI / 2 // face (+Z) -> -X (towards the driver)
  g.add(plate)
  const rows = Math.max(3, Math.round(len / 0.028)),
    cols = Math.max(2, Math.round(w / 0.026))
  if (kind === 'rubber') {
    const pad = mk(dentedBox(w - 0.012, len - 0.018, 0.006, { amp: 0.0005, band: 0.005, radius: 0.006, bevel: 0.0018, step: 0.005, seed: seed + 3 }), K.rubber, 'Pedal_RubberPad')
    pad.rotation.y = -Math.PI / 2
    pad.position.x = -0.0085
    g.add(pad)
    for (let i = 0; i < rows; i++) {
      const rib = mk(new THREE.BoxGeometry(0.0035, 0.007, w - 0.02), K.rubber, 'Pedal_Rib')
      rib.position.set(-0.0135, -len / 2 + 0.014 + i * ((len - 0.028) / (rows - 1)), 0)
      g.add(rib)
    }
  } else {
    const stud = new THREE.CylinderGeometry(0.0034, 0.0042, 0.006, 12)
    stud.rotateZ(Math.PI / 2)
    const im = new THREE.InstancedMesh(stud, M.stainless, rows * cols)
    im.castShadow = true
    const mtx = new THREE.Matrix4()
    let n = 0
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const y = -len / 2 + 0.016 + r * ((len - 0.032) / Math.max(1, rows - 1))
        const z = -w / 2 + 0.014 + c * ((w - 0.028) / Math.max(1, cols - 1))
        mtx.makeTranslation(-0.009, y, z)
        im.setMatrixAt(n++, mtx)
      }
    im.name = 'Pedal_Studs'
    g.add(im)
  }
  return g
}

export function buildPedals(M: Mats, K: CK, x0: number, flo: number, dz: number): THREE.Group {
  const root = new THREE.Group()
  root.name = 'Pedals_Assembly'
  const defs: [number, string][] = [
    [-0.13, 'Clutch'],
    [0.02, 'Brake'],
    [0.16, 'Throttle'],
  ]
  const boxFaceX = x0 - 0.14
  // pivot shaft (bias bar) across the pedal box + bearings
  const shaft = cylBetween(V(x0 - 0.13, flo + 0.33, dz - 0.26), V(x0 - 0.13, flo + 0.33, dz + 0.26), 0.0065, M.stainless, 14)
  shaft.rotation.x += 0
  root.add(shaft)
  defs.forEach(([dzp, nm], i) => {
    const pz = dz + dzp
    const throttle = i === 2
    const px = x0 - 0.22 - (throttle ? -0.02 : 0)
    const py = flo + 0.18
    const w = nm === 'Brake' ? 0.098 : throttle ? 0.07 : 0.088
    const len = throttle ? 0.17 : nm === 'Brake' ? 0.125 : 0.11
    const pad = pedalPad(M, K, w, len, nm === 'Brake' ? 'rubber' : throttle ? 'throttle' : 'alu', 10 + i)
    pad.name = 'Pedal_' + nm
    pad.position.set(px, py + (throttle ? 0.0 : 0.02), pz)
    pad.rotation.z = -0.5
    root.add(pad)
    // arms (twin, triangulated) up to the pivot shaft
    const pivot = V(px + 0.09, py + 0.15, pz)
    for (const s of [-1, 1]) {
      const a = V(px + 0.012, py + 0.03 + (throttle ? 0 : 0.01), pz + s * w * 0.33)
      const b = V(pivot.x, pivot.y, pz + s * w * 0.33)
      root.add(cylBetween(a, b, 0.0075, M.steelPainted, 12))
    }
    const bearing = mk(new THREE.CylinderGeometry(0.014, 0.014, w * 0.8, 20), M.aluminiumDark, 'Pedal_Pivot')
    bearing.rotation.x = Math.PI / 2
    bearing.position.copy(pivot)
    root.add(bearing)
    // return spring
    const sp: THREE.Vector3[] = []
    for (let k = 0; k <= 60; k++) {
      const t = k / 60
      const ang = t * Math.PI * 2 * 7
      sp.push(V(boxFaceX - 0.02 - t * 0.075 + Math.cos(ang) * 0.0006, py + 0.2 - t * 0.06 + Math.cos(ang) * 0.007, pz + w * 0.16 + Math.sin(ang) * 0.007))
    }
    root.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 120, 0.0011, 5), M.stainless, 'Pedal_Spring'))
    if (!throttle) {
      // master cylinder: anodised body, coloured cap, rod to the pedal arm
      const mc = mk(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 22), M.aluminiumDark, 'MasterCyl_' + nm)
      mc.rotation.z = Math.PI / 2
      mc.position.set(boxFaceX + 0.18, py + 0.19, pz)
      root.add(mc)
      const mcap = mk(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 22), new THREE.MeshStandardMaterial({ color: nm === 'Brake' ? 0xd01c1c : 0x1e6be0, metalness: 0.85, roughness: 0.28 }), 'MasterCyl_Cap')
      mcap.rotation.z = Math.PI / 2
      mcap.position.set(boxFaceX + 0.13, py + 0.19, pz)
      root.add(mcap)
      root.add(cylBetween(V(boxFaceX + 0.13, py + 0.19, pz), V(pivot.x, pivot.y - 0.012, pz), 0.0045, M.stainless, 10))
      const rsv = mk(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 20), M.lensClear, 'MasterCyl_Reservoir')
      rsv.position.set(boxFaceX + 0.2, py + 0.235, pz)
      root.add(rsv)
    }
  })
  // dead pedal (footrest): studded plate with rubber lip
  const dead = pedalPad(M, K, 0.13, 0.2, 'alu', 31)
  dead.name = 'Footrest_Dead'
  dead.position.set(x0 - 0.2, flo + 0.1, dz - 0.34)
  dead.rotation.z = -0.8
  root.add(dead)
  const lip = mk(new THREE.BoxGeometry(0.01, 0.012, 0.14), K.rubber, 'Footrest_Lip')
  lip.position.set(x0 - 0.2 - 0.065, flo + 0.1 - 0.095, dz - 0.34)
  lip.rotation.z = -0.8
  root.add(lip)
  return root
}

// ------------------------------------------------------------------------------------------ wet mats

export function wetFloorMat(K: CK, M: Mats, len: number, wid: number, seed: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'WetMat'
  const slab = mk(dentedBox(len, wid, 0.008, { amp: 0.0022, band: 0.035, radius: 0.03, bevel: 0.003, step: 0.012, seed }), M.rubberBlack, 'FloorMat_Slab')
  slab.rotation.x = -Math.PI / 2
  slab.position.y = 0.011
  g.add(slab)
  const top = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.985, wid * 0.985, 1, 1), K.wetMat)
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.0152
  top.receiveShadow = true
  top.name = 'FloorMat_WetTop'
  g.add(top)
  // standing water films
  const rng = (n: number) => vnoise(n * 7.3, seed * 1.7, 4)
  for (let i = 0; i < 3; i++) {
    const r = 0.05 + rng(i) * 0.05
    const geo = new THREE.CircleGeometry(r, 40)
    const p = geo.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k),
        y = p.getY(k)
      const a = Math.atan2(y, x)
      p.setXY(k, x * (1 + 0.28 * Math.sin(a * 3 + i + seed)), y * (1 + 0.22 * Math.cos(a * 2 + i)) * 0.7)
    }
    geo.computeVertexNormals()
    const w = new THREE.Mesh(geo, K.water)
    w.name = 'Water_Puddle'
    w.rotation.x = -Math.PI / 2
    w.position.set((rng(i + 4) - 0.5) * len * 0.6, 0.0158 + i * 0.00005, (rng(i + 9) - 0.5) * wid * 0.6)
    w.renderOrder = 2
    g.add(w)
  }
  // water beads
  const N = 90
  const bead = new THREE.SphereGeometry(1, 10, 8)
  const im = new THREE.InstancedMesh(bead, K.waterBead, N)
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    pos = new THREE.Vector3()
  for (let i = 0; i < N; i++) {
    const r = 0.0009 + vnoise(i * 3.1, seed, 1) * 0.0022
    s.set(r, r * 0.55, r * (0.9 + 0.3 * vnoise(i, 2, seed)))
    pos.set((vnoise(i * 1.7, 5, seed) - 0.5) * len * 0.9, 0.0158 + r * 0.3, (vnoise(i * 2.3, 9, seed + 3) - 0.5) * wid * 0.9)
    m.compose(pos, q, s)
    im.setMatrixAt(i, m)
  }
  im.name = 'Water_Beads'
  g.add(im)
  return g
}

// ------------------------------------------------------------------------------------------ harness

function webbingTex(hex: string, dark: string) {
  const w = 96,
    h = 256
  const c = canvas(w, h)
  const g = c.getContext('2d')!
  g.fillStyle = hex
  g.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += 4)
    for (let x = 0; x < w; x += 4) {
      g.fillStyle = (x / 4 + y / 4) % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.16)'
      g.fillRect(x, y, 4, 2)
    }
  g.fillStyle = dark
  g.fillRect(0, 0, 6, h)
  g.fillRect(w - 6, 0, 6, h)
  g.fillStyle = 'rgba(255,255,255,0.12)'
  g.fillRect(8, 0, 2, h)
  g.fillRect(w - 10, 0, 2, h)
  return toTex(c, { repeat: [1, 1], aniso: 16 })
}

function ribbon(pts: THREE.Vector3[], width: number, thick: number, wd: THREE.Vector3, mat: THREE.Material, name: string) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const len = curve.getLength()
  const N = Math.max(20, Math.round(len / 0.008))
  const pos: number[] = [],
    uvs: number[] = [],
    idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    const w = wd.clone().sub(t.clone().multiplyScalar(wd.dot(t))).normalize().multiplyScalar(width / 2)
    const n = t.clone().cross(w).normalize().multiplyScalar(thick / 2)
    const corners = [p.clone().sub(w).add(n), p.clone().add(w).add(n), p.clone().add(w).sub(n), p.clone().sub(w).sub(n)]
    corners.forEach((c, k) => {
      pos.push(c.x, c.y, c.z)
      uvs.push(k === 0 || k === 3 ? 0 : 1, (u * len) / 0.12)
    })
  }
  for (let i = 0; i < N; i++)
    for (let s = 0; s < 4; s++) {
      const a = i * 4 + s,
        b = i * 4 + ((s + 1) % 4),
        c = (i + 1) * 4 + ((s + 1) % 4),
        d = (i + 1) * 4 + s
      idx.push(a, b, c, a, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m = mk(g, mat, name)
  ;(m.material as THREE.Material).side = THREE.DoubleSide
  return m
}

/** unbuckled 6-point race harness: webbing drapes loosely over the seat and hangs down with metal tongues */
export function hangingHarness(M: Mats, seatX: number, seatY: number, z: number, barX: number, barY: number, red: boolean, seatScale = 1): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Harness_6pt_Hanging'
  const web = new THREE.MeshStandardMaterial({ color: 0xffffff, map: red ? webbingTex('#a50f16', '#5a070b') : webbingTex('#202328', '#0c0d0f'), roughness: 0.86, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 })
  web.name = red ? 'MI_Harness_Webbing_Red_Hang' : 'MI_Harness_Webbing_Hang'
  const L = (x: number, y: number, zo: number) => V(seatX + x, seatY + y * seatScale, z + zo)
  const cs = Math.cos(0.2),
    sn = Math.sin(0.2)
  const onBack = (hv: number, d: number, zo: number) => L(-0.24 - hv * sn + 0.055 * cs + d * cs, 0.12 + hv * cs + 0.055 * sn + d * sn, zo)
  const door = Math.sign(z) || -1

  const tongue = (p: THREE.Vector3, flat: boolean, rotY = 0, ang = 0) => {
    const t = new THREE.Group()
    t.name = 'Harness_Tongue'
    const pl = mk(dentedBox(0.04, 0.066, 0.0045, { amp: 0.0004, band: 0.004, radius: 0.007, bevel: 0.0012, step: 0.005, seed: 3 }), M.stainless, 'Tongue_Plate')
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.01), new THREE.MeshBasicMaterial({ color: 0x050505 }))
    hole.position.set(0, 0.012, 0.0027)
    t.add(pl, hole)
    t.position.copy(p)
    if (flat) {
      t.rotation.x = -Math.PI / 2
      t.rotation.z = rotY
    } else {
      t.rotation.y = Math.PI / 2
      t.rotation.x = ang
    }
    g.add(t)
  }

  for (const s of [-1, 1]) {
    const zo = s * 0.14
    // Shoulder strap: routes cleanly straight from roll-cage harness bar into the backrest harness slot (hv = 0.50 — NEVER rises above seat or roof!)
    const slotBack = onBack(0.5, -0.1, zo)
    const anchorY = Math.min(barY, slotBack.y + 0.01)
    const pts = [
      V(barX, anchorY, z + s * 0.12),
      V((barX + slotBack.x) * 0.5, (anchorY + slotBack.y) * 0.5, z + s * 0.13),
      slotBack,
      onBack(0.5, -0.04, zo),
      onBack(0.495, 0.014, zo),
      onBack(0.45, 0.032, zo * 0.98),
      onBack(0.34, 0.034, zo * 0.95),
      onBack(0.2, 0.03, zo * 0.92),
      L(-0.14, 0.208, s * 0.12),
      L(-0.05, 0.218 + s * 0.002, s * 0.105),
      L(0.03, 0.214, s * 0.09),
    ]
    g.add(ribbon(pts, 0.05, 0.0032, V(0, 0, 1), web, 'Harness_Shoulder'))
    tongue(L(0.058, 0.219, s * 0.088), true, s * 0.25)
  }

  // lap belts: door-side belt flops over the bolster and hangs to the floor, inner belt lies across the cushion
  {
    const o = door
    const pts = [L(-0.25, 0.09, o * 0.3), L(-0.17, 0.2, o * 0.272), L(-0.06, 0.212, o * 0.262), L(0.02, 0.17, o * 0.292), L(0.045, 0.06, o * 0.31), L(0.05, -0.05, o * 0.316), L(0.052, -0.12, o * 0.318)]
    g.add(ribbon(pts, 0.05, 0.0032, V(1, 0, 0), web, 'Harness_Lap_Hanging'))
    tongue(L(0.053, -0.16, o * 0.318), false, 0, 0.0)
    const i = -door
    const pts2 = [L(-0.25, 0.09, i * 0.3), L(-0.17, 0.19, i * 0.26), L(-0.08, 0.212, i * 0.215), L(0.01, 0.215, i * 0.16), L(0.07, 0.213, i * 0.115)]
    g.add(ribbon(pts2, 0.05, 0.0032, V(0, 1, 0), web, 'Harness_Lap_Lying'))
    tongue(L(0.103, 0.214, i * 0.1), true, -0.5 * i)
  }

  // crotch strap hanging over the seat front lip with the cam-lock buckle dangling
  {
    const pts = [L(-0.08, 0.19, 0), L(0.1, 0.208, 0), L(0.23, 0.205, 0), L(0.29, 0.17, 0), L(0.305, 0.07, 0), L(0.31, -0.04, 0.004), L(0.31, -0.1, 0.006)]
    g.add(ribbon(pts, 0.05, 0.0034, V(0, 0, 1), web, 'Harness_Crotch'))
    const b = new THREE.Group()
    b.name = 'Harness_CamLock'
    const plate = mk(dentedBox(0.085, 0.085, 0.009, { amp: 0.0007, band: 0.006, radius: 0.012, bevel: 0.002, step: 0.006, seed: 14 }), M.aluminium, 'Buckle_Plate')
    const rel = mk(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 32), M.towRed, 'Buckle_Release')
    rel.rotation.x = Math.PI / 2
    rel.position.z = 0.0085
    const lever = mk(new THREE.BoxGeometry(0.075, 0.007, 0.014), M.stainless, 'Buckle_Lever')
    lever.position.z = 0.0155
    lever.rotation.z = 0.5
    b.add(plate, rel, lever)
    b.position.copy(L(0.31, -0.165, 0.008))
    b.rotation.y = Math.PI / 2
    b.rotation.x = 0.1
    g.add(b)
  }
  return g
}

// ------------------------------------------------------------------------------------------ extinguisher

function gaugeTex() {
  const S = 256
  const c = canvas(S, S)
  const g = c.getContext('2d')!
  g.fillStyle = '#f4f4ef'
  g.fillRect(0, 0, S, S)
  const cx = S / 2,
    cy = S / 2
  g.lineWidth = 26
  g.strokeStyle = '#d02020'
  g.beginPath()
  g.arc(cx, cy, 82, Math.PI * 0.75, Math.PI * 0.95)
  g.stroke()
  g.strokeStyle = '#1da24a'
  g.beginPath()
  g.arc(cx, cy, 82, Math.PI * 1.1, Math.PI * 1.9)
  g.stroke()
  g.strokeStyle = '#d02020'
  g.beginPath()
  g.arc(cx, cy, 82, Math.PI * 1.95, Math.PI * 2.25)
  g.stroke()
  g.fillStyle = '#111'
  g.font = 'bold 22px Arial'
  g.textAlign = 'center'
  g.fillText('BAR', cx, cy + 62)
  g.strokeStyle = '#111'
  g.lineWidth = 7
  g.beginPath()
  g.moveTo(cx, cy)
  g.lineTo(cx + Math.cos(-0.9) * 74, cy + Math.sin(-0.9) * 74)
  g.stroke()
  g.beginPath()
  g.arc(cx, cy, 9, 0, 7)
  g.fill()
  return toTex(c, { aniso: 8 })
}

/** local frame: bottle axis = +Y from y=0 (bottom), gauge faces +Z, handle toward +X, wall plate behind at -Z */
export function buildExtinguisher(M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'FireExtinguisher'
  const red = new THREE.MeshPhysicalMaterial({ color: 0xb2060e, metalness: 0.35, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: 2.6 })
  red.name = 'MI_Extinguisher_Lacquer_Reflective'
  const prof: [number, number][] = [
    [0.0001, 0.0],
    [0.032, 0.0],
    [0.042, 0.006],
    [0.0462, 0.02],
    [0.0462, 0.255],
    [0.0445, 0.272],
    [0.037, 0.287],
    [0.027, 0.297],
    [0.0195, 0.302],
    [0.0195, 0.312],
  ]
  const body = mk(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 72), red, 'Extinguisher_Body')
  g.add(body)
  const foot = mk(new THREE.CylinderGeometry(0.0405, 0.043, 0.008, 40), M.rubberBlack, 'Extinguisher_Foot')
  foot.position.y = -0.004
  g.add(foot)
  const neck = mk(new THREE.CylinderGeometry(0.0245, 0.0245, 0.012, 32), M.aluminium, 'Extinguisher_NeckNut')
  neck.position.y = 0.314
  g.add(neck)
  const valve = mk(dentedBox(0.04, 0.05, 0.04, { amp: 0.0003, band: 0.004, radius: 0.007, bevel: 0.0015, step: 0.007, seed: 2 }), M.chrome, 'Extinguisher_Valve')
  valve.position.y = 0.348
  g.add(valve)
  // pressure gauge (faces +Z)
  const gz = 0.0235
  const gb = mk(new THREE.CylinderGeometry(0.0185, 0.0185, 0.014, 32), M.chrome, 'Gauge_Housing')
  gb.rotation.x = Math.PI / 2
  gb.position.set(0, 0.345, gz + 0.006)
  const gf = new THREE.Mesh(new THREE.CircleGeometry(0.0158, 40), new THREE.MeshStandardMaterial({ map: gaugeTex(), roughness: 0.5 }))
  gf.position.set(0, 0.345, gz + 0.0132)
  const gg = new THREE.Mesh(new THREE.CircleGeometry(0.0158, 40), M.lensClear)
  gg.position.set(0, 0.345, gz + 0.0138)
  g.add(gb, gf, gg)
  // handles + pull pin with tamper seal
  const h1 = mk(dentedBox(0.115, 0.02, 0.012, { amp: 0.0004, band: 0.004, radius: 0.004, bevel: 0.0012, step: 0.006, seed: 6 }), M.stainless, 'Extinguisher_FixedHandle')
  h1.rotation.x = -Math.PI / 2
  h1.position.set(0.056, 0.38, 0)
  const h2 = mk(dentedBox(0.11, 0.02, 0.008, { amp: 0.0004, band: 0.004, radius: 0.004, bevel: 0.001, step: 0.006, seed: 7 }), M.stainless, 'Extinguisher_SqueezeLever')
  h2.rotation.x = -Math.PI / 2
  h2.rotation.z = 0
  h2.position.set(0.05, 0.357, 0)
  h2.rotation.y = 0
  const grip = mk(new THREE.CylinderGeometry(0.0085, 0.0085, 0.07, 14), M.rubberBlack, 'Extinguisher_Grip')
  grip.rotation.z = Math.PI / 2
  grip.position.set(0.06, 0.389, 0)
  const pin = cylBetween(V(-0.012, 0.364, -0.026), V(-0.012, 0.364, 0.045), 0.0026, new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 1, roughness: 0.25 }), 10)
  const ring = mk(new THREE.TorusGeometry(0.0125, 0.0018, 8, 24), new THREE.MeshStandardMaterial({ color: 0xf2c200, metalness: 0.4, roughness: 0.4 }), 'Extinguisher_PinRing')
  ring.position.set(-0.012, 0.364, 0.056)
  const seal = mk(new THREE.TorusGeometry(0.0065, 0.0009, 6, 16), new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5 }), 'Tamper_Seal')
  seal.position.set(-0.012, 0.372, 0.03)
  g.add(h1, h2, grip, pin, ring, seal)
  // discharge hose clipped around the shoulder + nozzle
  const hp: THREE.Vector3[] = [V(-0.022, 0.345, -0.005), V(-0.05, 0.33, 0.02), V(-0.06, 0.29, 0.04), V(-0.04, 0.24, 0.07), V(0.0, 0.2, 0.062), V(0.03, 0.17, 0.056)]
  g.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 60, 0.0075, 12), M.rubberBlack, 'Extinguisher_Hose'))
  const nz = mk(new THREE.CylinderGeometry(0.011, 0.0075, 0.045, 18), M.aluminiumDark, 'Extinguisher_Nozzle')
  nz.position.set(0.04, 0.152, 0.054)
  nz.rotation.z = 0.5
  g.add(nz)
  // label
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.0468, 0.0468, 0.13, 40, 1, true, -0.95, 1.9), new THREE.MeshStandardMaterial({ map: labelTex(['FIRE', 'AFFF 2.4kg', 'FIA 8865', 'INSPECTED 2026']), roughness: 0.45, metalness: 0.1, envMapIntensity: 1.2 }))
  lab.position.y = 0.14
  lab.rotation.y = Math.PI / 2 - 0.05
  g.add(lab)
  // wall bracket (plate behind, stainless bands w/ rubber liner + quick-release buckles, bottom cup)
  const wz = -(0.0462 + 0.0095)
  const plate = mk(dentedBox(0.072, 0.32, 0.007, { amp: 0.0008, band: 0.006, radius: 0.008, bevel: 0.0018, step: 0.01, seed: 17 }), M.aluminiumDark, 'Extinguisher_WallPlate')
  plate.position.set(0, 0.17, wz)
  g.add(plate)
  for (const y of [0.025, 0.315])
    for (const x of [-0.026, 0.026]) {
      const b = mk(new THREE.CylinderGeometry(0.0045, 0.0045, 0.003, 10), M.bolt, 'Bracket_Bolt')
      b.rotation.x = Math.PI / 2
      b.position.set(x, y, wz + 0.005)
      g.add(b)
    }
  for (const y of [0.075, 0.22]) {
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(0.0471, 0.0471, 0.024, 48, 1, true, Math.PI * 0.62, Math.PI * 1.76), new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.95, side: THREE.DoubleSide }))
    liner.position.y = y
    g.add(liner)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0486, 0.0486, 0.02, 48, 1, true, Math.PI * 0.62, Math.PI * 1.76), new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 1, roughness: 0.28, side: THREE.DoubleSide, envMapIntensity: 1.6 }))
    band.position.y = y
    band.castShadow = true
    g.add(band)
    const buckle = mk(dentedBox(0.032, 0.03, 0.012, { amp: 0.0005, band: 0.004, radius: 0.004, bevel: 0.0014, step: 0.006, seed: 9 }), M.aluminium, 'Strap_Buckle')
    buckle.position.set(0, y, 0.0545)
    g.add(buckle)
    const lever = mk(new THREE.BoxGeometry(0.022, 0.008, 0.014), M.towRed, 'Strap_QuickRelease')
    lever.position.set(0, y, 0.063)
    g.add(lever)
  }
  const cup = mk(new THREE.CylinderGeometry(0.0515, 0.0515, 0.012, 40), M.steelPainted, 'Extinguisher_Cup')
  cup.position.y = -0.014
  g.add(cup)
  const arm = mk(new THREE.BoxGeometry(0.06, 0.012, 0.024), M.steelPainted, 'Extinguisher_CupArm')
  arm.position.set(0, -0.014, wz + 0.02)
  g.add(arm)
  return g
}

// ------------------------------------------------------------------------------------------ rear live display

/** smart live telemetry panel mounted on the rear bulkhead, facing out through the rear glass (-X) */
export function buildRearDisplay(M: Mats, K: CK, screenMap: THREE.Texture, xBulk: number, yBase: number): THREE.Group {
  const root = new THREE.Group()
  root.name = 'Rear_LiveDisplay'
  const w = 0.34,
    h = 0.17
  const unit = new THREE.Group()
  unit.add(framedScreen(K, M, screenMap, w, h, 14))
  // rear casing + heatsink fins visible from the cabin
  const casing = mk(dentedBox(w * 0.9, h * 0.86, 0.026, { amp: 0.001, band: 0.008, radius: 0.008, bevel: 0.002, step: 0.008, seed: 3 }), M.aluminiumDark, 'RearDisplay_Casing')
  casing.position.z = -0.014
  unit.add(casing)
  for (let i = -6; i <= 6; i++) {
    const f = mk(new THREE.BoxGeometry(0.004, h * 0.7, 0.02), M.aluminium, 'RearDisplay_Fin')
    f.position.set(i * 0.0215, 0, -0.036)
    unit.add(f)
  }
  unit.rotation.y = -Math.PI / 2 // +Z (screen) -> -X, i.e. towards the rear glass
  unit.position.set(xBulk + 0.075, yBase + h / 2 + 0.03, 0)
  root.add(unit)
  // mounting struts down to the bulkhead
  for (const s of [-1, 1]) {
    root.add(cylBetween(V(xBulk + 0.085, yBase - 0.005, s * 0.12), V(xBulk + 0.075, yBase + 0.06, s * 0.12), 0.007, M.aluminiumDark, 12))
    const foot = mk(new THREE.CylinderGeometry(0.016, 0.016, 0.005, 20), M.aluminiumDark, 'RearDisplay_Foot')
    foot.position.set(xBulk + 0.085, yBase - 0.008, s * 0.12)
    root.add(foot)
  }
  return root
}
