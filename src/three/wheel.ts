import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Mats } from './materials'
import { sidewallTex, imgTex, type TireKind } from './tex'
import rubberR from './assets/rubber_r.jpg'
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
}

function sidewallGeo(rIn: number, rOut: number, hw: number, side: 1 | -1, Rc: number) {
  const K = 18
  const S = 120
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let k = 0; k <= K; k++) {
    const t = k / K
    const r = rIn + (rOut - rIn) * t
    const z = hw * (0.8 + 0.2 * Math.sin(Math.PI * Math.pow(t, 0.85))) * side
    for (let s = 0; s <= S; s++) {
      const a = (s / S) * Math.PI * 2
      const x = r * Math.cos(a),
        y = r * Math.sin(a)
      pos.push(x, y, z)
      uv.push(0.5 + x / (2 * Rc), 0.5 + (side > 0 ? y : y) / (2 * Rc))
    }
  }
  for (let k = 0; k < K; k++)
    for (let s = 0; s < S; s++) {
      const a = k * (S + 1) + s
      const b = a + 1
      const c = a + S + 1
      const d = c + 1
      if (side > 0) idx.push(a, b, d, a, d, c)
      else idx.push(a, d, b, a, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function blockGeo() {
  const g = new THREE.CylinderGeometry(0.7071 * 0.78, 0.7071, 1, 4, 1)
  g.rotateY(Math.PI / 4)
  g.translate(0, 0.5, 0)
  return g
}

function buildTire(s: WheelSpec, M: Mats) {
  const grp = new THREE.Group()
  grp.name = 'Tire'
  const hw = s.width / 2
  const R = s.R
  const rubber = M.rubber.clone()
  rubber.name = M.rubber.name
  rubber.side = THREE.DoubleSide
  if (s.kind === 'gravel' || s.kind === 'mud') rubber.color.setHex(0x24201c)
  const sideTex = sidewallTex(s.kind, s.band, s.sizeText, s.rimR / R, s.wear)
  // sidewall: moulded lettering relief + real rubber roughness; gravel/mud tyres carry a light dust film
  const dusty = s.kind === 'gravel' || s.kind === 'mud'
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, color: dusty ? 0xcdc3b3 : 0xeeeeee, roughness: 1.0, roughnessMap: imgTex(rubberR, { repeat: [3, 3], aniso: 8 }), bumpMap: sideTex, bumpScale: 1.2, metalness: 0 })
  sideMat.name = 'MI_Tire_Sidewall_Lettering'
  const rIn = s.rimR + 0.003
  const rOut = R - 0.028
  const left = new THREE.Mesh(sidewallGeo(rIn, rOut, hw, -1, R), sideMat)
  const right = new THREE.Mesh(sidewallGeo(rIn, rOut, hw, 1, R), sideMat)
  left.name = 'Sidewall_In'
  right.name = 'Sidewall_Out'
  grp.add(left, right)

  // tread carcass (lathe: x = radius, y = axial)
  const pts: THREE.Vector2[] = []
  const blockH = s.kind === 'mud' ? 0.034 : s.kind === 'snow' ? 0.016 : 0.023
  const floor = s.kind === 'asphalt' ? R - 0.004 : R - blockH
  pts.push(new THREE.Vector2(rOut, -hw * 0.8))
  pts.push(new THREE.Vector2(R - 0.014, -hw * 0.75))
  pts.push(new THREE.Vector2(floor, -hw * 0.68))
  if (s.kind === 'asphalt') {
    // circumferential grooves with real depth
    const gx = [-0.42, -0.14, 0.14, 0.42].map((v) => v * hw * 1.4)
    let cur = -hw * 0.66
    pts.push(new THREE.Vector2(R, cur))
    for (const g of gx) {
      pts.push(new THREE.Vector2(R, g - 0.0085))
      pts.push(new THREE.Vector2(R - 0.0085, g - 0.0035))
      pts.push(new THREE.Vector2(R - 0.0085, g + 0.0035))
      pts.push(new THREE.Vector2(R, g + 0.0085))
      cur = g + 0.0085
    }
    pts.push(new THREE.Vector2(R, hw * 0.66))
  } else {
    pts.push(new THREE.Vector2(floor, hw * 0.0))
    pts.push(new THREE.Vector2(floor, hw * 0.66))
  }
  pts.push(new THREE.Vector2(floor, hw * 0.68))
  pts.push(new THREE.Vector2(R - 0.014, hw * 0.75))
  pts.push(new THREE.Vector2(rOut, hw * 0.8))
  const lathe = new THREE.LatheGeometry(pts, 160)
  lathe.rotateX(Math.PI / 2)
  const tread = new THREE.Mesh(lathe, rubber)
  tread.name = 'TreadCarcass'
  grp.add(tread)
  // inner liner
  const liner = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 0.004, rIn + 0.004, hw * 1.6, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, side: THREE.DoubleSide }))
  liner.rotation.x = Math.PI / 2
  liner.name = 'InnerLiner'
  grp.add(liner)

  // tread blocks
  if (s.kind !== 'asphalt') {
    const mud = s.kind === 'mud'
    const snow = s.kind === 'snow'
    const N = mud ? 28 : snow ? 46 : 42
    const h = mud ? 0.034 : snow ? 0.016 : 0.023
    const geo = blockGeo()
    const rows: { z: number; len: number; tilt: number; off: number; w: number }[] = [
      { z: -s.width * 0.3, len: s.width * 0.2, tilt: 0.28, off: 0, w: 0.55 },
      { z: s.width * 0.3, len: s.width * 0.2, tilt: -0.28, off: 0, w: 0.55 },
      { z: -s.width * 0.1, len: s.width * 0.15, tilt: -0.34, off: 0.5, w: 0.5 },
      { z: s.width * 0.1, len: s.width * 0.15, tilt: 0.34, off: 0.5, w: 0.5 },
    ]
    const inst = new THREE.InstancedMesh(geo, rubber, N * rows.length)
    inst.name = 'TreadBlocks'
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const qt = new THREE.Quaternion()
    const col = new THREE.Color()
    let n = 0
    const pitch = (Math.PI * 2) / N
    rows.forEach((row) => {
      for (let i = 0; i < N; i++) {
        const th = (i + row.off) * pitch + (row.z > 0 ? 0.0 : 0.0)
        const hh = h * (0.8 + rnd01(i * 7 + n) * 0.2)
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th - Math.PI / 2)
        qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), row.tilt)
        q.multiply(qt)
        const rr = floor - 0.002
        m4.compose(new THREE.Vector3(rr * Math.cos(th), rr * Math.sin(th), row.z), q, new THREE.Vector3(pitch * R * row.w, hh + 0.002, row.len))
        inst.setMatrixAt(n, m4)
        const wv = 0.75 + rnd01(i * 13 + n * 3) * 0.7
        col.setScalar(wv)
        inst.setColorAt(n, col)
        n++
      }
    })
    inst.castShadow = true
    grp.add(inst)
    if (snow) {
      const stud = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0022, 0.003, 0.012, 8), M.bolt, N * 2)
      let k = 0
      for (let i = 0; i < N; i++)
        for (const zz of [-0.3, 0.3]) {
          const th = (i + 0.25) * pitch
          q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th - Math.PI / 2)
          m4.compose(new THREE.Vector3((R - 0.003) * Math.cos(th), (R - 0.003) * Math.sin(th), zz * s.width), q, new THREE.Vector3(1, 1, 1))
          stud.setMatrixAt(k++, m4)
        }
      grp.add(stud)
    }
  } else {
    // sipes on the ribs
    const N = 90
    const sipe = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0022, 0.0012, 0.045), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), N * 5)
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    let k = 0
    const zs = [-0.7, -0.28, 0, 0.28, 0.7].map((v) => v * hw * 0.88)
    zs.forEach((zz, zi) => {
      for (let i = 0; i < N; i++) {
        const th = (i + (zi % 2) * 0.5) * ((Math.PI * 2) / N)
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th - Math.PI / 2)
        q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5))
        m4.compose(new THREE.Vector3((R + 0.0004) * Math.cos(th), (R + 0.0004) * Math.sin(th), zz), q, new THREE.Vector3(1, 1, 1))
        sipe.setMatrixAt(k++, m4)
      }
    })
    grp.add(sipe)
  }
  grp.traverse((o) => ((o as THREE.Mesh).isMesh && ((o.castShadow = true), (o.receiveShadow = true))))
  return grp
}

