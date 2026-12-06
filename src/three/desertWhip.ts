import * as THREE from 'three'
import type { Mats } from './materials'

export interface WhipPhysicsInput {
  vx: number
  vz: number
  ax: number
  ay: number
  heaveVel: number
  rpm: number
  engineOn: boolean
  time: number
}

export interface DesertWhipOpts {
  basePos: THREE.Vector3
  length: number
  flagColor: string
  accentHex: string
  numberStr: string
  mats: Mats
}

export interface BuiltDesertWhip {
  group: THREE.Group
  update: (dt: number, input: WhipPhysicsInput) => void
  dispose: () => void
}

/** Procedural ripstop nylon desert safety flag albedo + fabric weave/stitch bump textures */
function makeFlagTextures(flagHex: string, numberStr: string, accentHex: string) {
  const W = 512,
    H = 320
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!

  const bc = document.createElement('canvas')
  bc.width = W
  bc.height = H
  const bg = bc.getContext('2d')!

  // Neutral bump base
  bg.fillStyle = '#808080'
  bg.fillRect(0, 0, W, H)

  // 1) Vivid FIA desert safety nylon fabric base with subtle sun-bleach gradient toward flying tip
  const grad = g.createLinearGradient(0, 0, W, 0)
  grad.addColorStop(0, flagHex)
  grad.addColorStop(0.75, flagHex)
  grad.addColorStop(1, '#ff5b2e')
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)

  // 2) Fine woven ripstop nylon micro-grid (both albedo subtlety & crisp bump texture!)
  g.strokeStyle = 'rgba(0,0,0,0.08)'
  g.lineWidth = 1
  bg.strokeStyle = 'rgba(220,220,220,0.45)'
  bg.lineWidth = 1
  for (let x = 0; x < W; x += 8) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
    bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, H); bg.stroke()
  }
  for (let y = 0; y < H; y += 8) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke()
    bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke()
  }
  // Subtle micro-weave yarn texture
  bg.strokeStyle = 'rgba(60,60,60,0.22)'
  for (let x = 4; x < W; x += 8) {
    bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, H); bg.stroke()
  }
  for (let y = 4; y < H; y += 8) {
    bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke()
  }

  // 3) High-visibility white reflective Dakar desert chevron / cross safety band
  g.save()
  g.fillStyle = 'rgba(248,250,255,0.92)'
  g.beginPath()
  g.moveTo(118, 0)
  g.lineTo(174, 0)
  g.lineTo(272, H * 0.5)
  g.lineTo(174, H)
  g.lineTo(118, H)
  g.lineTo(216, H * 0.5)
  g.closePath()
  g.fill()
  // Secondary thin accent racing stripe hugging the chevron
  g.strokeStyle = accentHex
  g.lineWidth = 7
  g.beginPath()
  g.moveTo(192, 0)
  g.lineTo(292, H * 0.5)
  g.lineTo(192, H)
  g.stroke()
  g.restore()

  // 4) Bold motorsport race number + FIA RAID desert stencil
  g.save()
  g.fillStyle = '#0e1015'
  g.font = '900 72px system-ui, "Segoe UI", Arial, sans-serif'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(numberStr, 54, H * 0.48)
  g.fillStyle = 'rgba(255,255,255,0.92)'
  g.font = '800 22px system-ui, "Segoe UI", Arial, sans-serif'
  g.fillText('RAID', 56, H * 0.72)
  g.restore()

  // 5) Reinforced charcoal Cordura leading sleeve (pole side: x = 0..40) + twin brass grommet rings
  g.fillStyle = '#181a1f'
  g.fillRect(0, 0, 40, H)
  bg.fillStyle = '#c8c8c8'
  bg.fillRect(0, 0, 40, H)
  // Heavy double lockstitch along sleeve seam
  g.strokeStyle = '#ff9d2e'
  g.lineWidth = 2.5
  g.setLineDash([6, 4])
  g.beginPath(); g.moveTo(35, 6); g.lineTo(35, H - 6); g.stroke()
  g.setLineDash([])
  // Twin brass grommets
  for (const gy of [38, H - 38]) {
    g.fillStyle = '#d4a64a'
    g.beginPath(); g.arc(20, gy, 12, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#0b0c0e'
    g.beginPath(); g.arc(20, gy, 5.5, 0, Math.PI * 2); g.fill()
    bg.fillStyle = '#ffffff'
    bg.beginPath(); bg.arc(20, gy, 12, 0, Math.PI * 2); bg.fill()
    bg.fillStyle = '#202020'
    bg.beginPath(); bg.arc(20, gy, 5.5, 0, Math.PI * 2); bg.fill()
  }

  // 6) Stitched perimeter hem along top, bottom & trailing edge + light desert dust weathering on fly edge
  g.strokeStyle = 'rgba(12,13,16,0.75)'
  g.lineWidth = 5
  g.strokeRect(40, 4, W - 44, H - 8)
  g.strokeStyle = 'rgba(255,255,255,0.42)'
  g.lineWidth = 2
  g.setLineDash([7, 5])
  g.strokeRect(46, 12, W - 56, H - 24)
  g.setLineDash([])
  bg.strokeStyle = '#e0e0e0'
  bg.lineWidth = 5
  bg.strokeRect(40, 5, W - 45, H - 10)

  // Subtle desert sand dust wash at trailing edge
  const dust = g.createLinearGradient(W * 0.62, 0, W, 0)
  dust.addColorStop(0, 'rgba(186,154,110,0)')
  dust.addColorStop(1, 'rgba(186,154,110,0.22)')
  g.fillStyle = dust
  g.fillRect(W * 0.62, 0, W * 0.38, H)

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.needsUpdate = true

  const bump = new THREE.CanvasTexture(bc)
  bump.anisotropy = 4
  bump.needsUpdate = true

  return { map, bump }
}

