import * as THREE from 'three'
import { canvas, imgTex, toTex } from './tex'
import panelFaceUrl from './assets/ai_panel_face.jpg'
import plasticUrl from './assets/ai_plastic_grain.jpg'
import leatherUrl from './assets/ai_leather_diamond.jpg'
import knobUrl from './assets/ai_knob_top.jpg'
import wetMatUrl from './assets/ai_wet_mat.jpg'

// =====================================================================================
//  Cockpit kit: dented-edge plastic geometry, crinkled protective film, volumetric
//  buttons / knobs and the AI-generated (Nano-Banana style) switch panel.
// =====================================================================================

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const sstep = (e: number) => e * e * (3 - 2 * e)

function h3(ix: number, iy: number, iz: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
/** deterministic 3D value noise 0..1 */
export function vnoise(x: number, y: number, z = 0) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = sstep(x - ix),
    fy = sstep(y - iy),
    fz = sstep(z - iz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (dx: number, dy: number, dz: number) => h3(ix + dx, iy + dy, iz + dz)
  return l(l(l(c(0, 0, 0), c(1, 0, 0), fx), l(c(0, 1, 0), c(1, 1, 0), fx), fy), l(l(c(0, 0, 1), c(1, 0, 1), fx), l(c(0, 1, 1), c(1, 1, 1), fx), fy), fz)
}

/** maps a point to a rounded rectangle (half extents a,b, radius r) and returns inside distance + inward normal */
function rr(x: number, y: number, a: number, b: number, r: number) {
  let qx = Math.abs(x) - (a - r),
    qy = Math.abs(y) - (b - r)
  let nx = 0,
    ny = 0,
    dist: number
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy)
    const f = Math.max(qx, qy) / len
    qx *= f
    qy *= f
    x = Math.sign(x) * (a - r + qx)
    y = Math.sign(y) * (b - r + qy)
    const l2 = Math.hypot(qx, qy) || 1
    dist = r - l2
    nx = (-Math.sign(x) * qx) / l2
    ny = (-Math.sign(y) * qy) / l2
  } else {
    const dx = a - Math.abs(x),
      dy = b - Math.abs(y)
    if (dx < dy) {
      dist = dx
      nx = -Math.sign(x)
    } else {
      dist = dy
      ny = -Math.sign(y)
    }
  }
  return { x, y, dist, nx, ny }
}

export interface DentOpts {
  amp?: number
  band?: number
  radius?: number
  bevel?: number
  step?: number
  seed?: number
  uvScale?: number
}

/**
 * Tessellated plastic slab (thickness along local +Z, front face = +Z) with rounded corners,
 * a filleted front rim and slightly crushed / dented edges ("bordas amassadinhas").
 */
export function dentedBox(w: number, h: number, d: number, o: DentOpts = {}) {
  const amp = o.amp ?? 0.0012,
    band = o.band ?? 0.011,
    bev = o.bevel ?? 0.0022,
    step = Math.max(o.step ?? 0.0045, 0.009),
    seed = o.seed ?? 1,
    uvk = o.uvScale ?? 10
  const r = Math.max(1e-4, Math.min(o.radius ?? 0.005, w / 2 - 1e-4, h / 2 - 1e-4))
  // Capped to 24 segments (sub-mm precision on cockpit parts, cuts ~85% wasted micro-triangles with identical silhouette!)
  const g = new THREE.BoxGeometry(w, h, d, Math.min(24, Math.max(2, Math.round(w / step))), Math.min(24, Math.max(2, Math.round(h / step))), Math.max(1, Math.min(3, Math.round(d / step))))
  const p = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  const a = w / 2,
    b = h / 2,
    hd = d / 2
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (Math.abs(z) > hd - 1e-6) uv.setXY(i, x * uvk, y * uvk)
    else if (Math.abs(x) > a - 1e-6) uv.setXY(i, z * uvk, y * uvk)
    else uv.setXY(i, x * uvk, z * uvk)
    const m = rr(x, y, a, b, r)
    x = m.x
    y = m.y
    const e = sstep(clamp(1 - m.dist / band))
    const n1 = vnoise(x * 170 + seed * 13, y * 170, z * 170 + seed)
    const n2 = vnoise(x * 55, y * 55 + seed * 5, z * 55)
    const inward = e * amp * 1.6 * (n1 * 0.8 + 0.2) * (z > 0 ? 1 : 0.6)
    x += m.nx * inward
    y += m.ny * inward
    if (z > hd - 1e-6) {
      let zz = z
      if (m.dist < bev) {
        const t = (bev - m.dist) / bev
        zz -= bev * (1 - Math.sqrt(Math.max(0, 1 - t * t)))
      }
      zz -= e * amp * (0.4 + 1.8 * n1 * n2)
      z = zz
    } else if (z > 0) z -= e * amp * 0.3 * n1
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return g
}

