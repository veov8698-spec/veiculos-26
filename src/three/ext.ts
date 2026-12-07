import * as THREE from 'three'
import type { Mats } from './materials'
import { barBetween, bentTube, cylBetween, extrudeShape, roundedRect, slab, type V3 } from './geo'
import { plateTex, lampOpticsTex } from './tex'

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
export type TailKind = 'cClamp' | 'arrowMatrix' | 'lightBlade' | 'quadRing' | 'verticalFang'

/**
 * Builds a densely subdivided 3D parametric grid shell (+x outward) conforming cleanly to any 2D shape outline.
 * Solves two huge visual bugs at once:
 *  1) Eliminates unsubdivided ExtrudeGeometry chord-cutting when bending taillights around 90° rear body corners!
 *  2) Provides clean normalized (0..1, 0..1) UVs & genuine 3D interior dome curvature for optical Fresnel/prism lens textures!
 */
function shapedGridGeo(
  shape: THREE.Shape,
  nu: number,
  nv: number,
  xBase: number,
  bulge: number,
  skirtBackX?: number,
): THREE.BufferGeometry {
  const poly = shape.getSpacedPoints(160)
  let zMin = Infinity,
    zMax = -Infinity
  const pzArr = new Float32Array(poly.length)
  const pyArr = new Float32Array(poly.length)
  for (let i = 0; i < poly.length; i++) {
    const z = -poly[i].x
    const y = poly[i].y
    pzArr[i] = z
    pyArr[i] = y
    if (z < zMin) zMin = z
    if (z > zMax) zMax = z
  }
  const zSpan = Math.max(0.02, zMax - zMin)
  const epsZ = zSpan * 0.004

  const pos: number[] = []
  const uvs: number[] = []
  const idx: number[] = []

  const colYMin = new Float32Array(nu + 1)
  const colYMax = new Float32Array(nu + 1)
  const colZ = new Float32Array(nu + 1)

  for (let i = 0; i <= nu; i++) {
    const u = i / nu
    const zc = THREE.MathUtils.lerp(zMin + epsZ, zMax - epsZ, u)
    colZ[i] = zc
    let yLo = Infinity,
      yHi = -Infinity
    for (let k = 0; k < poly.length - 1; k++) {
      const z0 = pzArr[k],
        z1 = pzArr[k + 1]
      if ((z0 <= zc && z1 >= zc) || (z1 <= zc && z0 >= zc)) {
        const dz = z1 - z0
        const t = Math.abs(dz) > 1e-7 ? (zc - z0) / dz : 0.5
        const yHit = pyArr[k] + (pyArr[k + 1] - pyArr[k]) * THREE.MathUtils.clamp(t, 0, 1)
        if (yHit < yLo) yLo = yHit
        if (yHit > yHi) yHi = yHit
      }
    }
    if (!Number.isFinite(yLo) || !Number.isFinite(yHi) || yHi - yLo < 1e-4) {
      yLo = -0.002
      yHi = 0.002
    }
    colYMin[i] = yLo
    colYMax[i] = yHi

    const su = Math.pow(Math.sin(Math.PI * u), 0.52)
    for (let j = 0; j <= nv; j++) {
      const v = j / nv
      const y = THREE.MathUtils.lerp(yLo, yHi, v)
      const sv = Math.pow(Math.sin(Math.PI * v), 0.52)
      const dome = bulge * su * sv
      pos.push(xBase + dome, y, zc)
      uvs.push(u, v)
    }
  }

  const stride = nv + 1
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * stride + j
      const b = (i + 1) * stride + j
      const c = (i + 1) * stride + j + 1
      const d = i * stride + j + 1
      // (+Y) x (+Z) = +X outward normal!
      idx.push(a, d, c, a, c, b)
    }
  }

  // Optional watertight perimeter side skirt connecting boundary ring back to skirtBackX
  if (skirtBackX !== undefined && skirtBackX < xBase - 1e-4) {
    const ring: [number, number, number][] = []
    for (let i = 0; i <= nu; i++) ring.push([xBase, colYMin[i], colZ[i]])
    for (let j = 1; j <= nv; j++) ring.push([xBase, THREE.MathUtils.lerp(colYMin[nu], colYMax[nu], j / nv), colZ[nu]])
    for (let i = nu - 1; i >= 0; i--) ring.push([xBase, colYMax[i], colZ[i]])
    for (let j = nv - 1; j >= 0; j--) ring.push([xBase, THREE.MathUtils.lerp(colYMin[0], colYMax[0], j / nv), colZ[0]])

    const baseOff = pos.length / 3
    for (let r = 0; r < ring.length; r++) {
      const [fx, fy, fz] = ring[r]
      const u = r / Math.max(1, ring.length - 1)
      pos.push(fx, fy, fz)
      uvs.push(u, 0)
      pos.push(skirtBackX, fy, fz)
      uvs.push(u, 1)
    }
    for (let r = 0; r < ring.length - 1; r++) {
      const f0 = baseOff + r * 2
      const b0 = f0 + 1
      const f1 = f0 + 2
      const b1 = f0 + 3
      idx.push(f0, b1, b0, f0, f1, b1)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

let _tailReflectorMat: THREE.MeshPhysicalMaterial | null = null
let _tailLensRubyMat: THREE.MeshPhysicalMaterial | null = null
let _tailLensSmokedMat: THREE.MeshPhysicalMaterial | null = null
let _headReflectorMat: THREE.MeshPhysicalMaterial | null = null
let _headLensMat: THREE.MeshPhysicalMaterial | null = null

/** Photorealistic faceted dark-chrome & smoked honeycomb optical reflector chamber texture for rear taillights */
function taillightReflectorMat(): THREE.MeshPhysicalMaterial {
  if (_tailReflectorMat) return _tailReflectorMat
  const W = 512,
    H = 256
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  const bc = document.createElement('canvas')
  bc.width = W; bc.height = H
  const bg = bc.getContext('2d')!

  // Deep smoked gunmetal chamber base with subtle metallic chrome chamber gradients
  const baseGrad = g.createLinearGradient(0, 0, 0, H)
  baseGrad.addColorStop(0, '#090a0e')
  baseGrad.addColorStop(0.2, '#1f232c')
  baseGrad.addColorStop(0.5, '#353a46')
  baseGrad.addColorStop(0.8, '#1b1f28')
  baseGrad.addColorStop(1, '#08090c')
  g.fillStyle = baseGrad
  g.fillRect(0, 0, W, H)

  bg.fillStyle = '#787878'
  bg.fillRect(0, 0, W, H)

  // Sculpted micro-diamond / hexagonal optical reflector cells catching realistic automotive glints!
  const cell = 12
  for (let y = 18; y < H - 18; y += cell) {
    const rowOff = (Math.floor(y / cell) % 2) * (cell * 0.5)
    for (let x = 18; x < W - 18; x += cell) {
      const cx = x + rowOff
      const shade = 26 + Math.round(((x * 13 + y * 7) % 19) * 1.4)
      g.fillStyle = `rgb(${shade + 12}, ${shade + 14}, ${shade + 22})`
      g.beginPath()
      g.moveTo(cx, y - cell * 0.45)
      g.lineTo(cx + cell * 0.45, y)
      g.lineTo(cx, y + cell * 0.45)
      g.lineTo(cx - cell * 0.45, y)
      g.closePath()
      g.fill()
      g.strokeStyle = 'rgba(0,0,0,0.48)'
      g.lineWidth = 1.2
      g.stroke()

      // Crisp faceted bump diamond pyramids
      bg.fillStyle = '#d4d4d4'
      bg.beginPath()
      bg.moveTo(cx, y - cell * 0.4)
      bg.lineTo(cx + cell * 0.4, y)
      bg.lineTo(cx, y)
      bg.closePath()
      bg.fill()
      bg.fillStyle = '#383838'
      bg.beginPath()
      bg.moveTo(cx, y + cell * 0.4)
      bg.lineTo(cx - cell * 0.4, y)
      bg.lineTo(cx, y)
      bg.closePath()
      bg.fill()
    }
  }

  // Horizontal optical baffle ribs + subtle dark ruby ambient tint inside reflector bowl
  for (const ry of [H * 0.3, H * 0.7]) {
    g.fillStyle = 'rgba(6,7,10,0.82)'
    g.fillRect(0, ry - 4, W, 8)
    g.fillStyle = 'rgba(210,220,235,0.22)'
    g.fillRect(0, ry - 5, W, 1.5)
  }
  const rad = g.createRadialGradient(W * 0.52, H * 0.5, 16, W * 0.52, H * 0.5, W * 0.48)
  rad.addColorStop(0, 'rgba(145,16,22,0.24)')
  rad.addColorStop(0.65, 'rgba(60,8,12,0.12)')
  rad.addColorStop(1, 'rgba(4,5,8,0.88)')
  g.fillStyle = rad
  g.fillRect(0, 0, W, H)

  // Black ceramic perimeter mask frame around the housing edge
  g.strokeStyle = '#06070a'
  g.lineWidth = 24
  g.strokeRect(8, 8, W - 16, H - 16)

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const bump = new THREE.CanvasTexture(bc)
  bump.anisotropy = 8

  _tailReflectorMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap: bump,
    bumpScale: 0.0085,
    metalness: 0.84,
    roughness: 0.24,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.65,
  })
  _tailReflectorMat.name = 'MI_Taillight_OpticalReflector'
  return _tailReflectorMat
}

