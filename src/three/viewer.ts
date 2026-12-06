import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { buildCar, type BuiltCar } from './car'
import { preloadWrapArts } from './livery'
import { DriveController, type Telemetry } from './drive'
import type { CarSpec } from './specs'
import { canvas, groundTex } from './tex'

export type EnvId = 'studio' | 'overcast' | 'sun' | 'forest' | 'garage' | 'rain'
export type ViewId =
  | 'front' | 'rear' | 'left' | 'right' | 'top' | 'bottom' | 'front34' | 'rear34'
  | 'interior' | 'interiorTop' | 'headlight' | 'glass' | 'wheel' | 'exhaust' | 'material'

export const ENVS: { id: EnvId; label: string }[] = [
  { id: 'studio', label: 'Estúdio' },
  { id: 'overcast', label: 'Céu nublado' },
  { id: 'sun', label: 'Sol suave' },
  { id: 'forest', label: 'Floresta' },
  { id: 'garage', label: 'Garagem' },
  { id: 'rain', label: 'Chuva' },
]

interface EnvDef {
  bg: number
  fog: [number, number] | null
  exposure: number
  key: { color: number; i: number; pos: [number, number, number] }
  hemi: [number, number, number]
  ground: 'studio' | 'gravel' | 'forest' | 'concrete' | 'asphalt'
  groundColor: number
  groundRough: number
  envInt: number
}

const DEFS: Record<EnvId, EnvDef> = {
  studio: { bg: 0xc4c8ce, fog: [14, 34], exposure: 0.9, key: { color: 0xffffff, i: 2.2, pos: [5, 9, 4.5] }, hemi: [0xffffff, 0x888c92, 0.25], ground: 'studio', groundColor: 0xb4b8be, groundRough: 0.34, envInt: 1 },
  overcast: { bg: 0xaeb6bf, fog: [12, 40], exposure: 0.85, key: { color: 0xdfe6ee, i: 0.9, pos: [3, 10, 2] }, hemi: [0xe8eef5, 0x6a6c66, 0.35], ground: 'asphalt', groundColor: 0xffffff, groundRough: 0.8, envInt: 1.05 },
  sun: { bg: 0x9cc4ea, fog: [18, 60], exposure: 0.95, key: { color: 0xfff1d6, i: 3.4, pos: [-6, 7, 5] }, hemi: [0xbfdcff, 0x7a6a50, 0.3], ground: 'gravel', groundColor: 0xffffff, groundRough: 0.95, envInt: 1 },
  forest: { bg: 0x6e8a63, fog: [8, 30], exposure: 0.9, key: { color: 0xe6f2c8, i: 1.7, pos: [-4, 8, 3] }, hemi: [0x9fc088, 0x3a2e22, 0.45], ground: 'forest', groundColor: 0xffffff, groundRough: 0.97, envInt: 1.05 },
  garage: { bg: 0x1a1b1e, fog: [10, 28], exposure: 1.0, key: { color: 0xfff4e0, i: 2.4, pos: [1, 6, 1] }, hemi: [0xdde4ee, 0x202022, 0.15], ground: 'concrete', groundColor: 0xffffff, groundRough: 0.55, envInt: 1 },
  rain: { bg: 0x7b8590, fog: [6, 26], exposure: 0.85, key: { color: 0xcfd9e6, i: 0.8, pos: [2, 9, 3] }, hemi: [0xc8d4e2, 0x30343a, 0.4], ground: 'asphalt', groundColor: 0x9aa0a8, groundRough: 0.12, envInt: 1.0 },
}