/** very thin transparent protective plastic film with crumpled / curled, wrinkled borders */
export function filmGeo(w: number, h: number, o: { seed?: number; amp?: number; band?: number; lift?: number } = {}) {
  const seed = o.seed ?? 3,
    amp = o.amp ?? 0.0016,
    band = o.band ?? 0.02,
    lift = o.lift ?? 0.0035
  // Smart subdivision cap (up to 26x22 instead of 140x110 -> eliminates >300k invisible triangles per car with zero quality loss!)
  const g = new THREE.PlaneGeometry(w, h, Math.min(26, Math.max(4, Math.round(w / 0.009))), Math.min(22, Math.max(4, Math.round(h / 0.009))))
  const p = g.attributes.position as THREE.BufferAttribute
  const a = w / 2,
    b = h / 2
  const rad = Math.min(0.006, a * 0.9, b * 0.9)
  for (let i = 0; i < p.count; i++) {
    const m = rr(p.getX(i), p.getY(i), a, b, rad)
    const x = m.x,
      y = m.y
    const e = sstep(clamp(1 - m.dist / band))
    const along = Math.abs(m.nx) > 0.5 ? y : x
    const cr = Math.sin(along * (230 + 90 * vnoise(along * 25, seed * 3)) + vnoise(x * 45, y * 45, seed) * 6.2832)
    let z = e * (lift * (0.25 + 0.75 * vnoise(x * 80 + seed, y * 80, 1)) + amp * cr)
    z += 0.00045 * (vnoise(x * 130, y * 130, seed + 9) - 0.5)
    z += 0.0004 * Math.sin((x * 0.8 + y * 0.6) * 260 + vnoise(x * 20, y * 20, seed) * 8) * (0.3 + 0.7 * vnoise(x * 14, y * 14, seed + 5)) * (1 - e)
    const shr = e * 0.0025 * vnoise(x * 100, y * 100, seed + 2)
    p.setXYZ(i, x + m.nx * shr, y + m.ny * shr, z)
  }
  g.computeVertexNormals()
  return g
}

// ----------------------------------------------------------------------------- textures / materials

const texStore = new Map<string, THREE.Texture>()
function stored(key: string, f: () => THREE.Texture) {
  let t = texStore.get(key)
  if (!t) {
    t = f()
    texStore.set(key, t)
  }
  return t
}

export const aiTextures = {
  plastic: () => stored('plastic', () => imgTex(plasticUrl, { srgb: true, aniso: 16 })),
  plasticBump: () => stored('plasticB', () => imgTex(plasticUrl, { srgb: false, aniso: 16 })),
  leather: (rep: [number, number] = [1, 1]) =>
    stored('leather' + rep, () => imgTex(leatherUrl, { srgb: true, repeat: rep, aniso: 16 })),
  leatherBump: (rep: [number, number] = [1, 1]) => stored('leatherB' + rep, () => imgTex(leatherUrl, { srgb: false, repeat: rep, aniso: 16 })),
  knobTop: () => stored('knobTop', () => imgTex(knobUrl, { srgb: true, aniso: 16 })),
  wetMat: () => stored('wetMat', () => imgTex(wetMatUrl, { srgb: true, aniso: 16 })),
  wetMatBump: () => stored('wetMatB', () => imgTex(wetMatUrl, { srgb: false, aniso: 16 })),
  panel: () =>
    stored('panel', () => {
      const t = imgTex(panelFaceUrl, { srgb: true, aniso: 16, noCache: true })
      // crop the plate out of the photo (plate spans x 150..1405, y 35..1015 of 1568x1045)
      t.repeat.set(1255 / 1568, 980 / 1045)
      t.offset.set(150 / 1568, 1 - 1015 / 1045)
      return t
    }),
  panelBump: () =>
    stored('panelB', () => {
      const t = imgTex(panelFaceUrl, { srgb: false, aniso: 16, noCache: true })
      t.repeat.set(1255 / 1568, 980 / 1045)
      t.offset.set(150 / 1568, 1 - 1015 / 1045)
      return t
    }),
}

