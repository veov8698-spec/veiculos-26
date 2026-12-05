import type { TireKind } from './tex'
import type { HeadKind } from './ext'
import type { Livery } from './livery'

export type WingKind = 'gt' | 'twin' | 'roof' | 'duck' | 'lip' | 'none'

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
  head: HeadKind
  wing: WingKind
  hoodVents: 'none' | 'louvers' | 'center' | 'nostril'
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
}

const base = {
  head: 'dual' as HeadKind,
  wing: 'none' as WingKind,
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
  diffuser: false,
  dual: false,
  tipZ: 0.32,
  spotlights: 0,
  engineMid: false,
  openRear: false,
  dirt: 0,
  flareLip: 0.016,
}

const L = (p: Partial<Livery> & Pick<Livery, 'base' | 'dark' | 'a1' | 'a2' | 'pattern' | 'number' | 'name'>): Livery => ({
  a3: '#ffffff',
  sponsors: ['NORDVIK OIL', 'KAIRO TYRES', 'APEXTECH'],
  ...p,
})

export const SPECS: CarSpec[] = [
  {
    ...base,
    id: 'hatch',
    name: 'Rally Hatchback Compact',
    tag: 'Compacto esportivo de duas portas',
    desc: 'Hatch curto e alto, traseira vertical, aerofólio de teto e faróis duplos. Referência de proporção: compactos de rally 4x4.',
    wb: 2.5, ovF: 0.78, ovR: 0.66,
    hwF: 0.915, hwR: 0.915, hwMid: 0.865, hwNose: 0.77, hwTail: 0.8,
    y0: 0.19, y0F: 0.24, y0R: 0.3,
    hoodNose: 0.7, hoodLead: 0.76, hoodMid: 0.85, beltF: 0.96, beltR: 0.99, tailTop: 0.98,
    xa: 0.62, xb: -0.02, xc: -1.15, xd: -1.78, yr: 1.4, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.62,
    tire: { R: 0.325, w: 0.215, rim: 0.205, kind: 'asphalt', style: 'multi', spokes: 15, band: '#f2c200', size: '205/50 R17', disc: 0.15, rimColor: 0x15161a, caliper: 0xc8161d, spring: 0xf2c200 },
    wing: 'roof', hoodVents: 'louvers', splitter: 'big', diffuser: true, skirts: 'slim',
    plate: 'RLY 24', dirt: 0.12, flareLip: 0.018,
    livery: L({ base: '#f4f4f1', dark: '#0e1114', a1: '#1448c8', a2: '#e11d2e', pattern: 0, number: '24', name: 'HATCH COMPACT' }),
    seatAccent: 0x15161a, harnessRed: false,
  },
  {
    ...base,
    id: 'sedan',
    name: 'Rally Sedan Performance',
    tag: 'Sedã de quatro portas com aerofólio traseiro',
    desc: 'Sedã de três volumes, quatro portas, tampa de porta-malas com aerofólio GT e escape duplo.',
    wb: 2.7, ovF: 0.88, ovR: 0.95,
    hwF: 0.93, hwR: 0.93, hwMid: 0.88, hwNose: 0.78, hwTail: 0.82,
    y0: 0.18, y0F: 0.25, y0R: 0.3,
    hoodNose: 0.72, hoodLead: 0.78, hoodMid: 0.86, beltF: 0.98, beltR: 1.0, tailTop: 1.02,
    xa: 0.7, xb: 0.0, xc: -1.0, xd: -1.55, yr: 1.38, wtF: 0.6, wtR: 0.57, doors: 4, bPillar: 0.45,
    tire: { R: 0.335, w: 0.225, rim: 0.21, kind: 'asphalt', style: 'split', spokes: 6, band: '#e11d2e', size: '225/45 R18', disc: 0.16, rimColor: 0xb7bbc2, caliper: 0xf2c200, spring: 0xe11d2e },
    wing: 'gt', hoodVents: 'center', splitter: 'big', dual: true, tipZ: 0.3, diffuser: true, skirts: 'slim',
    plate: 'RLY 77', dirt: 0.1,
    livery: L({ base: '#e9ebef', dark: '#101216', a1: '#d4111f', a2: '#0e1114', pattern: 1, number: '7', name: 'SEDAN PERFORMANCE', sponsors: ['STRADA MOTORS', 'VELOX', 'IRONWORKS'] }),
    seatAccent: 0x1a1214, harnessRed: true,
  },
  {
    ...base,
    id: 'coupe',
    name: 'Rally Coupe',
    tag: 'Carroceria baixa, capô alongado e traseira curta',
    desc: 'Cupê fastback de duas portas: capô longo, cabine recuada, teto baixo e ducktail integrado.',
    wb: 2.55, ovF: 0.95, ovR: 0.7,
    hwF: 0.93, hwR: 0.95, hwMid: 0.885, hwNose: 0.77, hwTail: 0.82,
    y0: 0.15, y0F: 0.2, y0R: 0.27,
    hoodNose: 0.62, hoodLead: 0.68, hoodMid: 0.78, beltF: 0.9, beltR: 0.96, tailTop: 0.93,
    xa: 0.78, xb: 0.05, xc: -0.85, xd: -1.55, yr: 1.27, wtF: 0.58, wtR: 0.55, doors: 2, bPillar: null,
    tire: { R: 0.325, w: 0.225, rim: 0.205, kind: 'asphalt', style: 'mesh', spokes: 9, band: '#ff7a00', size: '225/50 R17', disc: 0.155, rimColor: 0x1b1c1f, caliper: 0xff7a00, spring: 0xff7a00 },
    wing: 'duck', hoodVents: 'center', splitter: 'big', tipZ: 0.0, dual: false, skirts: 'slim',
    plate: 'RLY 03', dirt: 0.08,
    livery: L({ base: '#f26a0f', dark: '#0d0e10', a1: '#111214', a2: '#f4f4f1', pattern: 3, number: '3', name: 'COUPE', sponsors: ['HELIOS FUEL', 'RALLYLAB', 'KAIRO TYRES'] }),
    seatAccent: 0x1a1a1a, harnessRed: false,
  },
  {
    ...base,
    id: 'turbo',
    name: 'Rally Turbo AWD',
    tag: 'Hatch esportivo com entradas de ar funcionais',
    desc: 'Hatch de tração integral: grandes entradas de ar, tomada de ar no teto, saídas no capô e aerofólio de duplo elemento.',
    wb: 2.55, ovF: 0.8, ovR: 0.62,
    hwF: 0.955, hwR: 0.955, hwMid: 0.89, hwNose: 0.79, hwTail: 0.82,
    y0: 0.2, y0F: 0.25, y0R: 0.3,
    hoodNose: 0.72, hoodLead: 0.78, hoodMid: 0.88, beltF: 0.98, beltR: 1.0, tailTop: 1.0,
    xa: 0.6, xb: 0.0, xc: -1.12, xd: -1.72, yr: 1.36, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.65,
    tire: { R: 0.335, w: 0.235, rim: 0.19, kind: 'gravel', style: 'multi', spokes: 15, band: '#ffffff', size: '235/65 R15', disc: 0.15, rimColor: 0xf2f2ee, caliper: 0xd11a1a, spring: 0xd11a1a },
    wing: 'twin', hoodVents: 'louvers', intakes: 'big', roofScoop: true, splitter: 'canards', diffuser: true, spotlights: 0, skirts: 'slim',
    plate: 'RLY 18', dirt: 0.28, flareLip: 0.02,
    livery: L({ base: '#f4f4f1', dark: '#0c0d0f', a1: '#e11d2e', a2: '#0c0d0f', pattern: 2, number: '18', name: 'TURBO AWD', sponsors: ['TURBOLINE', 'ARCTIC FUEL', 'APEXTECH'] }),
    seatAccent: 0x1a1a1d, harnessRed: true,
  },
  {
    ...base,
    id: 'classic',
    name: 'Rally Classic',
    tag: 'Engenharia de competição dos anos 90',
    desc: 'Carroceria quadrada de três volumes, para-brisa mais vertical, faróis redondos, quatro faróis auxiliares e aerofólio tipo asa-baleia.',
    wb: 2.52, ovF: 0.7, ovR: 0.7,
    hwF: 0.865, hwR: 0.87, hwMid: 0.83, hwNose: 0.78, hwTail: 0.79,
    y0: 0.2, y0F: 0.26, y0R: 0.3,
    hoodNose: 0.72, hoodLead: 0.75, hoodMid: 0.79, beltF: 0.94, beltR: 0.96, tailTop: 0.98,
    xa: 0.58, xb: 0.27, xc: -0.95, xd: -1.4, yr: 1.38, wtF: 0.57, wtR: 0.56, doors: 2, bPillar: 0.7,
    tire: { R: 0.315, w: 0.2, rim: 0.19, kind: 'gravel', style: 'mesh', spokes: 10, band: '#f2c200', size: '195/70 R15', disc: 0.14, rimColor: 0xcaa23a, caliper: 0x1d4fd8, spring: 0x1d4fd8 },
    head: 'round', wing: 'duck', hoodVents: 'louvers', spotlights: 4, splitter: 'lip', skirts: 'slim', mudFlaps: true,
    plate: 'RLY 91', dirt: 0.35, flareLip: 0.022, tipZ: 0.3,
    livery: L({ base: '#14275a', dark: '#0b0f1c', a1: '#6fc3ee', a2: '#e11d2e', a3: '#f4f4f1', pattern: 4, number: '5', name: 'CLASSIC GROUP A', sponsors: ['STRADA 90', 'ROSSO OIL', 'VELOX'] }),
    seatAccent: 0x0e1d44, harnessRed: false,
  },
  {
    ...base,
    id: 'wide',
    name: 'Rally Widebody',
    tag: 'Carroceria larga, para-lamas alargados e pneus de competição',
    desc: 'Largura de 2,10 m, para-lamas com borda parafusada e respiros, pneus 300 mm, splitter profundo e asa alta.',
    wb: 2.62, ovF: 0.9, ovR: 0.8,
    hwF: 1.05, hwR: 1.06, hwMid: 0.93, hwNose: 0.88, hwTail: 0.9,
    y0: 0.12, y0F: 0.18, y0R: 0.26,
    hoodNose: 0.66, hoodLead: 0.72, hoodMid: 0.83, beltF: 0.92, beltR: 0.97, tailTop: 0.95,
    xa: 0.72, xb: 0.08, xc: -0.95, xd: -1.65, yr: 1.3, wtF: 0.62, wtR: 0.6, doors: 2, bPillar: 0.7,
    tire: { R: 0.335, w: 0.3, rim: 0.235, kind: 'asphalt', style: 'aero', spokes: 5, band: '#c8ff00', size: '305/30 R19', disc: 0.18, rimColor: 0x0f1012, caliper: 0xc8ff00, spring: 0xc8ff00 },
    wing: 'gt', hoodVents: 'center', intakes: 'big', splitter: 'canards', diffuser: true, skirts: 'slim', tipZ: 0.0, dual: false,
    plate: 'RLY 66', dirt: 0.05, flareLip: 0.03,
    livery: L({ base: '#15171a', dark: '#08090a', a1: '#b6f000', a2: '#f4f4f1', pattern: 5, number: '66', name: 'WIDEBODY', sponsors: ['NEONWORKS', 'KAIRO TYRES', 'HELIOS'] }),
    seatAccent: 0x0c0d0e, harnessRed: false,
  },
  {
    ...base,
    id: 'gravel',
    name: 'Rally Gravel',
    tag: 'Configuração de terra, suspensão elevada e proteções inferiores',
    desc: 'Altura elevada, curso longo de suspensão, pneus de cascalho, protetores de cárter, para-lamas de lama e barra de faróis.',
    wb: 2.55, ovF: 0.8, ovR: 0.68,
    hwF: 0.93, hwR: 0.93, hwMid: 0.87, hwNose: 0.78, hwTail: 0.8,
    y0: 0.3, y0F: 0.36, y0R: 0.38,
    hoodNose: 0.82, hoodLead: 0.88, hoodMid: 0.95, beltF: 1.06, beltR: 1.08, tailTop: 1.08,
    xa: 0.62, xb: 0.0, xc: -1.1, xd: -1.75, yr: 1.5, wtF: 0.6, wtR: 0.58, doors: 2, bPillar: 0.62,
    tire: { R: 0.355, w: 0.235, rim: 0.195, kind: 'gravel', style: 'multi', spokes: 15, band: '#f2c200', size: '235/65 R15', disc: 0.15, rimColor: 0xe6e6e0, caliper: 0xf2c200, spring: 0x1d4fd8 },
    wing: 'lip', hoodVents: 'louvers', roofLights: true, snorkel: true, mudFlaps: true, splitter: 'lip', skirts: 'tube', spotlights: 2,
    plate: 'RLY 41', dirt: 0.85, flareLip: 0.022,
    livery: L({ base: '#f2c200', dark: '#1a1b1d', a1: '#101214', a2: '#f4f4f1', pattern: 6, number: '41', name: 'GRAVEL SPEC', sponsors: ['DUSTRUNNER', 'KAIRO TYRES', 'IRONWORKS'] }),
    seatAccent: 0x1c1d1f, harnessRed: false,
  },
  {
    ...base,
    id: 'asphalt',
    name: 'Rally Asphalt',
    tag: 'Configuração de asfalto, suspensão baixa e componentes específicos',
    desc: 'Altura mínima, splitter e canards aerodinâmicos, freios de grande diâmetro 355 mm e pneus lisos de asfalto.',
    wb: 2.55, ovF: 0.76, ovR: 0.64,
    hwF: 0.935, hwR: 0.94, hwMid: 0.875, hwNose: 0.78, hwTail: 0.8,
    y0: 0.1, y0F: 0.14, y0R: 0.22,
    hoodNose: 0.64, hoodLead: 0.7, hoodMid: 0.8, beltF: 0.9, beltR: 0.94, tailTop: 0.94,
    xa: 0.62, xb: 0.02, xc: -1.1, xd: -1.78, yr: 1.28, wtF: 0.58, wtR: 0.56, doors: 2, bPillar: 0.62,
    tire: { R: 0.325, w: 0.24, rim: 0.225, kind: 'asphalt', style: 'split', spokes: 7, band: '#e11d2e', size: '240/40 R18', disc: 0.175, rimColor: 0x9a9da4, caliper: 0xe11d2e, spring: 0xe11d2e },
    wing: 'gt', hoodVents: 'nostril', splitter: 'canards', diffuser: true, intakes: 'big', skirts: 'slim',
    plate: 'RLY 09', dirt: 0.0, flareLip: 0.016,
    livery: L({ base: '#c9ccd3', dark: '#0f1012', a1: '#d4111f', a2: '#0f1012', pattern: 7, number: '9', name: 'ASPHALT SPEC', sponsors: ['TARMACLAB', 'VELOX', 'STRADA'] }),
    seatAccent: 0x1d1112, harnessRed: true,
  },
  {
    ...base,
    id: 'mountain',
    name: 'Rally Mountain',
    tag: 'Carroceria reforçada para terrenos acidentados',
    desc: 'Cabine alta e reforçada, para-choque tubular com guincho, snorkel, bagageiro com estepes e barra de faróis, pneus de lama e neve.',
    wb: 2.62, ovF: 0.85, ovR: 0.78,
    hwF: 0.955, hwR: 0.955, hwMid: 0.9, hwNose: 0.82, hwTail: 0.84,
    y0: 0.27, y0F: 0.33, y0R: 0.34,
    hoodNose: 0.85, hoodLead: 0.9, hoodMid: 0.96, beltF: 1.08, beltR: 1.1, tailTop: 1.1,
    xa: 0.7, xb: 0.18, xc: -1.3, xd: -1.75, yr: 1.58, wtF: 0.62, wtR: 0.6, doors: 4, bPillar: 0.5,
    tire: { R: 0.37, w: 0.265, rim: 0.2, kind: 'mud', style: 'multi', spokes: 8, band: '#ffffff', size: '265/70 R16', disc: 0.155, rimColor: 0x2a2d30, caliper: 0xff7a00, spring: 0xff7a00 },
    wing: 'none', hoodVents: 'louvers', roofLights: true, roofRack: true, snorkel: true, bullBar: true, mudFlaps: true, skirts: 'tube', spotlights: 2, splitter: 'lip',
    plate: 'RLY 55', dirt: 0.55, flareLip: 0.028,
    livery: L({ base: '#2d4a37', dark: '#101512', a1: '#ff7a00', a2: '#f4f4f1', a3: '#1b1d1e', pattern: 8, number: '55', name: 'MOUNTAIN SPEC', sponsors: ['ALPENGLOW', 'KAIRO TYRES', 'IRONWORKS'] }),
    seatAccent: 0x1c2820, harnessRed: false,
  },
  {
    ...base,
    id: 'proto',
    name: 'Rally Prototype',
    tag: 'Protótipo moderno de competição',
    desc: 'Design original cab-forward: cabine avançada, motor central visível por venezianas, rodas altas, escape duplo elevado e asa de duplo elemento.',
    wb: 2.95, ovF: 0.85, ovR: 0.9,
    hwF: 1.0, hwR: 1.02, hwMid: 0.9, hwNose: 0.84, hwTail: 0.86,
    y0: 0.22, y0F: 0.26, y0R: 0.3,
    hoodNose: 0.66, hoodLead: 0.74, hoodMid: 0.88, beltF: 0.95, beltR: 1.0, tailTop: 1.0,
    xa: 0.4, xb: -0.1, xc: -0.85, xd: -1.35, yr: 1.3, wtF: 0.58, wtR: 0.55, doors: 2, bPillar: null,
    tire: { R: 0.385, w: 0.27, rim: 0.24, kind: 'gravel', style: 'mesh', spokes: 9, band: '#00d4ff', size: '270/65 R17', disc: 0.18, rimColor: 0x1a1c20, caliper: 0x00d4ff, spring: 0x00d4ff },
    head: 'slim', wing: 'twin', hoodVents: 'center', roofScoop: true, intakes: 'big', splitter: 'canards', diffuser: true, dual: true, tipZ: 0.26, engineMid: true, openRear: true, skirts: 'slim',
    plate: 'RLY 00', dirt: 0.3, flareLip: 0.024,
    livery: L({ base: '#f4f4f1', dark: '#0b0c10', a1: '#2b2bd6', a2: '#00c8ff', pattern: 9, number: '0', name: 'PROTOTYPE', sponsors: ['HELIOS', 'NEXORA', 'KAIRO TYRES'] }),
    seatAccent: 0x10141c, harnessRed: false,
  },
]
