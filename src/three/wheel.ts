import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Mats } from './materials'
import { sidewallTex, rimLipTex, wheelBrakeDustTex, scuffTex, imgTex, type TireKind } from './tex'
import rubberR from './assets/rubber_r.jpg'
import rubberN from './assets/rubber_n.jpg'
import { cylBetween } from './geo'

export interface WheelSpec {
  R: number // overall tyre radius
  width: number // tyre section width
  rimR: number // rim bead-seat radius
  kind: TireKind
  style: 'multi' | 'mesh' | 'split' | 'aero'
  spokes: number
  band: string
  sizeText: string
  discR: number
  wear: number
  stencil?: boolean
  rimColor?: number
  /** off-road Method-style bolted anodized beadlock outer clamp ring (desert raid trucks/buggies) */
  beadlock?: boolean
}

/** Bulging toroidal sidewall shell with outward-facing winding & readable non-mirrored polar UVs */
function sidewallGeo(rIn: number, rOut: number, zBead: number, zShoulder: number, bulge: number, side: 1 | -1, Rc: number) {
  const K = 22
  const S = 128
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let k = 0; k <= K; k++) {
    const t = k / K
    const r = rIn + (rOut - rIn) * t
    // Authentic pneumatic belly bulge peaking around 55% of sidewall height
    const baseZ = zBead + (zShoulder - zBead) * Math.pow(t, 0.72)
    const belly = bulge * Math.sin(Math.PI * Math.pow(t, 0.82))
    const z = (baseZ + belly) * side
    for (let s = 0; s <= S; s++) {
      const a = (s / S) * Math.PI * 2
      const x = r * Math.cos(a),
        y = r * Math.sin(a)
      pos.push(x, y, z)
      // Flip U on -z face so lettering reads clockwise when viewed from -z too
      const ux = side > 0 ? x : -x
      uv.push(0.5 + ux / (2 * Rc), 0.5 + y / (2 * Rc))
    }
  }
  for (let k = 0; k < K; k++)
    for (let s = 0; s < S; s++) {
      const a = k * (S + 1) + s
      const b = a + 1
      const c = a + S + 1
      const d = c + 1
      // Outward normal: radial (+k) x angular (+s) = +Z, so (a, c, d) & (a, d, b) face +Z!
      if (side > 0) idx.push(a, d, b, a, c, d)
      else idx.push(a, b, d, a, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Sculpted bevelled rubber lug block for voluminous off-road/rally tread & shoulder buttresses */
function lugBlockGeo() {
  const sh = new THREE.Shape()
  const w = 0.48,
    d = 0.48,
    r = 0.09
  sh.moveTo(-w + r, -d)
  sh.lineTo(w - r, -d)
  sh.quadraticCurveTo(w, -d, w, -d + r)
  sh.lineTo(w * 0.92, d - r)
  sh.quadraticCurveTo(w * 0.92, d, w * 0.92 - r, d)
  sh.lineTo(-w * 0.92 + r, d)
  sh.quadraticCurveTo(-w * 0.92, d, -w * 0.92, d - r)
  sh.lineTo(-w, -d + r)
  sh.quadraticCurveTo(-w, -d, -w + r, -d)
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: 0.86,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2,
  })
  // Align extrusion (+z -> +y radial height from 0 to 1.0)
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0.14, 0)
  return g
}

export interface TireFlexUniforms {
  uSpinZ: { value: number }
  uDeflect: { value: number }
  uTireR: { value: number }
  uRimR: { value: number }
  uWidth: { value: number }
}

