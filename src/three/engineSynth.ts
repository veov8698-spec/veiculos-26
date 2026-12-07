// Hybrid Physical Engine Synthesizer (Web Audio AudioWorklet + Exhaust Waveguide Resonators)
// Adapted for single-file Vite bundling via inline Blob URL AudioWorklet loading.
// Runs combustion synthesis completely off the main thread with zero-allocation pulse pool
// and idle-zero fast-path when the engine is off.

export type EngineKind =
  | 'i4_wrc'
  | 'boxer4'
  | 'i5_wrc'
  | 'flat6'
  | 'v6_tt'
  | 'v8_cross'
  | 'v8_flat'
  | 'v10'
  | 'i6_diesel'
  | 'ev_hybrid'

export const CAR_ENGINE_MAP: Record<string, EngineKind> = {
  hatch: 'i4_wrc',
  turbo: 'i4_wrc',
  classic: 'boxer4',
  gravel: 'boxer4',
  sedan: 'i5_wrc',
  thunder: 'i5_wrc',
  coupe: 'flat6',
  asphalt: 'flat6',
  wide: 'v8_flat',
  mamba: 'v8_flat',
  viper: 'v10',
  proto: 'v10',
  reaper: 'v6_tt',
  lion: 'v6_tt',
  hunter: 'v6_tt',
  sandrider: 'v6_tt',
  savanna: 'v8_cross',
  mirage: 'v8_cross',
  falcon: 'v8_cross',
  mountain: 'i6_diesel',
  volt: 'ev_hybrid',
}

export function engineKindForCar(carId?: string | null): EngineKind {
  if (!carId) return 'i4_wrc'
  return CAR_ENGINE_MAP[carId] ?? 'i4_wrc'
}

export interface EngineProfileSpec {
  kind: EngineKind
  label: string
  firingAngles: number[]
  cylinderGains: number[]
  rpmScale: number
  strokeWidthDeg: number
  lobeAsymmetry: number
  crankRipple: number
  idleScatter: number
  dieselKnock: number
  headerLengthM: number
  exhaustTempC: number
  reflection: number
  mufflerDelayMs: number
  mufflerMix: number
  driveAmount: number
  noiseFloor: number
  intakeHz: number
  intakeGain: number
  masterTrim: number
  // Dual inverter EV hybrid layer
  isEvHybrid?: boolean
  evInverterHzA?: number
  evInverterHzB?: number
}

