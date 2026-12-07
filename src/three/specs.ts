import type { TireKind } from './tex'
import type { HeadKind, TailKind } from './ext'
import type { Livery } from './livery'

export type WingKind = 'gt' | 'twin' | 'roof' | 'duck' | 'lip' | 'none'
export type WingMount = 'integrated' | 'swanNeck' | 'carcass'
export type WindowArmor = 'none' | 'rearQuarterMesh' | 'fullRallyGrille'
export type ExhaustKind = 'centerDual' | 'wideDual' | 'quad' | 'centerOval' | 'classicTwin'
export type AeroStyle = 'rally1' | 'shark' | 'groupA' | 'raid'
export type DesertShape = 'trophyTruck' | 'dakarT1'

export interface CarSpec {
  id: string
  name: string
  tag: string
  desc: string
  // layout (metres)
  wb: number
  ovF: number
  ovR: number
  hwF: number
  hwR: number
  hwMid: number
  hwNose: number
  hwTail: number
  y0: number
  y0F: number
  y0R: number
  hoodNose: number
  hoodLead: number
  hoodMid: number
  beltF: number
  beltR: number
  tailTop: number
  // greenhouse
  xa: number // windshield base
  xb: number // roof front edge
  xc: number // roof rear edge
  xd: number // rear glass base
  yr: number // roof height
  wtF: number // windshield top half width
  wtR: number
  doors: 2 | 4
  bPillar: number | null
  // running gear
  tire: { R: number; w: number; rim: number; kind: TireKind; style: 'multi' | 'mesh' | 'split' | 'aero'; spokes: number; band: string; size: string; disc: number; rimColor: number; caliper: number; spring: number }
  // features
  aeroStyle: AeroStyle
  /** optional Baja Trophy Truck / Dakar T1+ raid jeep silhouette (used exclusively by the 5 desert raid vehicles) */
  desertShape?: DesertShape
  head: HeadKind
  tailKind: TailKind
  wing: WingKind
  wingMount: WingMount
  windowArmor: WindowArmor
  rearWordmark?: string
  hoodVents: 'none' | 'louvers' | 'center' | 'nostril' | 'scoop' | 'aeroDucts'
  intakes: 'small' | 'big'
  roofScoop: boolean
  roofLights: boolean
  roofRack: boolean
  snorkel: boolean
  bullBar: boolean
  mudFlaps: boolean
  splitter: 'lip' | 'big' | 'canards'
  skirts: 'none' | 'slim' | 'tube'
  diffuser: boolean
  exhaustKind: ExhaustKind
  dual: boolean
  tipZ: number
  spotlights: number
  engineMid: boolean
  openRear: boolean
  dirt: number
  plate: string
  livery: Livery
  seatAccent: number
  harnessRed: boolean
  flareLip: number
  wheelLettering: boolean
  /** printed protective plastic film still wrapped around the steering wheel rim (factory-fresh look) */
  wheelWrap?: string
  /** 0..1 paint wear (scratches, chips, abrasion); default 0.6 */
  wear?: number
  /** real-world style handling data: gives each car its own weight and character */
  dyn: Dynamics
}

export interface Dynamics {
  mass: number // kg
  power: number // hp
  topKmh: number
  drive: 'awd' | 'rwd' | 'fwd'
  frontBias: number // static weight share on the front axle
  cgHeight: number // m
  grip: number // tyre friction multiplier (1 = tarmac rally tyre)
  rollGain: number // body roll per lateral g (rad)
  pitchGain: number // body pitch per longitudinal g (rad)
  steerLock: number // max road-wheel angle (rad) at standstill
  turbo: number // 0..1 turbo lag amount
}


const base = {
  aeroStyle: 'rally1' as AeroStyle,
  head: 'dual' as HeadKind,
  tailKind: 'cClamp' as TailKind,
  wing: 'none' as WingKind,
  wingMount: 'swanNeck' as WingMount,
  windowArmor: 'none' as WindowArmor,
  hoodVents: 'none' as const,
  intakes: 'small' as const,
  roofScoop: false,
  roofLights: false,
  roofRack: false,
  snorkel: false,
  bullBar: false,
  mudFlaps: false,
  splitter: 'lip' as const,
  skirts: 'slim' as const,
  diffuser: true,
  exhaustKind: 'wideDual' as ExhaustKind,
  dual: true,
  tipZ: 0.44,
  spotlights: 0,
  engineMid: false,
  openRear: false,
  dirt: 0,
  flareLip: 0.016,
  wheelLettering: true,
}

const L = (p: Partial<Livery> & Pick<Livery, 'base' | 'dark' | 'a1' | 'a2' | 'pattern' | 'number' | 'name' | 'silhouette'>): Livery => ({
  a3: '#ffffff',
  sponsors: ['TORO CORSE', 'KAIRO WRC', 'APEXTECH'],
  ...p,
})

