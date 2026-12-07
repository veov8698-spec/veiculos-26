import * as THREE from 'three'
import { canvas, toTex } from './tex'

// =====================================================================================
//  Real-time cockpit displays. Each screen is a high-resolution canvas texture redrawn
//  from live telemetry (rpm, speed, gear, boost, throttle, brake).
// =====================================================================================

export interface LiveData {
  rpm: number
  speed: number // km/h
  gear: string
  boost: number
  throttle: number // 0..1
  brake: boolean
  running: boolean
}

export type LiveKind = 'cluster' | 'center' | 'trip' | 'rear'

const SIZES: Record<LiveKind, [number, number, number, number]> = {
  // Exact 1:1 native cockpit display resolution (sharp LCD, 36% smaller GPU upload & zero mipmap stall!)
  cluster: [1024, 410, 1.0, 1 / 15],
  center: [1024, 592, 1.0, 1 / 10],
  trip: [1024, 532, 1.0, 1 / 5],
  rear: [1024, 512, 1.0, 1 / 10],
}

const f2 = (n: number, d = 0) => n.toFixed(d)

export class LiveScreen {
  kind: LiveKind
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  tex: THREE.CanvasTexture
  hist: number[] = []
  trip = 0
  t = Math.random() * 40
  private acc = 1
  private period: number
  private sc: number
  name: string

  constructor(kind: LiveKind, name = 'RALLY') {
    this.kind = kind
    this.name = name
    const [w, h, sc, p] = SIZES[kind]
    this.canvas = canvas(w, h)
    this.ctx = this.canvas.getContext('2d')!
    this.sc = sc
    this.period = p
    this.tex = toTex(this.canvas, { aniso: 4 })
    // Disabling per-upload mipmap regeneration eliminates GPU stalls and keeps LCD digits razor-sharp!
    this.tex.generateMipmaps = false
    this.tex.minFilter = THREE.LinearFilter
    this.tex.magFilter = THREE.LinearFilter
    this.draw({ rpm: 1000, speed: 0, gear: 'N', boost: 0, throttle: 0, brake: false, running: false })
    this.tex.needsUpdate = true
  }

  update(dt: number, d: LiveData, force = false) {
    this.t += dt
    this.trip += ((d.speed / 3.6) * dt) / 1000
    this.acc += dt
    if (!force && this.acc < this.period) return
    this.acc = 0
    this.hist.push(d.rpm)
    if (this.hist.length > 140) this.hist.shift()
    this.draw(d)
    this.tex.needsUpdate = true
  }

  dispose() {
    this.tex.dispose()
  }