export const ENGINE_PROFILES: Record<EngineKind, EngineProfileSpec> = {
  i4_wrc: {
    kind: 'i4_wrc',
    label: 'I4 1.6/2.0 WRC Turbo',
    firingAngles: [0, 180, 360, 540],
    cylinderGains: [1.0, 0.94, 1.03, 0.92],
    rpmScale: 1.0,
    strokeWidthDeg: 44,
    lobeAsymmetry: 0.72,
    crankRipple: 0.14,
    idleScatter: 0.08,
    dieselKnock: 0.06,
    headerLengthM: 0.62,
    exhaustTempC: 760,
    reflection: 0.56,
    mufflerDelayMs: 3.1,
    mufflerMix: 0.28,
    driveAmount: 1.85,
    noiseFloor: 0.085,
    intakeHz: 390,
    intakeGain: 0.42,
    masterTrim: 0.68,
  },
  boxer4: {
    kind: 'boxer4',
    label: 'Flat-4 Boxer UEL Turbo',
    // Classic unequal-length header phase & gain asymmetry per cylinder bank -> iconic rally rumble
    firingAngles: [0, 171, 360, 531],
    cylinderGains: [1.08, 0.69, 1.12, 0.66],
    rpmScale: 0.98,
    strokeWidthDeg: 52,
    lobeAsymmetry: 0.64,
    crankRipple: 0.21,
    idleScatter: 0.11,
    dieselKnock: 0.03,
    headerLengthM: 0.86,
    exhaustTempC: 730,
    reflection: 0.64,
    mufflerDelayMs: 4.4,
    mufflerMix: 0.34,
    driveAmount: 1.75,
    noiseFloor: 0.075,
    intakeHz: 310,
    intakeGain: 0.38,
    masterTrim: 0.72,
  },
  i5_wrc: {
    kind: 'i5_wrc',
    label: 'Inline-5 2.5 Quattro Group B',
    // Signature 2.5-order five-cylinder warble
    firingAngles: [0, 144, 288, 432, 576],
    cylinderGains: [1.02, 0.93, 1.05, 0.91, 1.0],
    rpmScale: 1.02,
    strokeWidthDeg: 46,
    lobeAsymmetry: 0.74,
    crankRipple: 0.15,
    idleScatter: 0.09,
    dieselKnock: 0.04,
    headerLengthM: 0.74,
    exhaustTempC: 780,
    reflection: 0.61,
    mufflerDelayMs: 3.8,
    mufflerMix: 0.31,
    driveAmount: 1.9,
    noiseFloor: 0.09,
    intakeHz: 420,
    intakeGain: 0.46,
    masterTrim: 0.7,
  },
  flat6: {
    kind: 'flat6',
    label: 'Flat-6 3.8 GT3 R-GT',
    firingAngles: [0, 120, 240, 360, 480, 600],
    cylinderGains: [1.0, 0.97, 1.02, 0.98, 1.01, 0.96],
    rpmScale: 1.06,
    strokeWidthDeg: 38,
    lobeAsymmetry: 0.78,
    crankRipple: 0.08,
    idleScatter: 0.05,
    dieselKnock: 0.02,
    headerLengthM: 0.56,
    exhaustTempC: 810,
    reflection: 0.59,
    mufflerDelayMs: 2.7,
    mufflerMix: 0.24,
    driveAmount: 1.95,
    noiseFloor: 0.08,
    intakeHz: 510,
    intakeGain: 0.5,
    masterTrim: 0.67,
  },
  v6_tt: {
    kind: 'v6_tt',
    label: 'V6 3.8 Twin-Turbo Raid',
    firingAngles: [0, 117, 240, 357, 480, 597],
    cylinderGains: [1.03, 0.91, 1.05, 0.89, 1.02, 0.92],
    rpmScale: 0.96,
    strokeWidthDeg: 47,
    lobeAsymmetry: 0.68,
    crankRipple: 0.13,
    idleScatter: 0.07,
    dieselKnock: 0.04,
    headerLengthM: 0.78,
    exhaustTempC: 760,
    reflection: 0.6,
    mufflerDelayMs: 4.1,
    mufflerMix: 0.3,
    driveAmount: 1.85,
    noiseFloor: 0.09,
    intakeHz: 350,
    intakeGain: 0.4,
    masterTrim: 0.7,
  },
  v8_cross: {
    kind: 'v8_cross',
    label: 'V8 Cross-Plane 5.2L Trophy',
    // Uneven bank scavenging & classic cross-plane low-end chop / burble
    firingAngles: [0, 86, 184, 266, 360, 446, 544, 626],
    cylinderGains: [1.1, 0.74, 1.06, 0.95, 0.68, 1.12, 0.82, 0.76],
    rpmScale: 0.88,
    strokeWidthDeg: 54,
    lobeAsymmetry: 0.65,
    crankRipple: 0.19,
    idleScatter: 0.12,
    dieselKnock: 0.04,
    headerLengthM: 0.98,
    exhaustTempC: 720,
    reflection: 0.66,
    mufflerDelayMs: 5.2,
    mufflerMix: 0.36,
    driveAmount: 2.0,
    noiseFloor: 0.085,
    intakeHz: 290,
    intakeGain: 0.38,
    masterTrim: 0.74,
  },
  v8_flat: {
    kind: 'v8_flat',
    label: 'V8 Flat-Plane 4.5 Screamer',
    firingAngles: [0, 90, 180, 270, 360, 450, 540, 630],
    cylinderGains: [1.0, 0.98, 1.01, 0.99, 1.0, 0.97, 1.02, 0.98],
    rpmScale: 1.12,
    strokeWidthDeg: 35,
    lobeAsymmetry: 0.8,
    crankRipple: 0.07,
    idleScatter: 0.04,
    dieselKnock: 0.02,
    headerLengthM: 0.49,
    exhaustTempC: 840,
    reflection: 0.58,
    mufflerDelayMs: 2.3,
    mufflerMix: 0.22,
    driveAmount: 2.05,
    noiseFloor: 0.09,
    intakeHz: 540,
    intakeGain: 0.48,
    masterTrim: 0.65,
  },
  v10: {
    kind: 'v10',
    label: 'V10 5.2 Hyper-Rally',
    firingAngles: [0, 72, 144, 216, 288, 360, 432, 504, 576, 648],
    cylinderGains: [1.0, 0.96, 1.02, 0.97, 1.01, 0.98, 1.0, 0.95, 1.03, 0.97],
    rpmScale: 1.16,
    strokeWidthDeg: 31,
    lobeAsymmetry: 0.83,
    crankRipple: 0.05,
    idleScatter: 0.04,
    dieselKnock: 0.02,
    headerLengthM: 0.44,
    exhaustTempC: 860,
    reflection: 0.56,
    mufflerDelayMs: 2.0,
    mufflerMix: 0.2,
    driveAmount: 2.1,
    noiseFloor: 0.095,
    intakeHz: 610,
    intakeGain: 0.52,
    masterTrim: 0.62,
  },
  i6_diesel: {
    kind: 'i6_diesel',
    label: 'I6 6.7 Turbo Diesel Expedition',
    firingAngles: [0, 120, 240, 360, 480, 600],
    cylinderGains: [1.04, 0.94, 1.01, 0.96, 1.05, 0.93],
    rpmScale: 0.62,
    strokeWidthDeg: 58,
    lobeAsymmetry: 0.86,
    crankRipple: 0.16,
    idleScatter: 0.06,
    dieselKnock: 0.68,
    headerLengthM: 1.18,
    exhaustTempC: 610,
    reflection: 0.67,
    mufflerDelayMs: 6.4,
    mufflerMix: 0.4,
    driveAmount: 1.9,
    noiseFloor: 0.11,
    intakeHz: 240,
    intakeGain: 0.34,
    masterTrim: 0.76,
  },
  ev_hybrid: {
    kind: 'ev_hybrid',
    label: 'Dual-Motor EV + Range-Extender',
    // Muted high-efficiency range extender sits cleanly under dual-inverter traction whine
    firingAngles: [0, 240, 480],
    cylinderGains: [0.95, 1.0, 0.94],
    rpmScale: 0.72,
    strokeWidthDeg: 48,
    lobeAsymmetry: 0.6,
    crankRipple: 0.06,
    idleScatter: 0.03,
    dieselKnock: 0.01,
    headerLengthM: 0.7,
    exhaustTempC: 640,
    reflection: 0.42,
    mufflerDelayMs: 4.5,
    mufflerMix: 0.38,
    driveAmount: 1.25,
    noiseFloor: 0.04,
    intakeHz: 460,
    intakeGain: 0.18,
    masterTrim: 0.46,
    isEvHybrid: true,
    evInverterHzA: 310,
    evInverterHzB: 620,
  },
}