function rnd01(n: number) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

function buildRim(s: WheelSpec, M: Mats) {
  const g = new THREE.Group()
  g.name = 'Rim'
  const rr = s.rimR
  const rw = Math.min(s.width * 0.78, 0.2)
  const hw = rw / 2
  // barrel
  const prof = [
    [rr - 0.02, -hw],
    [rr + 0.013, -hw],
    [rr + 0.013, -hw + 0.012],
    [rr, -hw + 0.024],
    [rr - 0.012, -hw * 0.45],
    [rr - 0.03, -hw * 0.2],
    [rr - 0.03, hw * 0.2],
    [rr - 0.012, hw * 0.45],
    [rr, hw - 0.024],
    [rr + 0.013, hw - 0.012],
    [rr + 0.013, hw],
    [rr - 0.02, hw],
  ].map(([r, z]) => new THREE.Vector2(r, z))
  const bl = new THREE.LatheGeometry(prof, 96)
  bl.rotateX(Math.PI / 2)
  const barrelMat = M.rimBarrel.clone()
  barrelMat.side = THREE.DoubleSide
  const barrel = new THREE.Mesh(bl, barrelMat)
  barrel.name = 'Barrel'
  g.add(barrel)
  // outer lip in paint colour
  const lipMat = M.rim.clone()
  lipMat.side = THREE.DoubleSide
  const lipProf = [
    [rr + 0.0135, hw],
    [rr + 0.0135, hw - 0.013],
    [rr + 0.001, hw - 0.025],
    [rr - 0.02, hw - 0.03],
  ].map(([r, z]) => new THREE.Vector2(r, z))
  const lip = new THREE.LatheGeometry(lipProf, 96)
  lip.rotateX(Math.PI / 2)
  g.add(new THREE.Mesh(lip, lipMat))

  const zFace = hw - 0.052
  const rHub = 0.068
  const geos: THREE.BufferGeometry[] = []
  const N = s.spokes
  const rOuter = rr - 0.012
  const mkSpoke = (w0: number, w1: number, depth: number, curve = 0) => {
    const sh = new THREE.Shape()
    const L = rOuter - rHub + 0.01
    sh.moveTo(0, -w0 / 2)
    sh.lineTo(L * 0.5, -(w0 + w1) / 4 - curve)
    sh.lineTo(L, -w1 / 2)
    sh.lineTo(L, w1 / 2)
    sh.lineTo(L * 0.5, (w0 + w1) / 4 - curve)
    sh.lineTo(0, w0 / 2)
    sh.closePath()
    const eg = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 2, curveSegments: 2 })
    eg.translate(rHub - 0.005, 0, -depth / 2)
    return eg
  }
  if (s.style === 'multi') {
    const sp = mkSpoke(0.026, 0.016, 0.02)
    for (let i = 0; i < N; i++) {
      const c = sp.clone()
      c.rotateZ((i / N) * Math.PI * 2)
      c.translate(0, 0, zFace)
      geos.push(c)
    }
    // reinforcing ring
    const ring = new THREE.TorusGeometry(rr * 0.66, 0.0065, 8, 80)
    ring.translate(0, 0, zFace - 0.006)
    geos.push(ring)
  } else if (s.style === 'mesh') {
    for (let i = 0; i < N; i++) {
      for (const sgn of [1, -1]) {
        const sp = mkSpoke(0.017, 0.013, 0.012, 0)
        sp.rotateZ(sgn * 0.22)
        sp.rotateZ((i / N) * Math.PI * 2)
        sp.translate(0, 0, zFace + (sgn > 0 ? 0.008 : -0.008))
        geos.push(sp)
      }
    }
  } else if (s.style === 'split') {
    for (let i = 0; i < N; i++) {
      for (const sgn of [1, -1]) {
        const sp = mkSpoke(0.032, 0.026, 0.024)
        sp.rotateZ(sgn * 0.07)
        sp.rotateZ((i / N) * Math.PI * 2)
        sp.translate(0, 0, zFace)
        geos.push(sp)
      }
    }
  } else {
    // aero disc
    const d = new THREE.CylinderGeometry(rr - 0.015, rr - 0.015, 0.014, 72, 1)
    d.rotateX(Math.PI / 2)
    d.translate(0, 0, zFace + 0.004)
    geos.push(d)
    for (let i = 0; i < N; i++) {
      const sp = mkSpoke(0.05, 0.035, 0.018)
      sp.rotateZ((i / N) * Math.PI * 2)
      sp.translate(0, 0, zFace + 0.012)
      geos.push(sp)
    }
  }
  const hubPlate = new THREE.CylinderGeometry(rHub + 0.012, rHub + 0.02, 0.026, 40)
  hubPlate.rotateX(Math.PI / 2)
  hubPlate.translate(0, 0, zFace)
  geos.push(hubPlate)
  const spokes = new THREE.Mesh(mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x)), false)!, lipMat)
  spokes.name = 'Spokes'
  spokes.castShadow = true
  g.add(spokes)
  if (s.style === 'aero') {
    const holes = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.75, rr * 0.75, 0.001, 48, 1), M.hole)
    holes.rotation.x = Math.PI / 2
    holes.position.z = zFace - 0.004
    g.add(holes)
  }
  // lug nuts (hex)
  const lugGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.022, 6)
  lugGeo.rotateX(Math.PI / 2)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2
    const lug = new THREE.Mesh(lugGeo, M.lug)
    lug.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05, zFace + 0.022)
    lug.name = 'LugNut'
    g.add(lug)
    const wash = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.003, 18), M.lug)
    wash.rotation.x = Math.PI / 2
    wash.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05, zFace + 0.0105)
    g.add(wash)
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.014, 28), M.aluminium)
  cap.rotation.x = Math.PI / 2
  cap.position.z = zFace + 0.018
  cap.name = 'CenterCap'
  g.add(cap)
  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0025, 8, 30), M.chrome)
  capRing.position.z = zFace + 0.0255
  g.add(capRing)
  // valve stem
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.03, 10), M.chrome)
  valve.position.set(rr * 0.9, 0, hw - 0.04)
  valve.rotation.z = Math.PI / 2
  g.add(valve)
  g.traverse((o) => ((o as THREE.Mesh).isMesh && ((o.castShadow = true), (o.receiveShadow = true))))
  return { group: g, rw, zFace }
}