const RAW: Omit<CarSpec, 'dyn'>[] = [
  {
    ...base,
    id: 'hatch',
    name: 'Rally Hatchback Compact',
    tag: 'Compacto WRC 4x4 · Edição Raging Bull',
    desc: 'Hatch curto 4x4 com pintura radical Touro Investindo, traseira WRC simétrica com difusor central, suspensão coilover de longo curso e rodas forjadas fechadas.',
    wb: 2.5, ovF: 0.78, ovR: 0.66,
    hwF: 0.915, hwR: 0.915, hwMid: 0.865, hwNose: 0.77, hwTail: 0.8,
    y0: 0.19, y0F: 0.24, y0R: 0.3,
    hoodNose: 0.7, hoodLead: 0.76, hoodMid: 0.85, beltF: 0.96, beltR: 0.99, tailTop: 0.98,
    xa: 0.62, xb: -0.02, xc: -1.15, xd: -1.78, yr: 1.4, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.62,
    tire: { R: 0.325, w: 0.215, rim: 0.205, kind: 'asphalt', style: 'multi', spokes: 15, band: '#ffc400', size: '215/45 R18', disc: 0.155, rimColor: 0xd4af37, caliper: 0xe11d2e, spring: 0xffc400 },
    wing: 'roof', hoodVents: 'aeroDucts', splitter: 'big', diffuser: true, exhaustKind: 'wideDual', dual: true, tipZ: 0.43, mudFlaps: true, skirts: 'slim',
    plate: 'TORO 24', dirt: 0.08, flareLip: 0.018,
    livery: L({ base: '#0b1536', dark: '#060a18', a1: '#e11d2e', a2: '#ffc400', a3: '#00c8ff', pattern: 0, number: '24', name: 'TORO RALLY WRC', silhouette: 'bull', silhouetteColor: '#e11d2e', sponsors: ['TORO BRAVO', 'KAIRO WRC', 'NORDVIK OIL'], chromeStyle: 'gold' }),
    seatAccent: 0x9e111d, harnessRed: true,
  },
  {
    ...base,
    id: 'sedan',
    name: 'Rally Sedan Performance',
    tag: 'Sedã 4 portas · Edição Apex Eagle',
    desc: 'Sedã três volumes com asa GT de carbono, quádrupla saída de escape simétrica em titânio e grafismo Águia Imperial.',
    wb: 2.7, ovF: 0.88, ovR: 0.95,
    hwF: 0.93, hwR: 0.93, hwMid: 0.88, hwNose: 0.78, hwTail: 0.82,
    y0: 0.18, y0F: 0.25, y0R: 0.3,
    hoodNose: 0.72, hoodLead: 0.78, hoodMid: 0.86, beltF: 0.98, beltR: 1.0, tailTop: 1.02,
    xa: 0.7, xb: 0.0, xc: -1.0, xd: -1.55, yr: 1.38, wtF: 0.6, wtR: 0.57, doors: 4, bPillar: 0.45,
    tire: { R: 0.335, w: 0.225, rim: 0.21, kind: 'asphalt', style: 'split', spokes: 7, band: '#e11d2e', size: '225/45 R18', disc: 0.165, rimColor: 0xc8cdd6, caliper: 0xe11d2e, spring: 0xe11d2e },
    aeroStyle: 'shark', head: 'quad', wing: 'gt', hoodVents: 'none', splitter: 'big', exhaustKind: 'quad', dual: true, tipZ: 0.46, diffuser: true, skirts: 'slim',
    plate: 'RLY 77', dirt: 0.06,
    livery: L({ base: '#f2f3f6', dark: '#0c0e12', a1: '#d4111f', a2: '#141820', a3: '#f2c200', pattern: 1, number: '77', name: 'APEX EAGLE', silhouette: 'eagle', silhouetteColor: '#101318', sponsors: ['STRADA CORSE', 'VELOX PRO', 'IRONWORKS'], chromeStyle: 'silver' }),
    seatAccent: 0x221215, harnessRed: true,
  },
  {
    ...base,
    id: 'coupe',
    name: 'Rally Coupe',
    tag: 'Fastback baixo · Edição Bengal Tiger',
    desc: 'Cupê fastback com capô longo, ducktail integrado, escape duplo central em titânio azulado e pintura radical Tigre.',
    wb: 2.55, ovF: 0.95, ovR: 0.7,
    hwF: 0.93, hwR: 0.95, hwMid: 0.885, hwNose: 0.77, hwTail: 0.82,
    y0: 0.15, y0F: 0.2, y0R: 0.27,
    hoodNose: 0.62, hoodLead: 0.68, hoodMid: 0.78, beltF: 0.9, beltR: 0.96, tailTop: 0.93,
    xa: 0.78, xb: 0.05, xc: -0.85, xd: -1.55, yr: 1.27, wtF: 0.58, wtR: 0.55, doors: 2, bPillar: null,
    tire: { R: 0.325, w: 0.225, rim: 0.205, kind: 'asphalt', style: 'mesh', spokes: 10, band: '#ff7a00', size: '235/45 R18', disc: 0.16, rimColor: 0xc59b38, caliper: 0xff7a00, spring: 0xff7a00 },
    aeroStyle: 'shark', head: 'slim', wing: 'duck', hoodVents: 'none', splitter: 'big', exhaustKind: 'centerDual', tipZ: 0.08, dual: true, diffuser: true, skirts: 'slim',
    plate: 'TGR 03', dirt: 0.05,
    livery: L({ base: '#ff6200', dark: '#0b0c0f', a1: '#101215', a2: '#ffffff', a3: '#ffc400', pattern: 3, number: '03', name: 'BENGAL COUPE', silhouette: 'tiger', silhouetteColor: '#0b0c0f', sponsors: ['HELIOS FUEL', 'TIGRE RACING', 'KAIRO WRC'], chromeStyle: 'gold' }),
    seatAccent: 0x26170c, harnessRed: false,
  },
  {
    ...base,
    id: 'turbo',
    name: 'Rally Turbo AWD',
    tag: 'AWD Competição · Edição Arctic Wolf',
    desc: 'Hatch de tração integral com tomada de teto, asa dupla, rodas rally fechadas brancas, paralamas WRC moldados e silhueta Lobo.',
    wb: 2.55, ovF: 0.8, ovR: 0.62,
    hwF: 0.955, hwR: 0.955, hwMid: 0.89, hwNose: 0.79, hwTail: 0.82,
    y0: 0.2, y0F: 0.25, y0R: 0.3,
    hoodNose: 0.72, hoodLead: 0.78, hoodMid: 0.88, beltF: 0.98, beltR: 1.0, tailTop: 1.0,
    xa: 0.6, xb: 0.0, xc: -1.12, xd: -1.72, yr: 1.36, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.65,
    tire: { R: 0.335, w: 0.235, rim: 0.195, kind: 'gravel', style: 'aero', spokes: 6, band: '#e11d2e', size: '235/60 R16', disc: 0.155, rimColor: 0xf4f4f0, caliper: 0xd11a1a, spring: 0xd11a1a },
    wing: 'twin', hoodVents: 'scoop', intakes: 'big', roofScoop: true, splitter: 'canards', diffuser: true, exhaustKind: 'quad', dual: true, tipZ: 0.45, mudFlaps: true, skirts: 'slim',
    plate: 'WLF 18', dirt: 0.18, flareLip: 0.02,
    livery: L({ base: '#f4f5f7', dark: '#0c0d10', a1: '#e11d2e', a2: '#1b2028', a3: '#00b4ff', pattern: 2, number: '18', name: 'WOLF TURBO AWD', silhouette: 'wolf', silhouetteColor: '#0c0d10', sponsors: ['WOLFGP', 'ARCTIC FUEL', 'APEXTECH'] }),
    seatAccent: 0x1a1a22, harnessRed: true,
  },
  {
    ...base,
    id: 'classic',
    name: 'Rally Classic',
    tag: 'Lenda Group A anos 90 · Edição Gold Lion',
    desc: 'Ícone dos anos 90 com faróis auxiliares quádruplos, rodas douradas forjadas, paralamas WRC contornados, escape duplo clássico e silhueta Leão.',
    wb: 2.52, ovF: 0.7, ovR: 0.7,
    hwF: 0.865, hwR: 0.87, hwMid: 0.83, hwNose: 0.78, hwTail: 0.79,
    y0: 0.2, y0F: 0.26, y0R: 0.3,
    hoodNose: 0.72, hoodLead: 0.75, hoodMid: 0.79, beltF: 0.94, beltR: 0.96, tailTop: 0.98,
    xa: 0.58, xb: 0.27, xc: -0.95, xd: -1.4, yr: 1.38, wtF: 0.57, wtR: 0.56, doors: 2, bPillar: 0.7,
    tire: { R: 0.315, w: 0.205, rim: 0.19, kind: 'gravel', style: 'multi', spokes: 15, band: '#f2c200', size: '205/65 R15', disc: 0.145, rimColor: 0xd4a838, caliper: 0xe11d2e, spring: 0x1d4fd8 },
    aeroStyle: 'groupA', head: 'round', wing: 'duck', hoodVents: 'scoop', spotlights: 4, splitter: 'lip', skirts: 'slim', mudFlaps: true, exhaustKind: 'classicTwin', dual: true, tipZ: 0.4,
    plate: 'GRP 95', dirt: 0.22, flareLip: 0.022, wheelLettering: false,
    livery: L({ base: '#0f296b', dark: '#081538', a1: '#f2c200', a2: '#4cc3ff', a3: '#e11d2e', pattern: 4, number: '555', name: 'CLASSIC GROUP A', silhouette: 'lion', silhouetteColor: '#f2c200', sponsors: ['GOLD LION', 'ROSSO CORSE', 'KAIRO WRC'], chromeStyle: 'gold' }),
    seatAccent: 0x0e2254, harnessRed: true,
  },
  {
    ...base,
    id: 'wide',
    name: 'Rally Widebody',
    tag: '2,12 m de largura · Edição Venom Cobra',
    desc: 'Widebody extremo com pneus 305 mm, rodas turbofan fechadas, ponteira trapezoidal central dupla e grafismo neon Víbora.',
    wb: 2.62, ovF: 0.9, ovR: 0.8,
    hwF: 1.05, hwR: 1.06, hwMid: 0.93, hwNose: 0.88, hwTail: 0.9,
    y0: 0.12, y0F: 0.18, y0R: 0.26,
    hoodNose: 0.66, hoodLead: 0.72, hoodMid: 0.83, beltF: 0.92, beltR: 0.97, tailTop: 0.95,
    xa: 0.72, xb: 0.08, xc: -0.95, xd: -1.65, yr: 1.3, wtF: 0.62, wtR: 0.6, doors: 2, bPillar: 0.7,
    tire: { R: 0.335, w: 0.295, rim: 0.23, kind: 'asphalt', style: 'aero', spokes: 5, band: '#b8ff00', size: '305/30 R19', disc: 0.18, rimColor: 0x181a1f, caliper: 0xb8ff00, spring: 0xb8ff00 },
    aeroStyle: 'shark', head: 'quad', wing: 'gt', hoodVents: 'center', intakes: 'big', splitter: 'canards', diffuser: true, skirts: 'slim', exhaustKind: 'centerOval', tipZ: 0.0, dual: true,
    plate: 'VNM 66', dirt: 0.04, flareLip: 0.03,
    livery: L({ base: '#111317', dark: '#07080a', a1: '#b8ff00', a2: '#00f0ff', a3: '#ffffff', pattern: 5, number: '66', name: 'VENOM WIDEBODY', silhouette: 'cobra', silhouetteColor: '#b8ff00', sponsors: ['VENOM LAB', 'KAIRO P-ZERO', 'HELIOS'], chromeStyle: 'accent' }),
    seatAccent: 0x162208, harnessRed: false,
  },
  {
    ...base,
    id: 'gravel',
    name: 'Rally Gravel',
    tag: 'Terra & Dakar · Edição Desert Scorpion',
    desc: 'Suspensão elevada de longo curso visível, snorkel, barra de LEDs, paralamas flexíveis com suporte de alumínio e silhueta Escorpião.',
    wb: 2.55, ovF: 0.8, ovR: 0.68,
    hwF: 0.93, hwR: 0.93, hwMid: 0.87, hwNose: 0.78, hwTail: 0.8,
    y0: 0.3, y0F: 0.36, y0R: 0.38,
    hoodNose: 0.82, hoodLead: 0.88, hoodMid: 0.95, beltF: 1.06, beltR: 1.08, tailTop: 1.08,
    xa: 0.62, xb: 0.0, xc: -1.1, xd: -1.75, yr: 1.5, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.62,
    tire: { R: 0.355, w: 0.235, rim: 0.195, kind: 'gravel', style: 'aero', spokes: 8, band: '#f2c200', size: '235/65 R16', disc: 0.15, rimColor: 0xebeae4, caliper: 0xe11d2e, spring: 0x1d4fd8 },
    aeroStyle: 'groupA', head: 'dual', wing: 'roof', hoodVents: 'scoop', roofLights: true, snorkel: true, mudFlaps: true, splitter: 'lip', skirts: 'tube', spotlights: 2, exhaustKind: 'wideDual', dual: true, tipZ: 0.42,
    plate: 'SCP 41', dirt: 0.42, flareLip: 0.022, wheelLettering: false,
    livery: L({ base: '#f2b800', dark: '#141518', a1: '#d4111f', a2: '#ffffff', a3: '#141518', pattern: 6, number: '41', name: 'SCORPION GRAVEL', silhouette: 'scorpion', silhouetteColor: '#111214', sponsors: ['SCORPION RAID', 'KAIRO GRAVEL', 'IRONWORKS'] }),
    seatAccent: 0x261d08, harnessRed: true,
  },
  {
    ...base,
    id: 'asphalt',
    name: 'Rally Asphalt',
    tag: 'Tarmac Spec · Edição Shark Attack',
    desc: 'Assetto baixo de asfalto, freios 355 mm, canards duplos, escape central duplo em titânio e pintura Tubarão de pista.',
    wb: 2.55, ovF: 0.76, ovR: 0.64,
    hwF: 0.935, hwR: 0.94, hwMid: 0.875, hwNose: 0.78, hwTail: 0.8,
    y0: 0.1, y0F: 0.14, y0R: 0.22,
    hoodNose: 0.64, hoodLead: 0.7, hoodMid: 0.8, beltF: 0.9, beltR: 0.94, tailTop: 0.94,
    xa: 0.62, xb: 0.02, xc: -1.1, xd: -1.78, yr: 1.28, wtF: 0.58, wtR: 0.56, doors: 2, bPillar: 0.62,
    tire: { R: 0.325, w: 0.24, rim: 0.22, kind: 'asphalt', style: 'split', spokes: 7, band: '#00d4ff', size: '245/40 R18', disc: 0.175, rimColor: 0xb8bec8, caliper: 0xe11d2e, spring: 0xe11d2e },
    wing: 'gt', hoodVents: 'aeroDucts', splitter: 'canards', diffuser: true, intakes: 'big', skirts: 'slim', exhaustKind: 'centerDual', tipZ: 0.08, dual: true,
    plate: 'SHK 09', dirt: 0.0, flareLip: 0.016,
    livery: L({ base: '#cfd4dc', dark: '#0d0f13', a1: '#e11d2e', a2: '#00a8ff', a3: '#111318', pattern: 7, number: '09', name: 'TARMAC SHARK', silhouette: 'shark', silhouetteColor: '#e11d2e', sponsors: ['SHARK TARMAC', 'VELOX', 'KAIRO P-ZERO'], chromeStyle: 'silver' }),
    seatAccent: 0x241012, harnessRed: true,
  },
  {
    ...base,
    id: 'mountain',
    name: 'Rally Mountain',
    tag: 'Expedição & Raid · Edição Alpine Ram',
    desc: 'Cabine reforçada 4x4, quebra-mato com guincho, snorkel, bagageiro com estepe, pneus lameiros volumosos e silhueta Carneiro Alpino.',
    wb: 2.62, ovF: 0.85, ovR: 0.78,
    hwF: 0.955, hwR: 0.955, hwMid: 0.9, hwNose: 0.82, hwTail: 0.84,
    y0: 0.27, y0F: 0.33, y0R: 0.34,
    hoodNose: 0.85, hoodLead: 0.9, hoodMid: 0.96, beltF: 1.08, beltR: 1.1, tailTop: 1.1,
    xa: 0.7, xb: 0.18, xc: -1.3, xd: -1.75, yr: 1.58, wtF: 0.62, wtR: 0.6, doors: 4, bPillar: 0.5,
    tire: { R: 0.37, w: 0.265, rim: 0.2, kind: 'mud', style: 'multi', spokes: 10, band: '#ff7a00', size: '265/70 R16', disc: 0.16, rimColor: 0xbda060, caliper: 0xff7a00, spring: 0xff7a00 },
    aeroStyle: 'groupA', head: 'quad', wing: 'none', hoodVents: 'none', roofLights: true, roofRack: true, snorkel: true, bullBar: true, mudFlaps: true, skirts: 'tube', spotlights: 2, splitter: 'lip', exhaustKind: 'classicTwin', dual: true, tipZ: 0.45,
    plate: 'RAM 55', dirt: 0.32, flareLip: 0.028, wheelLettering: false,
    livery: L({ base: '#1e3d2b', dark: '#0b140e', a1: '#ff6a00', a2: '#f4f4f1', a3: '#d4af37', pattern: 8, number: '55', name: 'ALPINE RAM 4X4', silhouette: 'ram', silhouetteColor: '#ff6a00', sponsors: ['ALPENGLOW', 'KAIRO MUD-PRO', 'IRONWORKS'] }),
    seatAccent: 0x1c2b20, harnessRed: false,
  },
  {
    ...base,
    id: 'proto',
    name: 'Rally Prototype',
    tag: 'Hyper-Rally · Edição Cyber Dragon',
    desc: 'Protótipo cab-forward com motor central sob venezianas de carbono, difusor extremo com saída oval dupla central e silhueta Dragão.',
    wb: 2.95, ovF: 0.85, ovR: 0.9,
    hwF: 1.0, hwR: 1.02, hwMid: 0.9, hwNose: 0.84, hwTail: 0.86,
    y0: 0.22, y0F: 0.26, y0R: 0.3,
    hoodNose: 0.66, hoodLead: 0.74, hoodMid: 0.88, beltF: 0.95, beltR: 1.0, tailTop: 1.0,
    xa: 0.4, xb: -0.1, xc: -0.85, xd: -1.35, yr: 1.3, wtF: 0.58, wtR: 0.55, doors: 2, bPillar: null,
    tire: { R: 0.385, w: 0.27, rim: 0.235, kind: 'gravel', style: 'mesh', spokes: 10, band: '#00e5ff', size: '275/60 R18', disc: 0.18, rimColor: 0xd0d5de, caliper: 0x00d4ff, spring: 0x00d4ff },
    aeroStyle: 'shark', head: 'slim', wing: 'twin', hoodVents: 'aeroDucts', roofScoop: true, intakes: 'big', splitter: 'canards', diffuser: true, exhaustKind: 'centerOval', dual: true, tipZ: 0.0, engineMid: true, openRear: true, skirts: 'slim',
    plate: 'DRG 00', dirt: 0.15, flareLip: 0.024,
    livery: L({ base: '#0d1226', dark: '#060812', a1: '#00e5ff', a2: '#ff1e56', a3: '#ffffff', pattern: 9, number: '00', name: 'DRAGON PROTO', silhouette: 'dragon', silhouetteColor: '#00e5ff', sponsors: ['NEXORA HYPER', 'DRACO LABS', 'KAIRO WRC'], chromeStyle: 'silver' }),
    seatAccent: 0x0d2230, harnessRed: true,
  },
  {
    ...base,
    id: 'reaper',
    name: 'Rally Reaper R1',
    tag: 'Hyper Rally1 · Edição Crimson Reaper (preto & vermelho)',
    desc: 'Rally1 extremo em preto fosco e vermelho sangue: paralamas alargados, asa dupla de carbono, canards, rodas forjadas pretas com pinças vermelhas e escape quádruplo.',
    wb: 2.55, ovF: 0.8, ovR: 0.64,
    hwF: 0.985, hwR: 0.99, hwMid: 0.9, hwNose: 0.82, hwTail: 0.85,
    y0: 0.14, y0F: 0.2, y0R: 0.27,
    hoodNose: 0.68, hoodLead: 0.74, hoodMid: 0.86, beltF: 0.94, beltR: 0.98, tailTop: 0.97,
    xa: 0.62, xb: 0.0, xc: -1.12, xd: -1.74, yr: 1.31, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.62,
    tire: { R: 0.33, w: 0.25, rim: 0.215, kind: 'asphalt', style: 'aero', spokes: 6, band: '#ff1a2e', size: '255/40 R19', disc: 0.17, rimColor: 0x15161a, caliper: 0xe11d2e, spring: 0xe11d2e },
    wing: 'twin', hoodVents: 'aeroDucts', intakes: 'big', splitter: 'canards', diffuser: true, exhaustKind: 'quad', dual: true, tipZ: 0.45, skirts: 'slim',
    plate: 'RPR 13', dirt: 0.03, flareLip: 0.026,
    livery: L({ base: '#09090b', dark: '#040405', a1: '#e8182b', a2: '#ff3d3d', a3: '#ffffff', pattern: 10, number: '13', name: 'CRIMSON REAPER', silhouette: 'wolf', silhouetteColor: '#e8182b', sponsors: ['REAPER RACING', 'KAIRO WRC', 'BLOODLINE OIL'], chromeStyle: 'accent' }),
    seatAccent: 0x3a0a10, harnessRed: true,
  },
  {
    ...base,
    id: 'viper',
    name: 'Rally Nightshade Viper',
    tag: 'Fastback GT · Edição Nightshade (roxo, azul & preto)',
    desc: 'Cupê fastback baixo e largo com asa GT, tomada central no capô, escape duplo central e envelopamento violeta e azul elétrico sobre preto profundo.',
    wb: 2.55, ovF: 0.95, ovR: 0.7,
    hwF: 0.965, hwR: 0.98, hwMid: 0.9, hwNose: 0.8, hwTail: 0.85,
    y0: 0.12, y0F: 0.17, y0R: 0.25,
    hoodNose: 0.6, hoodLead: 0.66, hoodMid: 0.77, beltF: 0.89, beltR: 0.95, tailTop: 0.92,
    xa: 0.78, xb: 0.05, xc: -0.85, xd: -1.55, yr: 1.25, wtF: 0.58, wtR: 0.55, doors: 2, bPillar: null,
    tire: { R: 0.325, w: 0.245, rim: 0.215, kind: 'asphalt', style: 'mesh', spokes: 10, band: '#a855f7', size: '255/40 R19', disc: 0.17, rimColor: 0x2c1558, caliper: 0x8b3cf0, spring: 0x8b3cf0 },
    aeroStyle: 'shark', head: 'slim', wing: 'gt', hoodVents: 'none', splitter: 'big', exhaustKind: 'centerDual', tipZ: 0.08, dual: true, diffuser: true, skirts: 'slim',
    plate: 'NSH 99', dirt: 0.02, flareLip: 0.03,
    livery: L({ base: '#0a0713', dark: '#040309', a1: '#a855f7', a2: '#2f6bff', a3: '#ffffff', pattern: 11, number: '99', name: 'NIGHTSHADE VIPER', silhouette: 'cobra', silhouetteColor: '#a855f7', sponsors: ['NIGHTSHADE', 'KAIRO P-ZERO', 'VIPER LABS'], chromeStyle: 'accent' }),
    seatAccent: 0x1c0f3a, harnessRed: false,
  },
  {
    ...base,
    id: 'thunder',
    name: 'Rally Blue Thunder',
    tag: 'Sedã 4 portas · Edição Blue Thunder (azul & preto)',
    desc: 'Sedã de competição rebaixado, quatro faróis, asa GT de carbono, quádrupla saída de escape, rodas pretas com pinças azuis e raios azul-cobalto sobre preto.',
    wb: 2.7, ovF: 0.88, ovR: 0.95,
    hwF: 0.96, hwR: 0.96, hwMid: 0.9, hwNose: 0.8, hwTail: 0.84,
    y0: 0.13, y0F: 0.19, y0R: 0.27,
    hoodNose: 0.7, hoodLead: 0.76, hoodMid: 0.84, beltF: 0.96, beltR: 0.99, tailTop: 1.0,
    xa: 0.7, xb: 0.0, xc: -1.0, xd: -1.55, yr: 1.34, wtF: 0.6, wtR: 0.57, doors: 4, bPillar: 0.45,
    tire: { R: 0.335, w: 0.245, rim: 0.215, kind: 'asphalt', style: 'split', spokes: 7, band: '#1e90ff', size: '245/40 R19', disc: 0.175, rimColor: 0x111318, caliper: 0x1e6bff, spring: 0x1e6bff },
    aeroStyle: 'shark', head: 'quad', wing: 'gt', hoodVents: 'louvers', splitter: 'canards', intakes: 'big', exhaustKind: 'quad', dual: true, tipZ: 0.46, diffuser: true, skirts: 'slim',
    plate: 'THD 77', dirt: 0.03, flareLip: 0.026,
    livery: L({ base: '#07090f', dark: '#030407', a1: '#1e90ff', a2: '#6fd0ff', a3: '#ffffff', pattern: 12, number: '07', name: 'BLUE THUNDER', silhouette: 'eagle', silhouetteColor: '#1e90ff', sponsors: ['THUNDER CORSE', 'VOLT PRO', 'KAIRO WRC'], chromeStyle: 'accent' }),
    seatAccent: 0x0c1a38, harnessRed: false,
  },
  {
    ...base,
    id: 'mamba',
    name: 'Rally Toxic Mamba',
    tag: 'Tarmac Spec · Edição Toxic Mamba (verde esmeralda & preto)',
    desc: 'Assetto ultrabaixo de asfalto, asa dupla, canards, freios gigantes, escape central duplo e envelopamento esmeralda tóxico sobre preto.',
    wb: 2.55, ovF: 0.76, ovR: 0.64,
    hwF: 0.955, hwR: 0.96, hwMid: 0.89, hwNose: 0.8, hwTail: 0.82,
    y0: 0.09, y0F: 0.13, y0R: 0.21,
    hoodNose: 0.63, hoodLead: 0.69, hoodMid: 0.79, beltF: 0.89, beltR: 0.93, tailTop: 0.93,
    xa: 0.62, xb: 0.02, xc: -1.1, xd: -1.78, yr: 1.27, wtF: 0.58, wtR: 0.56, doors: 2, bPillar: 0.62,
    tire: { R: 0.325, w: 0.255, rim: 0.225, kind: 'asphalt', style: 'split', spokes: 7, band: '#22e08a', size: '265/35 R19', disc: 0.18, rimColor: 0x14171a, caliper: 0x22e08a, spring: 0x22e08a },
    wing: 'twin', hoodVents: 'nostril', splitter: 'canards', diffuser: true, intakes: 'big', skirts: 'slim', exhaustKind: 'centerDual', tipZ: 0.08, dual: true,
    plate: 'MMB 21', dirt: 0.0, flareLip: 0.022,
    livery: L({ base: '#060a09', dark: '#020504', a1: '#22e08a', a2: '#b6ff3d', a3: '#ffffff', pattern: 13, number: '21', name: 'TOXIC MAMBA', silhouette: 'shark', silhouetteColor: '#22e08a', sponsors: ['MAMBA TARMAC', 'KAIRO P-ZERO', 'TOXIN FUEL'], chromeStyle: 'accent' }),
    seatAccent: 0x0a2418, harnessRed: false,
  },

  // ===================================================== DAKAR / DESERT RAID (15–21)
  {
    ...base,
    id: 'lion',
    name: 'Rally Lion DKR',
    tag: 'Dakar T1+ buggy · Edição Lion DKR (branco & preto)',
    desc: 'Buggy Dakar de motor traseiro: nariz curto, faróis estreitos, arcos de roda gigantes expostos, tomada de ar no teto, suspensão de duplo A de longo curso e rodas beadlock sobre pneus 37".',
    wb: 2.95, ovF: 0.66, ovR: 0.78,
    hwF: 1.06, hwR: 1.07, hwMid: 0.88, hwNose: 0.8, hwTail: 0.84,
    y0: 0.37, y0F: 0.42, y0R: 0.44,
    hoodNose: 0.86, hoodLead: 0.92, hoodMid: 0.99, beltF: 1.1, beltR: 1.12, tailTop: 1.1,
    xa: 0.5, xb: -0.05, xc: -0.95, xd: -1.5, yr: 1.52, wtF: 0.56, wtR: 0.53, doors: 2, bPillar: null,
    tire: { R: 0.405, w: 0.31, rim: 0.225, kind: 'gravel', style: 'multi', spokes: 12, band: '#d4111f', size: '37x12.5 R17', disc: 0.17, rimColor: 0x141518, caliper: 0xd4111f, spring: 0xd4111f },
    aeroStyle: 'raid', head: 'slim', wing: 'none', hoodVents: 'center', intakes: 'big', roofScoop: true, splitter: 'big', skirts: 'tube', diffuser: true, exhaustKind: 'centerOval', tipZ: 0.0, dual: true,
    engineMid: true, openRear: true, mudFlaps: false, windowArmor: 'rearQuarterMesh',
    plate: 'LION 08', dirt: 0.55, flareLip: 0.04,
    livery: L({ base: '#f1f2f4', dark: '#0b0c0e', a1: '#d4111f', a2: '#ffc400', a3: '#0b0c0e', pattern: 14, number: '208', name: 'LION DKR', silhouette: 'bull', silhouetteColor: '#d4111f', sponsors: ['RAGING BULL', 'TOTEM ENERGIES', 'LION RACING'], chromeStyle: 'none' }),
    seatAccent: 0x1a1b1f, harnessRed: true,
  },
  {
    ...base,
    id: 'volt',
    name: 'Rally Volt RS-Q',
    tag: 'Dakar híbrido elétrico · Edição Volt (grafite & vermelho)',
    desc: 'Protótipo eletrificado com capô de carbono, nariz largo em V, entrada de ar vermelha sobre o teto, motor central silencioso e rodas vermelhas beadlock.',
    wb: 3.0, ovF: 0.72, ovR: 0.74,
    hwF: 1.08, hwR: 1.08, hwMid: 0.9, hwNose: 0.86, hwTail: 0.84,
    y0: 0.36, y0F: 0.4, y0R: 0.43,
    hoodNose: 0.84, hoodLead: 0.9, hoodMid: 0.98, beltF: 1.1, beltR: 1.1, tailTop: 1.08,
    xa: 0.5, xb: -0.02, xc: -0.9, xd: -1.45, yr: 1.5, wtF: 0.57, wtR: 0.52, doors: 2, bPillar: null,
    tire: { R: 0.405, w: 0.315, rim: 0.23, kind: 'gravel', style: 'multi', spokes: 10, band: '#e5142a', size: '37x12.5 R17', disc: 0.18, rimColor: 0xd4172a, caliper: 0xe5142a, spring: 0x8b3cf0 },
    aeroStyle: 'raid', head: 'slim', wing: 'none', hoodVents: 'aeroDucts', intakes: 'big', roofScoop: true, splitter: 'big', skirts: 'tube', diffuser: true, exhaustKind: 'centerOval', tipZ: 0.0, dual: true,
    engineMid: true, openRear: true, windowArmor: 'fullRallyGrille',
    plate: 'VLT 04', dirt: 0.45, flareLip: 0.04,
    livery: L({ base: '#1b1d22', dark: '#08090b', a1: '#e5142a', a2: '#9aa0aa', a3: '#ffffff', pattern: 15, number: '204', name: 'VOLT RS-Q', silhouette: 'eagle', silhouetteColor: '#e5142a', sponsors: ['VOLT SPORT', 'ARAMBIA OIL', 'KAIRO WRC'], chromeStyle: 'silver' }),
    seatAccent: 0x3a0a10, harnessRed: true,
  },
  {
    ...base,
    id: 'savanna',
    name: 'Rally Savanna GR',
    tag: 'Dakar Hilux T1+ Truck · Edição Savanna (branco, vermelho & preto)',
    desc: 'Pickup Dakar T1+ de carroceria alta e encorpada, balanços curtos, cabine blindada de janelas rebaixadas, caçamba aberta tubular com estepe 38" e suspensão bypass de longo curso aparente.',
    wb: 2.94, ovF: 0.56, ovR: 0.82,
    hwF: 1.15, hwR: 1.16, hwMid: 0.98, hwNose: 0.94, hwTail: 0.98,
    y0: 0.44, y0F: 0.68, y0R: 0.72,
    hoodNose: 1.18, hoodLead: 1.26, hoodMid: 1.33, beltF: 1.39, beltR: 1.35, tailTop: 1.33,
    xa: 0.74, xb: 0.16, xc: -0.64, xd: -0.78, yr: 1.88, wtF: 0.62, wtR: 0.58, doors: 2, bPillar: null,
    tire: { R: 0.475, w: 0.345, rim: 0.235, kind: 'mud', style: 'multi', spokes: 12, band: '#e11d2e', size: '38x13.5 R17', disc: 0.18, rimColor: 0x16171a, caliper: 0xe11d2e, spring: 0xe11d2e },
    aeroStyle: 'raid', desertShape: 'trophyTruck', head: 'quad', wing: 'none', hoodVents: 'scoop', intakes: 'big', roofLights: true, roofRack: false, snorkel: false, mudFlaps: false, splitter: 'lip', skirts: 'tube', spotlights: 2, diffuser: false, exhaustKind: 'classicTwin', tipZ: 0.48, dual: true,
    openRear: true, windowArmor: 'rearQuarterMesh',
    plate: 'SVN 11', dirt: 0.65, flareLip: 0.048, wheelLettering: true,
    livery: L({ base: '#f4f4f2', dark: '#0d0e10', a1: '#e11d2e', a2: '#141518', a3: '#ffffff', pattern: 16, number: '300', name: 'SAVANNA GR', silhouette: 'lion', silhouetteColor: '#e11d2e', sponsors: ['SAVANNA RAID', 'GAZELLA MOTORS', 'APEXTECH'], chromeStyle: 'none' }),
    seatAccent: 0x240a0c, harnessRed: true,
  },
  {
    ...base,
    id: 'mirage',
    name: 'Rally Mirage Buggy',
    tag: 'Dakar T1+ Raid Jeep · Edição Mirage (laranja & preto)',
    desc: 'Jipe-buggy Dakar T1+ compacto e encorpado com carroceria alta, arcos super recortados, estepão 38" no berço fastback traseiro, colunas voadoras, entrada de teto e bandeira com física.',
    wb: 2.88, ovF: 0.52, ovR: 0.76,
    hwF: 1.14, hwR: 1.15, hwMid: 0.95, hwNose: 0.9, hwTail: 0.96,
    y0: 0.43, y0F: 0.66, y0R: 0.72,
    hoodNose: 1.15, hoodLead: 1.23, hoodMid: 1.31, beltF: 1.36, beltR: 1.37, tailTop: 1.36,
    xa: 0.66, xb: 0.04, xc: -0.76, xd: -1.0, yr: 1.82, wtF: 0.56, wtR: 0.52, doors: 2, bPillar: null,
    tire: { R: 0.465, w: 0.34, rim: 0.23, kind: 'mud', style: 'mesh', spokes: 12, band: '#ff7a00', size: '38x13.5 R17', disc: 0.175, rimColor: 0x131417, caliper: 0xff7a00, spring: 0xff7a00 },
    aeroStyle: 'raid', desertShape: 'dakarT1', head: 'dual', wing: 'none', hoodVents: 'aeroDucts', intakes: 'big', roofScoop: true, mudFlaps: false, splitter: 'lip', skirts: 'tube', diffuser: false, exhaustKind: 'wideDual', tipZ: 0.46, dual: true,
    engineMid: true, openRear: true, windowArmor: 'rearQuarterMesh',
    plate: 'MRG 02', dirt: 0.55, flareLip: 0.046, wheelLettering: true,
    livery: L({ base: '#ff7414', dark: '#101114', a1: '#101114', a2: '#ffffff', a3: '#00c8ff', pattern: 17, number: '212', name: 'MIRAGE BUGGY', silhouette: 'scorpion', silhouetteColor: '#101114', sponsors: ['MIRAGE X-RAID', 'DUNE LABS', 'KAIRO WRC'], chromeStyle: 'none' }),
    seatAccent: 0x2a1708, harnessRed: false,
  },
  {
    ...base,
    id: 'hunter',
    name: 'Rally Hunter BRX',
    tag: 'Dakar T1+ 4x4 Raid · Edição Hunter (azul real & lima)',
    desc: 'Protótipo Dakar T1+ 4x4 musculoso de carroceria alta e janelas rebaixadas, estepão 38" traseiro com cintas tecidas, arcobotantes pintados, para-choque prerunner e suspensão bypass dupla.',
    wb: 2.92, ovF: 0.54, ovR: 0.78,
    hwF: 1.15, hwR: 1.16, hwMid: 0.96, hwNose: 0.91, hwTail: 0.97,
    y0: 0.44, y0F: 0.67, y0R: 0.73,
    hoodNose: 1.17, hoodLead: 1.25, hoodMid: 1.33, beltF: 1.38, beltR: 1.39, tailTop: 1.38,
    xa: 0.66, xb: 0.04, xc: -0.76, xd: -1.0, yr: 1.85, wtF: 0.57, wtR: 0.53, doors: 2, bPillar: null,
    tire: { R: 0.475, w: 0.345, rim: 0.235, kind: 'mud', style: 'multi', spokes: 10, band: '#c6ff00', size: '38x13.5 R17', disc: 0.18, rimColor: 0x111317, caliper: 0xc6ff00, spring: 0xc6ff00 },
    aeroStyle: 'raid', desertShape: 'dakarT1', head: 'quad', wing: 'none', hoodVents: 'louvers', intakes: 'big', roofScoop: true, roofLights: true, mudFlaps: false, splitter: 'lip', skirts: 'tube', spotlights: 2, diffuser: false, exhaustKind: 'wideDual', tipZ: 0.47, dual: true,
    engineMid: true, openRear: true, windowArmor: 'fullRallyGrille',
    plate: 'HNT 17', dirt: 0.6, flareLip: 0.048, wheelLettering: true,
    livery: L({ base: '#0d2f94', dark: '#050d2a', a1: '#c6ff00', a2: '#ffffff', a3: '#0b1220', pattern: 18, number: '305', name: 'HUNTER BRX', silhouette: 'wolf', silhouetteColor: '#c6ff00', sponsors: ['HUNTER RAID', 'BAHARA FUEL', 'KAIRO WRC'], chromeStyle: 'accent' }),
    seatAccent: 0x0c1a38, harnessRed: false,
  },
  {
    ...base,
    id: 'sandrider',
    name: 'Rally Sandrider',
    tag: 'Dakar T1+ 4x4 Raid · Edição Sandrider (areia & bronze)',
    desc: 'Jipe de dunas T1+ encorpado de bitola larga, arcos altos expondo amortecedores de longo curso, estepe 38" no deck fastback traseiro com cintas tecidas e bandeira flexível.',
    wb: 2.9, ovF: 0.54, ovR: 0.77,
    hwF: 1.14, hwR: 1.15, hwMid: 0.95, hwNose: 0.9, hwTail: 0.96,
    y0: 0.43, y0F: 0.66, y0R: 0.72,
    hoodNose: 1.16, hoodLead: 1.24, hoodMid: 1.32, beltF: 1.37, beltR: 1.38, tailTop: 1.37,
    xa: 0.66, xb: 0.04, xc: -0.76, xd: -1.0, yr: 1.84, wtF: 0.56, wtR: 0.52, doors: 2, bPillar: null,
    tire: { R: 0.47, w: 0.34, rim: 0.23, kind: 'mud', style: 'multi', spokes: 10, band: '#ff6a00', size: '38x13.5 R17', disc: 0.18, rimColor: 0x1b1712, caliper: 0xff6a00, spring: 0x14b8a6 },
    aeroStyle: 'raid', desertShape: 'dakarT1', head: 'round', wing: 'none', hoodVents: 'none', intakes: 'big', roofScoop: true, roofLights: true, roofRack: false, snorkel: false, mudFlaps: true, splitter: 'lip', skirts: 'tube', spotlights: 4, diffuser: false, exhaustKind: 'classicTwin', tipZ: 0.46, dual: true,
    engineMid: true, openRear: true, windowArmor: 'rearQuarterMesh',
    plate: 'SND 19', dirt: 0.72, flareLip: 0.046, wheelLettering: true,
    livery: L({ base: '#c8b088', dark: '#2a2118', a1: '#ff6a00', a2: '#14b8a6', a3: '#ffffff', pattern: 19, number: '233', name: 'SANDRIDER', silhouette: 'ram', silhouetteColor: '#2a2118', sponsors: ['SANDRIDER', 'DUNE & CO', 'IRONWORKS'], chromeStyle: 'none' }),
    seatAccent: 0x2a2116, harnessRed: false,
  },
  {
    ...base,
    id: 'falcon',
    name: 'Rally Falcon T1+',
    tag: 'Dakar Trophy Truck 4x4 · Edição Falcon (petróleo & branco)',
    desc: 'Pickup Dakar Trophy Truck de porte alto e compacto, laterais robustas, cabine blindada com janelas esportivas, pneus 39" beadlock, caçamba tubular aberta com estepe inclinado e suspensão bypass.',
    wb: 2.96, ovF: 0.58, ovR: 0.84,
    hwF: 1.15, hwR: 1.16, hwMid: 0.98, hwNose: 0.94, hwTail: 0.98,
    y0: 0.45, y0F: 0.69, y0R: 0.73,
    hoodNose: 1.2, hoodLead: 1.28, hoodMid: 1.35, beltF: 1.41, beltR: 1.37, tailTop: 1.35,
    xa: 0.74, xb: 0.16, xc: -0.64, xd: -0.78, yr: 1.9, wtF: 0.62, wtR: 0.58, doors: 2, bPillar: null,
    tire: { R: 0.485, w: 0.345, rim: 0.235, kind: 'mud', style: 'multi', spokes: 10, band: '#00e5ff', size: '39x13.5 R17', disc: 0.185, rimColor: 0x15171a, caliper: 0x00d4ff, spring: 0x00d4ff },
    aeroStyle: 'raid', desertShape: 'trophyTruck', head: 'quad', wing: 'none', hoodVents: 'center', intakes: 'big', roofLights: true, roofRack: false, mudFlaps: true, splitter: 'lip', skirts: 'tube', spotlights: 2, diffuser: false, exhaustKind: 'wideDual', tipZ: 0.48, dual: true,
    openRear: true, windowArmor: 'fullRallyGrille',
    plate: 'FLC 21', dirt: 0.65, flareLip: 0.05, wheelLettering: true,
    livery: L({ base: '#0b5f72', dark: '#05171c', a1: '#00e5ff', a2: '#ffffff', a3: '#1b2128', pattern: 20, number: '321', name: 'FALCON T1+', silhouette: 'eagle', silhouetteColor: '#ffffff', sponsors: ['FALCON RAID', 'PETROL ARABIA', 'KAIRO WRC'], chromeStyle: 'silver' }),
    seatAccent: 0x0a2430, harnessRed: false,
  },
]