// Self-contained AudioWorkletProcessor code embedded as a literal string so Vite's
// vite-plugin-singlefile bundles everything with zero external worker/worklet fetches.
export const COMBUSTION_WORKLET_CODE = `
const MAX_PULSES = 32;
class RallyCombustionProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 950, minValue: 150, maxValue: 16000, automationRate: 'a-rate' },
      { name: 'load', defaultValue: 0.15, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gain', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
      { name: 'noiseMix', defaultValue: 0.08, minValue: 0, maxValue: 0.6, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this.crankAngle = 0;
    this.firingAngles = new Float64Array([0, 180, 360, 540]);
    this.cylinderGains = new Float32Array([1, 0.95, 1.02, 0.93]);
    this.numCyl = 4;
    this.rpmScale = 1.0;
    this.strokeWidthDeg = 45;
    this.lobeAsymmetry = 0.72;
    this.crankRipple = 0.14;
    this.idleScatter = 0.08;
    this.dieselKnock = 0.05;

    // Pre-allocated pulse slot pool (zero runtime allocations in audio thread)
    this.pActive = new Uint8Array(MAX_PULSES);
    this.pAge = new Float32Array(MAX_PULSES);
    this.pDur = new Float32Array(MAX_PULSES);
    this.pAmp = new Float32Array(MAX_PULSES);
    this.pLoad = new Float32Array(MAX_PULSES);
    this.pKnock = new Float32Array(MAX_PULSES);
    this.activeCount = 0;

    // Radiation & smoothing filters
    this.radZ = 0;
    this.hpX = 0;
    this.hpY = 0;
    this.seed = 2463534242;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'config') {
        const fa = Array.isArray(msg.firingAngles) && msg.firingAngles.length ? msg.firingAngles : [0, 180, 360, 540];
        const cg = Array.isArray(msg.cylinderGains) && msg.cylinderGains.length ? msg.cylinderGains : fa.map(() => 1);
        this.numCyl = fa.length;
        this.firingAngles = new Float64Array(this.numCyl);
        this.cylinderGains = new Float32Array(this.numCyl);
        for (let i = 0; i < this.numCyl; i++) {
          this.firingAngles[i] = ((fa[i] % 720) + 720) % 720;
          this.cylinderGains[i] = cg[i % cg.length];
        }
        if (typeof msg.rpmScale === 'number') this.rpmScale = msg.rpmScale;
        if (typeof msg.strokeWidthDeg === 'number') this.strokeWidthDeg = msg.strokeWidthDeg;
        if (typeof msg.lobeAsymmetry === 'number') this.lobeAsymmetry = msg.lobeAsymmetry;
        if (typeof msg.crankRipple === 'number') this.crankRipple = msg.crankRipple;
        if (typeof msg.idleScatter === 'number') this.idleScatter = msg.idleScatter;
        if (typeof msg.dieselKnock === 'number') this.dieselKnock = msg.dieselKnock;
        // Clear pending pulses cleanly when switching engine architecture
        this.pActive.fill(0);
        this.activeCount = 0;
      } else if (msg.type === 'backfire') {
        const str = typeof msg.strength === 'number' ? msg.strength : 1.0;
        this.spawnPulse(1.45 * str, 0.011, 0.95, 0.45);
      }
    };
  }

  randSigned() {
    let x = this.seed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x;
    return (x & 0x7fffffff) / 1073741823.5 - 1.0;
  }

  spawnPulse(amp, durSec, load, knock) {
    let slot = -1;
    let oldestAge = -1;
    let oldestSlot = 0;
    for (let i = 0; i < MAX_PULSES; i++) {
      if (this.pActive[i] === 0) {
        slot = i;
        break;
      }
      const norm = this.pAge[i] / this.pDur[i];
      if (norm > oldestAge) {
        oldestAge = norm;
        oldestSlot = i;
      }
    }
    if (slot === -1) {
      slot = oldestSlot;
    } else {
      this.activeCount++;
    }
    this.pActive[slot] = 1;
    this.pAge[slot] = 0;
    this.pDur[slot] = Math.max(0.0024, durSec);
    this.pAmp[slot] = amp;
    this.pLoad[slot] = load;
    this.pKnock[slot] = knock;
  }

  evalPulse(u, load, knock) {
    // Sharp Gaussian/logistic exhaust valve opening + exponential blowdown tail
    const attackPos = 0.16 - this.lobeAsymmetry * 0.08 - load * 0.04;
    let body;
    if (u < attackPos) {
      const k = u / Math.max(0.02, attackPos);
      body = k * k * (3 - 2 * k);
    } else {
      const tail = (u - attackPos) / (1 - attackPos);
      body = Math.exp(-tail * (3.1 + load * 1.45));
    }
    // Slight negative scavenging trough at end of blowdown
    const scavenge = -0.14 * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.35) / 0.65))) * (1 - u * 0.3);
    // Optional diesel compression knock spike right after ignition
    let clatter = 0;
    if (knock > 0.02 && u < 0.28) {
      const ku = u / 0.28;
      clatter = knock * Math.exp(-ku * 7.5) * Math.sin(ku * Math.PI * 3.0) * 0.62;
    }
    return body + scavenge + clatter;
  }

  process(inputs, outputs, parameters) {
    const output = outputs[0];
    if (!output || !output.length) return true;
    const ch0 = output[0];
    const ch1 = output.length > 1 ? output[1] : null;
    const n = ch0.length;

    const gain = parameters.gain[0];
    if (gain <= 0.0002 && this.activeCount === 0) {
      // Idle-zero fast path: buffer is clean silence when parked/off
      return true;
    }

    const rpmArr = parameters.rpm;
    const load = parameters.load[0];
    const noiseMix = parameters.noiseMix[0];
    const sr = sampleRate;
    const dt = 1 / sr;
    const twoPiOver720 = (Math.PI * 2) / 720;

    for (let i = 0; i < n; i++) {
      const rawRpm = (rpmArr.length > 1 ? rpmArr[i] : rpmArr[0]) * this.rpmScale;
      const rpm = rawRpm < 180 ? 180 : rawRpm > 14000 ? 14000 : rawRpm;
      const degPerSecBase = (rpm / 60) * 360;

      // Instantaneous crank angular ripple creates natural torque lumpiness at low/mid RPM
      const ripplePhase = this.crankAngle * this.numCyl * 0.5 * twoPiOver720;
      const rippleMag = this.crankRipple * (1 / (1 + (rpm - 900) * 0.00055)) * (0.45 + 0.55 * load);
      const degPerSec = degPerSecBase * (1 + rippleMag * Math.sin(ripplePhase));
      const dAngle = degPerSec * dt;
      const prevAngle = this.crankAngle;
      let nextAngle = prevAngle + dAngle;

      // Detect cylinder firing crossings inside [prevAngle, nextAngle)
      for (let c = 0; c < this.numCyl; c++) {
        const target = this.firingAngles[c];
        const crossed = nextAngle >= 720
          ? (target >= prevAngle || target < nextAngle - 720)
          : (target >= prevAngle && target < nextAngle);

        if (crossed) {
          const scatterAmt = this.idleScatter * Math.max(0.25, 1 - rpm / 5500);
          const cov = 1 + this.randSigned() * scatterAmt;
          const durDeg = this.strokeWidthDeg * (1.08 - load * 0.14);
          const durSec = durDeg / Math.max(120, degPerSecBase);
          const pulseAmp = (0.36 + 0.64 * load) * this.cylinderGains[c] * cov;
          this.spawnPulse(pulseAmp, durSec, load, this.dieselKnock * (0.65 + 0.35 * load));
        }
      }

      if (nextAngle >= 720) nextAngle -= 720;
      this.crankAngle = nextAngle;

      // Sum active combustion blowdown pulses
      let sum = 0;
      let active = 0;
      for (let s = 0; s < MAX_PULSES; s++) {
        if (this.pActive[s] === 0) continue;
        const age = this.pAge[s] + dt;
        const dur = this.pDur[s];
        if (age >= dur) {
          this.pActive[s] = 0;
          continue;
        }
        this.pAge[s] = age;
        active++;
        sum += this.evalPulse(age / dur, this.pLoad[s], this.pKnock[s]) * this.pAmp[s];
      }
      this.activeCount = active;

      // Normalize by cylinder density so I4 and V10 stay balanced
      const normScale = 1.15 / Math.sqrt(Math.max(1, this.numCyl * 0.45));
      let sig = sum * normScale;

      // Turbulent exhaust gas shear noise modulated by valve flow
      const gasNoise = this.randSigned() * noiseMix * (0.32 + 0.68 * load) * (0.4 + 0.6 * Math.min(1.5, Math.abs(sig) + 0.25));
      sig += gasNoise;

      // Dynamic radiation lowpass knee tracks ~48 half-orders of RPM for organic warmth
      const kneeHz = Math.min(sr * 0.42, Math.max(420, rpm * 0.42 + load * 950));
      const radAlpha = Math.exp((-2 * Math.PI * kneeHz) * dt);
      this.radZ = this.radZ * radAlpha + sig * (1 - radAlpha);

      // Gentle 22Hz DC blocker keeps waveguide feedback rock-solid
      const hpOut = 0.9965 * (this.hpY + this.radZ - this.hpX);
      this.hpX = this.radZ;
      this.hpY = hpOut;

      // Soft analog compression ceiling
      const out = Math.tanh(hpOut * gain * 1.18);
      ch0[i] = out;
      if (ch1) ch1[i] = out;
    }
    return true;
  }
}

try {
  registerProcessor('rally-combustion-processor', RallyCombustionProcessor);
} catch (_) {
  // Already registered on this AudioContext global scope
}
`

