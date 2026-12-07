import { updateLive } from './cockpitLive'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { buildCar, type BuiltCar } from './car'
import { preloadWrapForPattern } from './livery'
import { DriveController, type Telemetry } from './drive'
import type { CarSpec } from './specs'
import { canvas, groundTex } from './tex'
import type { TireFlexUniforms } from './wheel'
import { BuiltCarCache, optimizeCarShadows, StudioPerfGovernor } from './optimizer'

export type EnvId = 'studio' | 'white' | 'desert' | 'overcast' | 'sun' | 'forest' | 'garage' | 'rain'
export type ViewId =
  | 'front' | 'rear' | 'left' | 'right' | 'top' | 'bottom' | 'front34' | 'rear34'
  | 'interior' | 'interiorTop' | 'headlight' | 'glass' | 'wheel' | 'exhaust' | 'material'

export const ENVS: { id: EnvId; label: string }[] = [
  { id: 'studio', label: 'Estúdio' },
  { id: 'white', label: 'Fundo branco' },
  { id: 'desert', label: 'Deserto' },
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
  ground: 'studio' | 'gravel' | 'forest' | 'concrete' | 'asphalt' | 'sand'
  groundColor: number
  groundRough: number
  envInt: number
}

const DEFS: Record<EnvId, EnvDef> = {
  studio: { bg: 0x161922, fog: [18, 44], exposure: 0.96, key: { color: 0xfffaf2, i: 2.35, pos: [5.2, 8.8, 4.6] }, hemi: [0xd8e4ff, 0x181b22, 0.3], ground: 'studio', groundColor: 0x222732, groundRough: 0.32, envInt: 1.0 },
  white: { bg: 0xf3f4f6, fog: null, exposure: 0.98, key: { color: 0xffffff, i: 2.4, pos: [5.2, 8.8, 4.6] }, hemi: [0xffffff, 0xcfd2d8, 0.42], ground: 'studio', groundColor: 0xe6e8ec, groundRough: 0.5, envInt: 1.0 },
  desert: { bg: 0xe9c79a, fog: [26, 90], exposure: 0.96, key: { color: 0xffe6bf, i: 3.3, pos: [-7, 7, 6] }, hemi: [0xcfe0f5, 0x9c6b3c, 0.36], ground: 'sand', groundColor: 0xffffff, groundRough: 0.98, envInt: 1.0 },
  overcast: { bg: 0x8e99a6, fog: [14, 42], exposure: 0.92, key: { color: 0xe4ecf5, i: 1.3, pos: [3.5, 10, 2.5] }, hemi: [0xe8eef5, 0x3b3e42, 0.36], ground: 'asphalt', groundColor: 0xd0d4da, groundRough: 0.72, envInt: 1.0 },
  sun: { bg: 0x8eb8e5, fog: [18, 60], exposure: 0.95, key: { color: 0xfff0d4, i: 3.2, pos: [-6, 7.5, 5] }, hemi: [0xbfdcff, 0x5c4f3b, 0.32], ground: 'gravel', groundColor: 0xffffff, groundRough: 0.92, envInt: 1.0 },
  forest: { bg: 0x526b49, fog: [8, 32], exposure: 0.94, key: { color: 0xe8f4cc, i: 2.0, pos: [-4, 8, 3] }, hemi: [0x9fc088, 0x261e16, 0.4], ground: 'forest', groundColor: 0xffffff, groundRough: 0.95, envInt: 1.02 },
  garage: { bg: 0x0e1014, fog: [10, 30], exposure: 1.0, key: { color: 0xfff4e2, i: 2.3, pos: [1.8, 6.2, 1.6] }, hemi: [0xd2dceb, 0x14161a, 0.2], ground: 'concrete', groundColor: 0x8a8e96, groundRough: 0.44, envInt: 1.02 },
  rain: { bg: 0x4f5864, fog: [7, 28], exposure: 0.92, key: { color: 0xcfdbe8, i: 1.15, pos: [2.5, 9, 3.5] }, hemi: [0xc8d4e2, 0x1e2228, 0.36], ground: 'asphalt', groundColor: 0x767c86, groundRough: 0.12, envInt: 1.0 },
}