/** Photorealistic micro-prism Fresnel polycarbonate outer taillight lens (rich ruby-smoked OR smoked-clear!) */
function taillightLensMat(smokedClear: boolean): THREE.MeshPhysicalMaterial {
  if (smokedClear && _tailLensSmokedMat) return _tailLensSmokedMat
  if (!smokedClear && _tailLensRubyMat) return _tailLensRubyMat
  const W = 512,
    H = 256
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!

  // Rich automotive translucent ruby/smoked lens color with crisp dark perimeter ceramic frit mask!
  const bg = g.createLinearGradient(0, 0, 0, H)
  if (smokedClear) {
    bg.addColorStop(0, '#14171e')
    bg.addColorStop(0.18, '#4a505d')
    bg.addColorStop(0.5, '#6a707e')
    bg.addColorStop(0.82, '#424754')
    bg.addColorStop(1, '#12151b')
  } else {
    bg.addColorStop(0, '#3a0409')
    bg.addColorStop(0.18, '#b50c18')
    bg.addColorStop(0.5, '#d81622')
    bg.addColorStop(0.82, '#9e0914')
    bg.addColorStop(1, '#2d0307')
  }
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)

  // Subtle vertical prismatic micro-flutes inside polycarbonate lens
  for (let x = 0; x < W; x += 6) {
    g.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)'
    g.fillRect(x, 0, 2, H)
  }
  // Smoked black perimeter ceramic frit band + micro-dot transition matrix (real OEM tail lamp detail!)
  g.strokeStyle = 'rgba(8,9,12,0.94)'
  g.lineWidth = 26
  g.strokeRect(6, 6, W - 12, H - 12)
  g.fillStyle = 'rgba(10,11,14,0.65)'
  for (let x = 22; x < W - 22; x += 7) {
    g.fillRect(x, 20, 3, 3)
    g.fillRect(x, H - 23, 3, 3)
  }

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    color: smokedClear ? 0xdde2ec : 0xffffff,
    metalness: 0.04,
    roughness: 0.04,
    transparent: true,
    opacity: smokedClear ? 0.34 : 0.56,
    normalMap: lampOpticsTex([3, 1.5]),
    normalScale: new THREE.Vector2(0.46, 0.46),
    clearcoat: 1.0,
    clearcoatRoughness: 0.014,
    ior: 1.54,
    envMapIntensity: 2.5,
    depthWrite: false,
  })
  mat.name = smokedClear ? 'MI_Lens_Tail_SmokedPrism' : 'MI_Lens_Tail_RubyPrism'
  if (smokedClear) _tailLensSmokedMat = mat
  else _tailLensRubyMat = mat
  return mat
}

/** Photorealistic dark-chrome headlamp internal shroud + subtle ribbed projector chamber texture */
function headlightReflectorMat(): THREE.MeshPhysicalMaterial {
  if (_headReflectorMat) return _headReflectorMat
  const W = 512,
    H = 256
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  const bc = document.createElement('canvas')
  bc.width = W; bc.height = H
  const bg = bc.getContext('2d')!

  const gr = g.createLinearGradient(0, 0, 0, H)
  gr.addColorStop(0, '#0a0c10')
  gr.addColorStop(0.25, '#2b303a')
  gr.addColorStop(0.55, '#4c5362')
  gr.addColorStop(0.85, '#1d2129')
  gr.addColorStop(1, '#080a0d')
  g.fillStyle = gr
  g.fillRect(0, 0, W, H)

  bg.fillStyle = '#808080'
  bg.fillRect(0, 0, W, H)
  // Fine brushed dark-chrome & optical shroud ribbing
  for (let x = 0; x < W; x += 6) {
    g.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)'
    g.fillRect(x, 0, 2, H)
    bg.fillStyle = x % 12 === 0 ? '#b8b8b8' : '#585858'
    bg.fillRect(x, 0, 2, H)
  }
  g.strokeStyle = '#06070a'
  g.lineWidth = 26
  g.strokeRect(8, 8, W - 16, H - 16)

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const bump = new THREE.CanvasTexture(bc)
  bump.anisotropy = 8

  _headReflectorMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap: bump,
    bumpScale: 0.005,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.5,
    envMapIntensity: 1.5,
  })
  _headReflectorMat.name = 'MI_Headlight_OpticalShroud'
  return _headReflectorMat
}