function envScene(id: EnvId): THREE.Scene {
  const sc = new THREE.Scene()
  const mk = (top: number[], hor: number[], bot: number[]) => {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { top: { value: new THREE.Vector3(...top) }, hor: { value: new THREE.Vector3(...hor) }, bot: { value: new THREE.Vector3(...bot) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 hor; uniform vec3 bot; void main(){ float h=vP.y; vec3 c = h>0.0 ? mix(hor, top, pow(h,0.5)) : mix(hor, bot, pow(-h,0.45)); gl_FragColor=vec4(c,1.0);} ',
    })
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), mat))
  }
  const panel = (w: number, h: number, i: number, pos: [number, number, number], col = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col[0] * i, col[1] * i, col[2] * i), side: THREE.DoubleSide }))
    m.position.set(...pos)
    m.lookAt(0, 0, 0)
    sc.add(m)
  }
  if (id === 'studio') {
    // High-contrast automotive photography cyclorama + overhead HDR softbox light-ribbons for crisp paint & glass reflections!
    mk([0.28, 0.31, 0.36], [0.82, 0.85, 0.9], [0.14, 0.15, 0.17])
    panel(32, 6, 14, [0, 26, 0], [0.98, 0.99, 1.0])
    panel(30, 2.2, 18, [0, 21, 9], [1.0, 0.99, 0.97])
    panel(30, 2.2, 18, [0, 21, -9], [0.95, 0.98, 1.0])
    panel(5, 24, 13, [-24, 11, 10], [1.0, 1.0, 1.0])
    panel(5, 24, 12, [24, 11, -10], [0.95, 0.98, 1.0])
    panel(26, 4.5, 10, [0, 7.5, 26])
    panel(26, 4.5, 9, [0, 7.5, -26])
    panel(34, 1.8, 8, [26, 5.5, 0])
    panel(34, 1.8, 8, [-26, 5.5, 0])
  } else if (id === 'overcast' || id === 'rain') {
    const k = id === 'rain' ? 0.62 : 1
    mk([0.85 * k, 0.9 * k, 0.96 * k], [1.05 * k, 1.08 * k, 1.12 * k], [0.22, 0.22, 0.22])
  } else if (id === 'sun') {
    mk([0.18, 0.42, 0.9], [0.78, 0.88, 1.0], [0.28, 0.24, 0.18])
    const sun = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(180, 150, 110) }))
    sun.position.set(-26, 28, 20)
    sc.add(sun)
  } else if (id === 'forest') {
    mk([0.04, 0.09, 0.03], [0.2, 0.3, 0.14], [0.1, 0.07, 0.04])
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2
      const e = 0.4 + Math.random() * 1.1
      panel(5 + Math.random() * 8, 5 + Math.random() * 8, 2.5 + Math.random() * 4, [Math.cos(a) * Math.cos(e) * 50, Math.sin(e) * 50, Math.sin(a) * Math.cos(e) * 50], [0.85, 1, 0.7])
    }
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 40, 8), new THREE.MeshBasicMaterial({ color: 0x0f0b08 }))
      t.position.set(Math.cos(a) * 28, 18, Math.sin(a) * 28)
      sc.add(t)
    }
  } else {
    const room = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 44), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.12, 0.13), side: THREE.BackSide }))
    room.position.y = 4
    sc.add(room)
    for (let i = -3; i <= 3; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 14, 13) }))
      l.position.set(i * 3.4, 8.9, 0)
      sc.add(l)
    }
    const w = new THREE.Mesh(new THREE.PlaneGeometry(24, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.4, 2.5), side: THREE.DoubleSide }))
    w.position.set(-16.5, 4, 0)
    w.rotation.y = Math.PI / 2
    sc.add(w)
  }
  return sc
}

function radialAlpha() {
  const c = canvas(256, 256)
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(128, 128, 20, 128, 128, 128)
  gr.addColorStop(0, '#fff')
  gr.addColorStop(0.55, '#fff')
  gr.addColorStop(1, '#000')
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  return t
}