function envScene(id: EnvId): THREE.Scene {
  const sc = new THREE.Scene()
  const mk = (top: number[], hor: number[], bot: number[]) => {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { top: { value: new THREE.Vector3(...top) }, hor: { value: new THREE.Vector3(...hor) }, bot: { value: new THREE.Vector3(...bot) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 hor; uniform vec3 bot; void main(){ float h=vP.y; vec3 c = h>0.0 ? mix(hor, top, pow(h,0.55)) : mix(hor, bot, pow(-h,0.45)); gl_FragColor=vec4(c,1.0);} ',
    })
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), mat))
  }
  const panel = (w: number, h: number, i: number, pos: [number, number, number], col = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col[0] * i, col[1] * i, col[2] * i), side: THREE.DoubleSide }))
    m.position.set(...pos)
    m.lookAt(0, 0, 0)
    sc.add(m)
  }
  if (id === 'white') {
    mk([0.92, 0.93, 0.95], [0.98, 0.98, 0.99], [0.8, 0.8, 0.82])
    panel(34, 4.2, 5.0, [0, 26, 0], [1, 1, 1])
    panel(30, 2.2, 3.4, [0, 5.2, 26], [1, 1, 1])
    panel(30, 2.2, 3.4, [0, 5.2, -26], [1, 1, 1])
  } else if (id === 'desert') {
    mk([0.38, 0.6, 0.92], [0.98, 0.84, 0.64], [0.55, 0.38, 0.22])
    const sun = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(190, 160, 110) }))
    sun.position.set(-26, 26, 22)
    sc.add(sun)
  } else if (id === 'studio') {
    // Controlled dark-room showroom cyclorama + crisp non-clipping softbox ribbons (razor-sharp reflections, zero glare wash!)
    mk([0.05, 0.06, 0.085], [0.14, 0.16, 0.21], [0.03, 0.035, 0.045])
    panel(34, 4.2, 6.8, [0, 26, 0], [0.98, 0.99, 1.0])
    panel(32, 1.65, 8.5, [0, 19.5, 10.5], [1.0, 0.98, 0.95])
    panel(32, 1.65, 8.2, [0, 19.5, -10.5], [0.9, 0.96, 1.0])
    panel(30, 2.2, 5.2, [0, 5.2, 26], [1.0, 0.99, 0.97])
    panel(30, 2.2, 5.0, [0, 5.2, -26], [0.92, 0.96, 1.0])
    panel(4.5, 20, 6.0, [-25, 10, 11], [0.88, 0.95, 1.0])
    panel(4.5, 20, 5.8, [25, 10, -11], [1.0, 0.97, 0.92])
    panel(28, 1.5, 4.5, [27, 4.2, 0], [1.0, 0.98, 0.95])
    panel(28, 1.5, 4.2, [-27, 4.2, 0], [0.9, 0.95, 1.0])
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
  const c = canvas(512, 256)
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(256, 128, 18, 256, 128, 248)
  gr.addColorStop(0, 'rgba(0,0,0,0.96)')
  gr.addColorStop(0.45, 'rgba(0,0,0,0.82)')
  gr.addColorStop(0.75, 'rgba(0,0,0,0.34)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.save()
  g.scale(1, 0.5)
  g.fillStyle = gr
  g.fillRect(0, 0, 512, 512)
  g.restore()
  return new THREE.CanvasTexture(c)
}

function tirePatchShadowTex() {
  const c = canvas(128, 128)
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62)
  gr.addColorStop(0, 'rgba(0,0,0,0.98)')
  gr.addColorStop(0.55, 'rgba(0,0,0,0.72)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export interface ViewerCallbacks {
  onLoading?: (b: boolean) => void
  onBuilt?: (c: BuiltCar) => void
  onTelemetry?: (t: Telemetry | null) => void
  onEngineChange?: (on: boolean) => void
}

export class Viewer {
  renderer: THREE.WebGLRenderer
  composer: EffectComposer
  gtaoPass: GTAOPass
  smaaPass: SMAAPass
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  drive: DriveController
  car: BuiltCar | null = null
  env: EnvId = 'studio'
  floor: THREE.Mesh
  contact: THREE.Mesh
  tireShadows: THREE.Mesh[] = []
  key: THREE.DirectionalLight
  rim: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  rain: THREE.LineSegments
  rainOn = false
  wet = false
  xray = false
  cutaway = false
  autoCut = false
  spin = false
  engineOn = false
  private currentView: ViewId = 'front34'
  private studioRpm = 950
  private studioRevTimer = 0
  private studioLightLevel = 0
  private suspOffset = 0
  private pmrem: THREE.PMREMGenerator
  private envCache = new Map<EnvId, THREE.Texture>()
  private carCache = new BuiltCarCache(5)
  private perf = new StudioPerfGovernor()
  private lastDpr = 0
  private lastAoScale = 1
  private tween: { t: number; fromP: THREE.Vector3; toP: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3 } | null = null
  private raf = 0
  private ro: ResizeObserver
  private clock = new THREE.Clock()
  private token = 0
  private onControlChange = () => this.perf.notifyInteraction(performance.now())
  private onTexLoad = () => this.perf.markDirty(false)

  constructor(private host: HTMLElement, private cb: ViewerCallbacks = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    const initDpr = Math.min(window.devicePixelRatio, 2)
    this.lastDpr = initDpr
    this.renderer.setPixelRatio(initDpr)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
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
    this.controls.addEventListener('change', this.onControlChange)
    this.controls.addEventListener('start', this.onControlChange)
    window.addEventListener('rally:texload', this.onTexLoad)
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.drive = new DriveController(this.scene)

    // Cinematic Post-Processing Pipeline: Render -> Ground-Truth Ambient Occlusion (Hero Still 1:1 / Motion 0.55x) -> ACES Output -> SMAA
    const initW = Math.max(1, host.clientWidth || 1280)
    const initH = Math.max(1, host.clientHeight || 720)
    const rt = new THREE.WebGLRenderTarget(Math.round(initW * initDpr), Math.round(initH * initDpr), {
      type: THREE.HalfFloatType,
    })
    this.composer = new EffectComposer(this.renderer, rt)
    this.composer.setPixelRatio(initDpr)
    this.composer.addPass(new RenderPass(this.scene, this.camera))

    this.gtaoPass = new GTAOPass(this.scene, this.camera, Math.round(initW * initDpr), Math.round(initH * initDpr))
    this.gtaoPass.output = GTAOPass.OUTPUT.Default
    this.gtaoPass.blendIntensity = 0.88
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.38,
      distanceExponent: 1.4,
      thickness: 0.85,
      scale: 1.15,
      samples: 16,
      distanceFallOff: 1.0,
      screenSpaceRadius: false,
    })
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 4,
      radiusExponent: 1,
      rings: 2,
      samples: 16,
    })
    this.composer.addPass(this.gtaoPass)
    this.composer.addPass(new OutputPass())
    this.smaaPass = new SMAAPass()
    this.composer.addPass(this.smaaPass)

    this.key = new THREE.DirectionalLight(0xffffff, 2.8)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(4096, 4096)
    const sc = this.key.shadow.camera
    sc.left = -3.6
    sc.right = 3.6
    sc.top = 3.6
    sc.bottom = -3.6
    sc.near = 1
    sc.far = 30
    this.key.shadow.bias = -0.00018
    this.key.shadow.normalBias = 0.018
    this.key.shadow.radius = 2.8
    this.scene.add(this.key, this.key.target)

    // Cinematic cool rim / backlight to sculpt widebody shoulders, spoilers & cabin edges
    this.rim = new THREE.DirectionalLight(0xc8deff, 1.15)
    this.rim.position.set(-6.5, 5.2, -5.5)
    this.scene.add(this.rim)

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222630, 0.28)
    this.scene.add(this.hemi)

    this.floor = new THREE.Mesh(
      new THREE.CircleGeometry(26, 72),
      new THREE.MeshStandardMaterial({ color: 0x1f232c, roughness: 0.26, metalness: 0.06, transparent: true, alphaMap: radialAlpha(), depthWrite: true }),
    )
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.floor.name = 'Floor'
    this.scene.add(this.floor)

    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: contactShadowTex(), transparent: true, depthWrite: false, opacity: 0.92 }))
    this.contact.rotation.x = -Math.PI / 2
    this.contact.position.y = 0.0025
    this.contact.renderOrder = 1
    this.scene.add(this.contact)

    const patchTex = tirePatchShadowTex()
    for (let i = 0; i < 4; i++) {
      const ts = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.42),
        new THREE.MeshBasicMaterial({ map: patchTex, transparent: true, depthWrite: false, opacity: 0.9 }),
      )
      ts.rotation.x = -Math.PI / 2
      ts.position.y = 0.0032
      ts.renderOrder = 1
      this.scene.add(ts)
      this.tireShadows.push(ts)
    }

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

  setUiOverlayOpen(open: boolean) {
    this.perf.setUiOverlayOpen(open)
  }

  private applyPerfTier(force = false) {
    const w = this.host.clientWidth || 800
    const h = this.host.clientHeight || 600
    const targetDpr = this.perf.effectiveDpr(window.devicePixelRatio, this.drive.active)
    const dprChanged = Math.abs(targetDpr - this.lastDpr) > 0.04
    if (force || dprChanged) {
      this.lastDpr = targetDpr
      this.renderer.setPixelRatio(targetDpr)
      this.renderer.setSize(w, h, false)
      this.composer.setPixelRatio(targetDpr)
      this.composer.setSize(w, h)
    }
    const aoScale = this.perf.tier === 'hero' && !this.drive.active ? 1.0 : 0.55
    if (force || dprChanged || Math.abs(aoScale - this.lastAoScale) > 0.01) {
      this.lastAoScale = aoScale
      const aoW = Math.max(2, Math.round(w * targetDpr * aoScale))
      const aoH = Math.max(2, Math.round(h * targetDpr * aoScale))
      this.gtaoPass.setSize(aoW, aoH)
    }
  }

  resize() {
    const w = this.host.clientWidth || 800
    const h = this.host.clientHeight || 600
    const dpr = this.perf.effectiveDpr(window.devicePixelRatio, this.drive.active)
    this.lastDpr = dpr
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(dpr)
    this.composer.setSize(w, h)
    const aoScale = this.perf.tier === 'hero' && !this.drive.active ? 1.0 : 0.55
    this.lastAoScale = aoScale
    this.gtaoPass.setSize(Math.max(2, Math.round(w * dpr * aoScale)), Math.max(2, Math.round(h * dpr * aoScale)))
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.perf.markDirty(false)
  }

  setEnv(id: EnvId) {
    this.env = id
    const d = DEFS[id]
    let tex = this.envCache.get(id)
    if (!tex) {
      const es = envScene(id)
      tex = this.pmrem.fromScene(es, 0.015).texture
      es.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
      })
      this.envCache.set(id, tex)
    }
    this.scene.environment = tex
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
    fm.map = d.ground === 'studio' ? null : groundTex(d.ground, d.ground === 'sand' ? 28 : 16)
    fm.color.setHex(d.groundColor)
    fm.roughness = d.groundRough
    fm.metalness = 0.0
    fm.envMapIntensity = id === 'rain' ? 1.4 : 0.7
    fm.needsUpdate = true
    fm.alphaMap = d.ground === 'studio' ? radialAlpha() : null
    fm.transparent = d.ground === 'studio'
    this.rainOn = id === 'rain'
    this.rain.visible = this.rainOn
    this.applyWet()
    this.perf.markShadowDirty()
  }

  setWet(v: boolean) {
    this.wet = v
    this.applyWet()
    this.perf.markDirty(false)
  }
  private applyWet() {
    const on = this.wet || this.env === 'rain'
    if (this.car) this.car.paint.userData.uniforms.uWet.value = on ? 1 : 0
    if (this.car) {
      this.car.mats.paint.clearcoatRoughness = on ? 0.004 : 0.009
      this.car.mats.rubber.roughness = on ? 0.62 : 0.82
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
    optimizeCarShadows(this.car.root)
    this.perf.markShadowDirty()
  }

  setCutaway(v: boolean) {
    this.cutaway = v
    if (this.car) this.car.greenhouse.visible = !v
    this.perf.markShadowDirty()
  }

  /** Detects whether the viewer camera is physically inside the car cabin (smoothly switches interior/exterior audio!) */
  private isCameraInsideCabin(): boolean {
    if (!this.car) return false
    if (this.currentView === 'interior') return true
    const s = this.car.spec
    const p = this.camera.position
    return (
      p.x < s.xa + 0.12 &&
      p.x > s.xd - 0.12 &&
      p.y > s.y0 + 0.1 &&
      p.y < s.yr + 0.05 &&
      Math.abs(p.z) < s.hwMid * 0.85
    )
  }

  /** Starts or stops the rally car engine in Studio Mode — fires real ignition sound & turns headlights + beams ON! */
  setEngineOn(on: boolean) {
    if (this.drive.active) return
    if (on === this.engineOn) return
    this.engineOn = on
    this.studioRpm = 1050
    this.studioRevTimer = 0
    if (on) {
      if (this.car) this.drive.audio.setEngineProfile(this.car.spec.id)
      this.drive.audio.startEngine(this.isCameraInsideCabin() ? 1 : 0)
    } else {
      this.drive.audio.stopEngine()
      if (this.car) {
        this.car.setEngineLights(0, false)
        const leds = this.car.interior.userData.shiftLeds as { mat: THREE.MeshStandardMaterial; t: number }[] | undefined
        leds?.forEach((l) => (l.mat.emissiveIntensity = 0.08))
        updateLive(this.car.interior, { rpm: 0, speed: 0, gear: 'N', boost: 0, throttle: 0, brake: false, running: false }, 0, true)
      }
    }
    this.perf.markDirty(false)
    this.cb.onEngineChange?.(on)
  }

  /** Aggressive neutral throttle blip in Studio Mode: real rev bark + turbo BOV flutter + anti-lag pop! */
  revEngine() {
    if (this.drive.active) return
    if (!this.engineOn) this.setEngineOn(true)
    this.studioRevTimer = 1.05
    this.drive.audio.triggerBlip(1.0)
    this.perf.markDirty(false)
    setTimeout(() => {
      if (this.engineOn && !this.drive.active) {
        this.drive.audio.triggerBov(1.35)
        this.drive.audio.triggerEstralo(0.95)
      }
    }, 640)
  }

  setDriving(on: boolean) {
    if (on === this.drive.active) return
    if (on) {
      this.tween = null
      this.spin = false
      this.engineOn = true
      this.cb.onEngineChange?.(true)
      this.controls.enabled = false
      this.floor.visible = false
      this.tireShadows.forEach((t) => (t.visible = false))
      this.camera.far = 420
      this.camera.updateProjectionMatrix()
      this.drive.start(this.car)
      this.setEnv(this.env)
    } else {
      this.drive.stop(this.car)
      this.engineOn = false
      this.studioLightLevel = 0
      this.cb.onEngineChange?.(false)
      this.controls.enabled = true
      this.floor.visible = true
      this.contact.visible = true
      this.contact.position.set(0, 0.0025, 0)
      this.contact.rotation.set(-Math.PI / 2, 0, 0)
      this.camera.far = 200
      this.setEnv(this.env)
      this.applyStudioStance()
      if (this.car) {
        updateLive(this.car.interior, { rpm: 0, speed: 0, gear: 'N', boost: 0, throttle: 0, brake: false, running: false }, 0, true)
      }
      this.setView('front34', true)
      this.cb.onTelemetry?.(null)
    }
    this.perf.markShadowDirty()
  }

  /** Applies realistic curb-weight pneumatic tire squish + suspension offset in Studio mode */
  private applyStudioStance() {
    if (!this.car || this.drive.active) return
    const s = this.car.spec
    const sidewallH = Math.max(0.06, s.tire.R - s.tire.rim)
    const baseSquish = THREE.MathUtils.clamp((s.dyn.mass / 1300) * sidewallH * 0.165, 0.014, 0.025)
    const dy = THREE.MathUtils.clamp(this.suspOffset, -0.055, 0.075)
    const deflect = THREE.MathUtils.clamp(baseSquish - dy * 0.24, 0.005, 0.036)
    const bodyY = dy - deflect * 0.9
    this.car.root.position.y = bodyY
    this.car.wheels.forEach((w, idx) => {
      const restY = w.userData.restY ?? s.tire.R
      const worldWheelY = restY - deflect * 0.9
      w.position.y = worldWheelY - bodyY
      if (this.car!.suspGroups[idx]) this.car!.suspGroups[idx].position.y = -dy * 0.6
      const flex = w.userData.tireFlex as TireFlexUniforms | undefined
      if (flex) {
        const axleBias = w.userData.isFront ? s.dyn.frontBias / 0.5 : (1 - s.dyn.frontBias) / 0.5
        flex.uDeflect.value = deflect * THREE.MathUtils.clamp(axleBias, 0.88, 1.14)
        flex.uSpinZ.value = w.userData.spin.rotation.z
      }
      if (this.tireShadows[idx]) {
        this.tireShadows[idx].position.set(w.position.x, 0.0032, w.position.z)
        this.tireShadows[idx].scale.set(s.tire.R * 1.65, s.tire.w * 2.1, 1)
      }
    })
    this.car.root.updateMatrixWorld(true)
    this.car.paint.userData.uniforms.uCarInv.value.copy(this.car.root.matrixWorld).invert()
  }

  setSuspensionOffset(meters: number) {
    this.suspOffset = meters
    this.applyStudioStance()
    this.perf.markShadowDirty()
  }

  async loadCar(spec: CarSpec) {
    const tk = ++this.token
    const cached = this.carCache.get(spec.id)

    if (cached) {
      if (this.car && this.car !== cached) {
        this.car.setEngineLights(0, false)
        this.scene.remove(this.car.root)
      }
      this.car = cached
      this.suspOffset = 0
      this.scene.add(cached.root)
      optimizeCarShadows(cached.root)
      this.contact.scale.set(cached.dims.length + 0.55, cached.dims.width + 0.42, 1)
      this.contact.position.x = 0.0
      this.applyStudioStance()
      this.setXray(this.xray)
      this.setCutaway(this.cutaway)
      this.applyWet()
      this.drive.audio.setEngineProfile(cached.spec.id)
      if (this.engineOn && !this.drive.active) cached.setEngineLights(1, false)
      this.perf.markShadowDirty()
      this.cb.onBuilt?.(cached)
      this.cb.onLoading?.(false)
      if (this.drive.active) this.drive.start(cached)
      else this.setView('front34', true)
      return
    }

    this.cb.onLoading?.(true)
    await preloadWrapForPattern(spec.livery.pattern)
    // Yield cleanly so closing menu & spinner paint at 60fps before heavy synchronous mesh/CSG build
    await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 12)))
    if (tk !== this.token) return

    if (this.car) {
      this.car.setEngineLights(0, false)
      this.scene.remove(this.car.root)
      this.car = null
    }
    const built = buildCar(spec)
    if (tk !== this.token) {
      built.dispose()
      return
    }
    optimizeCarShadows(built.root)
    this.car = built
    this.carCache.set(spec.id, built, spec.id)
    this.suspOffset = 0
    this.scene.add(built.root)
    this.contact.scale.set(built.dims.length + 0.55, built.dims.width + 0.42, 1)
    this.contact.position.x = 0.0
    this.applyStudioStance()
    this.setXray(this.xray)
    this.setCutaway(this.cutaway)
    this.applyWet()
    this.drive.audio.setEngineProfile(built.spec.id)
    if (this.engineOn && !this.drive.active) {
      built.setEngineLights(1, false)
    }
    this.perf.markShadowDirty()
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
    this.currentView = v
    const s = car.spec
    const L = car.dims.length
    const xF = s.wb / 2 + s.ovF
    const xR = -(s.wb / 2 + s.ovR)
    let pos = new THREE.Vector3()
    let tgt = new THREE.Vector3(0, 0.62, 0)
    let fov = 36
    this.floor.visible = true
    this.contact.visible = true
    this.tireShadows.forEach((t) => (t.visible = true))
    let cut = false
    switch (v) {
      case 'front': pos.set(xF + 6.2, 1.0, 0.0); fov = 30; break
      case 'rear': pos.set(xR - 6.2, 1.0, 0.0); fov = 30; break
      case 'left': pos.set(0, 0.95, -6.8); fov = 30; break
      case 'right': pos.set(0, 0.95, 6.8); fov = 30; break
      case 'top': pos.set(0.001, 9.0, 0.001); fov = 30; break
      case 'bottom': pos.set(0.001, -7.5, 0.001); fov = 34; tgt.set(0, 0.1, 0); this.floor.visible = false; this.contact.visible = false; this.tireShadows.forEach((t) => (t.visible = false)); break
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
      this.perf.markDirty(false)
    } else {
      this.tween = { t: 0, fromP: this.camera.position.clone(), toP: pos.clone(), fromT: this.controls.target.clone(), toT: tgt.clone() }
      this.perf.notifyInteraction(performance.now())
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
    this.perf.tier = 'hero'
    this.applyPerfTier(true)
    if (this.perf.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true
      this.perf.shadowDirty = false
    }
    this.composer.render()
    return this.renderer.domElement.toDataURL('image/png')
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    if (this.paused) return
    const now = performance.now()
    const dt = Math.min(0.05, this.clock.getDelta())

    let cameraMoved = false
    if (this.drive.active && this.car) {
      const tel = this.drive.update(dt, this.car, this.camera, this.key, this.contact)
      this.cb.onTelemetry?.(tel)
      cameraMoved = true
    } else {
      if (this.tween) {
        this.tween.t = Math.min(1, this.tween.t + dt / 1.1)
        const e = this.tween.t < 0.5 ? 4 * this.tween.t ** 3 : 1 - Math.pow(-2 * this.tween.t + 2, 3) / 2
        this.camera.position.lerpVectors(this.tween.fromP, this.tween.toP, e)
        this.controls.target.lerpVectors(this.tween.fromT, this.tween.toT, e)
        if (this.tween.t >= 1) this.tween = null
        cameraMoved = true
      }
      this.controls.autoRotate = this.spin
      if (this.controls.update()) cameraMoved = true
      if (this.car) {
        const w = this.car.wheels
        if (this.spinWheels) {
          w.forEach((g) => {
            g.userData.spin.rotation.z -= (g.userData.side ?? 1) * dt * 6
            const flex = g.userData.tireFlex as TireFlexUniforms | undefined
            if (flex) flex.uSpinZ.value = g.userData.spin.rotation.z
          })
        }
        // Studio Mode live engine idle/rev audio (auto interior/exterior crossfade!) + dynamic headlights + xenon ignition flash!
        if (this.engineOn) {
          this.studioLightLevel = Math.min(1, this.studioLightLevel + dt * 2.2)
          const xenonPulse = this.studioLightLevel < 0.28 ? 1.0 + Math.sin((this.studioLightLevel / 0.28) * Math.PI) * 0.35 : 1.0
          this.car.setEngineLights(this.studioLightLevel * xenonPulse, false)
          if (this.studioRevTimer > 0) {
            this.studioRevTimer = Math.max(0, this.studioRevTimer - dt)
            const targetRpm = this.studioRevTimer > 0.45 ? 7300 : 1250
            this.studioRpm = THREE.MathUtils.lerp(this.studioRpm, targetRpm, 1 - Math.exp(-dt * 10))
          } else {
            this.studioRpm = THREE.MathUtils.lerp(this.studioRpm, 1120 + Math.sin(now * 0.012) * 55, 1 - Math.exp(-dt * 8))
          }
          const leds = this.car.interior.userData.shiftLeds as { mat: THREE.MeshStandardMaterial; t: number }[] | undefined
          if (leds) {
            const lit = THREE.MathUtils.clamp((this.studioRpm - 3200) / 4200, 0, 1)
            leds.forEach((l) => (l.mat.emissiveIntensity = lit >= l.t - 0.05 ? 3.2 : 0.14))
          }
          this.drive.audio.update({
            running: true,
            rpm: this.studioRpm,
            throttle: this.studioRevTimer > 0.45 ? 0.95 : 0.0,
            boost: this.studioRevTimer > 0.35 ? 1.45 : 0.0,
            nitro: false,
            speedKmh: 0,
            slip: 0,
            rough: 0,
            isGravelSurface: false,
            interior: this.isCameraInsideCabin() ? 1 : 0,
            braking: false,
            airborne: false,
          })
          updateLive(this.car.interior, { rpm: this.studioRpm, speed: 0, gear: 'N', boost: this.studioRevTimer > 0.35 ? 1.4 : 0, throttle: this.studioRevTimer > 0.45 ? 0.95 : 0, brake: false, running: true }, dt)
        } else if (this.studioLightLevel > 0) {
          this.studioLightLevel = Math.max(0, this.studioLightLevel - dt * 4.5)
          this.car.setEngineLights(this.studioLightLevel, false)
        }
      }
    }

    const decision = this.perf.evaluateFrame(now, {
      driving: this.drive.active,
      tweening: this.tween !== null,
      spin: this.spin,
      spinWheels: this.spinWheels,
      engineOn: this.engineOn,
      rainOn: this.rainOn,
      hasWhip: Boolean(this.car?.updateWhip),
      cameraMoved,
      lightFading: this.studioLightLevel > 0 && !this.engineOn,
    })

    if (!this.drive.active && this.car?.updateWhip && decision.shouldTickWhip) {
      this.car.updateWhip(dt, {
        vx: this.spinWheels ? 16 : 0,
        vz: 0,
        ax: this.studioRevTimer > 0.45 ? 4.5 : 0,
        ay: 0,
        heaveVel: 0,
        rpm: this.engineOn ? this.studioRpm : 0,
        engineOn: this.engineOn,
        time: now * 0.001,
      })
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
      this.rain.position.set(0, 0, 0)
    }

    if (!decision.shouldRender) return

    this.applyPerfTier(decision.tierChanged)
    if (this.perf.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true
      this.perf.shadowDirty = false
    }
    const t0 = performance.now()
    this.composer.render()
    this.perf.recordFrameTime(performance.now() - t0, this.perf.tier === 'motion' || this.drive.active)
  }
  spinWheels = false
  paused = false

  dispose() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('rally:texload', this.onTexLoad)
    this.controls.removeEventListener('change', this.onControlChange)
    this.controls.removeEventListener('start', this.onControlChange)
    this.drive.audio.dispose()
    this.carCache.disposeAll()
    this.car = null
    this.envCache.forEach((t) => t.dispose())
    this.envCache.clear()
    this.pmrem.dispose()
    this.ro.disconnect()
    this.controls.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    this.host.removeChild(this.renderer.domElement)
  }
}