/** Photorealistic crystal-clear headlamp polycarbonate outer dome with black ceramic frit edge mask */
function headlightLensMat(): THREE.MeshPhysicalMaterial {
  if (_headLensMat) return _headLensMat
  const W = 512,
    H = 256
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#eef4ff'
  g.fillRect(0, 0, W, H)
  // Perimeter black ceramic frit border so headlight lens sits cleanly framed on the bumper!
  g.strokeStyle = '#090b0f'
  g.lineWidth = 24
  g.strokeRect(6, 6, W - 12, H - 12)
  g.fillStyle = 'rgba(10,12,16,0.55)'
  for (let x = 22; x < W - 22; x += 7) {
    g.fillRect(x, 19, 3, 3)
    g.fillRect(x, H - 22, 3, 3)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8

  _headLensMat = new THREE.MeshPhysicalMaterial({
    map,
    color: 0xf4f8ff,
    metalness: 0.02,
    roughness: 0.03,
    transparent: true,
    opacity: 0.28,
    normalMap: lampOpticsTex([2, 1]),
    normalScale: new THREE.Vector2(0.22, 0.22),
    clearcoat: 1.0,
    clearcoatRoughness: 0.012,
    ior: 1.52,
    envMapIntensity: 2.6,
    depthWrite: false,
  })
  _headLensMat.name = 'MI_Headlight_CrystalPrismLens'
  return _headLensMat
}

/** Builds a crisp gloss-black ceramic perimeter contour ring along a shape's boundary (+x outward) */
function contourRingMesh(shape: THREE.Shape, xBase: number, tubeR: number, mat: THREE.Material, name: string) {
  const pts2 = shape.getPoints(44)
  const pts3: V3[] = pts2.map((p) => [xBase, p.y, -p.x])
  pts3.push(pts3[0])
  return mesh(bentTube(pts3, tubeR, 0.012, 8, 56), mat, name)
}

/** Corner-wrapping WRC headlamp with densely subdivided 3D optical dome, faceted dark-chrome shroud & 4 distinct DRL contour styles! */
export function headlight(w: number, h: number, depth: number, kind: HeadKind, M: Mats, mirrored = false): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Headlight'
  const outSgn = mirrored ? -1 : 1
  const hw = w * 0.5
  const hh = h * 0.5

  const makeContour = (sw: number, sh: number) => {
    if (kind === 'round') {
      const r = Math.min(hw, hh) * sw
      return new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false)
    }
    const xIn = -(-outSgn * hw * sw)
    const xOut = -(outSgn * hw * sw)
    const yTop = hh * sh
    const yBot = -hh * sh
    const s = new THREE.Shape()
    s.moveTo(xIn, -yTop * 0.18)
    s.quadraticCurveTo(xIn * 0.65, yTop * 0.62, 0, yTop * 0.88)
    s.quadraticCurveTo(xOut * 0.68, yTop * 1.12, xOut * 1.02, yTop * 0.72)
    s.quadraticCurveTo(xOut * 1.06, -yTop * 0.1, xOut * 0.74, yBot * 0.92)
    s.quadraticCurveTo(0, yBot * 1.04, xIn * 0.82, yBot * 0.68)
    s.quadraticCurveTo(xIn * 1.02, yBot * 0.35, xIn, -yTop * 0.18)
    return s
  }

  // 1) Watertight Dark Housing Shell + Densely Subdivided Faceted Optical Reflector Shroud (ZERO flat-cap clipping!)
  const housingGeo = shapedGridGeo(makeContour(1.03, 1.04), 22, 10, -0.008, 0.0, -Math.min(depth * 0.6, 0.055))
  g.add(mesh(housingGeo, M.glossBlack, 'Headlight_Housing'))

  const reflGeo = shapedGridGeo(makeContour(0.95, 0.93), 22, 10, -0.003, 0.004)
  g.add(mesh(reflGeo, headlightReflectorMat(), 'Headlight_JewelReflector'))

  // 2) Multi-Projector Crystal Optics
  const n = kind === 'round' ? 1 : kind === 'quad' ? 3 : 2
  const unitR = kind === 'round' ? Math.min(hw, hh) * 0.66 : kind === 'quad' ? Math.min(h * 0.25, w * 0.15) : Math.min(h * 0.32, w * 0.2)
  for (let i = 0; i < n; i++) {
    const tPos = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2
    const zc = outSgn * tPos * (w * 0.24)
    const yc = n === 1 ? 0 : tPos * hh * 0.14
    const u = new THREE.Group()
    u.name = 'Projector'

    const barrel = mesh(new THREE.CylinderGeometry(unitR * 0.72, unitR * 0.88, 0.032, 28), M.chrome, 'Projector_Bezel')
    barrel.rotation.z = Math.PI / 2
    barrel.position.x = -0.004
    u.add(barrel)

    const ringSegs = kind === 'quad' ? 6 : 32
    const halo = mesh(new THREE.TorusGeometry(unitR * 0.86, 0.0038, 8, ringSegs), M.ledWhite, 'LED_ProjectorContour')
    halo.rotation.y = Math.PI / 2
    halo.position.x = 0.007
    u.add(halo)

    const emitter = mesh(new THREE.SphereGeometry(unitR * 0.34, 16, 12), M.ledWhite, 'Projector_Emitter')
    emitter.position.x = -0.001
    u.add(emitter)
    const crystal = mesh(new THREE.SphereGeometry(unitR * 0.62, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.46), M.lensClear, 'Projector_CrystalLens')
    crystal.rotation.z = -Math.PI / 2
    crystal.position.x = 0.004
    crystal.renderOrder = 3
    u.add(crystal)

    u.position.set(0.003, yc, zc)
    g.add(u)
  }

  // 3) Distinct Custom LED Contour Signatures per HeadKind!
  if (kind === 'dual') {
    const drlMain: V3[] = [
      [0.011, -hh * 0.35, -outSgn * hw * 0.82],
      [0.013, -hh * 0.74, -outSgn * hw * 0.1],
      [0.014, -hh * 0.64, outSgn * hw * 0.65],
      [0.014, hh * 0.58, outSgn * hw * 0.9],
      [0.012, hh * 0.82, outSgn * hw * 0.25],
    ]
    g.add(mesh(bentTube(drlMain, 0.0065, 0.025, 10, 44), M.ledWhite, 'LED_DRL_Contour'))
    const brow: V3[] = [
      [0.012, hh * 0.42, -outSgn * hw * 0.72],
      [0.013, hh * 0.68, 0],
    ]
    g.add(mesh(bentTube(brow, 0.0048, 0.02, 8, 20), M.ledAmber, 'LED_Turn'))
  } else if (kind === 'slim') {
    for (const zOff of [-0.24, 0.24]) {
      const chev: V3[] = [
        [0.013, hh * 0.62, outSgn * hw * (zOff - 0.18)],
        [0.015, 0, outSgn * hw * (zOff + 0.16)],
        [0.013, -hh * 0.62, outSgn * hw * (zOff - 0.18)],
      ]
      g.add(mesh(bentTube(chev, 0.006, 0.015, 10, 28), M.ledWhite, 'LED_DRL_Chevron'))
    }
    const baseLine: V3[] = [
      [0.012, -hh * 0.74, -outSgn * hw * 0.75],
      [0.013, -hh * 0.68, outSgn * hw * 0.78],
    ]
    g.add(mesh(bentTube(baseLine, 0.005, 0.02, 8, 24), M.ledAmber, 'LED_Turn'))
  } else if (kind === 'quad') {
    const perim: V3[] = [
      [0.012, 0, -outSgn * hw * 0.86],
      [0.013, -hh * 0.74, 0],
      [0.014, -hh * 0.58, outSgn * hw * 0.74],
      [0.014, hh * 0.62, outSgn * hw * 0.88],
      [0.013, hh * 0.72, -outSgn * hw * 0.2],
    ]
    g.add(mesh(bentTube(perim, 0.0058, 0.025, 10, 44), M.ledWhite, 'LED_DRL_Perimeter'))
    g.add(mesh(bentTube([[0.013, hh * 0.46, -outSgn * hw * 0.75], [0.013, hh * 0.66, -outSgn * hw * 0.25]], 0.0052, 0.02, 8, 20), M.ledAmber, 'LED_Turn'))
  } else {
    const chRing = mesh(new THREE.TorusGeometry(Math.min(hw, hh) * 0.96, 0.007, 10, 40), M.chrome, 'Classic_ChromeRing')
    chRing.rotation.y = Math.PI / 2
    chRing.position.x = 0.011
    g.add(chRing)
  }

  // 4) True 3D Subdivided Convex Optical Polycarbonate Dome + Ceramic Frit Perimeter Seal!
  const mainShape = makeContour(1.0, 1.0)
  const lensGeo = shapedGridGeo(mainShape, 24, 10, 0.01, 0.022, 0.002)
  const lens = mesh(lensGeo, headlightLensMat(), 'Lens_Outer')
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(lens)

  g.add(contourRingMesh(mainShape, 0.01, 0.0065, M.rubberSeal, 'Headlight_PerimeterContour'))
  g.add(contourRingMesh(makeContour(0.93, 0.91), 0.013, 0.0024, M.chrome, 'Headlight_InnerPinContour'))

  return g
}