/** per-car physical character + printed protective wraps on a few steering wheels */
const EXTRA: Record<string, Partial<CarSpec> & { dyn: Dynamics }> = {
  hatch: { tailKind: 'cClamp', wingMount: 'integrated', windowArmor: 'none', rearWordmark: 'T O R O  W R C', wear: 0.6, wheelWrap: 'TORO RALLY · NEW · PROTECTIVE COVER', dyn: { mass: 1190, power: 330, topKmh: 188, drive: 'awd', frontBias: 0.57, cgHeight: 0.5, grip: 1.04, rollGain: 0.032, pitchGain: 0.024, steerLock: 0.56, turbo: 0.35 } },
  sedan: { tailKind: 'quadRing', wingMount: 'swanNeck', windowArmor: 'none', rearWordmark: 'A P E X  C O R S E', dyn: { mass: 1440, power: 390, topKmh: 214, drive: 'rwd', frontBias: 0.53, cgHeight: 0.52, grip: 1.12, rollGain: 0.034, pitchGain: 0.026, steerLock: 0.5, turbo: 0.45 } },
  coupe: { tailKind: 'quadRing', wingMount: 'carcass', windowArmor: 'none', rearWordmark: 'B E N G A L', wheelWrap: 'BENGAL TIGER · FACTORY FILM · DO NOT REMOVE', dyn: { mass: 1310, power: 430, topKmh: 224, drive: 'rwd', frontBias: 0.52, cgHeight: 0.46, grip: 1.1, rollGain: 0.03, pitchGain: 0.022, steerLock: 0.52, turbo: 0.5 } },
  turbo: { tailKind: 'arrowMatrix', wingMount: 'integrated', windowArmor: 'none', rearWordmark: 'W O L F  R S', dyn: { mass: 1270, power: 390, topKmh: 205, drive: 'awd', frontBias: 0.56, cgHeight: 0.5, grip: 1.0, rollGain: 0.033, pitchGain: 0.025, steerLock: 0.56, turbo: 0.7 } },
  classic: { tailKind: 'quadRing', wingMount: 'carcass', windowArmor: 'none', rearWordmark: 'G O L D  L I O N', wear: 0.85, wheelWrap: 'GOLD LION · 1995 · PROTECT WRAP', dyn: { mass: 1240, power: 300, topKmh: 178, drive: 'awd', frontBias: 0.59, cgHeight: 0.52, grip: 0.94, rollGain: 0.044, pitchGain: 0.032, steerLock: 0.58, turbo: 0.75 } },
  wide: { tailKind: 'lightBlade', wingMount: 'swanNeck', windowArmor: 'rearQuarterMesh', rearWordmark: 'V E N O M', dyn: { mass: 1510, power: 560, topKmh: 232, drive: 'rwd', frontBias: 0.5, cgHeight: 0.43, grip: 1.3, rollGain: 0.024, pitchGain: 0.02, steerLock: 0.46, turbo: 0.55 } },
  gravel: { tailKind: 'arrowMatrix', wingMount: 'integrated', windowArmor: 'rearQuarterMesh', rearWordmark: 'S C O R P I O N', wear: 0.95, wheelWrap: 'SCORPION RAID · SEAT & WHEEL PROTECTION', dyn: { mass: 1660, power: 340, topKmh: 170, drive: 'awd', frontBias: 0.55, cgHeight: 0.66, grip: 0.9, rollGain: 0.056, pitchGain: 0.04, steerLock: 0.6, turbo: 0.5 } },
  asphalt: { tailKind: 'cClamp', wingMount: 'swanNeck', windowArmor: 'none', rearWordmark: 'S H A R K  G T', wear: 0.4, dyn: { mass: 1260, power: 400, topKmh: 218, drive: 'awd', frontBias: 0.54, cgHeight: 0.44, grip: 1.28, rollGain: 0.022, pitchGain: 0.02, steerLock: 0.48, turbo: 0.4 } },
  mountain: { tailKind: 'verticalFang', wingMount: 'carcass', windowArmor: 'fullRallyGrille', rearWordmark: 'A L P I N E  4 X 4', wear: 0.9, dyn: { mass: 1860, power: 430, topKmh: 168, drive: 'awd', frontBias: 0.55, cgHeight: 0.74, grip: 0.88, rollGain: 0.064, pitchGain: 0.044, steerLock: 0.56, turbo: 0.6 } },
  reaper: { tailKind: 'verticalFang', wingMount: 'integrated', windowArmor: 'rearQuarterMesh', rearWordmark: 'R E A P E R  R 1', wear: 0.7, wheelWrap: 'CRIMSON REAPER · FACTORY FILM', dyn: { mass: 1230, power: 520, topKmh: 226, drive: 'awd', frontBias: 0.54, cgHeight: 0.43, grip: 1.26, rollGain: 0.024, pitchGain: 0.02, steerLock: 0.5, turbo: 0.55 } },
  viper: { tailKind: 'lightBlade', wingMount: 'swanNeck', windowArmor: 'none', rearWordmark: 'V I P E R  G T', dyn: { mass: 1290, power: 590, topKmh: 238, drive: 'rwd', frontBias: 0.5, cgHeight: 0.42, grip: 1.22, rollGain: 0.026, pitchGain: 0.021, steerLock: 0.5, turbo: 0.6 } },
  thunder: { tailKind: 'arrowMatrix', wingMount: 'swanNeck', windowArmor: 'none', rearWordmark: 'T H U N D E R', dyn: { mass: 1380, power: 540, topKmh: 230, drive: 'awd', frontBias: 0.53, cgHeight: 0.46, grip: 1.24, rollGain: 0.026, pitchGain: 0.022, steerLock: 0.48, turbo: 0.55 } },
  mamba: { tailKind: 'cClamp', wingMount: 'integrated', windowArmor: 'rearQuarterMesh', rearWordmark: 'M A M B A  R S', dyn: { mass: 1210, power: 560, topKmh: 234, drive: 'awd', frontBias: 0.53, cgHeight: 0.41, grip: 1.34, rollGain: 0.02, pitchGain: 0.018, steerLock: 0.46, turbo: 0.5 } },
  lion: { tailKind: 'verticalFang', wingMount: 'integrated', rearWordmark: 'L I O N  D K R', wear: 0.9, wheelWrap: 'LION DKR · RAID FILM', dyn: { mass: 1980, power: 340, topKmh: 185, drive: 'awd', frontBias: 0.42, cgHeight: 0.62, grip: 0.92, rollGain: 0.05, pitchGain: 0.036, steerLock: 0.56, turbo: 0.5 } },
  volt: { tailKind: 'lightBlade', wingMount: 'integrated', rearWordmark: 'V O L T  R S', wear: 0.8, dyn: { mass: 2100, power: 680, topKmh: 180, drive: 'awd', frontBias: 0.46, cgHeight: 0.58, grip: 0.95, rollGain: 0.044, pitchGain: 0.032, steerLock: 0.54, turbo: 0.1 } },
  savanna: { tailKind: 'cClamp', wingMount: 'carcass', rearWordmark: 'S A V A N N A', wear: 0.95, dyn: { mass: 2000, power: 400, topKmh: 175, drive: 'awd', frontBias: 0.52, cgHeight: 0.68, grip: 0.9, rollGain: 0.058, pitchGain: 0.042, steerLock: 0.56, turbo: 0.5 } },
  mirage: { tailKind: 'arrowMatrix', wingMount: 'integrated', rearWordmark: 'M I R A G E', wear: 0.9, dyn: { mass: 1750, power: 360, topKmh: 188, drive: 'rwd', frontBias: 0.4, cgHeight: 0.56, grip: 0.9, rollGain: 0.048, pitchGain: 0.034, steerLock: 0.58, turbo: 0.45 } },
  hunter: { tailKind: 'arrowMatrix', wingMount: 'integrated', rearWordmark: 'H U N T E R', wear: 0.9, dyn: { mass: 2000, power: 400, topKmh: 182, drive: 'awd', frontBias: 0.44, cgHeight: 0.6, grip: 0.92, rollGain: 0.05, pitchGain: 0.036, steerLock: 0.54, turbo: 0.55 } },
  sandrider: { tailKind: 'cClamp', wingMount: 'integrated', rearWordmark: 'S A N D R I D E R', wear: 0.95, dyn: { mass: 1900, power: 380, topKmh: 178, drive: 'awd', frontBias: 0.43, cgHeight: 0.6, grip: 0.88, rollGain: 0.052, pitchGain: 0.038, steerLock: 0.56, turbo: 0.5 } },
  falcon: { tailKind: 'verticalFang', wingMount: 'carcass', rearWordmark: 'F A L C O N', wear: 0.95, dyn: { mass: 2150, power: 450, topKmh: 172, drive: 'awd', frontBias: 0.52, cgHeight: 0.7, grip: 0.88, rollGain: 0.06, pitchGain: 0.044, steerLock: 0.56, turbo: 0.55 } },
  proto: { tailKind: 'lightBlade', wingMount: 'swanNeck', windowArmor: 'fullRallyGrille', rearWordmark: 'N E X O R A  0 0', dyn: { mass: 1060, power: 650, topKmh: 236, drive: 'awd', frontBias: 0.44, cgHeight: 0.4, grip: 1.22, rollGain: 0.02, pitchGain: 0.018, steerLock: 0.5, turbo: 0.6 } },
}
export const SPECS: CarSpec[] = RAW.map((sp) => ({ ...sp, ...EXTRA[sp.id] }) as CarSpec)