function contactShadowTex() {
  const c = canvas(256, 128)
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(128, 64, 8, 128, 64, 128)
  gr.addColorStop(0, 'rgba(0,0,0,0.85)')
  gr.addColorStop(0.5, 'rgba(0,0,0,0.5)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.save()
  g.scale(1, 0.5)
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
  g.restore()
  return new THREE.CanvasTexture(c)
}

export interface ViewerCallbacks {
  onLoading?: (b: boolean) => void
  onBuilt?: (c: BuiltCar) => void
  onTelemetry?: (t: Telemetry | null) => void
}

export class Viewer {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  drive: DriveController
  car: BuiltCar | null = null
  env: EnvId = 'studio'
  floor: THREE.Mesh
  contact: THREE.Mesh
  key: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  rain: THREE.LineSegments
  rainOn = false
  wet = false
  xray = false
  cutaway = false
  autoCut = false
  spin = false
  private pmrem: THREE.PMREMGenerator
  private envTex: THREE.Texture | null = null
  private tween: { t: number; fromP: THREE.Vector3; toP: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3 } | null = null
  private raf = 0
  private ro: ResizeObserver
  private clock = new THREE.Clock()
  private token = 0

  constructor(private host: HTMLElement, private cb: ViewerCallbacks = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    host.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 200)
    this.camera.position.set(5.6, 1.7, 5.2)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.07
    this.controls.target.set(0, 0.6, 0)
    this.controls.minDistance = 0.35
    this.controls.maxDistance = 16
    this.controls.maxPolarAngle = Math.PI
    this.controls.autoRotateSpeed = 0.8
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.drive = new DriveController(this.scene)

    this.key = new THREE.DirectionalLight(0xffffff, 2)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(4096, 4096)
    const sc = this.key.shadow.camera
    sc.left = -4.2
    sc.right = 4.2
    sc.top = 4.2
    sc.bottom = -4.2
    sc.near = 1
    sc.far = 30
    this.key.shadow.bias = -0.0003
    this.key.shadow.normalBias = 0.025
    this.key.shadow.radius = 4
    this.scene.add(this.key, this.key.target)
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x666666, 0.2)
    this.scene.add(this.hemi)

    this.floor = new THREE.Mesh(
      new THREE.CircleGeometry(24, 64),
      new THREE.MeshStandardMaterial({ color: 0xb4b8be, roughness: 0.4, transparent: true, alphaMap: radialAlpha(), depthWrite: true }),
    )
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.floor.name = 'Floor'
    this.scene.add(this.floor)
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: contactShadowTex(), transparent: true, depthWrite: false, opacity: 0.8 }))
    this.contact.rotation.x = -Math.PI / 2
    this.contact.position.y = 0.003
    this.contact.renderOrder = 1
    this.scene.add(this.contact)

    // rain streaks
    const n = 2600
    const pos = new Float32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 18,
        y = Math.random() * 9,
        z = (Math.random() - 0.5) * 18
      pos.set([x, y, z, x - 0.02, y + 0.35, z], i * 6)
    }
    const rg = new THREE.BufferGeometry()
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xcfd8e4, transparent: true, opacity: 0.45 }))
    this.rain.visible = false
    this.rain.frustumCulled = false
    this.scene.add(this.rain)

    this.setEnv('studio')
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.resize()
    this.loop()
  }

  resize() {
    const w = this.host.clientWidth || 800
    const h = this.host.clientHeight || 600
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  setEnv(id: EnvId) {
    this.env = id
    const d = DEFS[id]
    this.envTex?.dispose()
    const es = envScene(id)
    this.envTex = this.pmrem.fromScene(es, 0.015).texture
    es.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
    })
    this.scene.environment = this.envTex
    this.scene.environmentIntensity = d.envInt
    this.scene.background = new THREE.Color(d.bg)
    this.scene.fog = this.drive.active ? new THREE.Fog(d.bg, 45, 220) : d.fog ? new THREE.Fog(d.bg, d.fog[0], d.fog[1]) : null
    this.renderer.toneMappingExposure = d.exposure
    this.key.color.setHex(d.key.color)
    this.key.intensity = d.key.i
    this.key.position.set(...d.key.pos)
    this.hemi.color.setHex(d.hemi[0])
    this.hemi.groundColor.setHex(d.hemi[1])
    this.hemi.intensity = d.hemi[2]
    const fm = this.floor.material as THREE.MeshStandardMaterial
    fm.map = d.ground === 'studio' ? null : groundTex(d.ground, 16)
    fm.color.setHex(d.groundColor)
    fm.roughness = d.groundRough
    fm.metalness = d.ground === 'studio' ? 0.0 : 0.0
    fm.envMapIntensity = id === 'rain' ? 1.4 : 0.7
    fm.needsUpdate = true
    ;(this.floor.material as THREE.MeshStandardMaterial).alphaMap = d.ground === 'studio' ? radialAlpha() : null
    fm.transparent = d.ground === 'studio'
    this.rainOn = id === 'rain'
    this.rain.visible = this.rainOn
    this.applyWet()
  }

  setWet(v: boolean) {
    this.wet = v
    this.applyWet()
  }
  private applyWet() {
    const on = this.wet || this.env === 'rain'
    if (this.car) this.car.paint.userData.uniforms.uWet.value = on ? 1 : 0
    if (this.car) {
      this.car.mats.paint.clearcoatRoughness = on ? 0.01 : 0.035
      this.car.mats.rubber.roughness = on ? 0.7 : 0.93
    }
  }

  setXray(v: boolean) {
    this.xray = v
    if (!this.car) return
    this.car.shell.forEach((m) => {
      const mm = m as THREE.MeshStandardMaterial
      if (v) {
        mm.userData._o = mm.userData._o ?? { t: mm.transparent, o: mm.opacity, d: mm.depthWrite }
        mm.transparent = true
        mm.opacity = Math.min(mm.opacity, 0.1)
        mm.depthWrite = false
      } else if (mm.userData._o) {
        mm.transparent = mm.userData._o.t
        mm.opacity = mm.userData._o.o
        mm.depthWrite = mm.userData._o.d
      }
      mm.needsUpdate = true
    })
  }

  setCutaway(v: boolean) {
    this.cutaway = v
    if (this.car) this.car.greenhouse.visible = !v
  }

  setDriving(on: boolean) {
    if (on === this.drive.active) return
    if (on) {
      this.tween = null
      this.spin = false
      this.controls.enabled = false
      this.floor.visible = false
      this.camera.far = 420
      this.camera.updateProjectionMatrix()
      this.drive.start(this.car)
      this.setEnv(this.env)
    } else {
      this.drive.stop(this.car)
      this.controls.enabled = true
      this.floor.visible = true
      this.contact.visible = true
      this.contact.position.set(0, 0.003, 0)
      this.contact.rotation.set(-Math.PI / 2, 0, 0)
      this.camera.far = 200
      this.setEnv(this.env)
      this.setView('front34', true)
      this.cb.onTelemetry?.(null)
    }
  }

  setSuspensionOffset(meters: number) {
    if (!this.car || this.drive.active) return
    const dy = THREE.MathUtils.clamp(meters, -0.055, 0.075)
    this.car.wheels.forEach((w, idx) => {
      const restY = w.userData.restY ?? this.car!.spec.tire.R
      w.position.y = restY - dy
      if (this.car!.suspGroups[idx]) this.car!.suspGroups[idx].position.y = -dy * 0.6
    })
    this.car.root.position.y = dy
    this.car.root.updateMatrixWorld(true)
    this.car.paint.userData.uniforms.uCarInv.value.copy(this.car.root.matrixWorld).invert()
  }

  async loadCar(spec: CarSpec) {
    const tk = ++this.token
    this.cb.onLoading?.(true)
    await preloadWrapArts()
    await new Promise((r) => setTimeout(r, 30))
    if (this.car) {
      this.scene.remove(this.car.root)
      this.car.dispose()
      this.car = null
    }
    const built = buildCar(spec)
    if (tk !== this.token) {
      built.dispose()
      return
    }
    this.car = built
    this.scene.add(built.root)
    built.root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = m.castShadow && !(m.material as THREE.Material)?.transparent
        m.receiveShadow = true
      }
    })
    this.contact.scale.set(built.dims.length + 0.5, built.dims.width + 0.35, 1)
    this.contact.position.x = 0.0
    this.setXray(this.xray)
    this.setCutaway(this.cutaway)
    this.applyWet()
    this.cb.onBuilt?.(built)
    this.cb.onLoading?.(false)
    if (this.drive.active) {
      this.drive.start(built)
    } else {
      this.setView('front34', true)
    }
  }

  setView(v: ViewId, instant = false) {
    const car = this.car
    if (!car) return
    const s = car.spec
    const L = car.dims.length
    const xF = s.wb / 2 + s.ovF
    const xR = -(s.wb / 2 + s.ovR)
    let pos = new THREE.Vector3()
    let tgt = new THREE.Vector3(0, 0.62, 0)
    let fov = 36
    this.floor.visible = true
    this.contact.visible = true
    let cut = false
    switch (v) {
      case 'front': pos.set(xF + 6.2, 1.0, 0.0); fov = 30; break
      case 'rear': pos.set(xR - 6.2, 1.0, 0.0); fov = 30; break
      case 'left': pos.set(0, 0.95, -6.8); fov = 30; break
      case 'right': pos.set(0, 0.95, 6.8); fov = 30; break
      case 'top': pos.set(0.001, 9.0, 0.001); fov = 30; break
      case 'bottom': pos.set(0.001, -7.5, 0.001); fov = 34; tgt.set(0, 0.1, 0); this.floor.visible = false; this.contact.visible = false; break
      case 'front34': pos.set(xF + L * 0.5 + 0.5, 1.45, L * 0.62); break
      case 'rear34': pos.set(xR - L * 0.5 - 0.3, 1.5, -L * 0.62); break
      default: {
        const a = car.anchors[v]
        pos.set(...a.pos)
        tgt.set(...a.target)
        fov = v === 'interior' ? 68 : v === 'interiorTop' ? 50 : 40
        if (v === 'interiorTop') cut = true
        if (v === 'material') fov = 32
      }
    }
    if (cut && !this.cutaway) {
      this.setCutaway(true)
      this.autoCut = true
    } else if (!cut && this.autoCut) {
      this.setCutaway(false)
      this.autoCut = false
    }
    this.camera.fov = fov
    this.camera.near = v === 'interior' ? 0.04 : 0.08
    this.camera.updateProjectionMatrix()
    if (instant) {
      this.camera.position.copy(pos)
      this.controls.target.copy(tgt)
      this.tween = null
    } else {
      this.tween = { t: 0, fromP: this.camera.position.clone(), toP: pos.clone(), fromT: this.controls.target.clone(), toT: tgt.clone() }
    }
  }

  exportGLB(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.car) return reject(new Error('no car'))
      const ex = new GLTFExporter()
      ex.parse(this.car.root, (res) => resolve(new Blob([res as ArrayBuffer], { type: 'model/gltf-binary' })), reject, { binary: true, onlyVisible: false, maxTextureSize: 2048 })
    })
  }

  snapshot() {
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement.toDataURL('image/png')
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    if (this.paused) return
    const dt = Math.min(0.05, this.clock.getDelta())
    if (this.drive.active && this.car) {
      const tel = this.drive.update(dt, this.car, this.camera, this.key, this.contact)
      this.cb.onTelemetry?.(tel)
    } else {
      if (this.tween) {
        this.tween.t = Math.min(1, this.tween.t + dt / 1.1)
        const e = this.tween.t < 0.5 ? 4 * this.tween.t ** 3 : 1 - Math.pow(-2 * this.tween.t + 2, 3) / 2
        this.camera.position.lerpVectors(this.tween.fromP, this.tween.toP, e)
        this.controls.target.lerpVectors(this.tween.fromT, this.tween.toT, e)
        if (this.tween.t >= 1) this.tween = null
      }
      this.controls.autoRotate = this.spin
      this.controls.update()
      if (this.car) {
        const w = this.car.wheels
        if (this.spinWheels) w.forEach((g) => (g.userData.spin.rotation.z -= (g.userData.side ?? 1) * dt * 6))
      }
    }
    if (this.rainOn) {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i += 2) {
        let y = p.getY(i) - dt * 14
        if (y < 0) y += 9
        p.setY(i, y)
        p.setY(i + 1, y + 0.35)
      }
      p.needsUpdate = true
      this.rain.position.set(this.camera.position.x * 0.0, 0, 0)
    }
    this.renderer.render(this.scene, this.camera)
  }
  spinWheels = false
  paused = false

  dispose() {
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.controls.dispose()
    this.renderer.dispose()
    this.host.removeChild(this.renderer.domElement)
  }
}