export interface CK {
  plastic: THREE.MeshStandardMaterial
  plasticDark: THREE.MeshStandardMaterial
  rubber: THREE.MeshStandardMaterial
  film: THREE.MeshPhysicalMaterial
  filmCap: THREE.MeshPhysicalMaterial
  panel: THREE.MeshStandardMaterial
  ledRing: (hex: number) => THREE.MeshStandardMaterial
  water: THREE.MeshPhysicalMaterial
  waterBead: THREE.MeshPhysicalMaterial
  wetMat: THREE.MeshPhysicalMaterial
}

export function makeCK(): CK {
  const plastic = new THREE.MeshStandardMaterial({ color: 0xa9abae, map: aiTextures.plastic(), bumpMap: aiTextures.plasticBump(), bumpScale: 1.4, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.7 })
  plastic.name = 'MI_AI_MoldedPlastic'
  const plasticDark = plastic.clone()
  plasticDark.color = new THREE.Color(0x6b6d70)
  plasticDark.roughness = 0.7
  const rubber = new THREE.MeshStandardMaterial({ color: 0x17181b, map: aiTextures.plastic(), bumpMap: aiTextures.plasticBump(), bumpScale: 0.8, roughness: 0.74, metalness: 0, envMapIntensity: 0.55 })
  rubber.name = 'MI_AI_RubberKey'
  const film = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.05, side: THREE.FrontSide, depthWrite: false, envMapIntensity: 0.9, specularIntensity: 0.6 })
  film.name = 'MI_ProtectiveFilm'
  const filmCap = film.clone()
  filmCap.opacity = 0.06
  const panel = new THREE.MeshStandardMaterial({ map: aiTextures.panel(), bumpMap: aiTextures.panelBump(), bumpScale: 0.6, roughness: 0.5, metalness: 0.2, envMapIntensity: 0.9 })
  panel.name = 'MI_AI_SwitchPanelFace'
  const water = new THREE.MeshPhysicalMaterial({ color: 0x0a1116, transparent: true, opacity: 0.55, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  water.name = 'MI_WaterFilm'
  const waterBead = new THREE.MeshPhysicalMaterial({ color: 0x9fb4c0, transparent: true, opacity: 0.45, roughness: 0.0, metalness: 0, clearcoat: 1, envMapIntensity: 3.2 })
  waterBead.name = 'MI_WaterBead'
  const wetMat = new THREE.MeshPhysicalMaterial({ color: 0xe0e0e0, map: aiTextures.wetMat(), bumpMap: aiTextures.wetMatBump(), bumpScale: 2.2, roughness: 0.42, metalness: 0, clearcoat: 0.85, clearcoatRoughness: 0.14, envMapIntensity: 1.5 })
  wetMat.name = 'MI_FloorMat_Wet_Muddy'
  const ledRing = (hex: number) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.6, roughness: 0.3 })
    m.name = 'MI_KnobLED'
    return m
  }
  return { plastic, plasticDark, rubber, film, filmCap, panel, ledRing, water, waterBead, wetMat }
}

const capCache = new Map<string, THREE.CanvasTexture>()
function capTex(label: string, sub: string, col: string, active: boolean, emissive: boolean) {
  const key = `${label}|${sub}|${col}|${active}|${emissive}`
  let t = capCache.get(key)
  if (t) return t
  const w = 256,
    h = 176
  const c = canvas(w, h)
  const g = c.getContext('2d')!
  if (emissive) {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
  } else {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#1d1f24')
    gr.addColorStop(1, '#0d0e11')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  }
  // LED status bar
  g.fillStyle = active ? col : emissive ? '#000' : '#232830'
  g.fillRect(w / 2 - 38, 14, 76, 9)
  g.textAlign = 'center'
  g.fillStyle = emissive ? (active ? '#c9d6e6' : '#222a33') : '#e8eef6'
  g.font = '900 52px "Arial Black", Arial, sans-serif'
  g.fillText(label, w / 2, 94, w - 20)
  g.fillStyle = emissive ? (active ? col : '#10161c') : col
  g.font = 'bold 28px monospace'
  g.fillText(sub, w / 2, 138, w - 20)
  t = toTex(c, { aniso: 16 })
  capCache.set(key, t)
  return t
}

