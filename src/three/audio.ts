/**
 * AAA Hybrid Procedural + Sampled WRC Rally Sound Engine (WebAudio)
 * Combines real-time off-thread AudioWorklet cylinder combustion + exhaust waveguide resonators
 * (tailored per vehicle engine architecture) with all 20 real WRC rally recordings
 * (turbo spool/BOV flutter, sequential dog-box clunks, ALS pops, gravel spray, tire skid & cockpit).
 */

import { ProceduralEngineSynth, engineKindForCar, type EngineKind } from './engineSynth'

export type SoundKey =
  | 'ext_start'
  | 'ext_high_rpm'
  | 'ext_blip'
  | 'ext_idle'
  | 'ext_als_pop'
  | 'ext_redline'
  | 'ext_skid'
  | 'ext_gravel'
  | 'ext_overrun'
  | 'ext_seq_shift'
  | 'ext_turbo_spool'
  | 'ext_turbo_bov'
  | 'int_drivetrain'
  | 'int_switch'
  | 'int_bump_thud'
  | 'int_lever'
  | 'int_fuel_prime'
  | 'int_heavy_impact'
  | 'int_idle'
  | 'int_cabin_stage'

const SOUND_KEYS: SoundKey[] = [
  'ext_start',
  'ext_high_rpm',
  'ext_blip',
  'ext_idle',
  'ext_als_pop',
  'ext_redline',
  'ext_skid',
  'ext_gravel',
  'ext_overrun',
  'ext_seq_shift',
  'ext_turbo_spool',
  'ext_turbo_bov',
  'int_drivetrain',
  'int_switch',
  'int_bump_thud',
  'int_lever',
  'int_fuel_prime',
  'int_heavy_impact',
  'int_idle',
  'int_cabin_stage',
]

/** Trimmed steady-state loop windows (fraction of clip duration) to avoid head/tail fade seams */
const LOOP_WINDOWS: Partial<Record<SoundKey, [number, number]>> = {
  ext_idle: [0.12, 0.86],
  ext_high_rpm: [0.14, 0.72],
  ext_redline: [0.18, 0.82],
  ext_overrun: [0.1, 0.82],
  ext_turbo_spool: [0.14, 0.82],
  ext_skid: [0.12, 0.84],
  ext_gravel: [0.1, 0.86],
  int_idle: [0.12, 0.85],
  int_drivetrain: [0.1, 0.86],
  int_cabin_stage: [0.1, 0.88],
}

interface LoopVoice {
  src: AudioBufferSourceNode
  gain: GainNode
}

export interface SoundUpdateState {
  running: boolean
  rpm: number // 800..8400
  throttle: number // 0..1
  boost: number // -0.3..2.4
  nitro: boolean
  speedKmh: number
  slip: number // 0..1 lateral skid / handbrake intensity
  rough: number // 0..1 gravel/bump intensity
  isGravelSurface: boolean
  interior: number // 0 = outside camera, 1 = inside cabin/cockpit
  braking: boolean
  airborne: boolean
}

export class RallySoundEngine {
  private ctx: AudioContext | null = null
  private extBus: GainNode | null = null
  private extDirectGain: GainNode | null = null
  private extMuffledGain: GainNode | null = null
  private intBus: GainNode | null = null
  private intOutGain: GainNode | null = null
  private synth: ProceduralEngineSynth | null = null
  private currentCarId: string | null = null
  private buffers = new Map<SoundKey, AudioBuffer>()
  private loops = new Map<SoundKey, LoopVoice>()
  private loadingStarted = false
  private running = false
  private interiorBlend = 0
  private lastBovTime = 0
  private lastShiftTime = 0
  private lastBumpTime = 0
  private lastBlipTime = 0

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        if (!AC) return
        const ctx = new AC()
        this.ctx = ctx

        const comp = ctx.createDynamicsCompressor()
        comp.threshold.value = -10
        comp.knee.value = 14
        comp.ratio.value = 5
        comp.attack.value = 0.004
        comp.release.value = 0.14

        const master = ctx.createGain()
        master.gain.value = 0.62
        master.connect(comp)
        comp.connect(ctx.destination)