/** Real-time pneumatic rubber contact-patch squish + incompressible lateral belly bulge in non-rotating hub space! */
function applyPneumaticTireSquish(mat: THREE.Material, u: TireFlexUniforms, cacheKey: string) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uSpinZ;
uniform float uDeflect;
uniform float uTireR;
uniform float uRimR;
uniform float uWidth;`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
if (uDeflect > 0.0002) {
  float cs = cos(uSpinZ);
  float sn = sin(uSpinZ);
  float hx = mvPosition.x * cs - mvPosition.y * sn;
  float hy = mvPosition.x * sn + mvPosition.y * cs;
  float r = length(vec2(hx, hy));
  float freeR = smoothstep(uRimR + 0.006, mix(uRimR, uTireR, 0.46), r);
  float yGround = -(uTireR - uDeflect);
  float over = yGround - hy;
  float softPen = 0.0075 * log(1.0 + exp(clamp(over / 0.0075, -12.0, 24.0)));
  hy += softPen * freeR;
  float patchW = exp(-pow(hx / (uTireR * 0.48), 2.0)) * smoothstep(-uTireR * 0.15, -uTireR * 0.72, hy);
  float wallProf = sin(clamp((r - uRimR) / max(0.025, uTireR - uRimR), 0.0, 1.0) * 3.14159265);
  float latBulge = uDeflect * 0.92 * patchW * wallProf;
  mvPosition.z += sign(mvPosition.z) * latBulge * smoothstep(0.0, uWidth * 0.16, abs(mvPosition.z));
  hx += hx * (uDeflect * 0.34 / max(0.15, uTireR)) * patchW * freeR;
  mvPosition.x = hx * cs + hy * sn;
  mvPosition.y = -hx * sn + hy * cs;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  mat.customProgramCacheKey = () => cacheKey
}

function buildTire(s: WheelSpec, M: Mats, flex: TireFlexUniforms) {
  const grp = new THREE.Group()
  grp.name = 'Tire'
  const hw = s.width / 2
  const R = s.R
  const rw = Math.min(s.width * 0.82, 0.235)
  const rimHw = rw / 2

  // Rich vulcanized rubber with deep micro-grain normal + satin sidewall sheen + pneumatic squish shader
  const rubber = M.rubber.clone()
  rubber.name = M.rubber.name
  rubber.side = THREE.DoubleSide
  if (s.kind === 'gravel' || s.kind === 'mud') rubber.color.setHex(0x1b1917)
  applyPneumaticTireSquish(rubber, flex, 'tire-rub-flex-v1')

  const useStencil = s.stencil !== false
  const sideTex = sidewallTex(s.kind, s.band, s.sizeText, s.rimR / R, s.wear, useStencil)
  const sideMat = new THREE.MeshPhysicalMaterial({
    map: sideTex,
    color: 0xffffff,
    roughness: useStencil ? 0.9 : 0.94,
    roughnessMap: imgTex(rubberR, { repeat: [6, 6], aniso: 8 }),
    normalMap: imgTex(rubberN, { repeat: [8, 8], aniso: 16 }),
    normalScale: new THREE.Vector2(1.45, 1.45),
    bumpMap: sideTex,
    bumpScale: useStencil ? 2.15 : 2.55,
    clearcoat: 0,
    envMapIntensity: 0.42,
    metalness: 0,
  })
  sideMat.name = 'MI_Tire_Sidewall_Lettering'
  applyPneumaticTireSquish(sideMat, flex, 'tire-side-flex-v1')

  // Bead clamps all the way onto the rim flange (rimHw) so there is ZERO gap from underneath!
  const rBead = s.rimR - 0.004
  const rShoulder = R - 0.024
  const zShoulder = hw * 0.84
  const bulge = hw * 0.17

  const left = new THREE.Mesh(sidewallGeo(rBead, rShoulder, rimHw - 0.003, zShoulder, bulge, -1, R), sideMat)
  const right = new THREE.Mesh(sidewallGeo(rBead, rShoulder, rimHw - 0.003, zShoulder, bulge, 1, R), sideMat)
  left.name = 'Sidewall_In'
  right.name = 'Sidewall_Out'
  grp.add(left, right)

  // Completely closed toroidal rubber carcass from inner bead -> tread -> outer bead -> inner liner
  const blockH = s.kind === 'mud' ? 0.026 : s.kind === 'snow' ? 0.015 : 0.02
  const floor = s.kind === 'asphalt' ? R : R - blockH
  const pts: THREE.Vector2[] = []
  // Seal inner bead to outer bead internally (inset 3mm in Z behind sidewallGeo so sidewall lettering never Z-fights)
  pts.push(new THREE.Vector2(rBead - 0.005, -(rimHw - 0.007)))
  pts.push(new THREE.Vector2(rShoulder - 0.004, -(zShoulder - 0.004)))
  pts.push(new THREE.Vector2(R - (s.kind === 'asphalt' ? 0.011 : blockH + 0.005), -hw * 0.79))
  pts.push(new THREE.Vector2(floor, -hw * 0.72))

  if (s.kind === 'asphalt') {
    // Deep multi-channel semi-slick WRC tarmac profile (exact outer radius R)
    const grooves = [-0.46, -0.16, 0.16, 0.46].map((v) => v * hw * 1.35)
    pts.push(new THREE.Vector2(R, -hw * 0.68))
    for (const g of grooves) {
      pts.push(new THREE.Vector2(R, g - 0.009))
      pts.push(new THREE.Vector2(R - 0.0095, g - 0.004))
      pts.push(new THREE.Vector2(R - 0.0095, g + 0.004))
      pts.push(new THREE.Vector2(R, g + 0.009))
    }
    pts.push(new THREE.Vector2(R, hw * 0.68))
  } else {
    // Sub-grooves carved into gravel/mud carcass
    for (const g of [-0.22, 0.22].map((v) => v * hw * 1.4)) {
      pts.push(new THREE.Vector2(floor, g - 0.01))
      pts.push(new THREE.Vector2(floor - 0.006, g))
      pts.push(new THREE.Vector2(floor, g + 0.01))
    }
  }

  pts.push(new THREE.Vector2(floor, hw * 0.72))
  pts.push(new THREE.Vector2(R - (s.kind === 'asphalt' ? 0.011 : blockH + 0.005), hw * 0.79))
  pts.push(new THREE.Vector2(rShoulder - 0.004, zShoulder - 0.004))
  pts.push(new THREE.Vector2(rBead - 0.005, rimHw - 0.007))
  // Close inner cavity along rim drop-center so light never leaks through
  pts.push(new THREE.Vector2(rBead - 0.01, rimHw - 0.012))
  pts.push(new THREE.Vector2(rBead - 0.01, -(rimHw - 0.012)))
  pts.push(new THREE.Vector2(rBead - 0.004, -(rimHw - 0.004)))

  const lathe = new THREE.LatheGeometry(pts, 160)
  lathe.rotateX(Math.PI / 2)
  const tread = new THREE.Mesh(lathe, rubber)
  tread.name = 'TreadCarcass'
  grp.add(tread)

  const lugGeo = lugBlockGeo()
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const qt = new THREE.Quaternion()
  const qRoll = new THREE.Quaternion()

  if (s.kind !== 'asphalt') {
    // Voluminous 5-row rally / off-road tread blocks + wrap-around shoulder buttress lugs!
    const mud = s.kind === 'mud'
    const snow = s.kind === 'snow'
    const N = mud ? 30 : snow ? 48 : 40
    const h = blockH
    const rows = [
      { z: -s.width * 0.31, len: s.width * 0.19, tilt: 0.26, off: 0, w: 0.62, roll: 0 },
      { z: s.width * 0.31, len: s.width * 0.19, tilt: -0.26, off: 0, w: 0.62, roll: 0 },
      { z: -s.width * 0.12, len: s.width * 0.14, tilt: -0.32, off: 0.5, w: 0.58, roll: 0 },
      { z: s.width * 0.12, len: s.width * 0.14, tilt: 0.32, off: 0.5, w: 0.58, roll: 0 },
      { z: 0, len: s.width * 0.1, tilt: 0.12, off: 0.25, w: 0.54, roll: 0 },
      // Chunky wrap-around shoulder buttress lugs on both sidewalls
      { z: -hw * 0.78, len: s.width * 0.12, tilt: 0.12, off: 0, w: 0.52, roll: 0.52 },
      { z: hw * 0.78, len: s.width * 0.12, tilt: -0.12, off: 0, w: 0.52, roll: -0.52 },
    ]
    const inst = new THREE.InstancedMesh(lugGeo, rubber, N * rows.length)
    inst.name = 'TreadBlocks'
    let n = 0
    const pitch = (Math.PI * 2) / N
    rows.forEach((row) => {
      const isShoulder = row.roll !== 0
      for (let i = 0; i < N; i++) {
        const th = (i + row.off) * pitch
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th - Math.PI / 2)
        qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), row.tilt)
        q.multiply(qt)
        if (isShoulder) {
          qRoll.setFromAxisAngle(new THREE.Vector3(1, 0, 0), row.roll)
          q.multiply(qRoll)
        }
        const rr = isShoulder ? R - h * 1.45 : floor - 0.002
        const hh = isShoulder ? h * 0.85 : h + 0.002 // constant crown radius R for exact ground contact
        m4.compose(
          new THREE.Vector3(rr * Math.cos(th), rr * Math.sin(th), row.z),
          q,
          new THREE.Vector3(pitch * R * row.w, hh, row.len),
        )
        inst.setMatrixAt(n++, m4)
      }
    })
    inst.castShadow = true
    inst.receiveShadow = true
    grp.add(inst)
  } else {
    // Semi-slick tarmac tire: sculpted shoulder blocks + angled water-evacuation sipes
    const N = 56
    const shInst = new THREE.InstancedMesh(lugGeo, rubber, N * 2)
    shInst.name = 'ShoulderBlocks'
    let idxS = 0
    const pitch = (Math.PI * 2) / N
    for (const sgn of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const th = i * pitch
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th - Math.PI / 2)
        qRoll.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -sgn * 0.46)
        q.multiply(qRoll)
        const rr = R - 0.017
        m4.compose(
          new THREE.Vector3(rr * Math.cos(th), rr * Math.sin(th), sgn * hw * 0.77),
          q,
          new THREE.Vector3(pitch * R * 0.58, 0.012, s.width * 0.1),
        )
        shInst.setMatrixAt(idxS++, m4)
      }
    }
    grp.add(shInst)

    const sipeMat = new THREE.MeshStandardMaterial({
      color: 0x050506,
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    sipeMat.name = 'MI_Tire_Sipe_Groove'
    applyPneumaticTireSquish(sipeMat, flex, 'tire-sipe-flex-v1')
    const sipe = new THREE.InstancedMesh(new THREE.BoxGeometry(0.003, 0.001, 0.042), sipeMat, 72 * 4)
    let k = 0
    const zs = [-0.62, -0.22, 0.22, 0.62].map((v) => v * hw * 0.9)
    zs.forEach((zz, zi) => {
      for (let i = 0; i < 72; i++) {
        const th = (i + (zi % 2) * 0.5) * ((Math.PI * 2) / 72)
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th - Math.PI / 2)
        q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), zi < 2 ? 0.45 : -0.45))
        m4.compose(new THREE.Vector3((R - 0.0003) * Math.cos(th), (R - 0.0003) * Math.sin(th), zz), q, new THREE.Vector3(1, 1, 1))
        sipe.setMatrixAt(k++, m4)
      }
    })
    grp.add(sipe)
  }

  grp.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return grp
}

function buildRim(s: WheelSpec, M: Mats) {
  const g = new THREE.Group()
  g.name = 'Rim'
  const rr = s.rimR
  const rw = Math.min(s.width * 0.82, 0.235)
  const hw = rw / 2

  // Deep forged step-barrel (solid inner drop-center)
  const prof = [
    [rr - 0.032, -hw],
    [rr + 0.012, -hw],
    [rr + 0.012, -hw + 0.014],
    [rr - 0.004, -hw + 0.026],
    [rr - 0.022, -hw * 0.45],
    [rr - 0.032, -hw * 0.15],
    [rr - 0.032, hw * 0.22],
    [rr - 0.014, hw * 0.52],
    [rr - 0.002, hw - 0.024],
    [rr + 0.012, hw - 0.012],
    [rr + 0.012, hw],
    [rr - 0.024, hw],
  ].map(([r, z]) => new THREE.Vector2(r, z))
  const bl = new THREE.LatheGeometry(prof, 96)
  bl.rotateX(Math.PI / 2)
  const barrelMat = M.rimBarrel.clone()
  barrelMat.side = THREE.DoubleSide
  barrelMat.name = M.rimBarrel.name
  const barrel = new THREE.Mesh(bl, barrelMat)
  barrel.name = 'Barrel'
  g.add(barrel)

  // Premium diamond-cut machined outer flange ring + anodized accent pinstripe
  const lipProf = [
    [rr + 0.0135, hw + 0.001],
    [rr + 0.0135, hw - 0.013],
    [rr + 0.001, hw - 0.026],
    [rr - 0.016, hw - 0.03],
    [rr - 0.016, hw - 0.018],
    [rr + 0.004, hw + 0.001],
  ].map(([r, z]) => new THREE.Vector2(r, z))
  const lip = new THREE.LatheGeometry(lipProf, 96)
  lip.rotateX(Math.PI / 2)
  // Subtle kerb & gravel stage wear on the diamond-cut outer flange ("pouca coisa" — realistic light luster scuffing)
  const rimLipMat = M.aluminium.clone()
  rimLipMat.name = 'MI_Rim_OuterFlange_LightWear'
  rimLipMat.roughness = 0.34 + s.wear * 0.06
  rimLipMat.bumpMap = scuffTex([6, 2], 0.9 + s.wear * 0.4, 'rimlipwear')
  rimLipMat.bumpScale = 0.16
  g.add(new THREE.Mesh(lip, rimLipMat))

  const pinMat = new THREE.MeshStandardMaterial({ color: s.band, roughness: 0.3, metalness: 0.4 })
  pinMat.name = 'MI_Rim_AccentStripe'
  const pinRing = new THREE.Mesh(new THREE.TorusGeometry(rr + 0.0075, 0.0022, 8, 96), pinMat)
  pinRing.position.z = hw - 0.001
  g.add(pinRing)

  // Motorsport lateral rim-flange stencil lettering + subtle kerb/gravel wear ring (wear applies gently on ALL wheels!)
  {
    const S_SEG = 96
    const lPos: number[] = []
    const lUv: number[] = []
    const lIdx: number[] = []
    const r0 = rr - 0.026,
      z0 = hw - 0.0225
    const r1 = rr - 0.005,
      z1 = hw - 0.0135
    for (let k = 0; k <= 1; k++) {
      const rk = k === 0 ? r0 : r1
      const zk = k === 0 ? z0 : z1
      const rUv = k === 0 ? 0.81 : 0.995
      for (let i = 0; i <= S_SEG; i++) {
        const a = (i / S_SEG) * Math.PI * 2
        lPos.push(rk * Math.cos(a), rk * Math.sin(a), zk)
        lUv.push(0.5 + 0.5 * rUv * Math.cos(a), 0.5 + 0.5 * rUv * Math.sin(a))
      }
    }
    for (let i = 0; i < S_SEG; i++) {
      const a = i,
        b = i + 1,
        c = i + S_SEG + 1,
        d = c + 1
      lIdx.push(a, d, b, a, c, d)
    }
    const lipDecGeo = new THREE.BufferGeometry()
    lipDecGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3))
    lipDecGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2))
    lipDecGeo.setIndex(lIdx)
    lipDecGeo.computeVertexNormals()
    const cRim = new THREE.Color(s.rimColor ?? 0xc8cdd6)
    const hsl = { h: 0, s: 0, l: 0 }
    cRim.getHSL(hsl)
    const showStencil = s.stencil !== false
    const lipDecMat = new THREE.MeshStandardMaterial({
      map: rimLipTex(s.band, hsl.l < 0.25, showStencil, Math.max(0.35, s.wear)),
      transparent: true,
      alphaTest: 0.02,
      roughness: 0.42,
      metalness: 0.14,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    lipDecMat.name = 'MI_Rim_LipLettering'
    const lipDec = new THREE.Mesh(lipDecGeo, lipDecMat)
    lipDec.name = 'Rim_LipLettering'
    lipDec.castShadow = false
    g.add(lipDec)
  }

  const faceMat = M.rim.clone()
  faceMat.name = M.rim.name
  const zFace = hw - 0.036
  const rHub = 0.068
  const rOuter = rr - 0.012

  // Closed WRC gravel/tarmac structural backing web behind spokes so wheel looks dense & closed, never hollow!
  const dishSh = new THREE.Shape()
  dishSh.absarc(0, 0, rr - 0.018, 0, Math.PI * 2, false)
  const ventCount = s.style === 'aero' ? 12 : s.spokes
  for (let i = 0; i < ventCount; i++) {
    const a0 = (i / ventCount) * Math.PI * 2 + 0.08
    const a1 = ((i + 1) / ventCount) * Math.PI * 2 - 0.08
    // Small motorsport brake-cooling slots near outer perimeter only — center & mid-radius stay solid closed!
    const rV0 = s.style === 'aero' ? rr * 0.72 : rr * 0.64
    const rV1 = rr * 0.83
    if (a1 > a0 + 0.04) {
      const hole = new THREE.Path()
      hole.absarc(0, 0, rV1, a0, a1, false)
      hole.absarc(0, 0, rV0, a1, a0, true)
      hole.closePath()
      dishSh.holes.push(hole)
    }
  }
  const dishGeo = new THREE.ExtrudeGeometry(dishSh, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 48,
  })
  dishGeo.translate(0, 0, zFace - 0.018)
  const dishMesh = new THREE.Mesh(dishGeo, s.style === 'aero' ? faceMat : M.aluminiumDark)
  dishMesh.name = 'Rim_ClosedDish'
  g.add(dishMesh)

  // Subtle realistic brake-dust & lug-pocket wear patina disc seated cleanly over the inner wheel dish
  {
    const dustMat = new THREE.MeshStandardMaterial({
      map: wheelBrakeDustTex(Math.max(0.3, s.wear)),
      transparent: true,
      opacity: 0.42 + s.wear * 0.22,
      roughness: 0.94,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    dustMat.name = 'MI_Rim_BrakeDustWear'
    const dustDisc = new THREE.Mesh(new THREE.RingGeometry(rHub * 0.42, rr * 0.86, 48), dustMat)
    dustDisc.name = 'Rim_BrakeDustAO'
    dustDisc.position.z = zFace - 0.002
    g.add(dustDisc)
  }

  // Sculpted 3D forged spokes on outer face
  const geos: THREE.BufferGeometry[] = []
  const N = s.spokes
  const mkSpoke = (w0: number, w1: number, depth: number, curve = 0) => {
    const sh = new THREE.Shape()
    const L = rOuter - rHub + 0.012
    sh.moveTo(0, -w0 / 2)
    sh.lineTo(L * 0.5, -(w0 + w1) / 4 - curve)
    sh.lineTo(L, -w1 / 2)
    sh.lineTo(L, w1 / 2)
    sh.lineTo(L * 0.5, (w0 + w1) / 4 - curve)
    sh.lineTo(0, w0 / 2)
    sh.closePath()
    const eg = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.0028,
      bevelSegments: 2,
      curveSegments: 3,
    })
    eg.translate(rHub - 0.006, 0, -depth / 2)
    return eg
  }

  if (s.style === 'multi') {
    const sp = mkSpoke(0.025, 0.016, 0.022)
    for (let i = 0; i < N; i++) {
      const c = sp.clone()
      c.rotateZ((i / N) * Math.PI * 2)
      c.translate(0, 0, zFace + 0.004)
      geos.push(c)
    }
    const ring = new THREE.TorusGeometry(rr * 0.58, 0.0085, 10, 80)
    ring.translate(0, 0, zFace + 0.002)
    geos.push(ring)
  } else if (s.style === 'mesh') {
    for (let i = 0; i < N; i++) {
      for (const sgn of [1, -1]) {
        const sp = mkSpoke(0.019, 0.014, 0.018)
        sp.rotateZ(sgn * 0.21)
        sp.rotateZ((i / N) * Math.PI * 2)
        sp.translate(0, 0, zFace + (sgn > 0 ? 0.006 : 0.001))
        geos.push(sp)
      }
    }
    // 24 multi-piece forged rim bolts along outer lip step
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const rb = new THREE.CylinderGeometry(0.0038, 0.0038, 0.008, 6)
      rb.rotateX(Math.PI / 2)
      rb.translate(Math.cos(a) * (rr - 0.02), Math.sin(a) * (rr - 0.02), zFace + 0.012)
      geos.push(rb)
    }
  } else if (s.style === 'split') {
    for (let i = 0; i < N; i++) {
      for (const sgn of [1, -1]) {
        const sp = mkSpoke(0.03, 0.022, 0.024)
        sp.rotateZ(sgn * 0.075)
        sp.rotateZ((i / N) * Math.PI * 2)
        sp.translate(0, 0, zFace + 0.004)
        geos.push(sp)
      }
    }
  } else {
    // WRC Rally Aero / Turbofan closed-face wheel with radial extractor vanes
    const cone = new THREE.CylinderGeometry(rr * 0.68, rHub + 0.01, 0.016, 64)
    cone.rotateX(Math.PI / 2)
    cone.translate(0, 0, zFace + 0.004)
    geos.push(cone)
    for (let i = 0; i < 20; i++) {
      const fin = new THREE.BoxGeometry(rr * 0.28, 0.006, 0.014)
      fin.translate(rr * 0.78, 0, 0)
      fin.rotateZ((i / 20) * Math.PI * 2 + 0.18)
      fin.translate(0, 0, zFace + 0.008)
      geos.push(fin)
    }
  }

  // Sculpted recessed center lug bowl
  const hubPlate = new THREE.CylinderGeometry(rHub + 0.018, rHub + 0.026, 0.028, 48)
  hubPlate.rotateX(Math.PI / 2)
  hubPlate.translate(0, 0, zFace + 0.002)
  geos.push(hubPlate)

  const spokes = new THREE.Mesh(mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x)), false)!, faceMat)
  spokes.name = 'Spokes'
  spokes.castShadow = true
  g.add(spokes)

  // 5 Forged titanium lug nuts + machined seats
  const lugGeo = new THREE.CylinderGeometry(0.0105, 0.0105, 0.024, 6)
  lugGeo.rotateX(Math.PI / 2)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2
    const lug = new THREE.Mesh(lugGeo, M.lug)
    lug.position.set(Math.cos(a) * 0.052, Math.sin(a) * 0.052, zFace + 0.02)
    lug.name = 'LugNut'
    g.add(lug)
    const wash = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 18), M.chrome)
    wash.rotation.x = Math.PI / 2
    wash.position.set(Math.cos(a) * 0.052, Math.sin(a) * 0.052, zFace + 0.01)
    g.add(wash)
  }

  // Center-lock style premium piano-gloss black + anodized center cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.036, 0.016, 36), M.glossBlack)
  cap.rotation.x = Math.PI / 2
  cap.position.z = zFace + 0.018
  cap.name = 'CenterCap'
  g.add(cap)
  const capHex = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.012, 6), M.caliper)
  capHex.rotation.x = Math.PI / 2
  capHex.position.z = zFace + 0.026
  g.add(capHex)
  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0028, 10, 36), M.chrome)
  capRing.position.z = zFace + 0.026
  g.add(capRing)

  // Billet valve stem + anodized cap
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.026, 10), M.chrome)
  valve.position.set(rr * 0.91, 0, hw - 0.022)
  valve.rotation.z = Math.PI / 2
  g.add(valve)

  // Method-style bolted anodized outer beadlock ring (desert Trophy Truck & Dakar T1+ wheels only)
  if (s.beadlock) {
    const blSh = new THREE.Shape()
    blSh.absarc(0, 0, rr + 0.002, 0, Math.PI * 2, false)
    const blHole = new THREE.Path()
    blHole.absarc(0, 0, rr - 0.028, 0, Math.PI * 2, true)
    blSh.holes.push(blHole)
    const blGeo = new THREE.ExtrudeGeometry(blSh, {
      depth: 0.011,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 48,
    })
    const blRing = new THREE.Mesh(blGeo, M.caliper)
    blRing.position.z = hw - 0.016
    blRing.name = 'Beadlock_Ring'
    g.add(blRing)

    const boltGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 0.008, 6)
    boltGeo.rotateX(Math.PI / 2)
    const boltR = rr - 0.013
    const bolts = new THREE.InstancedMesh(boltGeo, M.chrome, 16)
    const bm = new THREE.Matrix4()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      bm.makeTranslation(Math.cos(a) * boltR, Math.sin(a) * boltR, hw - 0.002)
      bolts.setMatrixAt(i, bm)
    }
    bolts.name = 'Beadlock_Bolts'
    g.add(bolts)
  }

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return { group: g, rw, zFace }
}

function buildDisc(s: WheelSpec, M: Mats, zFace: number) {
  const g = new THREE.Group()
  g.name = 'BrakeDisc'
  const ro = s.discR
  const ri = ro * 0.58
  const zc = zFace - 0.052
  const mk = (z: number) => {
    const shape = new THREE.Shape()
    shape.absarc(0, 0, ro, 0, Math.PI * 2, false)
    const hole = new THREE.Path()
    hole.absarc(0, 0, ri, 0, Math.PI * 2, true)
    shape.holes.push(hole)
    const e = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false, curveSegments: 72 })
    e.translate(0, 0, z)
    return e
  }
  const a = new THREE.Mesh(mk(zc + 0.006), M.discRub)
  const b = new THREE.Mesh(mk(zc - 0.012), M.discRub)
  g.add(a, b)

  const vane = new THREE.BoxGeometry(0.03, 0.0035, 0.008)
  const vi = new THREE.InstancedMesh(vane, M.cast, 36)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < 36; i++) {
    const th = (i / 36) * Math.PI * 2
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th)
    m4.compose(new THREE.Vector3(Math.cos(th) * (ri + ro) * 0.5, Math.sin(th) * (ri + ro) * 0.5, zc - 0.001), q, new THREE.Vector3((ro - ri) / 0.03, 1, 1))
    vi.setMatrixAt(i, m4)
  }
  g.add(vi)

  // J-hook / slotted motorsport brake grooves
  const slot = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.0035, 0.001), M.hole, 24)
  for (let i = 0; i < 24; i++) {
    const th = (i / 24) * Math.PI * 2 + 0.05
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th + 0.38)
    m4.compose(new THREE.Vector3(Math.cos(th) * (ri + ro) * 0.5, Math.sin(th) * (ri + ro) * 0.5, zc + 0.0124), q, new THREE.Vector3(1, 1, 1))
    slot.setMatrixAt(i, m4)
  }
  g.add(slot)

  // Anodized floating rotor bell hat + bobbins
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(ri + 0.005, ri - 0.006, 0.038, 48), M.aluminiumDark)
  hat.rotation.x = Math.PI / 2
  hat.position.z = zc + 0.018
  g.add(hat)

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return { group: g, zc }
}

function buildCaliper(s: WheelSpec, M: Mats, zc: number, angle: number) {
  const g = new THREE.Group()
  g.name = 'Caliper'
  const ro = s.discR
  const r0 = ro * 0.68
  const r1 = ro + 0.014
  const mkSector = (zA: number, depth: number, a0: number, a1: number) => {
    const sh = new THREE.Shape()
    sh.absarc(0, 0, r1, a0, a1, false)
    sh.absarc(0, 0, r0, a1, a0, true)
    sh.closePath()
    const e = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.0035,
      bevelSegments: 2,
      curveSegments: 16,
    })
    e.translate(0, 0, zA)
    return e
  }
  const a0 = angle - 0.38,
    a1 = angle + 0.38
  g.add(new THREE.Mesh(mkSector(zc + 0.011, 0.026, a0, a1), M.caliper))
  g.add(new THREE.Mesh(mkSector(zc - 0.04, 0.026, a0, a1), M.caliper))
  const span = new THREE.Shape()
  span.absarc(0, 0, r1 + 0.006, a0 + 0.02, a1 - 0.02, false)
  span.absarc(0, 0, r1 - 0.004, a1 - 0.02, a0 + 0.02, true)
  const spanGeo = new THREE.ExtrudeGeometry(span, { depth: 0.078, bevelEnabled: false, curveSegments: 16 })
  spanGeo.translate(0, 0, zc - 0.041)
  g.add(new THREE.Mesh(spanGeo, M.caliper))

  const ca = Math.cos(angle),
    sa = Math.sin(angle)
  for (const off of [-0.2, 0, 0.2]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 6), M.bolt)
    bolt.rotation.x = Math.PI / 2
    const aa = angle + off
    bolt.position.set(Math.cos(aa) * (r0 + 0.024), Math.sin(aa) * (r0 + 0.024), zc + 0.04)
    g.add(bolt)
  }
  const bleed = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.015, 8), M.chrome)
  bleed.position.set(ca * (r1 + 0.012), sa * (r1 + 0.012), zc)
  bleed.rotation.z = angle - Math.PI / 2
  g.add(bleed)
  const line = cylBetween(
    new THREE.Vector3(ca * (r0 + 0.01), sa * (r0 + 0.01), zc - 0.044),
    new THREE.Vector3(ca * (r0 - 0.03), sa * (r0 - 0.03) - 0.04, zc - 0.095),
    0.0045,
    M.stainless,
  )
  g.add(line)

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return g
}

export function buildWheel(s: WheelSpec, M: Mats, side: 1 | -1) {
  const root = new THREE.Group()
  root.name = side > 0 ? 'Wheel_R' : 'Wheel_L'

  // Proper orientation flip using +1 determinant rotation (NO negative scale = NO inverted normals!)
  const orient = new THREE.Group()
  orient.name = 'Wheel_Orient'
  if (side < 0) orient.rotation.y = Math.PI
  root.add(orient)

  const flex: TireFlexUniforms = {
    uSpinZ: { value: 0 },
    uDeflect: { value: 0 },
    uTireR: { value: s.R },
    uRimR: { value: s.rimR },
    uWidth: { value: s.width },
  }
  const spin = new THREE.Group()
  spin.name = 'Spin'
  const tire = buildTire(s, M, flex)
  const { group: rim, rw, zFace } = buildRim(s, M)
  const { group: disc, zc } = buildDisc(s, M, zFace)
  spin.add(tire, rim, disc)

  const stat = new THREE.Group()
  stat.name = 'Static'
  // Rear-axle facing brake caliper (symmetric on left & right after orient.rotation.y)
  const calAngle = side > 0 ? Math.PI - 0.35 : 0.35
  const cal = buildCaliper(s, M, zc, calAngle)
  stat.add(cal)

  // Stamped full-circle inner brake dust shield & gravel stone-guard closing the inner wheel face!
  const shieldR = Math.min(s.rimR - 0.022, s.discR + 0.018)
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(shieldR, shieldR * 0.96, 0.014, 56), M.steelPainted)
  shield.rotation.x = Math.PI / 2
  shield.position.z = -rw / 2 + 0.012
  shield.name = 'Brake_DustShield'
  stat.add(shield)

  // Forged aluminium upright / hub carrier behind shield
  const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.068, 28), M.aluminiumDark)
  knuckle.rotation.x = Math.PI / 2
  knuckle.position.z = -rw / 2 - 0.02
  knuckle.name = 'HubCarrier'
  stat.add(knuckle)

  const uprightArm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.032), M.aluminiumDark)
  uprightArm.position.set(0, 0.02, -rw / 2 - 0.042)
  uprightArm.name = 'Upright_Arm'
  stat.add(uprightArm)

  orient.add(spin, stat)
  root.userData.spin = spin
  root.userData.side = side
  root.userData.tireFlex = flex
  return root
}