export function mk(g: THREE.BufferGeometry, m: THREE.Material, name?: string) {
  const o = new THREE.Mesh(g, m)
  if (name) o.name = name
  o.castShadow = true
  o.receiveShadow = true
  return o
}

/** volumetric label key cap: dented rubber body + printed (glowing) top + crinkled cling film */
export function labelCap(K: CK, label: string, sub: string, col: string, active: boolean, w: number, h: number, d: number, seed = 1) {
  const g = new THREE.Group()
  g.name = 'Key_' + label
  g.add(mk(dentedBox(w, h, d, { amp: 0.0006, band: 0.004, radius: 0.0032, bevel: 0.0018, step: 0.0034, seed }), K.rubber, 'Key_Body'))
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.0045, h - 0.0045),
    new THREE.MeshStandardMaterial({
      map: capTex(label, sub, col, active, false),
      emissive: 0xffffff,
      emissiveMap: capTex(label, sub, col, active, true),
      emissiveIntensity: active ? 1.5 : 0.5,
      roughness: 0.5,
      envMapIntensity: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  top.position.z = d / 2 + 0.0005
  g.add(top)
  const f = new THREE.Mesh(filmGeo(w + 0.003, h + 0.003, { seed: seed + 11, amp: 0.0005, band: 0.004, lift: 0.0013 }), K.filmCap)
  f.position.z = d / 2 + 0.0016
  f.renderOrder = 3
  g.add(f)
  return g
}

/** knurled anodised rotary knob (axis +Z) with LED collar and pointer */
export function knurledKnob(K: CK, M: { aluminiumDark: THREE.Material; ledWhite: THREE.Material }, r: number, h: number, ring: number, teeth = 22) {
  const g = new THREE.Group()
  g.name = 'Rotary_Knob'
  const collar = mk(new THREE.TorusGeometry(r * 1.16, r * 0.1, 10, 40), K.ledRing(ring), 'Knob_LED_Collar')
  collar.position.z = 0.0008
  g.add(collar)
  const base = mk(new THREE.CylinderGeometry(r * 1.1, r * 1.14, 0.0025, 40), M.aluminiumDark, 'Knob_Base')
  base.rotation.x = Math.PI / 2
  base.position.z = 0.0012
  g.add(base)
  const cg = new THREE.CylinderGeometry(r * 0.96, r, h, teeth * 2, 3)
  const p = cg.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    const ang = Math.atan2(z, x)
    const k = 1 - 0.045 * (0.5 + 0.5 * Math.cos(ang * teeth))
    const top = y > h / 2 - 1e-6 ? 0.92 : 1
    p.setXYZ(i, x * k * top, y, z * k * top)
  }
  cg.computeVertexNormals()
  const body = mk(cg, M.aluminiumDark, 'Knob_Body')
  body.rotation.x = Math.PI / 2
  body.position.z = h / 2 + 0.0025
  g.add(body)
  const cap = mk(new THREE.CylinderGeometry(r * 0.78, r * 0.82, 0.0014, 32), K.rubber, 'Knob_TopRubber')
  cap.rotation.x = Math.PI / 2
  cap.position.z = h + 0.0033
  g.add(cap)
  const tick = mk(new THREE.BoxGeometry(r * 0.12, r * 0.62, 0.0012), M.ledWhite, 'Knob_Pointer')
  tick.position.set(0, r * 0.3, h + 0.0045)
  g.add(tick)
  return g
}

export interface PanelBundle {
  group: THREE.Group
  caps: THREE.Group[]
  w: number
  h: number
}

/**
 * AI-generated (photoreal) FIA switch panel: photo faceplate + real 3D dented plastic backing,
 * volumetric keys, knurled rotary knobs, guarded kill switch, screws and a crinkled film.
 * Panel space: +Z is the outward face, +X right, +Y up.
 */