/**
 * 5 Distinct Photorealistic Corner-Wrapping WRC Rear Taillight Architectures:
 * Built with densely subdivided 28x10 parametric grid shells so wrapping around the 90° rear corner crease has:
 *  - ZERO body paint poking through the reflector chamber or lens!
 *  - Authentic faceted dark-chrome reflector cells + micro-prism Fresnel ruby/smoked polycarbonate dome optics!
 *  - Sculpted 3D LED light-guides with frosted optical diffuser sheaths!
 */
export function taillight(w: number, h: number, _depth: number, kind: TailKind, M: Mats, mirrored = false): THREE.Group {
  void _depth
  const g = new THREE.Group()
  g.name = 'Taillight'
  const outSgn = mirrored ? -1 : 1
  const hw = w * 0.5
  const hh = h * 0.52

  const makeOutline = (sw: number, sh: number) => {
    const s = new THREE.Shape()
    const xOut = -(outSgn * hw * sw)
    const xIn = -(-outSgn * hw * sw)
    const yTop = hh * sh
    const yBot = -hh * sh

    if (kind === 'arrowMatrix') {
      s.moveTo(xIn, yTop * 0.34)
      s.quadraticCurveTo(xIn * 0.62, yTop * 0.64, xIn * 0.25, yTop * 0.92)
      s.quadraticCurveTo(xOut * 0.55, yTop * 1.04, xOut * 1.0, yTop * 0.88)
      s.quadraticCurveTo(xOut * 1.04, yTop * 0.05, xOut * 0.92, yBot * 0.86)
      s.quadraticCurveTo(xOut * 0.58, yBot * 0.92, xOut * 0.22, yBot * 0.94)
      s.quadraticCurveTo(xIn * 0.18, yBot * 0.58, xIn * 0.58, yBot * 0.24)
      s.quadraticCurveTo(xIn * 0.8, yTop * 0.05, xIn, yTop * 0.34)
    } else if (kind === 'lightBlade') {
      const k = 0.82
      s.moveTo(xIn, yTop * 0.18 * k)
      s.quadraticCurveTo(0, yTop * 0.88 * k, xOut * 0.98, yTop * 0.68 * k)
      s.quadraticCurveTo(xOut * 1.04, 0, xOut * 0.92, yBot * 0.72 * k)
      s.quadraticCurveTo(0, yBot * 0.86 * k, xIn * 0.96, yBot * 0.32 * k)
      s.quadraticCurveTo(xIn * 0.98, 0, xIn, yTop * 0.18 * k)
    } else if (kind === 'quadRing') {
      s.moveTo(xIn * 0.94, yTop * 0.42)
      s.quadraticCurveTo(xIn * 0.45, yTop * 0.98, xOut * 0.45, yTop * 0.98)
      s.quadraticCurveTo(xOut * 1.02, yTop * 0.92, xOut * 1.02, 0)
      s.quadraticCurveTo(xOut * 1.02, yBot * 0.92, xOut * 0.45, yBot * 0.98)
      s.quadraticCurveTo(xIn * 0.45, yBot * 0.98, xIn * 0.94, yBot * 0.42)
      s.quadraticCurveTo(xIn * 1.04, 0, xIn * 0.94, yTop * 0.42)
    } else if (kind === 'verticalFang') {
      s.moveTo(xIn * 0.95, yTop * 0.58)
      s.quadraticCurveTo((xIn * 0.95 + xOut * 0.62) * 0.5, yTop * 0.82, xOut * 0.62, yTop * 1.02)
      s.quadraticCurveTo(xOut * 0.84, yTop * 0.8, xOut * 1.02, yTop * 0.54)
      s.quadraticCurveTo(xOut * 1.01, -yTop * 0.1, xOut * 0.96, yBot * 0.78)
      s.quadraticCurveTo(xOut * 0.58, yBot * 0.91, xOut * 0.18, yBot * 1.0)
      s.quadraticCurveTo(xIn * 0.4, yBot * 0.74, xIn * 0.95, yBot * 0.48)
      s.quadraticCurveTo(xIn * 0.98, 0, xIn * 0.95, yTop * 0.58)
    } else {
      s.moveTo(xIn, yTop * 0.55)
      s.quadraticCurveTo(xIn * 0.15, yTop * 1.0, xOut * 0.65, yTop * 1.0)
      s.quadraticCurveTo(xOut * 1.03, yTop * 0.94, xOut * 1.02, yTop * 0.08)
      s.quadraticCurveTo(xOut * 1.0, yBot * 0.95, xOut * 0.42, yBot * 0.98)
      s.quadraticCurveTo(xIn * 0.25, yBot * 0.94, xIn * 0.96, yBot * 0.52)
      s.quadraticCurveTo(xIn * 0.99, 0, xIn, yTop * 0.55)
    }
    return s
  }

  // 1) Densely Subdivided 28x10 Sealed Gloss-Black Outer Housing Shell (stays strictly OUTSIDE painted Body_Shell, skirt seals -4mm into body!)
  const housingGeo = shapedGridGeo(makeOutline(1.02, 1.03), 28, 10, 0.004, 0.002, -0.005)
  g.add(mesh(housingGeo, M.glossBlack, 'Taillight_Housing'))

  // 2) Photorealistic Faceted Dark-Chrome & Smoked-Honeycomb Multi-Chamber Optical Reflector (strictly at +0.007..0.011m — ZERO body poke-through!)
  const reflGeo = shapedGridGeo(makeOutline(0.95, 0.93), 28, 10, 0.007, 0.004)
  g.add(mesh(reflGeo, taillightReflectorMat(), 'Taillight_OpticalReflector'))

  const zOut = outSgn * hw * 0.84
  const zIn = -outSgn * hw * 0.82
  const sampleZ = (t0: number, t1: number, n: number, yFn: (u: number) => number, xOff = 0.012): V3[] => {
    const pts: V3[] = []
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const t = t0 + (t1 - t0) * u
      pts.push([xOff, yFn(u), zIn + (zOut - zIn) * t])
    }
    return pts
  }

  // Helper: adds a realistic recessed dark-chrome channel behind each 3D OLED light-guide so bars look integrated into optical chambers (NOT floating straws!)
  const addOpticalLedBar = (pts: V3[], radius: number, mat: THREE.Material, name: string) => {
    const channelPts = pts.map(([x, y, z]) => [x - 0.0025, y, z] as V3)
    g.add(mesh(bentTube(channelPts, radius * 1.38, 0.02, 10, 36), M.glossBlack, 'LED_OpticalChannel'))
    g.add(mesh(bentTube(pts, radius, 0.02, 12, 40), mat, name))
  }

  if (kind === 'cClamp') {
    const cPts: V3[] = [
      [0.012, hh * 0.58, zIn * 0.92],
      [0.013, hh * 0.72, zIn * 0.35],
      [0.014, hh * 0.74, zOut * 0.35],
      [0.015, hh * 0.68, zOut * 0.86],
      [0.015, 0, zOut * 0.94],
      [0.015, -hh * 0.66, zOut * 0.78],
      [0.014, -hh * 0.72, zOut * 0.2],
      [0.013, -hh * 0.64, zIn * 0.75],
    ]
    addOpticalLedBar(cPts, 0.0085, M.ledRed, 'LED_Brake')
    g.add(mesh(bentTube(cPts.map(([x, y, z]) => [x + 0.003, y, z] as V3), 0.0032, 0.03, 10, 52), M.ledWhite, 'LED_SignatureCore'))
    // Densely subdivided smoked piano-black inner island inside the GR Yaris C-ring!
    const coreGeo = shapedGridGeo(makeOutline(0.54, 0.46), 16, 6, 0.011, 0.003, 0.005)
    coreGeo.translate(0, 0, -zIn * 0.16)
    g.add(mesh(coreGeo, M.glossBlack, 'Taillight_SmokedCore'))
    addOpticalLedBar(sampleZ(0.08, 0.62, 12, (u) => -hh * (0.14 + 0.06 * u), 0.013), 0.004, M.ledAmber, 'LED_Turn')
    addOpticalLedBar(sampleZ(0.06, 0.42, 10, () => hh * 0.14, 0.013), 0.0042, M.ledWhite, 'LED_Reverse')
    g.add(mesh(bentTube(sampleZ(0.0, 1.02, 20, (u) => hh * (0.76 + 0.22 * Math.sin(u * Math.PI * 0.7)), 0.018), 0.0085, 0.03, 10, 40), M.glossBlack, 'Taillight_UpperBrow'))
  } else if (kind === 'arrowMatrix') {
    addOpticalLedBar(sampleZ(0.04, 0.96, 20, (u) => hh * (0.42 + 0.34 * u), 0.014), 0.0064, M.ledRed, 'LED_Brake')
    addOpticalLedBar(sampleZ(0.08, 0.92, 20, (u) => -hh * (0.28 + 0.42 * u), 0.013), 0.0052, M.ledRed, 'LED_Brake')
    for (let k = 0; k < 3; k++) {
      const tc = 0.28 + k * 0.24
      const chev: V3[] = [
        [0.013, hh * (0.34 + 0.2 * tc), zIn + (zOut - zIn) * (tc - 0.06)],
        [0.016, hh * 0.04, zIn + (zOut - zIn) * (tc + 0.07)],
        [0.013, -hh * (0.24 + 0.2 * tc), zIn + (zOut - zIn) * (tc - 0.04)],
      ]
      addOpticalLedBar(chev, 0.005, M.ledRed, 'LED_Brake')
    }
    addOpticalLedBar(sampleZ(0.06, 0.68, 14, (u) => -hh * (0.04 + 0.08 * u), 0.014), 0.004, M.ledAmber, 'LED_Turn')
    addOpticalLedBar(sampleZ(0.05, 0.36, 10, () => hh * 0.08, 0.013), 0.004, M.ledWhite, 'LED_Reverse')
  } else if (kind === 'lightBlade') {
    addOpticalLedBar(sampleZ(0.02, 0.98, 22, (u) => hh * (0.22 + 0.24 * Math.sin(u * Math.PI)), 0.014), 0.0062, M.ledRed, 'LED_Brake')
    addOpticalLedBar(sampleZ(0.06, 0.94, 20, (u) => -hh * (0.24 + 0.16 * Math.sin(u * Math.PI)), 0.013), 0.0048, M.ledRed, 'LED_Brake')
    for (let p = 0; p < 6; p++) {
      const tp = 0.16 + p * 0.14
      const zc = zIn + (zOut - zIn) * tp
      const pod = mesh(new THREE.BoxGeometry(0.008, hh * 0.25, Math.abs(zOut - zIn) * 0.09), M.glossBlack, 'LED_PixelBezel')
      pod.position.set(0.011, 0, zc)
      const pix = mesh(new THREE.BoxGeometry(0.008, hh * 0.19, Math.abs(zOut - zIn) * 0.07), p === 5 ? M.ledAmber : M.ledRed, p === 5 ? 'LED_Turn' : 'LED_Brake')
      pix.position.set(0.014, 0, zc)
      g.add(pod, pix)
    }
    addOpticalLedBar(sampleZ(0.04, 0.34, 8, () => -hh * 0.02, 0.013), 0.004, M.ledWhite, 'LED_Reverse')
  } else if (kind === 'quadRing') {
    for (const [tc, rScale, innerMat, innerName] of [
      [0.3, 0.58, M.ledWhite, 'LED_Reverse'],
      [0.72, 0.66, M.ledAmber, 'LED_Turn'],
    ] as [number, number, THREE.Material, string][]) {
      const zc = zIn + (zOut - zIn) * tc
      const rRing = hh * rScale
      const ringPts: V3[] = []
      for (let a = 0; a <= 28; a++) {
        const ang = (a / 28) * Math.PI * 2
        ringPts.push([0.014, Math.sin(ang) * rRing, zc + Math.cos(ang) * rRing * 1.08])
      }
      addOpticalLedBar(ringPts, 0.0066, M.ledRed, 'LED_Brake')
      const bowl = mesh(new THREE.CylinderGeometry(rRing * 0.85, rRing * 0.45, 0.008, 24), M.reflector, 'Ring_Reflector')
      bowl.rotation.z = Math.PI / 2
      bowl.position.set(0.01, 0, zc)
      const core = mesh(new THREE.CylinderGeometry(rRing * 0.28, rRing * 0.28, 0.007, 18), innerMat, innerName)
      core.rotation.z = Math.PI / 2
      core.position.set(0.013, 0, zc)
      g.add(bowl, core)
    }
  } else {
    addOpticalLedBar(sampleZ(0.05, 0.94, 18, (u) => hh * (0.48 + 0.32 * u), 0.014), 0.0056, M.ledRed, 'LED_Brake')
    for (let k = 0; k < 3; k++) {
      const tc = 0.24 + k * 0.28
      const fangPts: V3[] = [
        [0.013, hh * (0.44 + k * 0.12), zIn + (zOut - zIn) * (tc + 0.08)],
        [0.016, 0, zIn + (zOut - zIn) * (tc + 0.02)],
        [0.013, -hh * (0.58 + k * 0.08), zIn + (zOut - zIn) * (tc - 0.07)],
      ]
      addOpticalLedBar(fangPts, 0.0068, M.ledRed, 'LED_Brake')
    }
    addOpticalLedBar(sampleZ(0.08, 0.55, 10, () => -hh * 0.52, 0.013), 0.0042, M.ledAmber, 'LED_Turn')
    addOpticalLedBar(sampleZ(0.06, 0.32, 8, () => -hh * 0.28, 0.013), 0.004, M.ledWhite, 'LED_Reverse')
  }

  // 3) Densely Subdivided 28x10 Micro-Prism Fresnel Polycarbonate Outer Lens Dome (100% smooth 90° corner wrap!)
  const mainShape = makeOutline(1.0, 1.0)
  const lensGeo = shapedGridGeo(mainShape, 28, 10, 0.012, 0.014, 0.004)
  const lens = mesh(lensGeo, taillightLensMat(kind === 'lightBlade'), 'Lens_Red')
  lens.castShadow = false
  lens.renderOrder = 4
  g.add(lens)

  // 4) Sealed Gloss-Black Ceramic Bezel Gasket & Outer Contour Trim hugging Body_Shell flush!
  g.add(contourRingMesh(mainShape, 0.011, 0.0062, M.glossBlack, 'Taillight_PerimeterContour'))
  g.add(contourRingMesh(makeOutline(0.95, 0.93), 0.014, 0.0022, M.rubberSeal, 'Taillight_InnerContour'))

  return g
}