/** Procedural flexible braided fiberglass desert whip rod texture with high-vis reflective safety spiral bands */
function makeWhipRodTex() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#181a1e'
  g.fillRect(0, 0, 64, 256)
  // Spiral high-vis safety orange & white reflective bands on upper 55% of fiberglass shaft
  for (let y = 0; y < 148; y += 22) {
    g.fillStyle = (Math.floor(y / 22) % 2 === 0) ? '#f0f4ff' : '#ff4d12'
    g.fillRect(0, y, 64, 9)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

/**
 * Builds an authentic Dakar / Baja flexible fiberglass desert safety whip with:
 * - Heavy coiled chrome barrel-spring roof/cage mount + hex bolts
 * - Inextensible tapered fiberglass flexible rod deformed in real time by 2-DOF spring-damper physics
 * - Realistic multi-segment woven ripstop nylon safety flag driven by aerodynamic airflow, inertia, gravity droop & travelling-wave cloth flutter
 */
export function buildDesertWhip(opts: DesertWhipOpts): BuiltDesertWhip {
  const { basePos, length: L, flagColor, accentHex, numberStr, mats: M } = opts
  const group = new THREE.Group()
  group.name = 'Desert_PhysicsWhipFlag'
  group.position.copy(basePos)

  // 1) CNC Billet Mount Flange + 4 Hex Bolts + Coiled Chrome Barrel Spring + Compression Ferrule
  const springH = 0.064
  const rodStartY = springH + 0.014
  {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.027, 0.014, 18), M.aluminiumDark)
    plate.position.y = 0.005
    plate.name = 'Whip_BaseFlange'
    group.add(plate)

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.006, 6), M.bolt)
      b.position.set(Math.cos(a) * 0.017, 0.014, Math.sin(a) * 0.017)
      b.name = 'Whip_BaseBolt'
      group.add(b)
    }

    // Authentic 6-turn helical stainless barrel-spring base (flex absorber!)
    const turns = 6
    const nPts = turns * 12
    const spPts: THREE.Vector3[] = []
    for (let i = 0; i <= nPts; i++) {
      const t = i / nPts
      const ang = t * turns * Math.PI * 2
      const r = 0.0115 + 0.0025 * Math.sin(t * Math.PI)
      spPts.push(new THREE.Vector3(Math.cos(ang) * r, 0.012 + t * springH, Math.sin(ang) * r))
    }
    const spGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spPts), nPts, 0.0024, 6, false)
    const spMesh = new THREE.Mesh(spGeo, M.chrome)
    spMesh.name = 'Whip_BarrelSpring'
    group.add(spMesh)

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.011, 0.022, 14), M.chrome)
    ferrule.position.y = rodStartY
    ferrule.name = 'Whip_Ferrule'
    group.add(ferrule)
  }

  // 2) Dynamic Multi-Ring Tapered Fiberglass Whip Rod Geometry (rebuilt smoothly in-place every frame!)
  const N_SEG = 20
  const N_RAD = 8
  const polePos = new Float32Array((N_SEG + 1) * N_RAD * 3)
  const poleUvs = new Float32Array((N_SEG + 1) * N_RAD * 2)
  const poleIdx: number[] = []
  for (let i = 0; i <= N_SEG; i++) {
    const v = 1 - i / N_SEG
    for (let j = 0; j < N_RAD; j++) {
      const idx2 = (i * N_RAD + j) * 2
      poleUvs[idx2] = j / N_RAD
      poleUvs[idx2 + 1] = v
    }
  }
  for (let i = 0; i < N_SEG; i++) {
    for (let j = 0; j < N_RAD; j++) {
      const j2 = (j + 1) % N_RAD
      const a = i * N_RAD + j
      const b = i * N_RAD + j2
      const c = (i + 1) * N_RAD + j2
      const d = (i + 1) * N_RAD + j
      poleIdx.push(a, d, b, b, d, c)
    }
  }
  const poleGeo = new THREE.BufferGeometry()
  poleGeo.setAttribute('position', new THREE.BufferAttribute(polePos, 3))
  poleGeo.setAttribute('uv', new THREE.BufferAttribute(poleUvs, 2))
  poleGeo.setIndex(poleIdx)

  const rodTex = makeWhipRodTex()
  const poleMat = new THREE.MeshStandardMaterial({
    map: rodTex,
    roughness: 0.42,
    metalness: 0.15,
    envMapIntensity: 0.9,
  })
  poleMat.name = 'MI_Desert_FiberglassWhip'
  const poleMesh = new THREE.Mesh(poleGeo, poleMat)
  poleMesh.name = 'Desert_WhipPole'
  poleMesh.frustumCulled = false
  poleMesh.castShadow = true
  group.add(poleMesh)

  // Tip cap + twin brass flag clip rings tracking the live deflected rod
  const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 10, 8), M.caliper)
  tipCap.name = 'Whip_TipCap'
  const clipTop = new THREE.Mesh(new THREE.TorusGeometry(0.0052, 0.0014, 6, 12), M.bolt)
  clipTop.name = 'Whip_FlagClipTop'
  const clipBot = new THREE.Mesh(new THREE.TorusGeometry(0.0058, 0.0014, 6, 12), M.bolt)
  clipBot.name = 'Whip_FlagClipBot'
  group.add(tipCap, clipTop, clipBot)

  // 3) Realistic Multi-Segment Woven Ripstop Nylon Cloth Flag (14 x 6 deformable cloth vertices!)
  const FU = 14
  const FV = 6
  const flagPos = new Float32Array((FU + 1) * (FV + 1) * 3)
  const flagUvs = new Float32Array((FU + 1) * (FV + 1) * 2)
  const flagIdx: number[] = []
  for (let j = 0; j <= FV; j++) {
    const v = j / FV
    for (let i = 0; i <= FU; i++) {
      const u = i / FU
      const k = (j * (FU + 1) + i) * 2
      flagUvs[k] = u
      flagUvs[k + 1] = v
    }
  }
  for (let j = 0; j < FV; j++) {
    for (let i = 0; i < FU; i++) {
      const a = j * (FU + 1) + i
      const b = a + 1
      const c = a + (FU + 1)
      const d = c + 1
      flagIdx.push(a, b, d, a, d, c)
    }
  }
  const flagGeo = new THREE.BufferGeometry()
  flagGeo.setAttribute('position', new THREE.BufferAttribute(flagPos, 3))
  flagGeo.setAttribute('uv', new THREE.BufferAttribute(flagUvs, 2))
  flagGeo.setIndex(flagIdx)

  const { map: flagMap, bump: flagBump } = makeFlagTextures(flagColor, numberStr, accentHex)
  const flagMat = new THREE.MeshPhysicalMaterial({
    map: flagMap,
    bumpMap: flagBump,
    bumpScale: 0.0065,
    roughness: 0.78,
    metalness: 0.02,
    sheen: 0.65,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xfff0e6),
    side: THREE.DoubleSide,
    envMapIntensity: 0.75,
  })
  flagMat.name = 'MI_Desert_RipstopFlag'
  const flagMesh = new THREE.Mesh(flagGeo, flagMat)
  flagMesh.name = 'Desert_SafetyWhipFlag'
  flagMesh.frustumCulled = false
  flagMesh.castShadow = true
  flagMesh.receiveShadow = true
  group.add(flagMesh)

  // 4) Real-Time 2-DOF Spring-Damper Rod + Aerodynamic Cloth Flutter Physics State (zero per-frame heap alloc!)
  let bx = -0.05 // tip deflection along car X (+ front, - rear)
  let bz = 0.0
  let vbx = 0.0
  let vbz = 0.0
  let streamX = -1.0 // smoothed horizontal airflow direction unit vector
  let streamZ = 0.0
  let flagPhase = 0.0

  // Scratch spine arrays (length N_SEG + 1)
  const spX = new Float32Array(N_SEG + 1)
  const spY = new Float32Array(N_SEG + 1)
  const spZ = new Float32Array(N_SEG + 1)
  const cosRad = new Float32Array(N_RAD)
  const sinRad = new Float32Array(N_RAD)
  for (let j = 0; j < N_RAD; j++) {
    const a = (j / N_RAD) * Math.PI * 2
    cosRad[j] = Math.cos(a)
    sinRad[j] = Math.sin(a)
  }

  const update = (rawDt: number, inp: WhipPhysicsInput) => {
    const dt = THREE.MathUtils.clamp(rawDt, 0.001, 0.05)
    const t = inp.time

    // Subtle living desert wind gusts even when parked in studio
    const gustX = -2.2 - 1.15 * Math.sin(t * 0.78) - 0.65 * Math.sin(t * 1.94 + 0.7)
    const gustZ = 0.85 * Math.sin(t * 0.56 + 1.2) + 0.45 * Math.cos(t * 1.48)

    // Apparent relative airflow vector in car-local space (+X = forward, +Z = right)
    const airX = -inp.vx + gustX
    const airZ = -inp.vz + gustZ
    const airSpd = Math.hypot(airX, airZ)

    // Aerodynamic quadratic drag target with natural progressive fiberglass stiffening at extreme speeds
    const maxBend = L * 0.68
    const dragMag = (airSpd * airSpd * 0.0022) / (1 + airSpd * 0.032)
    const dragX = airSpd > 1e-4 ? (airX / airSpd) * dragMag : 0
    const dragZ = airSpd > 1e-4 ? (airZ / airSpd) * dragMag : 0

    // Inertial recoil: throttle/nitro kicks backward, hard braking whips forward, drifts swing outward, bumps wobble!
    const inertiaX = -inp.ax * 0.038 - inp.heaveVel * 0.035
    const inertiaZ = inp.ay * 0.042 + inp.heaveVel * 0.025 * Math.sin(t * 9.5)

    // Subtle high-frequency engine idle / rev vibration transmitted through chassis mount
    const revFactor = inp.engineOn ? THREE.MathUtils.clamp(inp.rpm / 6500, 0.15, 1.2) : 0
    const vibX = revFactor * 0.0035 * Math.sin(t * (28 + revFactor * 42))
    const vibZ = revFactor * 0.003 * Math.cos(t * (33 + revFactor * 38))

    const targetX = dragX + inertiaX + vibX
    const targetZ = dragZ + inertiaZ + vibZ

    // Sub-stepped 2nd-order damped harmonic oscillator (rock-solid stability at any framerate!)
    const stiffness = 56.0
    const damping = 4.4
    const subSteps = Math.max(1, Math.ceil(dt / (1 / 120)))
    const h = dt / subSteps
    for (let s = 0; s < subSteps; s++) {
      const fx = stiffness * (targetX - bx) - damping * vbx
      const fz = stiffness * (targetZ - bz) - damping * vbz
      vbx += fx * h
      vbz += fz * h
      bx += vbx * h
      bz += vbz * h
      const rMag = Math.hypot(bx, bz)
      if (rMag > maxBend) {
        const sc = maxBend / rMag
        bx *= sc
        bz *= sc
        vbx *= 0.72
        vbz *= 0.72
      }
    }

    // Reconstruct exact inextensible Euler-Bernoulli cantilever beam spine (starts vertical out of barrel spring!)
    const ds = L / N_SEG
    spX[0] = 0
    spY[0] = rodStartY
    spZ[0] = 0
    for (let i = 1; i <= N_SEG; i++) {
      const u = i / N_SEG
      const bendShape = 0.35 * u * u + 0.65 * u * u * u
      const nx = bx * bendShape
      const nz = bz * bendShape
      const dx = nx - spX[i - 1]
      const dz = nz - spZ[i - 1]
      const dy = Math.sqrt(Math.max(ds * ds * 0.12, ds * ds - dx * dx - dz * dz))
      spX[i] = nx
      spY[i] = spY[i - 1] + dy
      spZ[i] = nz
    }

    // Update tapered cylindrical rod vertices around live spine using stable parallel-transport basis
    const posAttr = poleGeo.attributes.position as THREE.BufferAttribute
    const pa = posAttr.array as Float32Array
    for (let i = 0; i <= N_SEG; i++) {
      const i0 = Math.max(0, i - 1)
      const i1 = Math.min(N_SEG, i + 1)
      let tx = spX[i1] - spX[i0]
      let ty = spY[i1] - spY[i0]
      let tz = spZ[i1] - spZ[i0]
      const tLen = Math.hypot(tx, ty, tz) || 1
      tx /= tLen; ty /= tLen; tz /= tLen

      // Reference vector (0, 0, 1) crossed with tangent -> local X-ish normal; then tangent x N -> binormal
      let nx = ty // (0,0,1) x (tx,ty,tz) = (-ty, tx, 0) -> negate for (+ty, -tx, 0)
      let ny = -tx
      let nz = 0
      const nLen = Math.hypot(nx, ny, nz) || 1
      nx /= nLen; ny /= nLen
      const bnx = ty * nz - tz * ny
      const bny = tz * nx - tx * nz
      const bnz = tx * ny - ty * nx

      const rad = THREE.MathUtils.lerp(0.0056, 0.0025, i / N_SEG)
      const cx = spX[i], cy = spY[i], cz = spZ[i]
      for (let j = 0; j < N_RAD; j++) {
        const ca = cosRad[j] * rad
        const sa = sinRad[j] * rad
        const k = (i * N_RAD + j) * 3
        pa[k] = cx + nx * ca + bnx * sa
        pa[k + 1] = cy + ny * ca + bny * sa
        pa[k + 2] = cz + nz * ca + bnz * sa
      }
    }
    posAttr.needsUpdate = true
    poleGeo.computeVertexNormals()

    // Lock tip cap & brass flag clip rings onto live curved rod
    tipCap.position.set(spX[N_SEG], spY[N_SEG], spZ[N_SEG])
    const idxBot = Math.round(N_SEG * 0.77)
    const idxTop = N_SEG - 1
    clipBot.position.set(spX[idxBot], spY[idxBot], spZ[idxBot])
    clipTop.position.set(spX[idxTop], spY[idxTop], spZ[idxTop])

    // Smoothly steer flag streaming direction toward apparent airflow (flips smoothly on reverse or drift!)
    const tgtSX = airSpd > 0.25 ? airX / airSpd : -1
    const tgtSZ = airSpd > 0.25 ? airZ / airSpd : 0
    const alignK = 1 - Math.exp(-dt * (5.5 + airSpd * 0.25))
    streamX = THREE.MathUtils.lerp(streamX, tgtSX, alignK)
    streamZ = THREE.MathUtils.lerp(streamZ, tgtSZ, alignK)
    const sLen = Math.hypot(streamX, streamZ) || 1
    streamX /= sLen
    streamZ /= sLen

    // Perpendicular lateral wave axis for aerodynamic cloth flutter
    const perpX = -streamZ
    const perpZ = streamX

    // Advance continuous travelling-wave phase proportional to airflow velocity
    flagPhase += dt * (5.8 + Math.min(airSpd, 65) * 1.45)

    // Rebuild 14 x 6 pennant cloth vertices anchored cleanly along rod [s = 0.77 .. 0.995]!
    const flagLen = 0.35
    const luffS0 = 0.76
    const luffS1 = 0.995
    const droopMax = 0.082 / (1 + airSpd * 0.19) // sags gently at standstill, snaps straight taut at speed!
    const flutterAmp = 0.009 + Math.min(0.052, airSpd * 0.0021) + Math.min(0.025, Math.abs(inp.heaveVel) * 0.015)

    const sampleSpine = (sNorm: number): [number, number, number] => {
      const f = THREE.MathUtils.clamp(sNorm, 0, 1) * N_SEG
      const i0 = Math.min(N_SEG - 1, Math.floor(f))
      const a = f - i0
      return [
        spX[i0] + (spX[i0 + 1] - spX[i0]) * a,
        spY[i0] + (spY[i0 + 1] - spY[i0]) * a,
        spZ[i0] + (spZ[i0 + 1] - spZ[i0]) * a,
      ]
    }
    const [b0x, b0y, b0z] = sampleSpine(luffS0)
    const [t0x, t0y, t0z] = sampleSpine(luffS1)
    const midX = (b0x + t0x) * 0.5
    const midY = (b0y + t0y) * 0.5
    const midZ = (b0z + t0z) * 0.5

    const fAttr = flagGeo.attributes.position as THREE.BufferAttribute
    const fa = fAttr.array as Float32Array
    for (let j = 0; j <= FV; j++) {
      const v = j / FV // 0 = bottom luff, 1 = top luff
      const [lx, ly, lz] = sampleSpine(THREE.MathUtils.lerp(luffS0, luffS1, v))
      // Offset from luff center so pennant tapers gracefully toward flying tip (u = 1)
      const offX = lx - midX
      const offY = ly - midY
      const offZ = lz - midZ

      for (let i = 0; i <= FU; i++) {
        const u = i / FU // 0 = attached to whip rod, 1 = trailing pennant tip
        const taper = THREE.MathUtils.lerp(1.0, 0.16, Math.pow(u, 0.86))
        const w1 = Math.sin(u * 5.6 - flagPhase + v * 0.85)
        const w2 = Math.sin(u * 11.4 - flagPhase * 1.62 - v * 1.35)
        const w3 = Math.sin(u * 2.8 - flagPhase * 0.55)
        const env = Math.pow(u, 1.32)
        const latDisp = (w1 * 0.64 + w2 * 0.24 + w3 * 0.12) * flutterAmp * env
        const vertRipple = Math.cos(u * 6.4 - flagPhase * 1.15 + v * 1.2) * (flutterAmp * 0.28) * env
        const droop = droopMax * u * u
        // Subtle cloth inextensibility foreshortening when rippling heavily
        const reach = flagLen * u * (1 - Math.min(0.14, (latDisp * latDisp) * 8.5))

        const px = midX + offX * taper + streamX * reach + perpX * latDisp
        const py = midY + offY * taper - droop + vertRipple
        const pz = midZ + offZ * taper + streamZ * reach + perpZ * latDisp

        const idx3 = (j * (FU + 1) + i) * 3
        fa[idx3] = px
        fa[idx3 + 1] = py
        fa[idx3 + 2] = pz
      }
    }
    fAttr.needsUpdate = true
    flagGeo.computeVertexNormals()
  }

  // Run one initial physics solve so frame 0 / GLB export / QC check has valid curved geometry & normals!
  update(0.016, { vx: 0, vz: 0, ax: 0, ay: 0, heaveVel: 0, rpm: 0, engineOn: false, time: 0.4 })

  const dispose = () => {
    rodTex.dispose()
    flagMap.dispose()
    flagBump.dispose()
    poleMat.dispose()
    flagMat.dispose()
  }

  return { group, update, dispose }
}