const registeredContexts = new WeakMap<AudioContext, Promise<boolean>>()

function ensureCombustionWorklet(ctx: AudioContext): Promise<boolean> {
  const existing = registeredContexts.get(ctx)
  if (existing) return existing

  if (!ctx.audioWorklet || typeof ctx.audioWorklet.addModule !== 'function') {
    const noSupport = Promise.resolve(false)
    registeredContexts.set(ctx, noSupport)
    return noSupport
  }

  const blob = new Blob([COMBUSTION_WORKLET_CODE], { type: 'application/javascript' })
  const url = URL.createObjectURL(blob)

  const promise = ctx.audioWorklet
    .addModule(url)
    .then(() => {
      URL.revokeObjectURL(url)
      return true
    })
    .catch(() => {
      URL.revokeObjectURL(url)
      return false
    })

  registeredContexts.set(ctx, promise)
  return promise
}

function createShockWaveShaperCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 512
  const buf = new ArrayBuffer(n * 4)
  const curve = new Float32Array(buf)
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    // Asymmetric exhaust shock steepening: positive pressure front compresses harder than rarefaction
    const asym = x >= 0 ? Math.tanh(x * drive * 1.12) : Math.tanh(x * drive * 0.86)
    curve[i] = asym * 0.88
  }
  return curve
}