  private draw(d: LiveData) {
    const ctx = this.ctx
    const [w, h] = SIZES[this.kind]
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.setTransform(this.sc, 0, 0, this.sc, 0, 0)
    const dw = w / this.sc,
      dh = h / this.sc
    ctx.fillStyle = '#03060a'
    ctx.fillRect(0, 0, dw, dh)
    ctx.strokeStyle = 'rgba(40,60,84,0.16)'
    ctx.lineWidth = 1
    for (let x = 0; x < dw; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, dh)
      ctx.stroke()
    }
    for (let y = 0; y < dh; y += 32) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(dw, y)
      ctx.stroke()
    }
    if (this.kind === 'cluster') this.cluster(dw, dh, d)
    else if (this.kind === 'center') this.center(dw, dh, d)
    else if (this.kind === 'trip') this.tripScr(dw, dh, d)
    else this.rear(dw, dh, d)
    // glass sheen
    const g = ctx.createLinearGradient(0, 0, dw * 0.6, dh)
    g.addColorStop(0, 'rgba(255,255,255,0.05)')
    g.addColorStop(0.4, 'rgba(255,255,255,0.01)')
    g.addColorStop(0.5, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, dw, dh)
  }

  private box(x: number, y: number, w: number, h: number, title: string, accent: string) {
    const ctx = this.ctx
    ctx.fillStyle = 'rgba(12,18,27,0.94)'
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = 'rgba(78,104,138,0.5)'
    ctx.lineWidth = 2
    ctx.strokeRect(x, y, w, h)
    ctx.fillStyle = accent
    ctx.fillRect(x, y, w, 4)
    ctx.fillStyle = '#8199b4'
    ctx.font = 'bold 17px Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(title, x + 12, y + 25)
  }

  private bar(x: number, y: number, w: number, h: number, frac: number, col: string) {
    const ctx = this.ctx
    ctx.fillStyle = '#121b28'
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = col
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h)
    ctx.strokeStyle = 'rgba(120,150,190,0.25)'
    ctx.strokeRect(x, y, w, h)
  }

  private rpmBar(x: number, y: number, w: number, h: number, rpm: number, segs = 56) {
    const ctx = this.ctx
    const frac = Math.max(0, Math.min(1, rpm / 8500))
    const flash = rpm > 7700 && Math.floor(this.t * 14) % 2 === 0
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1)
      const col = t < 0.58 ? '#00e5a3' : t < 0.78 ? '#ffb800' : '#ff2438'
      ctx.fillStyle = col
      ctx.globalAlpha = t <= frac ? (flash ? 0.45 : 1) : 0.13
      const sw = w / segs
      const sh = h * (0.55 + t * 0.45)
      ctx.fillRect(x + i * sw, y + h - sh, sw - 3, sh)
    }
    ctx.globalAlpha = 1
  }

  private cluster(w: number, _h: number, d: LiveData) {
    const ctx = this.ctx
    ctx.fillStyle = '#0a0f16'
    ctx.fillRect(24, 14, w - 48, 74)
    ctx.strokeStyle = '#1e2b3c'
    ctx.lineWidth = 2
    ctx.strokeRect(24, 14, w - 48, 74)
    this.rpmBar(34, 22, w - 68, 56, d.rpm)
    ctx.fillStyle = '#6c829c'
    ctx.font = 'bold 14px monospace'
    ctx.textAlign = 'center'
    for (let r = 1; r <= 8; r++) ctx.fillText(String(r), 34 + (r / 8.5) * (w - 68), 104)
    // gear
    ctx.fillStyle = '#0d141e'
    ctx.fillRect(w / 2 - 92, 114, 184, 214)
    ctx.strokeStyle = d.rpm > 7500 ? '#ff2438' : '#00d4ff'
    ctx.lineWidth = 3
    ctx.strokeRect(w / 2 - 92, 114, 184, 214)
    ctx.fillStyle = '#7d93ad'
    ctx.font = 'bold 18px Arial'
    ctx.fillText('GEAR', w / 2, 140)
    ctx.fillStyle = '#fff'
    ctx.font = '900 168px "Arial Black", Impact, sans-serif'
    ctx.fillText(d.gear, w / 2, 288)
    ctx.fillStyle = '#00e5a3'
    ctx.fillRect(w / 2 - 64, 308, 128 * Math.min(1, d.throttle), 8)
    // speed
    this.box(24, 114, w / 2 - 132, 108, 'GROUND SPEED', '#00e5a3')
    ctx.fillStyle = '#f4f8ff'
    ctx.font = '900 76px "Arial Black", Arial, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(f2(d.speed), w / 2 - 196, 204)
    ctx.fillStyle = '#00e5a3'
    ctx.font = 'bold 22px monospace'
    ctx.textAlign = 'left'
    ctx.fillText('KM/H', w / 2 - 186, 200)
    // boost
    this.box(24, 234, w / 2 - 132, 94, 'TURBO BOOST', '#ffb800')
    ctx.fillStyle = '#ffb800'
    ctx.font = 'bold 42px monospace'
    ctx.fillText(f2(Math.max(0, d.boost), 2), 40, 306)
    ctx.fillStyle = '#93a8c2'
    ctx.font = 'bold 18px monospace'
    ctx.fillText('BAR', 150, 304)
    this.bar(200, 284, w / 2 - 340, 14, Math.max(0, d.boost) / 2.3, '#ffb800')
    // rpm numeric
    this.box(w / 2 + 108, 114, w / 2 - 132, 108, 'ENGINE RPM', '#ff2438')
    ctx.fillStyle = d.rpm > 7700 ? '#ff4a4a' : '#f4f8ff'
    ctx.font = 'bold 62px monospace'
    ctx.textAlign = 'right'
    ctx.fillText(Math.round(d.rpm).toLocaleString('en-US'), w - 42, 200)
    // pedals
    this.box(w / 2 + 108, 234, w / 2 - 132, 94, 'THROTTLE / BRAKE', '#00d4ff')
    ctx.fillStyle = '#8199b4'
    ctx.font = 'bold 15px monospace'
    ctx.textAlign = 'left'
    ctx.fillText('THR', w / 2 + 122, 276)
    ctx.fillText('BRK', w / 2 + 122, 306)
    this.bar(w / 2 + 166, 262, w / 2 - 214, 14, d.throttle, '#00e5a3')
    this.bar(w / 2 + 166, 292, w / 2 - 214, 14, d.brake ? 1 : 0, '#ff2438')
    // bottom
    ctx.fillStyle = '#0c131d'
    ctx.fillRect(24, 344, w - 48, 52)
    ctx.strokeStyle = '#1f2e42'
    ctx.strokeRect(24, 344, w - 48, 52)
    ctx.font = 'bold 21px monospace'
    ctx.fillStyle = '#00e5a3'
    ctx.textAlign = 'left'
    ctx.fillText('MAP: STAGE 1', 42, 378)
    ctx.fillStyle = '#00d4ff'
    ctx.fillText(`OIL ${f2(88 + d.rpm / 700)}°C`, 270, 378)
    ctx.fillStyle = '#ffb800'
    ctx.fillText(`WTR ${f2(82 + d.throttle * 8)}°C`, 500, 378)
    ctx.fillStyle = d.running ? '#00e5a3' : '#ff3b30'
    ctx.textAlign = 'right'
    ctx.fillText(d.running ? 'ENGINE RUN' : 'ENGINE OFF', w - 42, 378)
  }

  private center(w: number, _h: number, d: LiveData) {
    const ctx = this.ctx
    ctx.fillStyle = '#0b121c'
    ctx.fillRect(20, 16, w - 40, 54)
    ctx.fillStyle = '#00d4ff'
    ctx.fillRect(20, 16, 10, 54)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 25px Arial'
    ctx.textAlign = 'left'
    ctx.fillText(`${this.name.toUpperCase()} · CHASSIS & POWERTRAIN TELEMETRY`, 46, 52)
    ctx.fillStyle = Math.floor(this.t * 2) % 2 ? '#00e5a3' : '#0a8a62'
    ctx.font = 'bold 21px monospace'
    ctx.textAlign = 'right'
    ctx.fillText('● LIVE ECU · 200Hz', w - 38, 51)
    // tires
    this.box(20, 86, 480, 258, '4-WHEEL TIRE TEMP / PRESSURE', '#00e5a3')
    const load = d.speed / 200
    const tires: [string, number, number, number][] = [
      ['FL', 78 + load * 22, 1.9, 40],
      ['FR', 80 + load * 24, 1.92, 260],
      ['RL', 74 + load * 18, 1.86, 40],
      ['RR', 76 + load * 20, 1.88, 260],
    ]
    tires.forEach(([l, t, bar, x], i) => {
      const y = i < 2 ? 130 : 232
      ctx.fillStyle = '#121c2a'
      ctx.fillRect(x, y, 200, 88)
      const hot = t > 98
      ctx.strokeStyle = hot ? '#ffb800' : '#00e5a3'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, 200, 88)
      ctx.fillStyle = '#7f97b2'
      ctx.font = 'bold 19px monospace'
      ctx.textAlign = 'left'
      ctx.fillText(l, x + 12, y + 28)
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 32px monospace'
      ctx.fillText(`${f2(t)}°C`, x + 12, y + 70)
      ctx.fillStyle = '#00e5a3'
      ctx.font = 'bold 24px monospace'
      ctx.textAlign = 'right'
      ctx.fillText(f2(bar + load * 0.08, 2), x + 190, y + 28)
    })
    // rpm graph
    this.box(520, 86, 484, 258, 'ENGINE RPM · LIVE TRACE', '#ffb800')
    const gx = 540,
      gy = 120,
      gw = 444,
      gh = 170
    ctx.strokeStyle = 'rgba(100,130,170,0.2)'
    ctx.lineWidth = 1
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath()
      ctx.moveTo(gx, gy + (gh / 4) * i)
      ctx.lineTo(gx + gw, gy + (gh / 4) * i)
      ctx.stroke()
    }
    ctx.strokeStyle = '#ffb800'
    ctx.lineWidth = 3
    ctx.beginPath()
    this.hist.forEach((v, i) => {
      const x = gx + (i / 139) * gw
      const y = gy + gh - Math.min(1, v / 8500) * gh
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 26px monospace'
    ctx.textAlign = 'left'
    ctx.fillText(`${Math.round(d.rpm)} rpm`, gx, gy + gh + 36)
    ctx.fillStyle = '#93a8c2'
    ctx.textAlign = 'right'
    ctx.fillText(`${Math.round(d.speed)} km/h · G${d.gear}`, gx + gw, gy + gh + 36)
    // vitals
    this.box(20, 360, w - 40, 212, 'ENGINE VITALS · OIL P / FUEL P / EGT / HYBRID', '#ff2438')
    const bars: [string, string, number, string][] = [
      ['OIL PRESS', `${f2(2.4 + d.rpm / 2800, 1)} BAR`, 0.35 + d.rpm / 14000, '#00e5a3'],
      ['FUEL RAIL', `${f2(4.2 + d.throttle * 2.6, 1)} BAR`, 0.5 + d.throttle * 0.4, '#00d4ff'],
      ['TURBO EGT', `${Math.round(620 + d.throttle * 320 + d.boost * 60)} °C`, 0.55 + d.throttle * 0.35, '#ffb800'],
      ['HYB VOLT', `${Math.round(388 + d.throttle * 8)} V`, 0.9, '#a855f7'],
    ]
    bars.forEach(([nm, val, fr, col], i) => {
      const by = 406 + i * 40
      ctx.fillStyle = '#9bb0c9'
      ctx.font = 'bold 20px monospace'
      ctx.textAlign = 'left'
      ctx.fillText(nm, 42, by + 18)
      this.bar(210, by, 560, 22, fr, col)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'right'
      ctx.fillText(val, w - 44, by + 18)
    })
  }

  private tripScr(w: number, _h: number, d: LiveData) {
    const ctx = this.ctx
    const m = Math.floor(this.t / 60),
      s = this.t % 60
    this.box(18, 18, w - 36, 150, 'STAGE ELAPSED · SS08 COL DE TURINI', '#ffb800')
    ctx.fillStyle = '#fff'
    ctx.font = '900 92px monospace'
    ctx.textAlign = 'left'
    ctx.fillText(`${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`, 38, 140)
    ctx.fillStyle = '#00e5a3'
    ctx.font = '900 60px monospace'
    ctx.textAlign = 'right'
    ctx.fillText(`-${f2(2.84 - d.speed / 400, 2)}s`, w - 42, 136)
    this.box(18, 184, 490, 150, 'TRIP DISTANCE', '#00d4ff')
    ctx.fillStyle = '#00d4ff'
    ctx.font = '900 70px monospace'
    ctx.textAlign = 'left'
    ctx.fillText(f2(14.82 + this.trip, 2), 38, 296)
    ctx.fillStyle = '#93a8c2'
    ctx.font = 'bold 28px monospace'
    ctx.fillText('KM', 350, 296)
    this.box(526, 184, w - 544, 150, 'NEXT PACE NOTE', '#ff2438')
    const notes = ['6R CREST → 3L', '4L TIGHTENS 100', 'SQ RIGHT +JUMP', '5R OVER CREST', 'HAIRPIN L 50']
    ctx.fillStyle = '#ffb800'
    ctx.font = '900 44px "Arial Black", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(notes[Math.floor(this.t / 4) % notes.length], 526 + (w - 544) / 2, 290, w - 570)
    this.box(18, 350, w - 36, 150, 'FIA GPS TELEMETRY', '#00e5a3')
    ctx.fillStyle = '#e2eefc'
    ctx.font = 'bold 30px monospace'
    ctx.textAlign = 'left'
    ctx.fillText(`SPD ${f2(d.speed)} KM/H · G${d.gear} · 18 SAT`, 38, 430)
    this.bar(38, 450, w - 76, 16, d.speed / 220, '#00d4ff')
  }

  private rear(w: number, _h: number, d: LiveData) {
    const ctx = this.ctx
    ctx.fillStyle = '#0b121c'
    ctx.fillRect(20, 14, w - 40, 46)
    ctx.fillStyle = d.brake ? '#ff2438' : '#00d4ff'
    ctx.fillRect(20, 14, 10, 46)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 24px Arial'
    ctx.textAlign = 'left'
    ctx.fillText(`${this.name.toUpperCase()} · REAR LIVE TELEMETRY`, 44, 46)
    ctx.fillStyle = Math.floor(this.t * 2) % 2 ? '#00e5a3' : '#0a8a62'
    ctx.font = 'bold 20px monospace'
    ctx.textAlign = 'right'
    ctx.fillText('● LIVE', w - 36, 45)
    // speed
    this.box(20, 74, 400, 200, 'SPEED KM/H', '#00e5a3')
    ctx.fillStyle = '#f4f8ff'
    ctx.font = '900 130px "Arial Black", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(f2(d.speed), 220, 232)
    // gear
    this.box(434, 74, 200, 200, 'GEAR', '#00d4ff')
    ctx.fillStyle = '#fff'
    ctx.font = '900 150px "Arial Black", Arial, sans-serif'
    ctx.fillText(d.gear, 534, 240)
    // brake light status
    this.box(648, 74, 356, 94, 'BRAKE LIGHT', d.brake ? '#ff2438' : '#334')
    ctx.fillStyle = d.brake ? '#ff2438' : '#2a1114'
    ctx.beginPath()
    ctx.arc(700, 128, 22, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = d.brake ? '#ff6b6b' : '#6b3a40'
    ctx.font = 'bold 34px monospace'
    ctx.textAlign = 'left'
    ctx.fillText(d.brake ? 'BRAKING' : 'RELEASED', 740, 140)
    // boost
    this.box(648, 180, 356, 94, 'BOOST', '#ffb800')
    ctx.fillStyle = '#ffb800'
    ctx.font = 'bold 44px monospace'
    ctx.fillText(`${f2(Math.max(0, d.boost), 2)} bar`, 668, 250)
    // rpm bar + numeric
    ctx.fillStyle = '#0a0f16'
    ctx.fillRect(20, 288, w - 40, 74)
    ctx.strokeStyle = '#1e2b3c'
    ctx.strokeRect(20, 288, w - 40, 74)
    this.rpmBar(30, 294, w - 60, 62, d.rpm, 60)
    // trace
    this.box(20, 376, w - 40, 122, `${Math.round(d.rpm)} RPM · TRACE`, '#ffb800')
    ctx.strokeStyle = '#ffb800'
    ctx.lineWidth = 3
    ctx.beginPath()
    this.hist.forEach((v, i) => {
      const x = 36 + (i / 139) * (w - 72)
      const y = 484 - Math.min(1, v / 8500) * 70
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }
}

export function createLive(kind: LiveKind, name: string) {
  return new LiveScreen(kind, name)
}

const idle: LiveData = { rpm: 0, speed: 0, gear: 'N', boost: 0, throttle: 0, brake: false, running: false }

/** call every frame with the latest telemetry; screens refresh at their own cadence */
export function updateLive(interior: THREE.Object3D | undefined, d: Partial<LiveData> | null, dt: number, force = false) {
  const screens = interior?.userData.live as LiveScreen[] | undefined
  if (!screens) return
  const data = { ...idle, ...(d ?? {}) }
  for (const s of screens) s.update(dt, data, force)
}

/** disposes all GPU canvas textures owned by a car's live cockpit screens */
export function disposeLive(interior: THREE.Object3D | undefined) {
  const screens = interior?.userData.live as LiveScreen[] | undefined
  if (!screens) return
  for (const s of screens) s.dispose()
}