const _strapMatCache = new Map<string, THREE.MeshPhysicalMaterial>()
let _clothBackingMat: THREE.MeshPhysicalMaterial | null = null

/** Procedural woven ballistic nylon cargo-strap material (real herringbone webbing + stitched borders!) */
export function wovenCargoStrapMat(accentHex = '#e11d2e', baseHex = '#1d2026'): THREE.MeshPhysicalMaterial {
  const key = `${baseHex}|${accentHex}`
  const hit = _strapMatCache.get(key)
  if (hit) return hit
  const W = 256,
    H = 64
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  const bc = document.createElement('canvas')
  bc.width = W; bc.height = H
  const bg = bc.getContext('2d')!

  g.fillStyle = baseHex
  g.fillRect(0, 0, W, H)
  bg.fillStyle = '#808080'
  bg.fillRect(0, 0, W, H)

  // Colored motorsport racing edge stripes
  g.fillStyle = accentHex
  g.fillRect(0, 2, W, 8)
  g.fillRect(0, H - 10, W, 8)

  // Heavy herringbone woven nylon ribbing (visible yarn weave!)
  for (let x = 0; x < W; x += 6) {
    g.strokeStyle = 'rgba(255,255,255,0.08)'
    g.lineWidth = 2
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 6, H * 0.5); g.lineTo(x, H); g.stroke()
    bg.strokeStyle = '#d8d8d8'
    bg.lineWidth = 2.5
    bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x + 6, H * 0.5); bg.lineTo(x, H); bg.stroke()
    bg.strokeStyle = '#383838'
    bg.lineWidth = 1.5
    bg.beginPath(); bg.moveTo(x + 3, 0); bg.lineTo(x + 9, H * 0.5); bg.lineTo(x + 3, H); bg.stroke()
  }
  // Longitudinal nylon warp threads + double-needle lockstitching
  for (let y = 12; y < H - 12; y += 5) {
    g.fillStyle = 'rgba(0,0,0,0.18)'
    g.fillRect(0, y, W, 1.5)
  }
  g.strokeStyle = 'rgba(245,245,245,0.45)'
  g.lineWidth = 1.8
  g.setLineDash([8, 6])
  g.beginPath(); g.moveTo(0, 12); g.lineTo(W, 12); g.moveTo(0, H - 12); g.lineTo(W, H - 12); g.stroke()
  g.setLineDash([])

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(6, 1)
  map.anisotropy = 8
  const bump = new THREE.CanvasTexture(bc)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  bump.repeat.set(6, 1)

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap: bump,
    bumpScale: 0.0045,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.55,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xc8ccd4),
    envMapIntensity: 0.55,
  })
  mat.name = 'MI_WovenBallistic_CargoStrap'
  _strapMatCache.set(key, mat)
  return mat
}