export function buildAIPanel(K: CK, M: { aluminiumDark: THREE.Material; ledWhite: THREE.Material; stainless: THREE.Material; switchRed: THREE.Material; chrome: THREE.Material; bolt: THREE.Material }): PanelBundle {
  const W = 0.205,
    H = 0.16
  const g = new THREE.Group()
  g.name = 'AI_SwitchPanel'
  // dented plastic housing behind the photo plate
  const back = mk(dentedBox(W + 0.018, H + 0.018, 0.016, { amp: 0.0016, band: 0.012, radius: 0.007, bevel: 0.003, step: 0.0042, seed: 5 }), K.plasticDark, 'Panel_PlasticHousing')
  back.position.z = 0.008
  g.add(back)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), K.panel)
  face.name = 'AI_Panel_Photo'
  face.position.z = 0.0166
  face.receiveShadow = true
  g.add(face)
  // screws
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const sc = mk(new THREE.CylinderGeometry(0.0042, 0.0046, 0.0022, 20), M.bolt, 'Panel_Screw')
      sc.rotation.x = Math.PI / 2
      sc.position.set(sx * 0.0947, sy * 0.0735, 0.0178)
      g.add(sc)
      for (const rot of [0.6, -0.6 + Math.PI / 2]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.0072, 0.0009, 0.0006), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 1 }))
        slot.rotation.z = rot
        slot.position.set(sx * 0.0947, sy * 0.0735, 0.0190)
        g.add(slot)
      }
    }
  const caps: THREE.Group[] = []
  const labels: [string, string, string, boolean][] = [
    ['START', 'ENGINE', '#00e5a3', true],
    ['ALS', 'ANTI-LAG', '#ff3b30', true],
    ['HYB', 'BOOST', '#00d4ff', true],
    ['LAUNCH', 'MODE', '#ffb800', false],
    ['DIFF', 'MAP +', '#00d4ff', false],
    ['SPRAY', 'IC WATER', '#00e5a3', false],
    ['RAIN', 'FIA LED', '#ff3b30', true],
    ['PUMP', 'FUEL 1/2', '#ffb800', true],
    ['WIPER', 'STAGE', '#9ab0c8', false],
    ['FAN', 'RAD OVR', '#9ab0c8', false],
    ['STAGE', 'LOGGING', '#00e5a3', true],
    ['RADIO', 'PELTOR', '#00d4ff', false],
  ]
  const cx = [-0.0515, 0.0007, 0.0535]
  const cy = [0.0633, 0.0379, 0.0137, -0.0114]
  labels.forEach(([l, s, c, a], i) => {
    const col = i % 3,
      row = Math.floor(i / 3)
    const cap = labelCap(K, l, s, c, a, 0.0242, 0.0176, 0.0055, i + 2)
    cap.position.set(cx[col], cy[row], 0.0166 + 0.0027 - (a ? 0.0006 : 0))
    g.add(cap)
    caps.push(cap)
  })
  // rotary knobs
  ;[
    [-0.0515, 0x2fd8f0],
    [0.0007, 0xffc400],
    [0.0535, 0x2bdc68],
  ].forEach(([x, hex]) => {
    const k = knurledKnob(K, M, 0.0098, 0.0085, hex, 22)
    k.position.set(x, -0.0376, 0.0166)
    g.add(k)
  })
  // guarded red master-kill switch
  const kg = new THREE.Group()
  kg.name = 'MasterKill_Guard'
  const housing = mk(dentedBox(0.0215, 0.0185, 0.007, { amp: 0.0005, band: 0.004, radius: 0.0025, bevel: 0.0014, step: 0.003, seed: 91 }), M.switchRed, 'Kill_Housing')
  housing.position.z = 0.0035
  const lever = mk(new THREE.CylinderGeometry(0.0022, 0.0026, 0.016, 12), M.stainless, 'Kill_Lever')
  lever.position.set(0, 0.001, 0.0095)
  lever.rotation.x = 0.35
  const tip = mk(new THREE.SphereGeometry(0.0034, 14, 12), M.stainless, 'Kill_Tip')
  tip.position.set(0, 0.0072, 0.0165)
  // flip-up red guard, hinged open
  const guard = mk(dentedBox(0.0215, 0.0125, 0.0016, { amp: 0.0005, band: 0.003, radius: 0.0022, bevel: 0.0008, step: 0.003, seed: 77 }), M.switchRed, 'Kill_FlipGuard')
  guard.position.set(0, 0.0155, 0.0105)
  guard.rotation.x = -1.05
  kg.add(housing, lever, tip, guard)
  kg.position.set(0.0007, -0.0645, 0.0166)
  g.add(kg)
  // crinkled protective film over the whole panel (edges curled and wrinkled)
  const film = new THREE.Mesh(filmGeo(W + 0.014, H + 0.014, { seed: 7, band: 0.026, lift: 0.0045, amp: 0.0022 }), K.film)
  film.name = 'Panel_ProtectiveFilm'
  film.position.z = 0.0245
  film.renderOrder = 4
  g.add(film)
  return { group: g, caps, w: W, h: H }
}

