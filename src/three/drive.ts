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
    if (e.code === 'KeyR' && !e.repeat) this.pos.set(0, 0, 0), (this.vxLocal = 0), (this.vzLocal = 0), (this.yaw = 0), (this.vy = 0)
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
    const throttle = this.isDown('KeyW', 'ArrowUp') ? 1 : 0
    const brakeRev = this.isDown('KeyS', 'ArrowDown') ? 1 : 0
    const left = this.isDown('KeyA', 'ArrowLeft') ? 1 : 0
    const right = this.isDown('KeyD', 'ArrowRight') ? 1 : 0
    const handbrake = this.isDown('Space')
    const boostKey = this.isDown('ShiftLeft', 'ShiftRight')

    // Steering with speed-sensitive authority
    const steerInput = left - right
    const maxSteer = THREE.MathUtils.lerp(0.56, 0.26, THREE.MathUtils.clamp(Math.abs(this.vxLocal) / 42, 0, 1))
    this.steer = THREE.MathUtils.lerp(this.steer, steerInput * maxSteer, 1 - Math.exp(-dt * 10))

    // Longitudinal AWD Rally1 Hybrid acceleration & braking
    const topSpeed = boostKey ? 56 : 46 // ~200 km/h with boost
    let ax = 0
    let braking = false
    let reversing = false

    if (throttle > 0) {
      if (this.vxLocal < -0.5) {
        ax = 26 // braking from reverse
        braking = true
      } else {
        const boostMult = boostKey ? 1.38 : 1.0
        const torqueCurve = 1 - Math.pow(Math.max(0, this.vxLocal) / topSpeed, 1.65)
        ax = 16.5 * boostMult * Math.max(0.12, torqueCurve)
      }
    } else if (brakeRev > 0) {
      if (this.vxLocal > 0.6) {
        ax = -28
        braking = true
      } else {
        reversing = true
        ax = -11 * (1 - Math.min(1, Math.abs(this.vxLocal) / 15))
      }
    } else {
      // Engine braking + rolling resistance
      ax = -this.vxLocal * 0.65 - Math.sign(this.vxLocal) * 0.8
      if (Math.abs(this.vxLocal) < 0.15) {
        this.vxLocal = 0
        ax = 0
      }
    }

    if (handbrake && Math.abs(this.vxLocal) > 0.5) {
      ax -= Math.sign(this.vxLocal) * 11
      braking = true
    }

    // Check ground height at car center & 4 wheel corners
    const cosY = Math.cos(this.yaw),
      sinY = Math.sin(this.yaw)
    const centerGround = this.groundHeight(this.pos.x, this.pos.z)
    let airborne = false

    this.vy -= 15.5 * dt
    this.pos.y += this.vy * dt
    let landingImpact = 0
    if (this.pos.y <= centerGround) {
      if (this.vy < -1.8) landingImpact = Math.min(0.11, -this.vy * 0.014)
      this.pos.y = centerGround
      // Launch upward if climbing ramp slope!
      const aheadG = this.groundHeight(this.pos.x + cosY * 0.8, this.pos.z - sinY * 0.8)
      const slopeVy = ((aheadG - centerGround) / 0.8) * this.vxLocal
      this.vy = Math.max(0, slopeVy)
    } else if (this.pos.y > centerGround + 0.08) {
      airborne = true
    }

    const gripMult = airborne ? 0.08 : handbrake ? 0.34 : 1.0
    this.vxLocal += ax * (airborne ? 0.15 : 1) * dt

    // Bicycle + lateral slip AWD drift model
    const wb = car.spec.wb
    if (!airborne && Math.abs(this.vxLocal) > 0.25) {
      const targetYawRate = (this.vxLocal / wb) * Math.tan(this.steer) * (handbrake ? 1.45 : 1.05)
      this.yawRate = THREE.MathUtils.lerp(this.yawRate, targetYawRate, 1 - Math.exp(-dt * (handbrake ? 6 : 11)))
      // Induce lateral drift velocity when handbraking or cornering hard
      this.vzLocal += this.yawRate * this.vxLocal * (handbrake ? 0.34 : 0.08) * dt
    } else if (!airborne) {
      this.yawRate = THREE.MathUtils.lerp(this.yawRate, 0, 1 - Math.exp(-dt * 12))
    }
    this.vzLocal *= Math.exp(-dt * (handbrake ? 2.4 : 8.5) * gripMult)
    this.yaw += this.yawRate * dt

    // Integrate world XZ position (local +x is forward = (cosY, 0, -sinY), local +z is right = (sinY, 0, cosY))
    const cY = Math.cos(this.yaw),
      sY = Math.sin(this.yaw)
    const worldVx = this.vxLocal * cY + this.vzLocal * sY
    const worldVz = -this.vxLocal * sY + this.vzLocal * cY
    this.pos.x = THREE.MathUtils.clamp(this.pos.x + worldVx * dt, -175, 175)
    this.pos.z = THREE.MathUtils.clamp(this.pos.z + worldVz * dt, -175, 175)

    // Dynamic chassis pitch (nose dive on braking, rear squat on launch) & cornering roll!
    const latAccel = this.yawRate * this.vxLocal
    const targetPitch = airborne ? THREE.MathUtils.clamp(-this.vy * 0.025, -0.12, 0.12) : THREE.MathUtils.clamp(-ax * 0.0024, -0.045, 0.05)
    const targetRoll = airborne ? 0 : THREE.MathUtils.clamp(-latAccel * 0.0038, -0.065, 0.065)
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, 1 - Math.exp(-dt * 9))
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, 1 - Math.exp(-dt * 9))

    // Apply chassis transform (Y = yaw, Z = -pitch because +x is forward so nose-up rotates +Z, X = roll)
    car.root.position.set(this.pos.x, this.pos.y - landingImpact, this.pos.z)
    car.root.rotation.order = 'YZX'
    car.root.rotation.set(this.roll, this.yaw, -this.pitch)

    // 4-Wheel Independent Suspension Travel + Wheel Spin + Steering!
    const wheelOmega = this.vxLocal / car.spec.tire.R
    car.wheels.forEach((w, idx) => {
      const lx = w.position.x,
        lz = w.position.z
      const wx = this.pos.x + lx * cY + lz * sY
      const wz = this.pos.z - lx * sY + lz * cY
      const whGround = this.groundHeight(wx, wz)
      const restY = w.userData.restY ?? car.spec.tire.R

      let suspTravel = 0
      if (airborne) {
        suspTravel = -0.065 // full rally coilover droop in mid-air!
      } else {
        const localBump = whGround - this.pos.y
        suspTravel = THREE.MathUtils.clamp(localBump + landingImpact * 0.8, -0.06, 0.095)
      }
      w.position.y = THREE.MathUtils.lerp(w.position.y, restY + suspTravel, 1 - Math.exp(-dt * 22))
      if (car.suspGroups[idx]) car.suspGroups[idx].position.y = (w.position.y - restY) * 0.6

      if (w.userData.isFront) w.rotation.y = this.steer
      const sd = w.userData.side ?? 1
      w.userData.spin.rotation.z -= sd * wheelOmega * dt

      // Spawn drift / gravel smoke on rear wheels when drifting or launching hard
      if (!airborne && idx >= 2 && (Math.abs(this.vzLocal) > 2.2 || (throttle > 0 && Math.abs(this.vxLocal) < 7 && Math.random() < 0.45))) {
        this.spawnSmoke(wx, whGround, wz, handbrake ? 1.45 : 1.0)
      }
    })

    // Rotate interior steering wheel live!
    if (car.steeringWheel) {
      car.steeringWheel.rotation.order = 'ZXY'
      car.steeringWheel.rotation.set(this.steer * 3.2, 0, -0.38)
    }

    // Update brake & reverse LED intensities
    car.brakeMat.emissiveIntensity = braking ? 8.5 : 2.6
    car.reverseMat.emissiveIntensity = reversing ? 5.8 : 0.35

    // 6-Speed Sequential Transmission + RPM + Anti-Lag Exhaust Backfire Flames!
    const absSpd = Math.abs(this.vxLocal)
    const gearMax = [0, 10, 17, 25, 33, 41, 56]
    let g = 1
    while (g < 6 && absSpd > gearMax[g] * 0.92) g++
    if (g !== this.prevGear && absSpd > 6) {
      this.flameTimer = 0.14 // ALS shift pop!
      this.prevGear = g
    }
    if (boostKey && throttle > 0 && Math.random() < 0.25) this.flameTimer = 0.08
    this.gear = reversing ? -1 : absSpd < 0.3 && throttle === 0 ? 0 : g

    const gLow = g > 1 ? gearMax[g - 1] * 0.65 : 0
    const gRatio = THREE.MathUtils.clamp((absSpd - gLow) / Math.max(4, gearMax[g] - gLow), 0, 1)
    const targetRpm = throttle > 0 && absSpd < 1 ? 4800 : 1200 + gRatio * 6600 + (boostKey && throttle > 0 ? 500 : 0)
    this.rpm = THREE.MathUtils.lerp(this.rpm, Math.min(8200, targetRpm), 1 - Math.exp(-dt * 14))
    this.boost = THREE.MathUtils.lerp(this.boost, throttle > 0 ? (boostKey ? 2.1 : 1.35 * gRatio + 0.3) : -0.2, 1 - Math.exp(-dt * 8))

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

    // Update smoke particles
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

    // Keep car-local triplanar livery shader 100% locked to bodywork!
    car.root.updateMatrixWorld(true)
    car.paint.userData.uniforms.uCarInv.value.copy(car.root.matrixWorld).invert()

    // Move directional shadow frustum & contact shadow along with the car
    keyLight.position.set(this.pos.x + 5, this.pos.y + 9, this.pos.z + 4.5)
    keyLight.target.position.set(this.pos.x, this.pos.y, this.pos.z)
    keyLight.target.updateMatrixWorld()
    contact.position.set(this.pos.x, centerGround + 0.004, this.pos.z)
    contact.rotation.z = this.yaw
    contact.visible = !airborne

    // Update selected driving camera
    const desiredPos = new THREE.Vector3()
    const desiredTgt = new THREE.Vector3()
    if (this.camMode === 'chase') {
      const localOff = new THREE.Vector3(-5.8, 1.72, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw - this.yawRate * 0.08)
      desiredPos.copy(this.pos).add(localOff)
      desiredTgt.copy(this.pos).add(new THREE.Vector3(cY * 1.8, 0.82, -sY * 1.8))
      camera.fov = THREE.MathUtils.lerp(camera.fov, 44 + Math.min(12, absSpd * 0.22), 1 - Math.exp(-dt * 6))
      camera.updateProjectionMatrix()
      this.camPos.lerp(desiredPos, 1 - Math.exp(-dt * 9))
      this.camTgt.lerp(desiredTgt, 1 - Math.exp(-dt * 14))
    } else if (this.camMode === 'low') {
      const localOff = new THREE.Vector3(-4.35, 0.92, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw - this.yawRate * 0.1)
      desiredPos.copy(this.pos).add(localOff)
      desiredTgt.copy(this.pos).add(new THREE.Vector3(cY * 2.2, 0.65, -sY * 2.2))
      camera.fov = 50
      camera.updateProjectionMatrix()
      this.camPos.lerp(desiredPos, 1 - Math.exp(-dt * 11))
      this.camTgt.lerp(desiredTgt, 1 - Math.exp(-dt * 16))
    } else if (this.camMode === 'suspension') {
      // Action wheel & coilover suspension camera!
      const localOff = new THREE.Vector3(car.spec.wb * 0.5 - 1.55, 0.52, car.spec.hwF + 1.05).applyEuler(car.root.rotation)
      const localLook = new THREE.Vector3(car.spec.wb * 0.5, car.spec.tire.R + 0.08, car.spec.hwF * 0.75).applyEuler(car.root.rotation)
      this.camPos.copy(car.root.position).add(localOff)
      this.camTgt.copy(car.root.position).add(localLook)
      camera.fov = 46
      camera.updateProjectionMatrix()
    } else {
      // 1st-person Driver Cockpit camera!
      const driverLocal = new THREE.Vector3(car.spec.xa - 0.84, car.spec.y0 + 0.96, -0.36).applyEuler(car.root.rotation)
      const lookLocal = new THREE.Vector3(car.spec.xa + 8.0, car.spec.y0 + 0.82, -0.36 - this.steer * 2.2).applyEuler(car.root.rotation)
      this.camPos.copy(car.root.position).add(driverLocal)
      this.camTgt.copy(car.root.position).add(lookLocal)
      camera.fov = 66
      camera.near = 0.04
      camera.updateProjectionMatrix()
    }
    camera.position.copy(this.camPos)
    camera.lookAt(this.camTgt)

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
}