function buildDisc(s: WheelSpec, M: Mats, zFace: number) {
  const g = new THREE.Group()
  g.name = 'BrakeDisc'
  const ro = s.discR
  const ri = ro * 0.62
  const zc = zFace - 0.065
  const mk = (z: number) => {
    const shape = new THREE.Shape()
    shape.absarc(0, 0, ro, 0, Math.PI * 2, false)
    const hole = new THREE.Path()
    hole.absarc(0, 0, ri, 0, Math.PI * 2, true)
    shape.holes.push(hole)
    const e = new THREE.ExtrudeGeometry(shape, { depth: 0.0055, bevelEnabled: false, curveSegments: 72 })
    e.translate(0, 0, z)
    return e
  }
  const a = new THREE.Mesh(mk(zc + 0.007), M.discRub)
  const b = new THREE.Mesh(mk(zc - 0.0125), M.discRub)
  g.add(a, b)
  // vanes between friction rings
  const vane = new THREE.BoxGeometry(0.03, 0.0035, 0.0085)
  const vi = new THREE.InstancedMesh(vane, M.cast, 36)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < 36; i++) {
    const th = (i / 36) * Math.PI * 2
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th)
    m4.compose(new THREE.Vector3(Math.cos(th) * (ri + ro) * 0.5, Math.sin(th) * (ri + ro) * 0.5, zc), q, new THREE.Vector3((ro - ri) / 0.03, 1, 1))
    vi.setMatrixAt(i, m4)
  }
  g.add(vi)
  // drilled slots (dark)
  const slot = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.004, 0.0008), M.hole, 36)
  for (let i = 0; i < 36; i++) {
    const th = (i / 36) * Math.PI * 2 + 0.05
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), th + 0.4)
    m4.compose(new THREE.Vector3(Math.cos(th) * (ri + ro) * 0.5, Math.sin(th) * (ri + ro) * 0.5, zc + 0.0128), q, new THREE.Vector3(1, 1, 1))
    slot.setMatrixAt(i, m4)
  }
  g.add(slot)
  // hat
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(ri + 0.004, ri - 0.006, 0.05, 56, 1, true), M.cast)
  hat.rotation.x = Math.PI / 2
  hat.position.z = zc + 0.025
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(ri, ri, 0.006, 56), M.cast)
  hatTop.rotation.x = Math.PI / 2
  hatTop.position.z = zc + 0.052
  g.add(hat, hatTop)
  g.traverse((o) => ((o as THREE.Mesh).isMesh && ((o.castShadow = true), (o.receiveShadow = true))))
  return { group: g, zc }
}

