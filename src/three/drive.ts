import * as THREE from 'three'
import type { BuiltCar } from './car'
import { groundTex } from './tex'
import { decalBanner } from './ext'
import type { TireFlexUniforms } from './wheel'

/** Procedural WebAudio WRC Rally1 Engine, Turbo Spool, Nitro Jet & Explosive Anti-Lag Crackle ('Estralo') Synth */
class RallyAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private osc1: OscillatorNode | null = null
  private osc2: OscillatorNode | null = null
  private engGain: GainNode | null = null
  private engFilter: BiquadFilterNode | null = null
  private turboOsc: OscillatorNode | null = null
  private turboGain: GainNode | null = null
  private nitroGain: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  private clipCurve: Float32Array<ArrayBuffer> | null = null

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        if (!AC) return
        const ctx = new AC()
        this.ctx = ctx
        const master = ctx.createGain()
        master.gain.value = 0.28
        master.connect(ctx.destination)
        this.master = master

        // Reusable 1.2s white-noise buffer + soft-clip overdrive curve for gunshot ALS pops & nitro jet
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate)
        const ch = buf.getChannelData(0)
        for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1
        this.noiseBuf = buf

        const curve = new Float32Array(new ArrayBuffer(256 * 4))
        for (let i = 0; i < 256; i++) {
          const x = (i / 128) - 1
          curve[i] = Math.tanh(x * 4.5)
        }
        this.clipCurve = curve

        // 1.6L Turbo WRC Rally1 4-Cylinder Engine Note
        const engFilter = ctx.createBiquadFilter()
        engFilter.type = 'lowpass'
        engFilter.frequency.value = 320
        engFilter.Q.value = 2.4
        const engGain = ctx.createGain()
        engGain.gain.value = 0.0
        engFilter.connect(engGain)
        engGain.connect(master)

        const osc1 = ctx.createOscillator()
        osc1.type = 'sawtooth'
        osc1.frequency.value = 55
        const osc2 = ctx.createOscillator()
        osc2.type = 'square'
        osc2.frequency.value = 27.5
        const g2 = ctx.createGain()
        g2.gain.value = 0.45
        osc1.connect(engFilter)
        osc2.connect(g2)
        g2.connect(engFilter)
        osc1.start()
        osc2.start()
        this.osc1 = osc1
        this.osc2 = osc2
        this.engFilter = engFilter
        this.engGain = engGain

        // Garrett WRC Turbocharger Compressor Whistle
        const turboOsc = ctx.createOscillator()
        turboOsc.type = 'sine'
        turboOsc.frequency.value = 2200
        const turboGain = ctx.createGain()
        turboGain.gain.value = 0.0
        turboOsc.connect(turboGain)
        turboGain.connect(master)
        turboOsc.start()
        this.turboOsc = turboOsc
        this.turboGain = turboGain

        // Pressurized Nitro / Anti-Lag Jet Roar Loop
        const nSrc = ctx.createBufferSource()
        nSrc.buffer = buf
        nSrc.loop = true
        const nFilt = ctx.createBiquadFilter()
        nFilt.type = 'bandpass'
        nFilt.frequency.value = 580
        nFilt.Q.value = 0.75
        const nitroGain = ctx.createGain()
        nitroGain.gain.value = 0.0
        nSrc.connect(nFilt)
        nFilt.connect(nitroGain)
        nitroGain.connect(master)
        nSrc.start()
        this.nitroGain = nitroGain
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
    } catch {
      // Ignore audio policy restrictions gracefully
    }
  }

  update(rpm: number, throttle: number, boost: number, nitro: boolean) {
    if (!this.ctx || !this.engGain || !this.osc1 || !this.osc2 || !this.engFilter || !this.turboOsc || !this.turboGain || !this.nitroGain) return
    try {
      const t = this.ctx.currentTime
      const f0 = Math.max(36, (rpm / 60) * 2) // 4-cylinder firing frequency
      this.osc1.frequency.setTargetAtTime(f0, t, 0.025)
      this.osc2.frequency.setTargetAtTime(f0 * 0.502, t, 0.025)
      this.engFilter.frequency.setTargetAtTime(220 + (rpm / 8200) * 1450 + throttle * 520, t, 0.03)
      this.engGain.gain.setTargetAtTime(0.08 + throttle * 0.14 + (rpm / 8200) * 0.08, t, 0.04)

      const bNorm = Math.max(0, boost / 2.2)
      this.turboOsc.frequency.setTargetAtTime(1900 + bNorm * 3400, t, 0.04)
      this.turboGain.gain.setTargetAtTime(bNorm * 0.028, t, 0.05)
      this.nitroGain.gain.setTargetAtTime(nitro ? 0.24 : 0.0, t, 0.035)
    } catch {
      // no-op
    }
  }

  /** Fires an explosive WRC Anti-Lag gunshot backfire ('estralo'): sharp metallic crack + deep cannon thump! */
  triggerEstralo(strength = 1) {
    if (!this.ctx || !this.master || !this.noiseBuf || !this.clipCurve || this.ctx.state !== 'running') return
    try {
      const ctx = this.ctx
      const now = ctx.currentTime
      const amp = Math.min(1.35, Math.max(0.35, strength))

      // 1) High-SPL Exhaust Nozzle Crack (overdriven bandpass transient)
      const nSrc = ctx.createBufferSource()
      nSrc.buffer = this.noiseBuf
      nSrc.playbackRate.value = 0.85 + Math.random() * 0.5
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1200 + Math.random() * 1300, now)
      bp.Q.value = 1.15
      const shaper = ctx.createWaveShaper()
      shaper.curve = this.clipCurve
      const cGain = ctx.createGain()
      cGain.gain.setValueAtTime(0.001, now)
      cGain.gain.linearRampToValueAtTime(0.62 * amp, now + 0.002)
      cGain.gain.exponentialRampToValueAtTime(0.002, now + 0.055 + Math.random() * 0.035)
      nSrc.connect(bp)
      bp.connect(shaper)
      shaper.connect(cGain)
      cGain.connect(this.master)
      nSrc.start(now, Math.random() * 0.6, 0.11)

      // 2) Hollow Titanium Pipe Cannon Thump (150 Hz -> 42 Hz pressure wave)
      const thump = ctx.createOscillator()
      thump.type = 'triangle'
      thump.frequency.setValueAtTime(140 + Math.random() * 45, now)
      thump.frequency.exponentialRampToValueAtTime(38, now + 0.075)
      const tGain = ctx.createGain()
      tGain.gain.setValueAtTime(0.55 * amp, now)
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085)
      thump.connect(tGain)
      tGain.connect(this.master)
      thump.start(now)
      thump.stop(now + 0.09)
    } catch {
      // no-op
    }
  }

  silence() {
    if (!this.ctx) return
    try {
      const t = this.ctx.currentTime
      this.engGain?.gain.setTargetAtTime(0, t, 0.03)
      this.turboGain?.gain.setTargetAtTime(0, t, 0.03)
      this.nitroGain?.gain.setTargetAtTime(0, t, 0.02)
    } catch {
      // no-op
    }
  }
}

interface ExhaustPlume {
  group: THREE.Group
  tip: THREE.Object3D
  uTime: { value: number }
  uJet: { value: number }
  uPop: { value: number }
}