/** Procedural heavy Cordura / ballistic ripstop cloth canvas for FIA window safety covers */
function ballisticClothBackingMat(): THREE.MeshPhysicalMaterial {
  if (_clothBackingMat) return _clothBackingMat
  const S = 512
  const c = document.createElement('canvas')
  c.width = S; c.height = S
  const g = c.getContext('2d')!
  const bc = document.createElement('canvas')
  bc.width = S; bc.height = S
  const bg = bc.getContext('2d')!

  g.fillStyle = '#1d2026'
  g.fillRect(0, 0, S, S)
  bg.fillStyle = '#7c7c7c'
  bg.fillRect(0, 0, S, S)

  // Woven ripstop Cordura micro-canvas texture (visible warm charcoal cloth grain!)
  for (let i = 0; i < S; i += 4) {
    const strong = i % 16 === 0
    g.fillStyle = strong ? 'rgba(255,255,255,0.065)' : 'rgba(255,255,255,0.028)'
    g.fillRect(i, 0, strong ? 2 : 1, S)
    g.fillStyle = strong ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.12)'
    g.fillRect(0, i, S, strong ? 2 : 1)

    bg.fillStyle = strong ? '#d0d0d0' : '#9c9c9c'
    bg.fillRect(i, 0, strong ? 2 : 1, S)
    bg.fillStyle = strong ? '#444444' : '#666666'
    bg.fillRect(0, i, S, strong ? 2 : 1)
  }
  // Subtle diagonal woven ballistic fabric sheen + stitched reinforcement border
  g.strokeStyle = 'rgba(220,225,235,0.035)'
  g.lineWidth = 2
  for (let d = -S; d < S * 2; d += 12) {
    g.beginPath(); g.moveTo(d, 0); g.lineTo(d + S, S); g.stroke()
  }
  // Heavy perimeter lockstitch frame on the cloth panel
  g.strokeStyle = 'rgba(230,234,240,0.28)'
  g.lineWidth = 3
  g.setLineDash([10, 7])
  g.strokeRect(18, 18, S - 36, S - 36)
  g.setLineDash([])

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const bump = new THREE.CanvasTexture(bc)
  bump.anisotropy = 8

  _clothBackingMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap: bump,
    bumpScale: 0.006,
    roughness: 0.92,
    metalness: 0.02,
    sheen: 0.65,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x9aa2b0),
    side: THREE.DoubleSide,
    envMapIntensity: 0.5,
  })
  _clothBackingMat.name = 'MI_FIA_BallisticCloth_Panel'
  return _clothBackingMat
}