        // Exterior Bus: feeds both direct raw exterior path & firewall-muffled cabin bass path!
        const extBus = ctx.createGain()
        extBus.gain.value = 1.0
        const extDirectGain = ctx.createGain()
        extDirectGain.gain.value = 1.0
        extBus.connect(extDirectGain)
        extDirectGain.connect(master)

        const firewallLp = ctx.createBiquadFilter()
        firewallLp.type = 'lowpass'
        firewallLp.frequency.value = 640
        firewallLp.Q.value = 1.35
        const extMuffledGain = ctx.createGain()
        extMuffledGain.gain.value = 0.0
        extBus.connect(firewallLp)
        firewallLp.connect(extMuffledGain)
        extMuffledGain.connect(master)

        // Interior Bus: dedicated cockpit recordings (muffled idle, drivetrain rattle, switches, stage gravel pings!)
        const intBus = ctx.createGain()
        intBus.gain.value = 1.0
        const intOutGain = ctx.createGain()
        intOutGain.gain.value = 0.12
        intBus.connect(intOutGain)
        intOutGain.connect(master)

        this.extBus = extBus
        this.extDirectGain = extDirectGain
        this.extMuffledGain = extMuffledGain
        this.intBus = intBus
        this.intOutGain = intOutGain

        this.synth = new ProceduralEngineSynth(ctx, extBus, intBus)
        if (this.currentCarId) {
          this.synth.setProfile(this.currentCarId)
        }
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      if (!this.loadingStarted) {
        this.loadingStarted = true
        void this.preloadAll()
      }
    } catch {
      // Ignore browser autoplay restrictions gracefully until next user gesture
    }
  }

  private async preloadAll() {
    if (!this.ctx) return
    const ctx = this.ctx
    const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')
    await Promise.all(
      SOUND_KEYS.map(async (key) => {
        try {
          const res = await fetch(`${base}sounds/${key}.mp3`)
          if (!res.ok) return
          const ab = await res.arrayBuffer()
          const decoded = await ctx.decodeAudioData(ab)
          this.buffers.set(key, decoded)
          if (LOOP_WINDOWS[key] && this.running) {
            this.ensureLoopVoice(key)
          }
        } catch {
          // Skip missing or non-decodable sound gracefully
        }
      }),
    )
  }

  private ensureLoopVoice(key: SoundKey): LoopVoice | null {
    const existing = this.loops.get(key)
    if (existing) return existing
    if (!this.ctx || !this.extBus || !this.intBus) return null
    const buf = this.buffers.get(key)
    if (!buf) return null
    const win = LOOP_WINDOWS[key] ?? [0.1, 0.85]
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.loopStart = buf.duration * win[0]
    src.loopEnd = buf.duration * win[1]
    const gain = this.ctx.createGain()
    gain.gain.value = 0.0001
    src.connect(gain)
    gain.connect(key.startsWith('int_') ? this.intBus : this.extBus)
    src.start(0, src.loopStart)
    const voice = { src, gain }
    this.loops.set(key, voice)
    return voice
  }

  private playOneShot(
    key: SoundKey,
    opts: { gain?: number; rate?: number; offsetFrac?: number; dur?: number; delay?: number; forceInt?: boolean } = {},
  ) {
    if (!this.ctx || !this.extBus || !this.intBus || this.ctx.state !== 'running') return
    const buf = this.buffers.get(key)
    if (!buf) return
    try {
      const now = this.ctx.currentTime + (opts.delay ?? 0)
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = opts.rate ?? 1.0
      const g = this.ctx.createGain()
      const vol = opts.gain ?? 0.8
      g.gain.setValueAtTime(0.001, now)
      g.gain.linearRampToValueAtTime(vol, now + 0.012)
      const startOff = Math.max(0, Math.min(buf.duration - 0.08, buf.duration * (opts.offsetFrac ?? 0)))
      const playDur = opts.dur ? Math.min(opts.dur, buf.duration - startOff) : buf.duration - startOff
      if (playDur > 0.08) {
        g.gain.setValueAtTime(vol, now + Math.max(0.02, playDur - 0.045))
        g.gain.linearRampToValueAtTime(0.001, now + playDur)
      }
      src.connect(g)
      const toInterior = opts.forceInt ?? key.startsWith('int_')
      g.connect(toInterior ? this.intBus : this.extBus)
      src.start(now, startOff, playDur)
    } catch {
      // no-op
    }
  }

  setEngineProfile(carId?: string | null) {
    this.currentCarId = carId ?? null
    this.synth?.setProfile(this.currentCarId)
  }

  getCurrentEngineKind(): EngineKind {
    return engineKindForCar(this.currentCarId)
  }

  /** Full authentic WRC Rally ignition sequence: cockpit toggle click -> fuel pump prime -> starter crank & engine fire-up! */
  startEngine(interior = 0) {
    this.ensure()
    if (this.currentCarId) this.synth?.setProfile(this.currentCarId)
    this.running = true
    this.setInteriorBlend(interior, true)
    // Start all loop beds silently so they fade in smoothly right after starter crank
    for (const key of Object.keys(LOOP_WINDOWS) as SoundKey[]) {
      this.ensureLoopVoice(key)
    }
    // 1) Tactile cockpit toggle click (0.00s) + pressurized fuel pump prime (0.04s)
    this.playOneShot('int_switch', { gain: 0.72, offsetFrac: 0.0, dur: 0.42, forceInt: true })
    this.playOneShot('int_fuel_prime', { gain: 0.42, offsetFrac: 0.0, dur: 0.55, delay: 0.05, forceInt: true })
    // 2) Close-mic rally starter crank & ignition bark (0.18s)
    const fireStarter = () => {
      if (!this.running) return
      this.playOneShot('ext_start', { gain: 0.95, rate: 1.0, offsetFrac: 0.0 })
    }
    if (this.buffers.has('ext_start')) {
      setTimeout(fireStarter, 180)
    } else {
      // If first-ever click still decoding MP3s, fire as soon as ext_start decodes (~300ms)
      setTimeout(fireStarter, 420)
    }
  }

  /** Clean engine kill switch sequence */
  stopEngine() {
    this.running = false
    this.playOneShot('int_switch', { gain: 0.65, offsetFrac: 0.25, dur: 0.35, forceInt: true })
    this.silence()
  }

  playSwitchClick() {
    this.ensure()
    this.playOneShot('int_switch', { gain: 0.58, offsetFrac: Math.random() * 0.4, dur: 0.32, forceInt: true })
  }

  /** Sharp aggressive neutral rev / throttle stomp bark */
  triggerBlip(strength = 1) {
    if (!this.ctx || !this.running) return
    const now = this.ctx.currentTime
    if (now - this.lastBlipTime < 0.35) return
    this.lastBlipTime = now
    const isEv = engineKindForCar(this.currentCarId) === 'ev_hybrid'
    this.playOneShot('ext_blip', {
      gain: Math.min(1.0, (isEv ? 0.24 : 0.72) * strength),
      rate: 0.94 + Math.random() * 0.14,
      offsetFrac: 0.02,
      dur: 1.45,
    })
  }

  /** Explosive real WRC Anti-Lag backfire gunshot ('estralo')! */
  triggerEstralo(strength = 1) {
    if (!this.ctx || !this.running) return
    const amp = Math.min(1.25, Math.max(0.4, strength))
    const isEv = engineKindForCar(this.currentCarId) === 'ev_hybrid'
    this.synth?.triggerBackfire(isEv ? amp * 0.35 : amp)
    this.playOneShot('ext_als_pop', {
      gain: (isEv ? 0.28 : 0.85) * amp,
      rate: 0.88 + Math.random() * 0.26,
      offsetFrac: Math.random() * 0.35,
      dur: 0.32 + Math.random() * 0.24,
    })
  }

  /** Garrett turbocharger blow-off valve / wastegate flutter ('stututu / pssshh') on lift-off under boost */
  triggerBov(boostBar = 1.2) {
    if (!this.ctx || !this.running) return
    const now = this.ctx.currentTime
    if (now - this.lastBovTime < 0.32) return
    this.lastBovTime = now
    const amp = Math.min(1.0, Math.max(0.35, boostBar / 1.7))
    this.playOneShot('ext_turbo_bov', {
      gain: 0.78 * amp,
      rate: 0.92 + Math.random() * 0.16,
      offsetFrac: 0.02,
      dur: 1.05,
    })
  }

  /** Crisp metallic sequential dog-box upshift / downshift clunk */
  triggerShift(upshift = true) {
    if (!this.ctx || !this.running) return
    const now = this.ctx.currentTime
    if (now - this.lastShiftTime < 0.14) return
    this.lastShiftTime = now
    this.playOneShot('ext_seq_shift', {
      gain: 0.72,
      rate: upshift ? 1.05 : 0.92,
      offsetFrac: upshift ? 0.04 : 0.38,
      dur: 0.42,
    })
    if (this.interiorBlend > 0.25) {
      this.playOneShot('int_lever', { gain: 0.55, offsetFrac: 0.1, dur: 0.36, forceInt: true })
    }
  }

  /** Interior hydraulic handbrake lever pull */
  triggerHandbrakeLever() {
    if (!this.ctx) return
    this.playOneShot('int_lever', { gain: 0.65, rate: 1.08, offsetFrac: 0.05, dur: 0.42, forceInt: true })
  }

  /** Kerb / washboard suspension thud inside cabin */
  triggerBump(strength = 0.7) {
    if (!this.ctx || !this.running) return
    const now = this.ctx.currentTime
    if (now - this.lastBumpTime < 0.18) return
    this.lastBumpTime = now
    this.playOneShot('int_bump_thud', {
      gain: Math.min(0.9, 0.55 * strength),
      rate: 0.9 + Math.random() * 0.2,
      offsetFrac: Math.random() * 0.35,
      dur: 0.45,
      forceInt: true,
    })
  }

  /** Heavy rally door slam / jump landing chassis impact */
  triggerHeavyImpact(strength = 1) {
    if (!this.ctx) return
    this.playOneShot('int_heavy_impact', {
      gain: Math.min(1.0, 0.8 * strength),
      rate: 0.92 + Math.random() * 0.14,
      offsetFrac: 0.0,
      dur: 0.75,
      forceInt: true,
    })
  }

  setInteriorBlend(target: number, instant = false) {
    this.interiorBlend = Math.max(0, Math.min(1, target))
    if (!this.ctx || !this.extDirectGain || !this.extMuffledGain || !this.intOutGain) return
    const t = this.ctx.currentTime
    const tc = instant ? 0.01 : 0.08
    // Outside (0): raw exterior 100%, muffled 0%, cabin detail subtle 14%
    // Inside (1): raw exterior 22%, firewall muffled bass 56%, full rich interior cabin recordings 100%!
    this.extDirectGain.gain.setTargetAtTime(1.0 - this.interiorBlend * 0.78, t, tc)
    this.extMuffledGain.gain.setTargetAtTime(this.interiorBlend * 0.56, t, tc)
    this.intOutGain.gain.setTargetAtTime(0.14 + this.interiorBlend * 0.88, t, tc)
  }

  update(s: SoundUpdateState) {
    if (!this.ctx) return
    this.setInteriorBlend(s.interior)
    if (!s.running || !this.running) {
      this.silence()
      return
    }
    const t = this.ctx.currentTime
    const rpmN = Math.max(0, Math.min(1, (s.rpm - 900) / 7300))
    const spdN = Math.max(0, Math.min(1, s.speedKmh / 190))
    const boostN = Math.max(0, Math.min(1, s.boost / 2.2))

    const setVoice = (key: SoundKey, gain: number, rate: number) => {
      const v = this.ensureLoopVoice(key)
      if (!v) return
      v.gain.gain.setTargetAtTime(Math.max(0.0001, gain), t, 0.045)
      v.src.playbackRate.setTargetAtTime(Math.max(0.5, Math.min(2.1, rate)), t, 0.04)
    }

    // ---- HYBRID PROCEDURAL ENGINE SYNTH ----
    this.synth?.update({
      running: true,
      rpm: s.rpm,
      throttle: s.throttle,
      boost: s.boost,
      nitro: s.nitro,
      speedKmh: s.speedKmh,
      interior: this.interiorBlend,
    })
    const synthActive = this.synth?.isWorkletReady() ?? false
    const isEv = engineKindForCar(this.currentCarId) === 'ev_hybrid'
    // When procedural cylinder combustion + exhaust waveguide is running, keep real-sampled engine bed
    // as subtle ambient texture so each car's unique firing order & header timbre stands out cleanly.
    const combBedScale = synthActive ? (isEv ? 0.06 : 0.22) : 1.0

    // ---- EXTERIOR ENGINE LAYERS ----
    // 1) Idle / Low-RPM Rumble (dominant 900..3400 RPM)
    const idleW = Math.max(0, 1 - Math.max(0, (rpmN - 0.14) / 0.36))
    setVoice('ext_idle', (0.38 * idleW + 0.06) * combBedScale, 0.86 + rpmN * 0.72)

    // 2) Mid-High Rally Acceleration Pull (bell curve peaking 2600..6800 RPM)
    const midIn = Math.min(1, Math.max(0, (rpmN - 0.08) / 0.25))
    const midOut = 1 - Math.min(1, Math.max(0, (rpmN - 0.68) / 0.32))
    const midW = midIn * midOut * (0.45 + 0.55 * s.throttle)
    setVoice('ext_high_rpm', 0.52 * midW * combBedScale, 0.72 + rpmN * 0.72)

    // 3) Full-Load High-RPM Redline & Nitro Roar (>4800 RPM or Nitro!)
    const highW = Math.min(1, Math.max(0, (rpmN - 0.45) / 0.4)) * (0.5 + 0.5 * s.throttle) + (s.nitro ? 0.38 : 0)
    setVoice('ext_redline', Math.min(0.68, 0.56 * highW) * combBedScale, 0.76 + rpmN * 0.58 + (s.nitro ? 0.12 : 0))

    // 4) Off-Throttle Overrun / Decel Burble
    const overrunW = !s.airborne && s.throttle < 0.08 && s.rpm > 2300 ? Math.min(1, (s.rpm - 2300) / 3600) * (s.braking ? 1.0 : 0.72) : 0
    setVoice('ext_overrun', 0.44 * overrunW * (isEv ? 0.2 : 1.0), 0.82 + rpmN * 0.42)

    // 5) Garrett WRC Turbocharger Spool Whistle
    const turboW = boostN * (0.35 + 0.65 * Math.max(s.throttle, s.nitro ? 1 : 0))
    setVoice('ext_turbo_spool', 0.36 * turboW * (isEv ? 0.35 : 1.0), 0.72 + boostN * 0.68)

    // 6) Tire Drift Screech & Asphalt Skid
    const skidW = !s.airborne ? Math.min(1, s.slip) : 0
    setVoice('ext_skid', 0.46 * skidW, 0.88 + spdN * 0.3)

    // 7) Gravel & Rough Stage Stone Spray under Wheel Wells
    const gravelBase = s.isGravelSurface ? spdN * 0.65 : spdN * 0.15
    const gravelW = !s.airborne && s.speedKmh > 6 ? Math.min(1, gravelBase + s.rough * 0.85 + s.slip * 0.35) : 0
    setVoice('ext_gravel', 0.42 * gravelW, 0.82 + spdN * 0.45)

    // ---- INTERIOR COCKPIT LAYERS ----
    // 8) Muffled Cockpit Idle & Cabin Resonance
    setVoice('int_idle', 0.52 * (0.35 + 0.65 * idleW) * combBedScale, 0.88 + rpmN * 0.65)

    // 9) Cabin Mechanical Drivetrain & Roll-Cage Vibration
    const driveVib = Math.min(1, 0.18 + rpmN * 0.65 + s.throttle * 0.25 + s.rough * 0.4)
    setVoice('int_drivetrain', 0.46 * driveVib, 0.76 + rpmN * 0.68)

    // 10) Full Interior WRC Stage Driving (Straight-Cut Gearbox Whine + Floorpan Stone Pings!)
    const stageW = Math.min(1, spdN * 0.92 + (s.nitro ? 0.25 : 0) + s.rough * 0.35)
    setVoice('int_cabin_stage', 0.58 * stageW, 0.75 + spdN * 0.58 + rpmN * 0.22)
  }

  silence() {
    this.synth?.silence()
    if (!this.ctx) return
    try {
      const t = this.ctx.currentTime
      for (const v of this.loops.values()) {
        v.gain.gain.setTargetAtTime(0.0001, t, 0.05)
      }
    } catch {
      // no-op
    }
  }

  dispose() {
    this.silence()
    this.synth?.dispose()
    this.synth = null
    for (const v of this.loops.values()) {
      try {
        v.src.stop()
      } catch {
        // ignore
      }
    }
    this.loops.clear()
    try {
      void this.ctx?.close()
    } catch {
      // ignore
    }
    this.ctx = null
  }
}