interface SynthGraph {
  dispose: () => void
  input: AudioNode
  extOut: GainNode
  intOut: GainNode
  waveDelay?: DelayNode
  waveTempLp?: BiquadFilterNode
  waveFb?: GainNode
  combDelay?: DelayNode
  intakeBp?: BiquadFilterNode
  intakeGain?: GainNode
  evOscA?: OscillatorNode
  evOscB?: OscillatorNode
  evSub?: OscillatorNode
  evGain?: GainNode
  evFilter?: BiquadFilterNode
}

export class ProceduralEngineSynth {
  private ctx: AudioContext
  private destExt: AudioNode
  private destInt: AudioNode
  private currentKind: EngineKind = 'i4_wrc'
  private workletNode: AudioWorkletNode | null = null
  private workletReady = false
  private workletFailed = false
  private workletInitStarted = false
  private graph: SynthGraph | null = null
  private disposed = false

  constructor(ctx: AudioContext, destExt: AudioNode, destInt: AudioNode) {
    this.ctx = ctx
    this.destExt = destExt
    this.destInt = destInt
    this.rebuildGraph(this.currentKind)
    void this.initWorklet()
  }

  isWorkletReady(): boolean {
    return this.workletReady && this.workletNode !== null
  }

  private async initWorklet() {
    if (this.workletInitStarted || this.disposed) return
    this.workletInitStarted = true
    const ok = await ensureCombustionWorklet(this.ctx)
    if (!ok || this.disposed) {
      this.workletFailed = true
      return
    }
    try {
      const node = new AudioWorkletNode(this.ctx, 'rally-combustion-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      })
      this.workletNode = node
      this.workletReady = true
      if (this.graph) {
        node.connect(this.graph.input)
      }
      this.postProfileConfig(this.currentKind)
    } catch {
      this.workletFailed = true
    }
  }

  private postProfileConfig(kind: EngineKind) {
    if (!this.workletNode) return
    const p = ENGINE_PROFILES[kind]
    this.workletNode.port.postMessage({
      type: 'config',
      firingAngles: p.firingAngles,
      cylinderGains: p.cylinderGains,
      rpmScale: p.rpmScale,
      strokeWidthDeg: p.strokeWidthDeg,
      lobeAsymmetry: p.lobeAsymmetry,
      crankRipple: p.crankRipple,
      idleScatter: p.idleScatter,
      dieselKnock: p.dieselKnock,
    })
  }

  setProfile(carId?: string | null) {
    if (this.disposed) return
    const nextKind = engineKindForCar(carId)
    if (nextKind === this.currentKind && this.graph) return
    this.currentKind = nextKind
    this.rebuildGraph(nextKind)
    this.postProfileConfig(nextKind)
  }

  private rebuildGraph(kind: EngineKind) {
    if (this.workletNode && this.graph) {
      try {
        this.workletNode.disconnect(this.graph.input)
      } catch {
        // ignore
      }
    }
    if (this.graph) {
      this.graph.dispose()
      this.graph = null
    }

    const ctx = this.ctx
    const sr = ctx.sampleRate || 48000
    const p = ENGINE_PROFILES[kind]
    const nodesToDisconnect: AudioNode[] = []

    const track = <T extends AudioNode>(n: T): T => {
      nodesToDisconnect.push(n)
      return n
    }

    const input = track(ctx.createGain())
    input.gain.value = 1.0

    // Highpass removes sub-26Hz DC buildup before resonant waveguide feedback
    const hp = track(ctx.createBiquadFilter())
    hp.type = 'highpass'
    hp.frequency.value = p.kind === 'i6_diesel' ? 22 : 28
    hp.Q.value = 0.707
    input.connect(hp)

    // Exhaust waveguide: physical quarter-wave resonator when delay >= render-quantum floor,
    // else parallel odd-harmonic bandpass bank (respects 128-sample Web Audio DelayNode minimum)
    const gasSpeed = 331.3 * Math.sqrt((p.exhaustTempC + 273.15) / 273.15)
    const rawDelaySec = (2 * p.headerLengthM) / gasSpeed
    const minLoopDelay = (128 / sr) * 1.04

    const waveSum = track(ctx.createGain())
    waveSum.gain.value = 1.0

    let waveDelay: DelayNode | undefined
    let waveTempLp: BiquadFilterNode | undefined
    let waveFb: GainNode | undefined

    // Direct signal feed into waveguide junction
    const dryPath = track(ctx.createGain())
    dryPath.gain.value = 0.68
    hp.connect(dryPath)
    dryPath.connect(waveSum)

    if (rawDelaySec >= minLoopDelay) {
      waveDelay = track(ctx.createDelay(0.08))
      waveDelay.delayTime.value = rawDelaySec

      waveTempLp = track(ctx.createBiquadFilter())
      waveTempLp.type = 'lowpass'
      waveTempLp.frequency.value = p.kind === 'i6_diesel' ? 1450 : 2100
      waveTempLp.Q.value = 0.65

      waveFb = track(ctx.createGain())
      // Negative open-end reflection coefficient creates authentic quarter-wave odd-harmonic resonances
      waveFb.gain.value = -p.reflection

      waveSum.connect(waveDelay)
      waveDelay.connect(waveTempLp)
      waveTempLp.connect(waveFb)
      waveFb.connect(waveSum)
    } else {
      // Short collector fallback: parallel odd-order modal resonators (1f, 3f, 5f)
      const fundHz = 1 / (2 * rawDelaySec)
      const modes = [1, 3, 5]
      const gains = [0.48, 0.28, 0.14]
      modes.forEach((m, idx) => {
        const hz = Math.min(sr * 0.42, fundHz * m)
        const bp = track(ctx.createBiquadFilter())
        bp.type = 'bandpass'
        bp.frequency.value = hz
        bp.Q.value = 4.8 + idx * 1.4
        const g = track(ctx.createGain())
        g.gain.value = gains[idx]
        hp.connect(bp)
        bp.connect(g)
        g.connect(waveSum)
      })
    }

    // Feedforward comb muffler chamber
    const mufflerMix = track(ctx.createGain())
    mufflerMix.gain.value = 1.0 - p.mufflerMix * 0.35
    waveSum.connect(mufflerMix)

    const combDelay = track(ctx.createDelay(0.05))
    combDelay.delayTime.value = p.mufflerDelayMs * 0.001
    const combGain = track(ctx.createGain())
    combGain.gain.value = -p.mufflerMix
    waveSum.connect(combDelay)
    combDelay.connect(combGain)
    combGain.connect(mufflerMix)

    // Asymmetric shock-steepening saturation
    const shaper = track(ctx.createWaveShaper())
    shaper.curve = createShockWaveShaperCurve(p.driveAmount)
    shaper.oversample = '2x'
    mufflerMix.connect(shaper)

    // Intake induction airbox resonator (prominent on throttle & inside cabin)
    const intakeBp = track(ctx.createBiquadFilter())
    intakeBp.type = 'bandpass'
    intakeBp.frequency.value = p.intakeHz
    intakeBp.Q.value = 1.9
    const intakeGain = track(ctx.createGain())
    intakeGain.gain.value = p.intakeGain * 0.4
    hp.connect(intakeBp)
    intakeBp.connect(intakeGain)

    // Exterior master voice output
    const extOut = track(ctx.createGain())
    extOut.gain.value = 0.0001
    shaper.connect(extOut)
    intakeGain.connect(extOut)
    extOut.connect(this.destExt)

    // Interior cockpit resonance: low-passed chassis structural bass + induction
    const intLp = track(ctx.createBiquadFilter())
    intLp.type = 'lowpass'
    intLp.frequency.value = 440
    intLp.Q.value = 1.1
    shaper.connect(intLp)

    const intOut = track(ctx.createGain())
    intOut.gain.value = 0.0001
    intLp.connect(intOut)
    intakeGain.connect(intOut)
    intOut.connect(this.destInt)

    // Optional Dual-Motor Electric Inverter Synthesis for EV/Hybrid vehicles (e.g. 'volt')
    let evOscA: OscillatorNode | undefined
    let evOscB: OscillatorNode | undefined
    let evSub: OscillatorNode | undefined
    let evGain: GainNode | undefined
    let evFilter: BiquadFilterNode | undefined

    if (p.isEvHybrid) {
      evFilter = track(ctx.createBiquadFilter())
      evFilter.type = 'bandpass'
      evFilter.frequency.value = 680
      evFilter.Q.value = 1.6

      evGain = track(ctx.createGain())
      evGain.gain.value = 0.0001

      evOscA = track(ctx.createOscillator())
      evOscA.type = 'sawtooth'
      evOscA.frequency.value = p.evInverterHzA ?? 310

      evOscB = track(ctx.createOscillator())
      evOscB.type = 'triangle'
      evOscB.frequency.value = p.evInverterHzB ?? 620

      evSub = track(ctx.createOscillator())
      evSub.type = 'sine'
      evSub.frequency.value = 110

      const gA = track(ctx.createGain())
      gA.gain.value = 0.24
      const gB = track(ctx.createGain())
      gB.gain.value = 0.34
      const gS = track(ctx.createGain())
      gS.gain.value = 0.42

      evOscA.connect(gA)
      evOscB.connect(gB)
      evSub.connect(gS)
      gA.connect(evFilter)
      gB.connect(evFilter)
      gS.connect(evFilter)
      evFilter.connect(evGain)

      evGain.connect(extOut)
      evGain.connect(intOut)

      evOscA.start()
      evOscB.start()
      evSub.start()
    }

    if (this.workletNode) {
      this.workletNode.connect(input)
    }

    this.graph = {
      input,
      extOut,
      intOut,
      waveDelay,
      waveTempLp,
      waveFb,
      combDelay,
      intakeBp,
      intakeGain,
      evOscA,
      evOscB,
      evSub,
      evGain,
      evFilter,
      dispose: () => {
        if (evOscA) {
          try {
            evOscA.stop()
          } catch {
            // ignore
          }
        }
        if (evOscB) {
          try {
            evOscB.stop()
          } catch {
            // ignore
          }
        }
        if (evSub) {
          try {
            evSub.stop()
          } catch {
            // ignore
          }
        }
        for (const node of nodesToDisconnect) {
          try {
            node.disconnect()
          } catch {
            // ignore
          }
        }
      },
    }
  }

  triggerBackfire(strength = 1.0) {
    if (!this.workletNode || !this.workletReady) return
    try {
      this.workletNode.port.postMessage({ type: 'backfire', strength })
    } catch {
      // ignore
    }
  }

  update(s: {
    running: boolean
    rpm: number
    throttle: number
    boost: number
    nitro: boolean
    speedKmh: number
    interior: number
  }) {
    if (this.disposed || !this.graph) return
    const t = this.ctx.currentTime
    const p = ENGINE_PROFILES[this.currentKind]

    if (!s.running) {
      if (this.workletNode && this.workletReady) {
        this.workletNode.parameters.get('gain')?.setTargetAtTime(0, t, 0.04)
      }
      this.graph.extOut.gain.setTargetAtTime(0.0001, t, 0.045)
      this.graph.intOut.gain.setTargetAtTime(0.0001, t, 0.045)
      if (this.graph.evGain) {
        this.graph.evGain.gain.setTargetAtTime(0.0001, t, 0.045)
      }
      return
    }

    const rpm = Math.max(600, Math.min(9500, s.rpm))
    const rpmN = Math.max(0, Math.min(1, (rpm - 850) / 7400))
    const boostN = Math.max(0, Math.min(1, s.boost / 2.2))
    const load = Math.max(
      0.08,
      Math.min(1, 0.14 + s.throttle * 0.62 + boostN * 0.28 + (s.nitro ? 0.25 : 0)),
    )

    if (this.workletNode && this.workletReady && !this.workletFailed) {
      const params = this.workletNode.parameters
      params.get('rpm')?.setTargetAtTime(rpm, t, 0.018)
      params.get('load')?.setTargetAtTime(load, t, 0.03)
      // For EV-hybrid vehicles, the combustion range-extender kicks up meaningfully only under load/high RPM
      const extEngineFactor = p.isEvHybrid ? Math.min(1, 0.12 + load * 0.68 + rpmN * 0.45) : 1.0
      params.get('gain')?.setTargetAtTime(0.95 * extEngineFactor, t, 0.03)
      params.get('noiseMix')?.setTargetAtTime(p.noiseFloor + (s.nitro ? 0.06 : 0), t, 0.04)
    }

    // Dynamic thermal header tuning: gas speed climbs slightly under sustained load/nitro
    if (this.graph.waveDelay && this.graph.waveTempLp && this.graph.waveFb) {
      const dynamicTemp = p.exhaustTempC - 160 + load * 210 + (s.nitro ? 95 : 0)
      const cHot = 331.3 * Math.sqrt((dynamicTemp + 273.15) / 273.15)
      const minLoop = (128 / (this.ctx.sampleRate || 48000)) * 1.04
      const delaySec = Math.max(minLoop, (2 * p.headerLengthM) / cHot)
      this.graph.waveDelay.delayTime.setTargetAtTime(delaySec, t, 0.08)
      this.graph.waveTempLp.frequency.setTargetAtTime(
        (p.kind === 'i6_diesel' ? 1200 : 1650) + rpmN * 1450 + load * 500,
        t,
        0.05,
      )
      this.graph.waveFb.gain.setTargetAtTime(-(p.reflection * (0.9 + load * 0.08)), t, 0.05)
    }

    // Intake airbox opens wide with throttle & RPM
    if (this.graph.intakeBp && this.graph.intakeGain) {
      this.graph.intakeBp.frequency.setTargetAtTime(p.intakeHz * (0.76 + rpmN * 0.65), t, 0.04)
      this.graph.intakeGain.gain.setTargetAtTime(
        p.intakeGain * (0.14 + s.throttle * 0.82 + boostN * 0.24),
        t,
        0.04,
      )
    }

    // Dual-inverter EV + gearbox whine tracking speed + torque load
    if (p.isEvHybrid && this.graph.evOscA && this.graph.evOscB && this.graph.evSub && this.graph.evGain && this.graph.evFilter) {
      const spdN = Math.max(0, Math.min(1, s.speedKmh / 210))
      const drivePitch = Math.max(0.28, spdN * 2.4 + rpmN * 0.72)
      this.graph.evOscA.frequency.setTargetAtTime((p.evInverterHzA ?? 310) * drivePitch, t, 0.03)
      this.graph.evOscB.frequency.setTargetAtTime((p.evInverterHzB ?? 620) * drivePitch * 1.03, t, 0.03)
      this.graph.evSub.frequency.setTargetAtTime(75 + spdN * 260 + rpmN * 95, t, 0.03)
      this.graph.evFilter.frequency.setTargetAtTime(420 + spdN * 1950 + load * 600, t, 0.04)
      const evLevel = 0.05 + Math.min(0.42, spdN * 0.24 + s.throttle * 0.22 + (s.nitro ? 0.08 : 0))
      this.graph.evGain.gain.setTargetAtTime(evLevel, t, 0.04)
    }

    const baseLevel = p.masterTrim * (0.64 + rpmN * 0.28 + load * 0.26)
    const extPresence = baseLevel * (1 - s.interior * 0.35)
    const intPresence = baseLevel * (0.34 + s.interior * 0.56)
    this.graph.extOut.gain.setTargetAtTime(Math.max(0.0001, extPresence), t, 0.04)
    this.graph.intOut.gain.setTargetAtTime(Math.max(0.0001, intPresence), t, 0.04)
  }

  silence() {
    if (this.disposed || !this.graph) return
    const t = this.ctx.currentTime
    if (this.workletNode && this.workletReady) {
      this.workletNode.parameters.get('gain')?.setTargetAtTime(0, t, 0.04)
    }
    this.graph.extOut.gain.setTargetAtTime(0.0001, t, 0.04)
    this.graph.intOut.gain.setTargetAtTime(0.0001, t, 0.04)
    if (this.graph.evGain) {
      this.graph.evGain.gain.setTargetAtTime(0.0001, t, 0.04)
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.silence()
    if (this.workletNode) {
      try {
        this.workletNode.port.postMessage({ type: 'config', firingAngles: [0], cylinderGains: [0] })
      } catch {
        // ignore
      }
      try {
        this.workletNode.disconnect()
      } catch {
        // ignore
      }
      this.workletNode = null
    }
    if (this.graph) {
      this.graph.dispose()
      this.graph = null
    }
  }
}