/** Builds a flat woven ballistic ribbon strip along a 3D curve (authentic cargo webbing — never a round noodle!) */
export function ribbonStrap(
  pts: THREE.Vector3[],
  width: number,
  thick: number,
  mat: THREE.Material,
  outHint?: (p: THREE.Vector3) => THREE.Vector3,
  name = 'Woven_CargoStrap',
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45)
  const segs = Math.max(16, pts.length * 7)
  const pos: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  const hw = width * 0.5
  const ht = thick * 0.5

  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const p = curve.getPointAt(u)
    const T = curve.getTangentAt(u).normalize()
    const h = outHint ? outHint(p).clone().normalize() : new THREE.Vector3(0, 1, 0)
    // Normal perpendicular to tangent pointing toward outHint
    const N = h.clone().addScaledVector(T, -h.dot(T))
    if (N.lengthSq() < 1e-4) N.set(0, 0, 1).cross(T)
    N.normalize()
    const B = new THREE.Vector3().crossVectors(T, N).normalize()

    // 4-corner flat rectangular webbing cross-section
    const corners = [
      p.clone().addScaledVector(B, -hw).addScaledVector(N, ht),
      p.clone().addScaledVector(B, hw).addScaledVector(N, ht),
      p.clone().addScaledVector(B, hw).addScaledVector(N, -ht),
      p.clone().addScaledVector(B, -hw).addScaledVector(N, -ht),
    ]
    const vv = [0, 1, 1, 0]
    for (let c = 0; c < 4; c++) {
      pos.push(corners[c].x, corners[c].y, corners[c].z)
      uvs.push(u * 2.5, vv[c])
    }
  }
  for (let i = 0; i < segs; i++) {
    const b0 = i * 4
    const b1 = (i + 1) * 4
    for (let c = 0; c < 4; c++) {
      const c2 = (c + 1) % 4
      idx.push(b0 + c, b1 + c, b1 + c2, b0 + c, b1 + c2, b0 + c2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return mesh(geo, mat, name)
}

/** Realistic FIA Woven Ballistic Nylon Window Safety Netting + Stitched Cordura Cloth Backing replacing glass on hardcore rally/raid specs! */
export function steelWindowGrille(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  hint: THREE.Vector3,
  M: Mats,
  rearWindow = false,
): THREE.Group {
  const grp = new THREE.Group()
  grp.name = rearWindow ? 'FIA_RearClothArmor' : 'FIA_WindowSafetyNet'

  const rawN = new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a))
  const flip = rawN.dot(hint) < 0
  const N = rawN.normalize()
  if (flip) N.negate()

  // 1) UV-mapped Heavy Woven Ballistic Ripstop Cordura Cloth Backing (real woven fabric grain + sheen, NO flat pitch-black slab!)
  const clothMat = ballisticClothBackingMat()
  const webMat = wovenCargoStrapMat('#8c929c', '#181b21')
  {
    const off = N.clone().multiplyScalar(0.002)
    const qA = a.clone().add(off),
      qB = b.clone().add(off),
      qC = c.clone().add(off),
      qD = d.clone().add(off)
    const clothGeo = new THREE.BufferGeometry()
    const pts = flip ? [qA, qD, qC, qB] : [qA, qB, qC, qD]
    clothGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        pts.flatMap((p) => [p.x, p.y, p.z]),
        3,
      ),
    )
    clothGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    clothGeo.setIndex([0, 1, 2, 0, 2, 3])
    clothGeo.computeVertexNormals()
    const clothMesh = mesh(clothGeo, clothMat, 'WindowNet_BallisticCloth')
    grp.add(clothMesh)
  }

  // 2) Stitched Perimeter Cordura Binding & Anodized Quick-Release Mounting Frame + Stainless Rivet Grommets!
  const loop = [a, b, c, d, a].map((p) => {
    const q = p.clone().addScaledVector(N, 0.0065)
    return [q.x, q.y, q.z] as V3
  })
  grp.add(mesh(bentTube(loop, 0.0078, 0.014, 8, 44), M.satinBlack, 'WindowNet_PerimeterTrim'))

  const boltGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 0.005, 10)
  boltGeo.rotateX(Math.PI / 2)
  const qBolt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), N)
  for (const [p0, p1, cnt] of [
    [a, b, 4],
    [d, c, 4],
    [a, d, 2],
    [b, c, 2],
  ] as [THREE.Vector3, THREE.Vector3, number][]) {
    for (let k = 0; k <= cnt; k++) {
      const t = (k + 0.5) / (cnt + 1)
      const bp = p0.clone().lerp(p1, t).addScaledVector(N, 0.0125)
      const bm = mesh(boltGeo, M.stainless, 'WindowNet_GrommetRivet')
      bm.position.copy(bp)
      bm.quaternion.copy(qBolt)
      grp.add(bm)
    }
  }

  // 3) Flat Woven Nylon FIA Window-Net Webbing Straps (Horizontal & Vertical cross-stitched grid + anodized tension buckles!)
  const nH = rearWindow ? 5 : 4
  const nV = rearWindow ? 4 : 3
  const hintFn = () => N
  for (let i = 1; i <= nH; i++) {
    const v = i / (nH + 1)
    const pL = a.clone().lerp(d, v).lerp(b.clone().lerp(c, v), 0.02).addScaledVector(N, 0.009)
    const pR = a.clone().lerp(d, v).lerp(b.clone().lerp(c, v), 0.98).addScaledVector(N, 0.009)
    const pM = pL.clone().lerp(pR, 0.5).addScaledVector(N, 0.002)
    grp.add(ribbonStrap([pL, pM, pR], 0.026, 0.0045, webMat, hintFn, 'WindowNet_WebbingH'))
  }
  for (let j = 1; j <= nV; j++) {
    const u = j / (nV + 1)
    const pBot = a.clone().lerp(b, u).addScaledVector(N, 0.0115)
    const pTop = d.clone().lerp(c, u).addScaledVector(N, 0.0115)
    const pM = pBot.clone().lerp(pTop, 0.5).addScaledVector(N, 0.002)
    grp.add(ribbonStrap([pBot, pM, pTop], 0.024, 0.0045, webMat, hintFn, 'WindowNet_WebbingV'))

    // Anodized metal quick-release buckle at top edge of each vertical net strap
    const buckle = mesh(new THREE.BoxGeometry(0.028, 0.018, 0.008), M.aluminium, 'WindowNet_Buckle')
    buckle.position.copy(pTop.clone().lerp(pBot, 0.08).addScaledVector(N, 0.003))
    buckle.quaternion.copy(qBolt)
    grp.add(buckle)
  }

  return grp
}

/** Side mirror: streamlined painted/piano-black housing with 100% UNOBSTRUCTED rear-facing (-X) real silvered mirror glass! */
export function sideMirror(M: Mats, body: THREE.Material, side: 1 | -1 = 1): THREE.Group {
  const g = new THREE.Group()
  g.name = side > 0 ? 'Mirror_R' : 'Mirror_L'

  // Base mounting plate flush on door / A-pillar corner
  const basePlate = mesh(new THREE.BoxGeometry(0.105, 0.06, 0.018), M.satinBlack, 'Mirror_Base')
  basePlate.position.set(0, 0.02, side * 0.006)
  basePlate.rotation.x = -side * 0.12
  g.add(basePlate)

  // Aerodynamic twin-strut gloss-black & billet stalks extending out laterally so door/pillar never obscures mirror!
  g.add(cylBetween(new THREE.Vector3(0.022, 0.03, side * 0.01), new THREE.Vector3(0.012, 0.076, side * 0.155), 0.01, M.glossBlack))
  g.add(cylBetween(new THREE.Vector3(-0.018, 0.016, side * 0.01), new THREE.Vector3(-0.006, 0.066, side * 0.155), 0.0075, M.aluminiumDark))

  // Pivot group positioned cleanly on the lateral wing & angled slightly skyward/outboard so rear (-X) glass gleams!
  const head = new THREE.Group()
  head.name = 'Mirror_Head'
  head.position.set(0.005, 0.084, side * 0.212)
  head.rotation.order = 'YXZ'
  head.rotation.y = side * 0.12
  head.rotation.z = -0.06
  g.add(head)

  // Streamlined aerodynamic housing shifted STRICTLY FORWARD (x in [+0.002, +0.086]) so rear opening at x = 0 is 100% OPEN!
  // Note: extrudeShape(s, 0.056, 0.014) centers Z in [-0.042, +0.042]; after rotateY(PI/2), X is in [-0.042, +0.042].
  // Translating +0.045 puts X strictly in [+0.003, +0.087] — NEVER covering x <= 0!
  const shellGeo = extrudeShape(roundedRect(0.174, 0.102, 0.036), 0.056, 0.014)
  shellGeo.rotateY(Math.PI / 2)
  shellGeo.translate(0.045, 0, 0)
  // Taper nose (+x) aerodynamically
  const sp = shellGeo.attributes.position
  for (let i = 0; i < sp.count; i++) {
    const px = sp.getX(i)
    if (px > 0.045) {
      const t = (px - 0.045) / 0.042
      sp.setY(i, sp.getY(i) * (1 - 0.22 * t))
      sp.setZ(i, sp.getZ(i) * (1 - 0.16 * t))
    }
  }
  shellGeo.computeVertexNormals()
  head.add(mesh(shellGeo, body, 'Mirror_Housing'))

  // Sleek piano-gloss black lower aero chin on mirror housing
  const lowerChin = extrudeShape(roundedRect(0.168, 0.036, 0.016), 0.046, 0.008)
  lowerChin.rotateY(Math.PI / 2)
  lowerChin.translate(0.04, -0.034, 0)
  head.add(mesh(lowerChin, M.glossBlack, 'Mirror_LowerTrim'))

  // Hollow perimeter bezel lip around rear opening (spans x in [-0.006, +0.006], open window in middle!)
  const fr = mesh(extrudeX(frameShape(0.174, 0.102, 0.034, 0.009), 0.008, 0.002), M.glossBlack, 'Mirror_Frame')
  fr.position.set(0.0, 0, 0)
  head.add(fr)

  // Dark inner backing plate at x = +0.002 behind the mirror glass
  const backDisc = mesh(extrudeX(roundedRect(0.158, 0.086, 0.026), 0.003, 0.0005), M.satinBlack, 'Mirror_Backing')
  backDisc.position.set(0.002, 0, 0)
  head.add(backDisc)

  // Real silvered reflective mirror glass sitting UNOBSTRUCTED at x = -0.0035 (facing -X directly toward driver & rear camera)!
  const gl = new THREE.Shape()
  const mw = 0.156,
    mh = 0.084,
    mr = 0.025
  gl.moveTo(-mw / 2 + mr, -mh / 2)
  gl.lineTo(mw / 2 - mr, -mh / 2)
  gl.quadraticCurveTo(mw / 2, -mh / 2, mw / 2, -mh / 2 + mr)
  gl.lineTo(mw / 2, mh / 2 - mr)
  gl.quadraticCurveTo(mw / 2, mh / 2, mw / 2 - mr, mh / 2)
  gl.lineTo(-mw / 2 + mr, mh / 2)
  gl.quadraticCurveTo(-mw / 2, mh / 2, -mw / 2, mh / 2 - mr)
  gl.lineTo(-mw / 2, -mh / 2 + mr)
  gl.quadraticCurveTo(-mw / 2, -mh / 2, -mw / 2 + mr, -mh / 2)
  const glGeo = new THREE.ShapeGeometry(gl, 16)
  // Rotate so normal points -X (rearwards)
  glGeo.rotateY(-Math.PI / 2)
  const glass = mesh(glGeo, M.mirror, 'Mirror_Glass')
  glass.position.set(-0.0035, 0, 0)
  head.add(glass)

  // Outboard LED turn-signal repeater strip
  const rep = mesh(new THREE.BoxGeometry(0.038, 0.008, 0.01), M.ledAmber, 'Mirror_Repeater')
  rep.position.set(0.048, 0.006, side * 0.084)
  head.add(rep)

  return g
}