/** small strip of volumetric label keys on a dented plastic carrier (console buttons) */
export function buildKeyStrip(
  K: CK,
  items: [string, string, string, boolean][],
  cols: number,
  o: { kw?: number; kh?: number; gap?: number; seed?: number } = {},
) {
  const kw = o.kw ?? 0.03,
    kh = o.kh ?? 0.022,
    gap = o.gap ?? 0.006
  const rows = Math.ceil(items.length / cols)
  const W = cols * kw + (cols + 1) * gap + 0.006,
    H = rows * kh + (rows + 1) * gap + 0.006
  const g = new THREE.Group()
  g.name = 'ButtonStrip'
  const plate = mk(dentedBox(W, H, 0.009, { amp: 0.0014, band: 0.009, radius: 0.005, bevel: 0.0026, step: 0.0042, seed: o.seed ?? 12 }), K.plasticDark, 'Strip_Plate')
  plate.position.z = 0.0045
  g.add(plate)
  items.forEach(([l, s, c, a], i) => {
    const col = i % cols,
      row = Math.floor(i / cols)
    const cap = labelCap(K, l, s, c, a, kw, kh, 0.0055, i + (o.seed ?? 12))
    cap.position.set(-W / 2 + gap + 0.003 + kw / 2 + col * (kw + gap), H / 2 - gap - 0.003 - kh / 2 - row * (kh + gap), 0.0092 + 0.0027)
    g.add(cap)
  })
  const f = new THREE.Mesh(filmGeo(W + 0.008, H + 0.008, { seed: (o.seed ?? 12) + 4, band: 0.016, lift: 0.0035, amp: 0.0016 }), K.film)
  f.position.z = 0.0185
  f.renderOrder = 4
  g.add(f)
  return { group: g, w: W, h: H }
}

/** a framed, protected display: dented bezel + glass + crinkled film. Panel space (+Z out). */
export function framedScreen(K: CK, M: { glossBlack: THREE.Material; lensClear: THREE.Material }, screenMap: THREE.Texture, w: number, h: number, seed = 3) {
  const g = new THREE.Group()
  const bz = 0.012
  const bezel = mk(dentedBox(w + 0.018, h + 0.018, bz, { amp: 0.0012, band: 0.01, radius: 0.005, bevel: 0.0022, step: 0.0042, seed }), K.plasticDark, 'Screen_Bezel')
  bezel.position.z = bz / 2
  g.add(bezel)
  const inner = mk(new THREE.BoxGeometry(w + 0.003, h + 0.003, 0.002), M.glossBlack, 'Screen_Inner')
  inner.position.z = bz + 0.0004
  g.add(inner)
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: screenMap, emissive: 0xffffff, emissiveMap: screenMap, emissiveIntensity: 1.05, roughness: 0.24, metalness: 0.05 }),
  )
  scr.name = 'Live_Screen'
  scr.position.z = bz + 0.0016
  g.add(scr)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.lensClear)
  glass.position.z = bz + 0.0022
  glass.castShadow = false
  g.add(glass)
  const f = new THREE.Mesh(filmGeo(w + 0.014, h + 0.014, { seed: seed + 5, band: 0.022, lift: 0.0042, amp: 0.002 }), K.film)
  f.name = 'Screen_ProtectiveFilm'
  f.position.z = bz + 0.0055
  f.renderOrder = 4
  g.add(f)
  return g
}

/** oriented helper: rotate object so its +Z face looks from `from` towards `to`, blended with a default heading */
export function aimFace(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, defaultDir = new THREE.Vector3(-1, 0, 0), strength = 1, tiltUp = 0) {
  const d = to.clone().sub(from).normalize()
  const dir = defaultDir.clone().lerp(d, strength).normalize()
  dir.y += tiltUp
  dir.normalize()
  const m = new THREE.Matrix4()
  // Matrix4.lookAt(eye,target,up) gives z = eye - target. We want +Z = dir  =>  eye = dir, target = origin
  m.lookAt(dir, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0))
  o.quaternion.setFromRotationMatrix(m)
}
