import * as THREE from 'three'
import type { BuiltCar } from './car'
import { groundTex } from './tex'
import { decalBanner } from './ext'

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
  private flameMeshes: THREE.Mesh[] = []
  private flameTimer = 0
  private prevGear = 1

  constructor(private scene: THREE.Scene) {
    this.track.name = 'Rally_ProvingGround'
    this.track.visible = false
    this.buildTrack()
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

    // Tire smoke / gravel dust particle pool
    const puffGeo = new THREE.SphereGeometry(0.22, 10, 8)
    for (let i = 0; i < 48; i++) {
      const pm = new THREE.MeshBasicMaterial({ color: 0xd8dce2, transparent: true, opacity: 0, depthWrite: false })
      const m = new THREE.Mesh(puffGeo, pm)
      m.visible = false
      this.track.add(m)
      this.smokePool.push({ mesh: m, life: 0, max: 1, vel: new THREE.Vector3() })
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
    if (down) this.virtualKeys.add(code)
    else this.virtualKeys.delete(code)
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
    this.flameMeshes.forEach((f) => f.parent?.remove(f))
    this.flameMeshes = []
    const flameGeo = new THREE.ConeGeometry(0.042, 0.28, 12)
    flameGeo.rotateZ(Math.PI / 2) // point along -x in world / +x in tip local? Wait: tip local +x points -x world!
    flameGeo.rotateZ(Math.PI) // point along +x of Exhaust_Tip (= -x world, rearward out of mouth!)
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8818, transparent: true, opacity: 0.9 })
    car.root.traverse((o) => {
      if (o.name === 'Exhaust_Tip') {
        const fm = new THREE.Mesh(flameGeo, flameMat)
        fm.position.set(0.22, 0, 0)
        fm.visible = false
        o.add(fm)
        this.flameMeshes.push(fm)
      }
    })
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
    this.flameMeshes.forEach((f) => (f.visible = false))
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    if (car) this.syncResetVisuals(car)
  }

  private onKeyDown = (e: KeyboardEvent) => {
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
      this.flameTimer = 0.14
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

    // ------------------------------------------------------------------ wheels: planted on the ground while the body moves over them
    const wheelOmega = this.vxLocal / car.spec.tire.R
    let bumpSum = 0
    car.wheels.forEach((w, idx) => {
      const lx = w.position.x,
        lz = w.position.z
      const wx = this.pos.x + lx * cY + lz * sY
      const wz = this.pos.z - lx * sY + lz * cY
      const whGround = this.groundHeight(wx, wz)
      const restY = w.userData.restY ?? car.spec.tire.R
      bumpSum += whGround - centerGround

      let suspTravel = 0
      if (airborne) {
        suspTravel = -0.08 // full coilover droop in mid-air
      } else {
        // compensate body pitch / roll / heave so tyres stay on the ground: dive & lean become visible suspension travel
        const comp = whGround - this.pos.y - this.heave + lx * this.pitch + lz * this.roll
        suspTravel = clamp(comp, -0.1, 0.12)
      }
      w.position.y = lerp(w.position.y, restY + suspTravel, 1 - Math.exp(-dt * 26))
      if (car.suspGroups[idx]) car.suspGroups[idx].position.y = (w.position.y - restY) * 0.6

      if (w.userData.isFront) w.rotation.y = this.steer
      const sd = w.userData.side ?? 1
      const driven = dyn.drive === 'awd' || (dyn.drive === 'rwd' && idx >= 2) || (dyn.drive === 'fwd' && idx < 2)
      const omega = wheelOmega * (driven ? 1 + this.wheelSpin * 1.8 : 1) * (this.vxLocal >= 0 ? 1 : 1)
      w.userData.spin.rotation.z -= sd * omega * dt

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

    // ------------------------------------------------------------------ rpm, gearbox display, boost, flames
    const absSpd = Math.abs(this.vxLocal)
    this.gear = reversing || this.vxLocal < -0.3 ? -1 : absSpd < 0.3 && throttle === 0 ? 0 : g
    if (boostKey && throttle > 0 && Math.random() < 0.25) this.flameTimer = 0.08
    const gLow = g > 1 ? gearMax[g - 1] * 0.65 : 0
    const gRatio = clamp((absSpd - gLow) / Math.max(4, gearMax[g] - gLow), 0, 1)
    const shiftDip = this.shiftTimer > 0 ? -1700 : 0
    const targetRpm = throttle > 0 && absSpd < 1 ? 4800 : 1200 + gRatio * 6600 + (boostKey && throttle > 0 ? 500 : 0) + this.wheelSpin * 900 + shiftDip
    this.rpm = lerp(this.rpm, Math.min(8200, targetRpm), 1 - Math.exp(-dt * (this.shiftTimer > 0 ? 22 : 12)))
    this.boost = lerp(this.boost, this.throttleS > 0.05 ? (boostKey ? 2.1 : 1.35 * gRatio + 0.3) * (0.4 + 0.6 * this.throttleS) : -0.2, 1 - Math.exp(-dt * (3 + (1 - dyn.turbo) * 6)))

    // RPM shift-light bar on the dashboard
    const leds = car.interior.userData.shiftLeds as { mat: THREE.MeshStandardMaterial; t: number }[] | undefined
    if (leds) {
      const lit = clamp((this.rpm - 5200) / 2800, 0, 1)
      leds.forEach((l) => (l.mat.emissiveIntensity = lit >= l.t - 0.05 ? 3.2 : 0.04))
    }

    if (this.flameTimer > 0) {
      this.flameTimer -= dt
      const sc = 0.7 + Math.random() * 0.7
      this.flameMeshes.forEach((f) => {
        f.visible = true
        f.scale.set(sc, 0.8 + Math.random() * 0.4, 0.8 + Math.random() * 0.4)
      })
    } else {
      this.flameMeshes.forEach((f) => (f.visible = false))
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