export function licensePlate(text: string, M: Mats, rearFacing: boolean, compact = false): THREE.Group {
  const g = new THREE.Group()
  g.name = rearFacing ? 'Plate_Rear' : 'Plate_Front'
  const pw = compact ? 0.33 : 0.52
  const ph = compact ? 0.072 : 0.11
  const tex = plateTex(text)
  const pm = M.plate.clone()
  pm.map = tex
  pm.bumpMap = tex
  pm.bumpScale = 1.4
  pm.name = 'MI_Plate_Printed'
  const plate = mesh(extrudeX(roundedRect(pw, ph, 0.006), 0.003, 0.0006), pm, 'Plate_Blank')
  const face = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.006, ph - 0.004), pm)
  face.rotation.y = Math.PI / 2
  face.position.x = 0.0025
  face.name = 'Plate_Print'
  const base = mesh(extrudeX(roundedRect(pw, ph, 0.006), 0.003, 0.0006), M.aluminiumDark, 'Plate_Substrate')
  g.add(base, plate, face)
  const frame = mesh(extrudeX(frameShape(pw + 0.024, ph + 0.024, 0.012, 0.01), 0.007, 0.001), M.plateFrame, 'Plate_Frame')
  frame.position.x = -0.001
  g.add(frame)
  for (const sx of [-(pw * 0.44), pw * 0.44])
    for (const sy of [-(ph * 0.34), ph * 0.34]) {
      const screw = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 6), M.stainless, 'Plate_Screw')
      screw.rotation.z = Math.PI / 2
      screw.position.set(0.007, sy, sx)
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

let _fuelCapMat: THREE.MeshPhysicalMaterial | null = null

/** Machined CNC billet anodized FIA motorsport fuel-filler cap texture */
function fuelCapFaceMat(): THREE.MeshPhysicalMaterial {
  if (_fuelCapMat) return _fuelCapMat
  const S = 256
  const c = document.createElement('canvas')
  c.width = S; c.height = S
  const g = c.getContext('2d')!
  const cx = S / 2,
    cy = S / 2

  // Brushed billet metallic radial lathe sheen
  const rad = g.createRadialGradient(cx, cy, 8, cx, cy, cx)
  rad.addColorStop(0, '#444954')
  rad.addColorStop(0.58, '#8d94a0')
  rad.addColorStop(0.68, '#1e2128')
  rad.addColorStop(0.74, '#adb4bf')
  rad.addColorStop(0.92, '#7c8390')
  rad.addColorStop(1, '#262930')
  g.fillStyle = rad
  g.fillRect(0, 0, S, S)

  // Fine concentric CNC lathe grooves
  for (let r = 12; r < cx - 4; r += 4) {
    g.strokeStyle = r % 8 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)'
    g.lineWidth = 1
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke()
  }
  // Laser-etched FIA motorsport fuel collar ring label
  g.save()
  g.strokeStyle = 'rgba(235,240,248,0.62)'
  g.lineWidth = 2
  g.setLineDash([12, 8])
  g.beginPath(); g.arc(cx, cy, cx * 0.77, 0, Math.PI * 2); g.stroke()
  g.setLineDash([])
  g.fillStyle = '#0e1015'
  g.font = '900 18px system-ui, Arial, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('FIA FUEL', cx, cy - 30)
  g.font = '800 13px system-ui, Arial, sans-serif'
  g.fillText('UNLEADED', cx, cy + 32)
  g.restore()

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  _fuelCapMat = new THREE.MeshPhysicalMaterial({
    map,
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.45,
    envMapIntensity: 1.35,
  })
  _fuelCapMat.name = 'MI_FuelCap_MachinedCNC'
  return _fuelCapMat
}

export function fuelCap(M: Mats): THREE.Group {
  const g = new THREE.Group()
  g.name = 'FuelCap'
  // Sealed rubber backing gasket + machined outer CNC billet flange collar (strictly x >= -0.003 -> ZERO body Z-fighting!)
  const gasket = mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.008, 36), M.rubberSeal, 'Fuel_Gasket')
  gasket.rotation.z = Math.PI / 2
  gasket.position.x = 0.001
  const ring = mesh(new THREE.CylinderGeometry(0.064, 0.066, 0.01, 36), M.aluminium, 'Fuel_Ring')
  ring.rotation.z = Math.PI / 2
  ring.position.x = 0.005
  // Recessed anodized dark well + laser-etched CNC cap disc
  const well = mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.008, 36), M.satinBlack, 'Fuel_Well')
  well.rotation.z = Math.PI / 2
  well.position.x = 0.009
  const cap = mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.008, 36), M.aluminiumDark, 'Fuel_Cap')
  cap.rotation.z = Math.PI / 2
  cap.position.x = 0.012
  const capFace = mesh(new THREE.CircleGeometry(0.043, 36), fuelCapFaceMat(), 'Fuel_CapFace')
  capFace.rotation.y = Math.PI / 2
  capFace.position.x = 0.0165
  const lever = mesh(new THREE.BoxGeometry(0.009, 0.014, 0.068), M.towRed, 'Fuel_Lever')
  lever.position.x = 0.02
  g.add(gasket, ring, well, cap, capFace, lever)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const b = mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.006, 6), M.stainless, 'Fuel_Bolt')
    b.rotation.z = Math.PI / 2
    b.position.set(0.011, Math.cos(a) * 0.056, Math.sin(a) * 0.056)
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