function buildCaliper(s: WheelSpec, M: Mats, zc: number, angle: number) {
  const g = new THREE.Group()
  g.name = 'Caliper'
  const ro = s.discR
  const r0 = ro * 0.7
  const r1 = ro + 0.012
  const mkSector = (zA: number, depth: number, a0: number, a1: number) => {
    const sh = new THREE.Shape()
    sh.absarc(0, 0, r1, a0, a1, false)
    sh.absarc(0, 0, r0, a1, a0, true)
    sh.closePath()
    const e = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 14 })
    e.translate(0, 0, zA)
    return e
  }
  const a0 = angle - 0.36,
    a1 = angle + 0.36
  g.add(new THREE.Mesh(mkSector(zc + 0.013, 0.034, a0, a1), M.caliper))
  g.add(new THREE.Mesh(mkSector(zc - 0.052, 0.034, a0, a1), M.caliper))
  const span = new THREE.Shape()
  span.absarc(0, 0, r1 + 0.006, a0 + 0.02, a1 - 0.02, false)
  span.absarc(0, 0, r1 - 0.004, a1 - 0.02, a0 + 0.02, true)
  const spanGeo = new THREE.ExtrudeGeometry(span, { depth: 0.096, bevelEnabled: false, curveSegments: 14 })
  spanGeo.translate(0, 0, zc - 0.053)
  g.add(new THREE.Mesh(spanGeo, M.caliper))
  // bolts + bleeder + brake line
  const ca = Math.cos(angle),
    sa = Math.sin(angle)
  for (const off of [-0.18, 0.18]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 6), M.bolt)
    bolt.rotation.x = Math.PI / 2
    const aa = angle + off
    bolt.position.set(Math.cos(aa) * (r0 + 0.02), Math.sin(aa) * (r0 + 0.02), zc + 0.052)
    g.add(bolt)
  }
  const bleed = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.016, 8), M.chrome)
  bleed.position.set(ca * (r1 + 0.012), sa * (r1 + 0.012), zc - 0.005)
  bleed.rotation.z = angle - Math.PI / 2
  g.add(bleed)
  const line = cylBetween(new THREE.Vector3(ca * (r0 + 0.01), sa * (r0 + 0.01), zc - 0.056), new THREE.Vector3(ca * (r0 - 0.03), sa * (r0 - 0.03) - 0.05, zc - 0.11), 0.0045, M.stainless)
  g.add(line)
  // text plate on caliper
  g.traverse((o) => ((o as THREE.Mesh).isMesh && ((o.castShadow = true), (o.receiveShadow = true))))
  return g
}

export function buildWheel(s: WheelSpec, M: Mats, side: 1 | -1) {
  const root = new THREE.Group()
  root.name = side > 0 ? 'Wheel_R' : 'Wheel_L'
  const spin = new THREE.Group()
  spin.name = 'Spin'
  const tire = buildTire(s, M)
  const { group: rim, zFace } = buildRim(s, M)
  const { group: disc, zc } = buildDisc(s, M, zFace)
  spin.add(tire, rim, disc)
  const stat = new THREE.Group()
  stat.name = 'Static'
  const cal = buildCaliper(s, M, zc, side > 0 ? 0.35 : 0.35)
  stat.add(cal)
  // hub carrier (knuckle) behind the disc
  const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.07, 28), M.aluminiumDark)
  knuckle.rotation.x = Math.PI / 2
  knuckle.position.z = zc - 0.06
  knuckle.name = 'HubCarrier'
  stat.add(knuckle)
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.03), M.aluminiumDark)
  arm.position.set(0.01, 0.02, zc - 0.095)
  stat.add(arm)
  root.add(spin, stat)
  // face outwards: +z local is outer face. Mirror for left side.
  root.userData.spin = spin
  root.userData.side = side
  return root
}