/** Builds a two-stage volumetric WRC Afterburner / Anti-Lag plume: blue Mach shock-diamond core + turbulent orange fireball! */
function buildAfterburnerPlume(): Omit<ExhaustPlume, 'tip'> {
  const group = new THREE.Group()
  group.name = 'WRC_AfterburnerPlume'
  const uTime = { value: 0 }
  const uJet = { value: 0 }
  const uPop = { value: 0 }

  // Stage 1: Stoichiometric High-Temp Blue-White Plasma Core + Supersonic Mach Shock Diamonds
  const coreGeo = new THREE.CylinderGeometry(0.014, 0.038, 0.42, 18, 12, true)
  coreGeo.rotateZ(-Math.PI / 2) // base (r=0.038) at x=0, tip (r=0.014) at +x!
  coreGeo.translate(0.22, 0, 0)
  const coreMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime, uJet, uPop },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uJet;
      uniform float uPop;
      varying vec2 vUv;
      void main() {
        float along = vUv.y; // 0 at exhaust mouth -> 1 at outer tip
        float pwr = clamp(uJet + uPop * 0.85, 0.0, 1.4);
        if (pwr < 0.01) discard;
        // Supersonic Mach shock-diamond standing pressure rings!
        float diamonds = pow(max(0.0, cos(along * 22.0 - uTime * 46.0)), 6.0) * (1.0 - along);
        float env = pow(1.0 - along, 1.45) * smoothstep(0.0, 0.08, along);
        vec3 throat = vec3(0.85, 1.55, 3.4);
        vec3 cobalt = vec3(0.12, 0.55, 2.6);
        vec3 col = mix(throat, cobalt, smoothstep(0.0, 0.55, along)) + throat * diamonds * 0.95;
        float alpha = clamp((env * 0.9 + diamonds * 0.5) * pwr, 0.0, 1.0);
        gl_FragColor = vec4(col * pwr, alpha);
      }
    `,
  })
  const coreMesh = new THREE.Mesh(coreGeo, coreMat)
  coreMesh.frustumCulled = false
  group.add(coreMesh)

  // Stage 2: Secondary Hydrocarbon Diffusion Orange/Gold Fireball & Turbulent Plume
  const plumeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime, uJet, uPop },
    vertexShader: `
      uniform float uTime;
      uniform float uPop;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float along = uv.y;
        float flutter = sin(along * 14.0 - uTime * 52.0) * 0.018 * along * (1.0 + uPop * 1.6);
        p.y += flutter;
        p.z += cos(along * 12.0 - uTime * 47.0) * 0.018 * along * (1.0 + uPop * 1.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uJet;
      uniform float uPop;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main() {
        float along = vUv.y;
        float pwr = clamp(uJet * 0.9 + uPop * 1.35, 0.0, 1.6);
        if (pwr < 0.01) discard;
        float n = vnoise(vec2(vUv.x * 9.0, along * 7.5 - uTime * 28.0)) * 0.65
                + vnoise(vec2(vUv.x * 19.0 + 3.1, along * 16.0 - uTime * 44.0)) * 0.35;
        float reach = clamp(0.48 + uJet * 0.45 + uPop * 0.48, 0.25, 1.0);
        // Start orange diffusion plume slightly further out (along > 0.18) so the blue Mach shock-diamond core at the nozzle stays 100% visible!
        float mask = smoothstep(0.14, 0.32, along) * (1.0 - smoothstep(reach * 0.48, reach, along + (n - 0.5) * 0.28));
        vec3 yellowHot = vec3(1.85, 1.25, 0.35);
        vec3 rallyOrange = vec3(1.75, 0.48, 0.04);
        vec3 deepCrimson = vec3(1.05, 0.09, 0.01);
        vec3 col = mix(yellowHot, rallyOrange, smoothstep(0.18, 0.52, along));
        col = mix(col, deepCrimson, smoothstep(0.52, 0.9, along));
        float alpha = clamp(mask * (0.42 + 0.58 * n) * pwr, 0.0, 0.92);
        gl_FragColor = vec4(col * (0.68 + 0.38 * uPop), alpha);
      }
    `,
  })

  const coneOuter = new THREE.CylinderGeometry(0.072, 0.036, 0.76, 18, 16, true)
  coneOuter.rotateZ(-Math.PI / 2)
  coneOuter.translate(0.41, 0, 0)
  const outerMesh = new THREE.Mesh(coneOuter, plumeMat)
  outerMesh.frustumCulled = false
  group.add(outerMesh)

  // Crossed longitudinal flame-tongue planes so profile from side/rear has ragged volumetric tongues
  const crossGeo = new THREE.PlaneGeometry(0.15, 0.78, 4, 14)
  crossGeo.rotateZ(-Math.PI / 2)
  crossGeo.translate(0.42, 0, 0)
  for (const rx of [0, Math.PI / 2]) {
    const fin = new THREE.Mesh(crossGeo, plumeMat)
    fin.rotation.x = rx
    fin.frustumCulled = false
    group.add(fin)
  }

  group.visible = false
  return { group, uTime, uJet, uPop }
}

export type DriveCam = 'chase' | 'low' | 'suspension' | 'cockpit'

export interface Telemetry {
  speedKmh: number
  rpm: number
  gear: string
  boost: number
  drifting: boolean
  airborne: boolean
  cam: DriveCam
}

interface ObstacleBump {
  x0: number
  x1: number
  z0: number
  z1: number
  kind: 'ramp' | 'washboard' | 'kerb'
  h: number
}

const CAMS: DriveCam[] = ['chase', 'low', 'suspension', 'cockpit']

export class DriveController {
  active = false
  track = new THREE.Group()
  camMode: DriveCam = 'chase'

  // Vehicle state
  pos = new THREE.Vector3(0, 0, 0)
  vy = 0
  yaw = 0
  yawRate = 0
  vxLocal = 0 // forward speed (m/s)
  vzLocal = 0 // lateral slip speed (m/s)
  steer = 0
  pitch = 0
  roll = 0
  rpm = 1100
  gear = 1
  boost = 0

  private keys = new Set<string>()
  private virtualKeys = new Set<string>()
  private obstacles: ObstacleBump[] = []
  private smokePool: { mesh: THREE.Mesh; life: number; max: number; vel: THREE.Vector3 }[] = []
  private smokeIdx = 0
  private camPos = new THREE.Vector3(-6.5, 1.85, 0)
  private camTgt = new THREE.Vector3(2, 0.8, 0)
  private camVel = new THREE.Vector3()
  private camYaw = 0
  private camRoll = 0
  private camKick = 0
  private camKickVel = 0
  private camFov = 50
  private clock = 0
  private prevCam: DriveCam = 'chase'

  // vehicle dynamics state (weight, load transfer, suspension of the body)
  axS = 0 // smoothed longitudinal acceleration (m/s², + = speeding up)
  ayS = 0 // smoothed lateral acceleration (m/s², + = towards the left)
  pitchVel = 0
  rollVel = 0
  heave = 0
  heaveVel = 0
  throttleS = 0
  brakeS = 0
  shiftTimer = 0
  wheelSpin = 0
  private prevBump = 0
  private rough = 0
  private plumes: ExhaustPlume[] = []
  private sparkPool: { mesh: THREE.Mesh; life: number; max: number; vel: THREE.Vector3 }[] = []
  private sparkIdx = 0
  private exhaustLight = new THREE.PointLight(0xff7720, 0, 5.5, 1.5)
  private audio = new RallyAudio()
  private flameTimer = 0
  private popBurst = 0
  private alsOverrunTimer = 0
  private nextPopCooldown = 0
  private prevThrottle = 0
  private prevGear = 1

  constructor(private scene: THREE.Scene) {
    this.track.name = 'Rally_ProvingGround'
    this.track.visible = false
    this.buildTrack()
    this.exhaustLight.castShadow = false
    this.track.add(this.exhaustLight)
    this.scene.add(this.track)
  }

  private buildTrack() {
    // 380m x 380m rally proving ground tarmac/gravel arena
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex('asphalt', 76),
      roughness: 0.78,
      metalness: 0.02,
    })
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(380, 380), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.002
    ground.receiveShadow = true
    this.track.add(ground)

    // Circuit asphalt lane markings (oval loop + straight test strip)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf2f2ee })
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xffc400 })
    for (const zLane of [-7.5, 7.5]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(220, 0.22), lineMat)
      strip.rotation.x = -Math.PI / 2
      strip.position.set(60, 0.004, zLane)
      this.track.add(strip)
    }
    for (let i = -8; i <= 26; i++) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.16), yellowMat)
      dash.rotation.x = -Math.PI / 2
      dash.position.set(i * 6.5, 0.004, 0)
      this.track.add(dash)
    }

    // Start / Finish WRC Gantry Arch at x = 8
    const gantry = new THREE.Group()
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, metalness: 0.7, roughness: 0.35 })
    for (const sz of [-8.2, 8.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat)
      post.position.set(8, 2.6, sz)
      post.castShadow = true
      gantry.add(post)
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 17.2), postMat)
    beam.position.set(8, 5.1, 0)
    beam.castShadow = true
    gantry.add(beam)
    for (const rotY of [-Math.PI / 2, Math.PI / 2]) {
      const ban = decalBanner(11.5, 0.82, 'RALLY·FORGE  STAGE', 'PISTA DE TESTE · SUSPENSÃO & DRIFT', '#0c0f16', '#ffffff', '#ffc400')
      ban.rotation.y = rotY
      ban.position.set(8 + (rotY > 0 ? 0.29 : -0.29), 5.1, 0)
      gantry.add(ban)
    }
    this.track.add(gantry)

    // 1) Tabletop Rally Jump Ramp straight ahead (x = 34..52, z = -2.4..2.4, height = 0.78m)
    const rampX0 = 34,
      rampX1 = 52,
      rampH = 0.78
    this.obstacles.push({ x0: rampX0, x1: rampX1, z0: -2.4, z1: 2.4, kind: 'ramp', h: rampH })
    const rampSh = new THREE.Shape()
    const rL = rampX1 - rampX0
    rampSh.moveTo(0, 0)
    rampSh.lineTo(rL * 0.38, rampH)
    rampSh.lineTo(rL * 0.62, rampH)
    rampSh.lineTo(rL, 0)
    rampSh.closePath()
    const rampGeo = new THREE.ExtrudeGeometry(rampSh, { depth: 4.8, bevelEnabled: false })
    rampGeo.translate(rampX0, 0, -2.4)
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.75, metalness: 0.2 })
    const rampMesh = new THREE.Mesh(rampGeo, rampMat)
    rampMesh.receiveShadow = true
    rampMesh.castShadow = true
    this.track.add(rampMesh)
    // Yellow/red chevron stripes on ramp sides
    const rampStripe = new THREE.Mesh(new THREE.BoxGeometry(rL * 0.24, 0.03, 4.84), new THREE.MeshBasicMaterial({ color: 0xffb800 }))
    rampStripe.position.set((rampX0 + rampX1) / 2, rampH + 0.005, 0)
    this.track.add(rampStripe)

    // 2) Suspension Washboard Test Strip ("Costelas") on right lane (x = 18..38, z = 3.6..6.8)
    this.obstacles.push({ x0: 18, x1: 38, z0: 3.6, z1: 6.8, kind: 'washboard', h: 0.085 })
    const bumpMat = new THREE.MeshStandardMaterial({ color: 0xd99b16, roughness: 0.6 })
    for (let bx = 18.5; bx <= 37.5; bx += 1.2) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 3.2, 16), bumpMat)
      cyl.rotation.x = Math.PI / 2
      cyl.position.set(bx, 0.0, 5.2)
      cyl.receiveShadow = true
      this.track.add(cyl)
    }

    // 3) FIA Red & White Rumble Kerb Strip on left lane (x = 16..40, z = -6.2..-4.4)
    this.obstacles.push({ x0: 16, x1: 40, z0: -6.2, z1: -4.4, kind: 'kerb', h: 0.055 })
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd41522, roughness: 0.65 })
    const whtMat = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.65 })
    for (let i = 0; i < 24; i++) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.055, 1.8), i % 2 === 0 ? redMat : whtMat)
      k.position.set(16.5 + i * 1.0, 0.0275, -5.3)
      k.receiveShadow = true
      this.track.add(k)
    }

    // 4) Slalom Rally Cones further ahead (x = 64..136)
    const coneGeo = new THREE.ConeGeometry(0.22, 0.58, 16)
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.5 })
    for (let i = 0; i < 7; i++) {
      const cx = 66 + i * 12
      const cz = (i % 2 === 0 ? 1 : -1) * 3.4
      const cone = new THREE.Mesh(coneGeo, coneMat)
      cone.position.set(cx, 0.29, cz)
      cone.castShadow = true
      this.track.add(cone)
    }

    // Tire smoke / gravel dust particle pool + incandescent anti-lag exhaust sparks
    const puffGeo = new THREE.SphereGeometry(0.22, 10, 8)
    for (let i = 0; i < 48; i++) {
      const pm = new THREE.MeshBasicMaterial({ color: 0xd8dce2, transparent: true, opacity: 0, depthWrite: false })
      const m = new THREE.Mesh(puffGeo, pm)
      m.visible = false
      this.track.add(m)
      this.smokePool.push({ mesh: m, life: 0, max: 1, vel: new THREE.Vector3() })
    }
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.016, 0.016)
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffd255,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    for (let i = 0; i < 40; i++) {
      const sm = new THREE.Mesh(sparkGeo, sparkMat)
      sm.visible = false
      this.track.add(sm)
      this.sparkPool.push({ mesh: sm, life: 0, max: 0.25, vel: new THREE.Vector3() })
    }
  }

  private groundHeight(x: number, z: number): number {
    let h = 0
    for (const ob of this.obstacles) {
      if (x < ob.x0 || x > ob.x1 || z < ob.z0 || z > ob.z1) continue
      if (ob.kind === 'ramp') {
        const t = (x - ob.x0) / (ob.x1 - ob.x0)
        if (t < 0.38) h = Math.max(h, (t / 0.38) * ob.h)
        else if (t <= 0.62) h = Math.max(h, ob.h)
        else h = Math.max(h, ((1 - t) / 0.38) * ob.h)
      } else if (ob.kind === 'washboard') {
        const phase = ((x - 18.5) / 1.2) * Math.PI
        h = Math.max(h, Math.max(0, Math.cos(phase * 2)) * ob.h)
      } else if (ob.kind === 'kerb') {
        const wave = 0.035 + 0.02 * Math.sin((x - ob.x0) * Math.PI * 2)
        h = Math.max(h, wave)
      }
    }
    return h
  }

  private isDown(...codes: string[]) {
    return codes.some((c) => this.keys.has(c) || this.virtualKeys.has(c))
  }

  setVirtualKey(code: string, down: boolean) {
    if (down) {
      this.audio.ensure()
      this.virtualKeys.add(code)
    } else {
      this.virtualKeys.delete(code)
    }
  }

  cycleCamera(): DriveCam {
    const idx = (CAMS.indexOf(this.camMode) + 1) % CAMS.length
    this.camMode = CAMS[idx]
    return this.camMode
  }

  resetCar(car: BuiltCar | null) {
    this.pos.set(0, 0, 0)
    this.vy = 0
    this.yaw = 0
    this.yawRate = 0
    this.vxLocal = 0
    this.vzLocal = 0
    this.steer = 0
    this.pitch = 0
    this.roll = 0
    this.rpm = 1100
    this.gear = 1
    this.camPos.set(-6.5, 1.85, 0)
    this.camTgt.set(2, 0.8, 0)
    this.camVel.set(0, 0, 0)
    this.camYaw = 0
    this.camRoll = 0
    this.camKick = 0
    this.camKickVel = 0
    this.axS = 0
    this.ayS = 0
    this.pitchVel = 0
    this.rollVel = 0
    this.heave = 0
    this.heaveVel = 0
    this.throttleS = 0
    this.brakeS = 0
    this.shiftTimer = 0
    this.wheelSpin = 0
    this.prevGear = 1
    if (car) this.syncResetVisuals(car)
  }

  private syncResetVisuals(car: BuiltCar) {
    car.root.position.set(0, 0, 0)
    car.root.rotation.set(0, 0, 0)
    car.root.updateMatrixWorld(true)
    car.paint.userData.uniforms.uCarInv.value.identity()
    car.wheels.forEach((w) => {
      w.position.y = w.userData.restY ?? car.spec.tire.R
      w.rotation.y = 0
    })
    car.suspGroups.forEach((sg) => (sg.position.y = 0))
    if (car.steeringWheel) car.steeringWheel.rotation.set(0, 0, -0.38)
    car.brakeMat.emissiveIntensity = 2.6
    car.reverseMat.emissiveIntensity = 0.45
  }

  private attachExhaustFlames(car: BuiltCar) {
    this.plumes.forEach((p) => p.group.parent?.remove(p.group))
    this.plumes = []
    car.root.traverse((o) => {
      if (o.name === 'Exhaust_Tip') {
        const built = buildAfterburnerPlume()
        o.add(built.group)
        this.plumes.push({ ...built, tip: o })
      }
    })
  }

  private spawnSparks(count: number, cY: number, sY: number) {
    if (this.plumes.length === 0) return
    const wp = new THREE.Vector3()
    for (let k = 0; k < count; k++) {
      const src = this.plumes[Math.floor(Math.random() * this.plumes.length)]
      src.tip.getWorldPosition(wp)
      const sp = this.sparkPool[this.sparkIdx]
      this.sparkIdx = (this.sparkIdx + 1) % this.sparkPool.length
      sp.life = 0.001
      sp.max = 0.16 + Math.random() * 0.18
      sp.mesh.position.copy(wp)
      sp.mesh.rotation.y = this.yaw + (Math.random() - 0.5) * 0.25
      sp.mesh.visible = true
      const jetSpeed = 16 + Math.random() * 14
      sp.vel.set(
        -cY * jetSpeed + (Math.random() - 0.5) * 3.2,
        0.6 + Math.random() * 2.4,
        sY * jetSpeed + (Math.random() - 0.5) * 3.2,
      )
    }
  }

  private fireAlsDetonation(strength: number, cY: number, sY: number) {
    this.popBurst = Math.max(this.popBurst, strength)
    this.flameTimer = Math.max(this.flameTimer, 0.095)
    this.audio.triggerEstralo(strength)
    this.spawnSparks(Math.round(3 + strength * 4), cY, sY)
  }

  start(car: BuiltCar | null) {
    this.active = true
    this.track.visible = true
    this.resetCar(car)
    if (car) this.attachExhaustFlames(car)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
  }

  stop(car: BuiltCar | null) {
    this.active = false
    this.track.visible = false
    this.keys.clear()
    this.virtualKeys.clear()
    this.plumes.forEach((p) => (p.group.visible = false))
    this.sparkPool.forEach((s) => (s.mesh.visible = false))
    this.exhaustLight.intensity = 0
    this.audio.silence()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    if (car) this.syncResetVisuals(car)
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.audio.ensure()
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
    this.keys.add(e.code)
    if (e.code === 'KeyC' && !e.repeat) this.cycleCamera()
    if (e.code === 'KeyR' && !e.repeat) {
      this.pos.set(0, 0, 0)
      this.vxLocal = 0
      this.vzLocal = 0
      this.yaw = 0
      this.yawRate = 0
      this.vy = 0
      this.camYaw = 0
      this.camVel.set(0, 0, 0)
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
  }

  private spawnSmoke(x: number, y: number, z: number, scale = 1) {
    const p = this.smokePool[this.smokeIdx]
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length
    p.life = 0.001
    p.max = 0.55 + Math.random() * 0.35
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.18, y + 0.08, z + (Math.random() - 0.5) * 0.18)
    p.mesh.scale.setScalar(0.35 * scale)
    p.mesh.visible = true
    p.vel.set((Math.random() - 0.5) * 1.2, 0.7 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2)
  }

  update(dt: number, car: BuiltCar, camera: THREE.PerspectiveCamera, keyLight: THREE.DirectionalLight, contact: THREE.Mesh): Telemetry {
    dt = Math.min(Math.max(dt, 1 / 240), 1 / 20)
    this.clock += dt
    const clamp = THREE.MathUtils.clamp
    const lerp = THREE.MathUtils.lerp
    const G = 9.81

    // ------------------------------------------------------------------ car character (weight, power, balance)
    const dyn = car.spec.dyn
    const m = dyn.mass
    const wb = car.spec.wb
    const aF = wb * (1 - dyn.frontBias) // CG -> front axle
    const bR = wb * dyn.frontBias // CG -> rear axle
    const Iz = m * (aF * bR + 0.28) // yaw inertia: heavier / longer cars are lazier to rotate
    const kind = car.spec.tire.kind
    const tyreK = kind === 'asphalt' ? 1 : kind === 'gravel' ? 0.86 : kind === 'mud' ? 0.8 : 0.7
    const mu = 1.2 * dyn.grip * tyreK
    const Bst = kind === 'asphalt' ? 18 : kind === 'gravel' ? 13 : 12
    const vTop = dyn.topKmh / 3.6
    const massF = clamp((m - 1000) / 900, 0, 1)

    // ------------------------------------------------------------------ inputs
    const throttle = this.isDown('KeyW', 'ArrowUp') ? 1 : 0
    const brakeIn = this.isDown('KeyS', 'ArrowDown') ? 1 : 0
    const left = this.isDown('KeyA', 'ArrowLeft') ? 1 : 0
    const right = this.isDown('KeyD', 'ArrowRight') ? 1 : 0
    const handbrake = this.isDown('Space')
    const boostKey = this.isDown('ShiftLeft', 'ShiftRight')

    // pedals have inertia: turbo lag + driveline weight
    const upRate = lerp(12, 4.2, massF * 0.45 + dyn.turbo * 0.55)
    this.throttleS += (throttle - this.throttleS) * (1 - Math.exp(-dt * (throttle > this.throttleS ? upRate : 16)))
    this.brakeS += (brakeIn - this.brakeS) * (1 - Math.exp(-dt * (brakeIn > this.brakeS ? 13 : 9)))

    // steering: speed-sensitive lock, rate limited by the mass of the front end, with counter-steer assist in slides
    const vAbs = Math.abs(this.vxLocal)
    const maxSteer = Math.max(0.1, dyn.steerLock / (1 + Math.pow(vAbs / 24, 1.5)))
    const steerInput = left - right
    const beta = vAbs > 5 && this.vxLocal > 0 ? Math.atan2(-this.vzLocal, this.vxLocal) : 0 // body slip angle (left +)
    const assist = clamp(beta * 0.9, -0.3, 0.3)
    const steerTarget = clamp(steerInput * maxSteer + assist * (steerInput === 0 ? 1 : 0.7), -dyn.steerLock, dyn.steerLock)
    const steerRate = (3.4 - massF * 1.4) * (steerInput === 0 ? 1.5 : 1)
    this.steer += clamp(steerTarget - this.steer, -steerRate * dt, steerRate * dt)

    // ------------------------------------------------------------------ vertical: ramps, landings
    const cosY = Math.cos(this.yaw),
      sinY = Math.sin(this.yaw)
    const centerGround = this.groundHeight(this.pos.x, this.pos.z)
    let airborne = false
    let landing = 0
    this.vy -= 15.5 * dt
    this.pos.y += this.vy * dt
    if (this.pos.y <= centerGround) {
      if (this.vy < -1.8) landing = Math.min(1, -this.vy / 6)
      this.pos.y = centerGround
      const aheadG = this.groundHeight(this.pos.x + cosY * 0.8, this.pos.z - sinY * 0.8)
      const slopeVy = ((aheadG - centerGround) / 0.8) * this.vxLocal
      this.vy = Math.max(0, slopeVy)
    } else if (this.pos.y > centerGround + 0.08) {
      airborne = true
    }
    if (landing > 0) {
      // heavy bodies hit the bump-stops harder and keep bouncing longer
      this.heaveVel -= landing * 1.5 * (0.8 + massF * 0.6)
      this.camKickVel -= landing * 4.2
      this.shiftTimer = 0
    }

    // ------------------------------------------------------------------ driveline state (gears + shift cut)
    const gearMax = [0, 0.2, 0.34, 0.5, 0.67, 0.84, 1.0].map((k) => k * vTop)
    const absSpd0 = Math.abs(this.vxLocal)
    let g = 1
    while (g < 6 && absSpd0 > gearMax[g] * 0.92) g++
    if (g !== this.prevGear && absSpd0 > 4) {
      if (g > this.prevGear) this.shiftTimer = 0.11 + massF * 0.06 // torque cut: you feel every upshift
      this.fireAlsDetonation(1.15, cosY, sinY)
    }
    this.prevGear = g
    this.shiftTimer = Math.max(0, this.shiftTimer - dt)

    // ------------------------------------------------------------------ horizontal dynamics (bicycle model, load transfer, friction circle)
    const steps = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / steps
    const braking = (brakeIn > 0 && this.vxLocal > 0.6) || (throttle > 0 && this.vxLocal < -0.5)
    const reversing = brakeIn > 0 && this.vxLocal <= 0.6 && !braking
    const brk = brakeIn > 0 && this.vxLocal > 0.6 ? this.brakeS : throttle > 0 && this.vxLocal < -0.5 ? 1 : 0
    const hbOn = handbrake ? 1 : 0
    const powerW = dyn.power * 745.7 * 0.8 * (boostKey ? 1.22 : 1)
    const vTopEff = vTop * (boostKey ? 1.07 : 1)
    const shiftCut = this.shiftTimer > 0 ? 0.12 : 1
    let axAcc = 0
    let ayAcc = 0
    let spinAcc = 0
    let wVx = 0
    let wVz = 0

    for (let i = 0; i < steps; i++) {
      let vx = this.vxLocal
      let vy = -this.vzLocal // lateral velocity, + = towards the left
      let r = this.yawRate

      if (airborne) {
        vx *= Math.exp(-h * 0.04)
        r *= Math.exp(-h * 0.35)
      } else {
        const sgn = vx >= 0 ? 1 : -1
        // ---- axle loads: static split + longitudinal transfer + aero downforce
        const dN = (m * this.axS * dyn.cgHeight) / wb
        const DF = 0.42 * vx * vx
        const Nf0 = m * G * dyn.frontBias
        const Nr0 = m * G * (1 - dyn.frontBias)
        const Nf = Math.max(0.2 * Nf0, Nf0 - dN + DF * 0.42)
        const Nr = Math.max(0.2 * Nr0, Nr0 + dN + DF * 0.58)
        // lateral load-transfer penalty (tall cars lose grip when leaning) + tyre load sensitivity
        const latPen = 1 - 0.16 * (dyn.cgHeight / 0.5) * Math.min(1, Math.abs(this.ayS) / (1.3 * G))
        const sensF = clamp(1 - 0.1 * (Nf / Nf0 - 1), 0.8, 1.1)
        const sensR = clamp(1 - 0.1 * (Nr / Nr0 - 1), 0.8, 1.1)
        const DfL = mu * Nf
        const DrL = mu * Nr
        const Df = DfL * sensF * latPen
        const Dr = DrL * sensR * latPen * (handbrake ? 0.4 : 1)

        // ---- longitudinal forces
        let FxF = 0
        let FxR = 0
        let wantSpin = 0
        if (brk > 0) {
          FxF = -sgn * brk * DfL * 0.96
          FxR = -sgn * brk * DrL * 0.72
        } else if (reversing) {
          FxR = -m * 5.4 * brakeIn * (1 - clamp(-vx / 12, 0, 1))
        } else if (this.throttleS > 0.001 && vx > -0.5) {
          const lim = clamp((vTopEff - vx) / (0.14 * vTopEff), 0, 1)
          const Fd = Math.min(m * G * 1.15, ((this.throttleS * powerW) / Math.max(vx, 5.5)) * shiftCut * lim)
          const capF = DfL * 0.82
          const capR = DrL * 0.82
          if (dyn.drive === 'awd') {
            FxF = Math.min(Fd * 0.38, capF)
            FxR = Math.min(Fd * 0.62, capR)
            const left0 = Fd - FxF - FxR
            if (left0 > 0) {
              FxF = Math.min(FxF + left0 * 0.4, capF)
              FxR = Math.min(FxR + left0 * 0.6, capR)
            }
            wantSpin = Fd > (capF + capR) * 0.97 ? clamp((Fd - (capF + capR)) / (capF + capR) + 0.5, 0, 1) : 0
          } else if (dyn.drive === 'rwd') {
            FxR = Math.min(Fd, capR)
            wantSpin = Fd > capR * 0.97 ? clamp((Fd - capR) / capR + 0.5, 0, 1) : 0
          } else {
            FxF = Math.min(Fd, capF)
            wantSpin = Fd > capF * 0.97 ? clamp((Fd - capF) / capF + 0.5, 0, 1) : 0
          }
        }
        if (hbOn && Math.abs(vx) > 0.3) FxR += -sgn * DrL * 0.5
        spinAcc += wantSpin / steps
        // rolling resistance + engine braking + aero drag
        const idle = this.throttleS < 0.05 && brk === 0 && !reversing
        const Fres = -sgn * (0.012 * m * G * (kind === 'gravel' || kind === 'mud' ? 1.2 : 1) + (idle ? m * (0.5 + 0.03 * Math.abs(vx)) : 0) + 0.5 * 1.2 * 0.85 * vx * vx)

        // ---- lateral forces from slip angles
        const vxe = Math.max(vx, 1.5)
        const alphaF = Math.atan2(vy + aF * r, vxe) - this.steer
        const alphaR = Math.atan2(vy - bR * r, vxe)
        const fyN = (al: number) => Math.sin(1.35 * Math.atan(Bst * al))
        const circle = (Fx: number, D: number) => Math.max(0.5, Math.sqrt(Math.max(0, 1 - (Fx / (D + 1)) ** 2)))
        const FyF = -Df * fyN(alphaF) * circle(FxF, DfL)
        const FyR = -Dr * fyN(alphaR) * circle(FxR, DrL)

        const cd = Math.cos(this.steer),
          sd = Math.sin(this.steer)
        const FxFb = FxF * cd - FyF * sd
        const FyFb = FyF * cd + FxF * sd
        const Fxt = FxFb + FxR + Fres
        const Fyt = FyFb + FyR
        vx += (Fxt / m + r * vy) * h
        vy += (Fyt / m - r * vx) * h
        r += ((aF * FyFb - bR * FyR) / Iz) * h
        axAcc += Fxt / m / steps
        ayAcc += Fyt / m / steps

        // low speed / reverse: blend into a kinematic bicycle so the car never jitters at a crawl
        const kin = vx < 0 ? 1 : 1 - clamp((vx - 1.2) / 2.8, 0, 1)
        if (kin > 0) {
          const rT = (vx / wb) * Math.tan(this.steer)
          r += (rT - r) * (1 - Math.exp(-h * 14 * kin))
          vy *= Math.exp(-h * 10 * kin)
        }
        // come to rest cleanly
        if (idle && Math.abs(vx) < 0.15 && !handbrake) vx = 0
        if (hbOn && Math.abs(vx) < 0.3) vx = 0
        r = clamp(r, -2.4, 2.4)
      }
      this.vxLocal = vx
      this.vzLocal = -vy
      this.yawRate = r
      this.yaw += r * h
      const cY = Math.cos(this.yaw),
        sY = Math.sin(this.yaw)
      wVx = vx * cY + this.vzLocal * sY
      wVz = -vx * sY + this.vzLocal * cY
      this.pos.x = clamp(this.pos.x + wVx * h, -175, 175)
      this.pos.z = clamp(this.pos.z + wVz * h, -175, 175)
    }
    const cY = Math.cos(this.yaw),
      sY = Math.sin(this.yaw)
    this.wheelSpin = lerp(this.wheelSpin, spinAcc, 1 - Math.exp(-dt * 12))
    const fk = 1 - Math.exp(-dt * 7)
    this.axS += ((airborne ? 0 : axAcc) - this.axS) * fk
    this.ayS += ((airborne ? 0 : ayAcc) - this.ayS) * fk

    // ------------------------------------------------------------------ body motion: pitch / roll / heave as damped springs
    const axG = this.axS / G
    const ayG = this.ayS / G
    const pitchT = airborne ? clamp(-this.vy * 0.02, -0.12, 0.12) : clamp(-axG * dyn.pitchGain * 1.7, -0.1, 0.1) // nose up under power
    const rollT = airborne ? 0 : clamp(ayG * dyn.rollGain * 1.7, -0.13, 0.13) // leans to the OUTSIDE of the turn
    const wBody = 2 * Math.PI * lerp(2.5, 1.55, massF)
    const zeta = 0.4 + massF * 0.06
    this.pitchVel += (wBody * wBody * (pitchT - this.pitch) - 2 * zeta * wBody * this.pitchVel) * dt
    this.pitch += this.pitchVel * dt
    this.rollVel += (wBody * wBody * (rollT - this.roll) - 2 * zeta * wBody * this.rollVel) * dt
    this.roll += this.rollVel * dt
    const wH = 2 * Math.PI * 1.9
    const heaveT = airborne ? 0.025 : this.prevBump * 0.5
    this.heaveVel += (wH * wH * (heaveT - this.heave) - 2 * 0.3 * wH * this.heaveVel) * dt
    this.heave = clamp(this.heave + this.heaveVel * dt, -0.14, 0.07)

    // chassis transform (Y = yaw, Z = -pitch because +x is forward so nose-up rotates +Z, X = roll)
    car.root.position.set(this.pos.x, this.pos.y + this.heave, this.pos.z)
    car.root.rotation.order = 'YZX'
    car.root.rotation.set(this.roll, this.yaw, -this.pitch)

    // ------------------------------------------------------------------ wheels: planted on the ground with live per-corner pneumatic rubber squish!
    const wheelOmega = this.vxLocal / car.spec.tire.R
    const sidewallH = Math.max(0.06, car.spec.tire.R - car.spec.tire.rim)
    const baseSquish = clamp((m / 1300) * sidewallH * 0.165, 0.013, 0.024)
    let bumpSum = 0
    car.wheels.forEach((w, idx) => {
      const lx = w.position.x,
        lz = w.position.z
      const wx = this.pos.x + lx * cY + lz * sY
      const wz = this.pos.z - lx * sY + lz * cY
      const whGround = this.groundHeight(wx, wz)
      const restY = w.userData.restY ?? car.spec.tire.R
      bumpSum += whGround - centerGround

      // Per-corner vertical load factor (nose dive under braking, outside tire load under cornering, impact on landing)
      const isFront = !!w.userData.isFront
      const sd = w.userData.side ?? 1
      const longTransfer = (isFront ? -1 : 1) * clamp(axG * 0.45, -0.5, 0.5)
      const latTransfer = sd * clamp(ayG * 0.52, -0.6, 0.6)
      const heaveImpact = clamp(-this.heaveVel * 0.22, -0.25, 0.75)
      const loadMul = airborne ? 0 : clamp(1 + longTransfer + latTransfer + heaveImpact, 0.25, 1.85)
      const targetDeflect = airborne ? 0 : clamp(baseSquish * loadMul, 0.004, 0.036)

      const flex = w.userData.tireFlex as TireFlexUniforms | undefined
      const curDeflect = flex ? lerp(flex.uDeflect.value, targetDeflect, 1 - Math.exp(-dt * 22)) : 0

      let suspTravel = 0
      if (airborne) {
        suspTravel = -0.08 // full coilover droop in mid-air
      } else {
        // Plant flattened tire patch on whGround while body pitches/rolls/heaves above!
        const comp = whGround - curDeflect * 0.88 - this.pos.y - this.heave + lx * this.pitch + lz * this.roll
        suspTravel = clamp(comp, -0.11, 0.12)
      }
      w.position.y = lerp(w.position.y, restY + suspTravel, 1 - Math.exp(-dt * 26))
      if (car.suspGroups[idx]) car.suspGroups[idx].position.y = (w.position.y - restY) * 0.6

      if (isFront) w.rotation.y = this.steer
      const driven = dyn.drive === 'awd' || (dyn.drive === 'rwd' && idx >= 2) || (dyn.drive === 'fwd' && idx < 2)
      const omega = wheelOmega * (driven ? 1 + this.wheelSpin * 1.8 : 1)
      w.userData.spin.rotation.z -= sd * omega * dt
      if (flex) {
        flex.uDeflect.value = curDeflect
        flex.uSpinZ.value = w.userData.spin.rotation.z
      }

      if (!airborne && idx >= 2 && (Math.abs(this.vzLocal) > 2.2 || (this.wheelSpin > 0.35 && Math.abs(this.vxLocal) < 24 && Math.random() < 0.5) || (handbrake && Math.abs(this.vxLocal) > 6 && Math.random() < 0.5))) {
        this.spawnSmoke(wx, whGround, wz, handbrake ? 1.45 : 1.0)
      }
    })
    const bumpAvg = bumpSum / Math.max(1, car.wheels.length)
    this.prevBump = bumpAvg
    this.rough = lerp(this.rough, clamp(Math.abs(bumpAvg - this.prevBump * 0) * 6, 0, 1) * (Math.abs(this.vxLocal) > 2 ? 1 : 0), 1 - Math.exp(-dt * 10))

    // interior steering wheel turns live (rack ratio ~ 3.2) — scaled with road-wheel angle
    if (car.steeringWheel) {
      car.steeringWheel.rotation.order = 'ZXY'
      car.steeringWheel.rotation.set(this.steer * 3.2, 0, -0.38)
    }

    // brake & reverse lamps
    car.brakeMat.emissiveIntensity = braking || (brakeIn > 0 && this.vxLocal > 0.2) ? 8.5 : 2.6
    car.reverseMat.emissiveIntensity = reversing ? 5.8 : 0.35

    // ------------------------------------------------------------------ rpm, gearbox display, boost, WRC Anti-Lag ('Estralo') & Nitro Afterburner
    const absSpd = Math.abs(this.vxLocal)
    this.gear = reversing || this.vxLocal < -0.3 ? -1 : absSpd < 0.3 && throttle === 0 && !boostKey ? 0 : g
    const nitroOn = boostKey
    const gLow = g > 1 ? gearMax[g - 1] * 0.65 : 0
    const gRatio = clamp((absSpd - gLow) / Math.max(4, gearMax[g] - gLow), 0, 1)
    const shiftDip = this.shiftTimer > 0 ? -1700 : 0
    const targetRpm = (throttle > 0 || nitroOn) && absSpd < 1 ? (nitroOn ? 6850 : 4800) : 1200 + gRatio * 6600 + (nitroOn ? 850 : 0) + this.wheelSpin * 900 + shiftDip
    this.rpm = lerp(this.rpm, Math.min(8200, targetRpm), 1 - Math.exp(-dt * (this.shiftTimer > 0 ? 22 : 12)))
    this.boost = lerp(this.boost, this.throttleS > 0.05 || nitroOn ? (nitroOn ? 2.25 : 1.35 * gRatio + 0.3) * (0.4 + 0.6 * Math.max(this.throttleS, nitroOn ? 1 : 0)) : -0.2, 1 - Math.exp(-dt * (3 + (1 - dyn.turbo) * 6)))

    // Detect throttle lift-off / braking overrun at >3400 RPM to arm WRC Anti-Lag Pop & Bang cascade!
    if (this.prevThrottle > 0.5 && throttle === 0 && this.rpm > 3400) {
      this.alsOverrunTimer = 0.65
      this.nextPopCooldown = 0.01
    }
    if (handbrake && this.rpm > 3200 && this.alsOverrunTimer <= 0.1) {
      this.alsOverrunTimer = 0.32
    }
    this.prevThrottle = throttle

    this.nextPopCooldown = Math.max(0, this.nextPopCooldown - dt)
    if (this.alsOverrunTimer > 0) {
      this.alsOverrunTimer = Math.max(0, this.alsOverrunTimer - dt)
      if (this.nextPopCooldown <= 0) {
        this.fireAlsDetonation(0.75 + Math.random() * 0.5, cY, sinY)
        this.nextPopCooldown = 0.055 + Math.random() * 0.085
      }
    } else if (nitroOn && this.nextPopCooldown <= 0) {
      // Rapid-fire anti-lag crackles + sparks mixed into continuous Nitro jet!
      this.fireAlsDetonation(0.65 + Math.random() * 0.45, cY, sinY)
      this.nextPopCooldown = 0.07 + Math.random() * 0.075
    }

    this.audio.update(this.rpm, this.throttleS, this.boost, nitroOn)

    // RPM shift-light bar on the dashboard
    const leds = car.interior.userData.shiftLeds as { mat: THREE.MeshStandardMaterial; t: number }[] | undefined
    if (leds) {
      const lit = clamp((this.rpm - 5200) / 2800, 0, 1)
      leds.forEach((l) => (l.mat.emissiveIntensity = lit >= l.t - 0.05 ? 3.4 : 0.08))
    }

    // Animate volumetric blue Mach-diamond core + turbulent orange hydrocarbon plume + rear firelight!
    this.flameTimer = Math.max(0, this.flameTimer - dt)
    this.popBurst = Math.max(0, this.popBurst - dt * 9.5)
    const jetLevel = nitroOn ? 0.95 + Math.sin(this.clock * 62) * 0.12 : this.flameTimer > 0 ? 0.35 : 0
    const showFire = jetLevel > 0.02 || this.popBurst > 0.02
    for (const p of this.plumes) {
      p.group.visible = showFire
      if (showFire) {
        p.uTime.value = this.clock
        p.uJet.value = jetLevel
        p.uPop.value = this.popBurst
        const lenScale = 0.72 + jetLevel * 0.55 + this.popBurst * 0.42
        const radScale = 0.85 + this.popBurst * 0.58 + Math.random() * 0.16
        p.group.scale.set(lenScale, radScale, radScale)
      }
    }
    if (showFire) {
      const rearDist = car.spec.wb * 0.5 + car.spec.ovR + 0.32
      this.exhaustLight.position.set(this.pos.x - cY * rearDist, this.pos.y + car.spec.y0R + 0.14, this.pos.z + sY * rearDist)
      this.exhaustLight.color.setHex(this.popBurst > 0.55 ? 0xff9238 : nitroOn ? 0x68b4ff : 0xff6a18)
      this.exhaustLight.intensity = (jetLevel * 5.5 + this.popBurst * 11.5) * (0.85 + Math.random() * 0.3)
    } else {
      this.exhaustLight.intensity = 0
    }

    // Incandescent anti-lag exhaust sparks with gravity & asphalt bounce
    for (const sp of this.sparkPool) {
      if (sp.life <= 0) continue
      sp.life += dt
      if (sp.life >= sp.max) {
        sp.life = 0
        sp.mesh.visible = false
        continue
      }
      sp.vel.y -= 14.0 * dt
      sp.mesh.position.addScaledVector(sp.vel, dt)
      const gH = this.groundHeight(sp.mesh.position.x, sp.mesh.position.z) + 0.015
      if (sp.mesh.position.y < gH) {
        sp.mesh.position.y = gH
        sp.vel.y = Math.abs(sp.vel.y) * 0.45
        sp.vel.x *= 0.82
        sp.vel.z *= 0.82
      }
      const u = sp.life / sp.max
      sp.mesh.scale.set(1.2 - u * 0.7, 1 - u * 0.5, 1 - u * 0.5)
    }

    // smoke particles
    for (const p of this.smokePool) {
      if (p.life <= 0) continue
      p.life += dt
      if (p.life >= p.max) {
        p.life = 0
        p.mesh.visible = false
        continue
      }
      const u = p.life / p.max
      p.mesh.position.addScaledVector(p.vel, dt)
      p.mesh.scale.setScalar(0.35 + u * 1.65)
      ;(p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - u)
    }

    // keep car-local triplanar livery shader locked to bodywork
    car.root.updateMatrixWorld(true)
    car.paint.userData.uniforms.uCarInv.value.copy(car.root.matrixWorld).invert()

    // shadow frustum / contact shadow follow the car
    keyLight.position.set(this.pos.x + 5, this.pos.y + 9, this.pos.z + 4.5)
    keyLight.target.position.set(this.pos.x, this.pos.y, this.pos.z)
    keyLight.target.updateMatrixWorld()
    contact.position.set(this.pos.x, centerGround + 0.004, this.pos.z)
    contact.rotation.z = this.yaw
    contact.visible = !airborne

    // ------------------------------------------------------------------ CINEMATIC CAMERA
    this.updateCamera(dt, car, camera, {
      absSpd,
      speedN: clamp(absSpd / vTop, 0, 1),
      axN: clamp(this.axS / 10, -1, 1),
      ayN: clamp(this.ayS / 14, -1, 1),
      beta,
      wVx,
      wVz,
      boosting: boostKey && throttle > 0,
      braking: brk > 0.3,
      airborne,
      cY,
      sY,
    })

    return {
      speedKmh: Math.round(absSpd * 3.6),
      rpm: Math.round(this.rpm),
      gear: this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear),
      boost: Number(Math.max(0, this.boost).toFixed(1)),
      drifting: !airborne && Math.abs(this.vzLocal) > 2.2,
      airborne,
      cam: this.camMode,
    }
  }

  private updateCamera(
    dt: number,
    car: BuiltCar,
    camera: THREE.PerspectiveCamera,
    s: { absSpd: number; speedN: number; axN: number; ayN: number; beta: number; wVx: number; wVz: number; boosting: boolean; braking: boolean; airborne: boolean; cY: number; sY: number },
  ) {
    const clamp = THREE.MathUtils.clamp
    const lerp = THREE.MathUtils.lerp
    const t = this.clock
    const mode = this.camMode
    if (mode !== this.prevCam) {
      this.prevCam = mode
      this.camVel.set(0, 0, 0)
      this.camYaw = this.yaw
      this.camPos.copy(this.pos).add(new THREE.Vector3(-5, 1.6, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw))
    }
    const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

    // camera kick spring (landings, kerbs)
    this.camKickVel += (-130 * this.camKick - 15 * this.camKickVel) * dt
    this.camKick += this.camKickVel * dt

    // layered shake: handheld drift + engine/road buzz + roughness
    const buzz = 0.0025 + 0.014 * s.speedN * s.speedN + (s.boosting ? 0.006 : 0) + this.rough * 0.03
    const shx = (Math.sin(t * 37.1) + 0.7 * Math.sin(t * 23.7 + 1.2)) * buzz
    const shy = (Math.sin(t * 41.3 + 0.4) + 0.7 * Math.sin(t * 19.1 + 2.1)) * buzz
    const hhx = Math.sin(t * 0.83) * 0.5 + Math.sin(t * 1.93 + 0.7) * 0.3
    const hhy = Math.sin(t * 1.07 + 1.1) * 0.5 + Math.sin(t * 2.31) * 0.25
    const hand = 0.01 + 0.03 * s.speedN
    const shakeRoll = (Math.sin(t * 0.9 + 0.3) * 0.5 + Math.sin(t * 2.2) * 0.25) * 0.006 * (0.4 + s.speedN) + shx * 0.35

    let fovT = 50
    let rollT = 0
    let looked = false

    if (mode === 'chase' || mode === 'low') {
      const low = mode === 'low'
      // the camera swings behind the car: follows heading blended with direction of travel (so drifts look huge)
      const yawT = this.yaw + s.beta * 0.5 + this.yawRate * 0.1
      this.camYaw += wrapPi(yawT - this.camYaw) * (1 - Math.exp(-dt * (low ? 4.2 : 3.0)))
      const cyw = Math.cos(this.camYaw),
        syw = Math.sin(this.camYaw)
      const fwd = new THREE.Vector3(cyw, 0, -syw)
      const rgt = new THREE.Vector3(syw, 0, cyw)
      const back = low ? lerp(4.1, 5.3, s.speedN) : lerp(5.6, 7.3, s.speedN)
      const height = low ? 0.86 + 0.1 * s.speedN : 1.5 + 0.24 * s.speedN
      const desired = new THREE.Vector3()
        .copy(this.pos)
        .addScaledVector(fwd, -(back + s.axN * (low ? 0.4 : 0.8))) // lag back when accelerating, close in when braking
        .addScaledVector(rgt, s.ayN * 0.55 - s.beta * 0.9)
      desired.y = this.pos.y + height - s.axN * 0.08

      const K = low ? 72 : 46
      const C = 2 * Math.sqrt(K) * 0.85
      const Ky = 95
      const Cy = 2 * Math.sqrt(Ky) * 0.9
      const ax = K * (desired.x - this.camPos.x) + C * (s.wVx - this.camVel.x)
      const az = K * (desired.z - this.camPos.z) + C * (s.wVz - this.camVel.z)
      const ay = Ky * (desired.y - this.camPos.y) + Cy * (this.vy - this.camVel.y)
      this.camVel.x += ax * dt
      this.camVel.y += ay * dt
      this.camVel.z += az * dt
      this.camPos.addScaledVector(this.camVel, dt)
      if (this.camPos.distanceTo(desired) > 14) {
        this.camPos.copy(desired)
        this.camVel.set(0, 0, 0)
      }
      this.camPos.y = Math.max(this.camPos.y, 0.28)

      const lead = 2.0 + s.speedN * 3.4
      const tgtD = new THREE.Vector3(this.pos.x + s.cY * lead - rgt.x * this.yawRate * 0.35, this.pos.y + (low ? 0.62 : 0.92), this.pos.z - s.sY * lead - rgt.z * this.yawRate * 0.35)
      this.camTgt.lerp(tgtD, 1 - Math.exp(-dt * (low ? 10 : 7)))

      fovT = (low ? 54 : 47) + s.speedN * (low ? 14 : 16) + (s.boosting ? 5 : 0) - (s.braking ? 2 : 0)
      rollT = s.ayN * (low ? 0.045 : 0.032) + clamp(-s.beta * 0.06, -0.05, 0.05) // banks into the corner

      camera.near = 0.1
      camera.position.set(this.camPos.x + hhx * hand + shx, this.camPos.y + hhy * hand * 0.7 + shy + this.camKick, this.camPos.z + hhx * hand * 0.5)
    } else if (mode === 'suspension') {
      const localOff = new THREE.Vector3(car.spec.wb * 0.5 - 1.55, 0.52, car.spec.hwF + 1.05).applyEuler(car.root.rotation)
      const localLook = new THREE.Vector3(car.spec.wb * 0.5, car.spec.tire.R + 0.08, car.spec.hwF * 0.75).applyEuler(car.root.rotation)
      this.camPos.copy(car.root.position).add(localOff)
      this.camTgt.copy(car.root.position).add(localLook)
      fovT = 46 + s.speedN * 6
      camera.near = 0.1
      camera.position.set(this.camPos.x + shx, this.camPos.y + shy + this.camKick * 0.5, this.camPos.z)
    } else {
      // driver's eyes: head sways with G-forces, eyes look into the corner
      const head = new THREE.Vector3(car.spec.xa - 0.84 - s.axN * 0.03, car.spec.y0 + 0.96 + this.camKick * 0.25 + shy * 0.4, -0.36 + s.ayN * 0.03)
      const driverLocal = head.applyEuler(car.root.rotation)
      const lookLocal = new THREE.Vector3(car.spec.xa + 8.0, car.spec.y0 + 0.82, -0.36 - this.steer * 2.2 + s.ayN * 0.9).applyEuler(car.root.rotation)
      this.camPos.copy(car.root.position).add(driverLocal)
      this.camTgt.copy(car.root.position).add(lookLocal)
      fovT = 66 + s.speedN * 6 + (s.boosting ? 3 : 0)
      rollT = -car.root.rotation.x * 0.45 // head partly compensates body roll
      camera.near = 0.04
      camera.position.set(this.camPos.x + shx * 0.5, this.camPos.y, this.camPos.z)
    }
    looked = true
    this.camFov = lerp(this.camFov, fovT, 1 - Math.exp(-dt * 3))
    camera.fov = this.camFov
    camera.updateProjectionMatrix()
    this.camRoll = lerp(this.camRoll, rollT, 1 - Math.exp(-dt * 4))
    if (looked) {
      camera.lookAt(this.camTgt)
      camera.rotateZ(this.camRoll + shakeRoll)
    }
  }
}
