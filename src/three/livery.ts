import * as THREE from 'three'
import { canvas, toTex } from './tex'
import type { LiveryTextures } from './materials'
import { SILHOUETTES, type SilhouetteId } from './silhouettes'
import wrapBullUrl from './assets/wrap_bull.jpg'
import wrapPumaUrl from './assets/wrap_puma.jpg'
import wrapWolfUrl from './assets/wrap_wolf.jpg'
import wrapCrimsonUrl from './assets/wrap_crimson.jpg'
import wrapVioletUrl from './assets/wrap_violet.jpg'
import wrapCobaltUrl from './assets/wrap_cobalt.jpg'
import wrapToxicUrl from './assets/wrap_toxic.jpg'

export interface Livery {
  base: string
  dark: string
  a1: string
  a2: string
  a3: string
  pattern: number
  number: string
  sponsors: string[]
  name: string
  silhouette?: SilhouetteId
  silhouetteColor?: string
}

export interface LiveryCtx {
  L: number // overall car length
  doorX: number
  beltY: number
  noseTop: number
  roofY: number
  fx?: number
  rx?: number
  Ra?: number
  xa?: number
  xd?: number
  tailTop?: number
  rearWordmark?: string
}

const H = 1.6
const ZR = 1.25

type WrapKey = 'bull' | 'puma' | 'wolf' | 'crimson' | 'violet' | 'cobalt' | 'toxic'
const WRAP_URLS: Record<WrapKey, string> = {
  bull: wrapBullUrl,
  puma: wrapPumaUrl,
  wolf: wrapWolfUrl,
  crimson: wrapCrimsonUrl,
  violet: wrapVioletUrl,
  cobalt: wrapCobaltUrl,
  toxic: wrapToxicUrl,
}
const wrapImgs: Record<WrapKey, HTMLImageElement | null> = {
  bull: null,
  puma: null,
  wolf: null,
  crimson: null,
  violet: null,
  cobalt: null,
  toxic: null,
}
let preloadPromise: Promise<void> | null = null

export function preloadWrapArts(): Promise<void> {
  if (preloadPromise) return preloadPromise
  const loadOne = (key: WrapKey, url: string) =>
    new Promise<void>((resolve) => {
      const img = new Image()
      img.onload = () => {
        wrapImgs[key] = img
        resolve()
      }
      img.onerror = () => resolve()
      img.src = url
    })
  preloadPromise = Promise.all((Object.keys(WRAP_URLS) as WrapKey[]).map((k) => loadOne(k, WRAP_URLS[k]))).then(() => undefined)
  return preloadPromise
}

function isLightHex(hex: string) {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  return hsl.l > 0.55
}

/** Draws an authentic SVG motorsport silhouette via Path2D with crisp outline */
function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  id: SilhouetteId | undefined,
  cx: number,
  cy: number,
  sizePx: number,
  fill: string,
  outline: string,
  flipX = false,
  rot = 0,
  alpha = 1,
) {
  if (!id || !SILHOUETTES[id]) return
  const def = SILHOUETTES[id]
  const scale = sizePx / def.vb
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(cx, cy)
  if (rot) ctx.rotate(rot)
  ctx.scale(flipX ? -scale : scale, scale)
  ctx.translate(-def.vb / 2, -def.vb / 2)
  for (const d of def.paths) {
    const p = new Path2D(d)
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(14, def.vb * 0.038)
    ctx.strokeStyle = outline
    ctx.stroke(p)
    ctx.fillStyle = fill
    ctx.fill(p)
  }
  ctx.restore()
}

/** Picks Nano Banana AI wrap art + CSS filter per car pattern so all 10 vehicles get bespoke AI wrap artwork */
function getArtConfig(pattern: number): { key: WrapKey; filter: string; alpha: number; cropHalf?: boolean; skipExtraSil?: boolean } {
  switch (pattern) {
    case 0: // Hatch — Raging Bull AI Artwork directly!
      return { key: 'bull', filter: 'contrast(1.08) saturate(1.15)', alpha: 1.0, skipExtraSil: true }
    case 1: // Sedan — Crimson/Ruby Storm + Eagle
      return { key: 'puma', filter: 'hue-rotate(115deg) saturate(1.25) brightness(0.95)', alpha: 0.72 }
    case 2: // Turbo AWD — Arctic Wolf AI Artwork (top-left quadrant hero wolf!)
      return { key: 'wolf', filter: 'contrast(1.08)', alpha: 0.96, cropHalf: true, skipExtraSil: true }
    case 3: // Coupe — Magma Orange Lightning + Bengal Tiger
      return { key: 'puma', filter: 'hue-rotate(150deg) saturate(1.4) contrast(1.1)', alpha: 0.78 }
    case 4: // Classic Group A — Royal Blue & Gold Storm + Lion
      return { key: 'puma', filter: 'hue-rotate(-25deg) saturate(0.85) brightness(0.85)', alpha: 0.55 }
    case 5: // Widebody — Acid Venom Lime Lightning + Cobra
      return { key: 'puma', filter: 'hue-rotate(215deg) saturate(1.45) contrast(1.15)', alpha: 0.88 }
    case 6: // Gravel — Desert Gold Storm + Scorpion
      return { key: 'puma', filter: 'hue-rotate(175deg) saturate(1.3) brightness(1.05)', alpha: 0.52 }
    case 7: // Asphalt — Raw M-Sport Ford Puma Rally1 Electric Violet/Teal/Magenta Lightning!
      return { key: 'puma', filter: 'contrast(1.08) saturate(1.15)', alpha: 0.96 }
    case 8: // Mountain — Alpine Emerald Storm + Bighorn Ram
      return { key: 'puma', filter: 'hue-rotate(255deg) saturate(0.95) brightness(0.8)', alpha: 0.62 }
    case 10: // Crimson Reaper — black & blood-red lightning
      return { key: 'crimson', filter: 'contrast(1.1) saturate(1.1)', alpha: 1.0 }
    case 11: // Nightshade Viper — purple / blue on black
      return { key: 'violet', filter: 'contrast(1.1) saturate(1.15)', alpha: 1.0 }
    case 12: // Blue Thunder — cobalt blue on black
      return { key: 'cobalt', filter: 'contrast(1.08) saturate(1.1)', alpha: 1.0 }
    case 13: // Toxic Mamba — emerald / mint on black
      return { key: 'toxic', filter: 'contrast(1.08) saturate(1.1)', alpha: 1.0 }
    default: // Prototype — Cyber Dragon Hyper-Neon Wrap
      return { key: 'puma', filter: 'hue-rotate(20deg) saturate(1.35) contrast(1.12)', alpha: 0.92 }
  }
}

export function paintLivery(l: Livery, c: LiveryCtx): LiveryTextures {
  const xmin = -c.L / 2 - 0.15
  const range = c.L + 0.3
  const f = c.L / 2
  const r = -c.L / 2
  const b = c.beltY
  const lightBase = isLightHex(l.base)
  const silOutline = lightBase ? '#ffffff' : '#05070b'
  const silCol = l.silhouetteColor ?? l.a1
  const artCfg = getArtConfig(l.pattern)
  const artImg = wrapImgs[artCfg.key]

  const renderSide = (leftSide: boolean) => {
    const W = 4096,
      HP = 2048
    const side = canvas(W, HP)
    const g = side.getContext('2d')!
    const ppm = W / range
    const px = (x: number) => (x - xmin) * ppm
    const py = (y: number) => HP - (y / H) * HP
    g.fillStyle = l.base
    g.fillRect(0, 0, W, HP)

    const poly = (pts: [number, number][], col: string) => {
      g.fillStyle = col
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y))))
      g.closePath()
      g.fill()
    }

    const txt = (s: string, x: number, y: number, size: number, col: string, ital = true, stroke?: string) => {
      g.save()
      g.translate(px(x), py(y))
      if (leftSide) g.scale(-1, 1)
      g.font = `${ital ? 'italic ' : ''}900 ${size * ppm}px "Arial Black", Impact, Arial, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      if (stroke) {
        g.lineWidth = size * ppm * 0.12
        g.strokeStyle = stroke
        g.strokeText(s, 0, 0)
      }
      g.fillStyle = col
      g.fillText(s, 0, 0)
      g.restore()
    }

    // 1) Composite Nano Banana Pro AI Wrap Artwork across the car flank!
    if (artImg) {
      g.save()
      g.globalAlpha = artCfg.alpha
      g.filter = artCfg.filter
      const sw = artCfg.cropHalf ? artImg.width / 2 : artImg.width
      const sh = artCfg.cropHalf ? artImg.height / 2 : artImg.height
      // Map across car body height (y = 0.08m to 1.38m) and full car length (r to f)
      const dstX = px(r - 0.05)
      const dstW = px(f + 0.05) - dstX
      const dstY = py(1.42)
      const dstH = py(0.04) - dstY
      g.drawImage(artImg, 0, 0, sw, sh, dstX, dstY, dstW, dstH)
      g.restore()
    } else {
      // Fallback geometric base if rendered before preload finishes
      poly([[r, 0], [f, 0], [f, 0.28], [r, 0.28]], l.dark)
      poly([[r, 0.28], [r + 2.2, 0.28], [r + 3.1, b + 0.3], [r, b + 0.3]], l.a1)
    }

    // 2) Body-Contour-Following WRC Factory Geometric Shapes (modeled on Škoda Fabia RS Rally2 'dalli / MRF' & 'ŠKODA / TOTAL' references!)
    const fx = c.fx ?? f - 0.82
    const rx = c.rx ?? r + 0.72
    const Ra = c.Ra ?? 0.41
    const xa = c.xa ?? 0.64
    const xd = c.xd ?? -1.65
    const tTop = c.tailTop ?? b
    const styleIdx = l.pattern % 4
    const bigLetters = Boolean(c.rearWordmark) || l.pattern % 2 === 0
    const heroWord = (c.rearWordmark ? c.rearWordmark.replace(/\s+/g, '') : l.sponsors[0].split(' ')[0]).slice(0, 9)

    // 2a) Sweeping Diagonal Door-to-C-Pillar Multi-Tone Wedges following the beltline & rear haunch!
    if (styleIdx === 0) {
      // 'dalli / MRF' RS Rally2 diagonal crisp white + accent + carbon wedge rising from front arch to C-pillar/roof!
      poly([[fx - Ra - 0.02, 0.24], [fx - 0.08, b - 0.04], [xd + 0.52, c.roofY + 0.04], [rx + 0.24, b + 0.06], [rx - 0.12, 0.24]], 'rgba(10,12,16,0.78)')
      poly([[fx - Ra + 0.04, 0.52], [xa - 0.06, b - 0.02], [rx + 0.56, b + 0.02], [rx + 0.12, 0.5]], '#f6f7fa')
      poly([[rx + 0.48, b - 0.14], [xd + 0.28, c.roofY + 0.02], [r - 0.04, tTop + 0.06], [r - 0.04, 0.44]], l.a1)
    } else if (styleIdx === 1) {
      // 'ŠKODA.be / TOTAL' diagonal multi-chevron sweep from front fender sill up into rear quarter!
      poly([[fx - Ra - 0.06, 0.2], [xa + 0.05, b - 0.06], [xd + 0.4, c.roofY], [rx + 0.35, 0.22]], 'rgba(8,10,14,0.82)')
      poly([[fx - Ra - 0.02, 0.48], [fx - Ra + 0.28, 0.2], [rx + 0.22, 0.2], [rx + 0.64, b - 0.12]], '#f6f7fa')
      poly([[fx - Ra + 0.24, 0.22], [rx + Ra + 0.08, b - 0.22], [rx + Ra + 0.16, 0.22]], l.a1)
      // Parallel speed-hash stripes up the C-pillar / rear door (exact reference detail!)
      for (let hIdx = 0; hIdx < 6; hIdx++) {
        const hx0 = rx + 0.22 + hIdx * 0.085
        poly([[hx0, b - 0.08], [hx0 + 0.042, b - 0.08], [hx0 - 0.14, c.roofY], [hx0 - 0.182, c.roofY]], hIdx % 2 === 0 ? l.a2 : l.a1)
      }
    } else if (styleIdx === 2) {
      // Twin Razor Slash + White Upper Greenhouse Shoulder Spear
      poly([[xa + 0.12, b - 0.04], [xd + 0.18, c.roofY + 0.03], [xd - 0.12, tTop], [xa - 0.24, b - 0.18]], '#f5f7fb')
      poly([[fx - Ra, 0.22], [rx + 0.45, b - 0.06], [rx + 0.15, b - 0.06], [fx - Ra - 0.28, 0.22]], l.a1)
      poly([[rx + 0.22, b - 0.06], [xd + 0.08, tTop + 0.02], [r - 0.04, 0.48], [rx - 0.12, 0.22]], l.a2)
    } else {
      // Stepped Motorsport Chevron + Rear Haunch Arrow Block
      poly([[fx - Ra + 0.05, 0.22], [c.doorX + 0.18, b - 0.12], [rx + 0.36, 0.22]], 'rgba(8,10,14,0.75)')
      poly([[c.doorX - 0.08, 0.26], [rx + 0.58, b - 0.02], [xd + 0.22, c.roofY], [rx + 0.14, 0.26]], l.a1)
      for (let hIdx = 0; hIdx < 5; hIdx++) {
        const hx0 = c.doorX - 0.28 - hIdx * 0.09
        poly([[hx0, 0.24], [hx0 + 0.048, 0.24], [hx0 + 0.22, 0.58], [hx0 + 0.172, 0.58]], '#f6f7fa')
      }
    }

    // 2b) Wheel-Arch Contour Wraps (follow exact circular wheel arch geometry at fx & rx!)
    const drawArchContour = (wx: number, rIn: number, rOut: number, a0: number, a1: number, col: string) => {
      g.fillStyle = col
      g.beginPath()
      const N = 28
      for (let i = 0; i <= N; i++) {
        const a = a0 + (a1 - a0) * (i / N)
        const x = wx + Math.cos(a) * rOut
        const y = (Ra - 0.075) + Math.sin(a) * rOut
        if (i === 0) g.moveTo(px(x), py(y))
        else g.lineTo(px(x), py(y))
      }
      for (let i = N; i >= 0; i--) {
        const a = a0 + (a1 - a0) * (i / N)
        const x = wx + Math.cos(a) * rIn
        const y = (Ra - 0.075) + Math.sin(a) * rIn
        g.lineTo(px(x), py(y))
      }
      g.closePath()
      g.fill()
    }
    drawArchContour(fx, Ra - 0.01, Ra + 0.095, -0.15, Math.PI + 0.15, l.dark)
    drawArchContour(fx, Ra + 0.095, Ra + 0.145, 0.22, Math.PI - 0.12, l.a1)
    drawArchContour(fx, Ra + 0.145, Ra + 0.175, 0.45, Math.PI - 0.28, '#ffffff')
    drawArchContour(rx, Ra - 0.01, Ra + 0.1, -0.15, Math.PI + 0.15, l.dark)
    drawArchContour(rx, Ra + 0.1, Ra + 0.155, 0.15, Math.PI - 0.2, l.a2)

    // 2c) Angled Front & Rear Bumper Corner Sponsor Color Blocks (like 'TOTAL' & 'MRF' in reference photos!)
    poly([[f - 0.48, 0.08], [f + 0.05, 0.08], [f + 0.05, 0.36], [f - 0.36, 0.38]], l.a1)
    poly([[f - 0.48, 0.36], [f + 0.05, 0.34], [f + 0.05, 0.42], [f - 0.42, 0.43]], '#ffffff')
    poly([[r - 0.05, 0.08], [r + 0.46, 0.08], [r + 0.36, 0.4], [r - 0.05, 0.44]], l.a1)
    poly([[r - 0.05, 0.42], [r + 0.38, 0.38], [r + 0.34, 0.45], [r - 0.05, 0.49]], '#ffffff')

    // Sharp lower carbon rocker sill accent + racing belt pinstripe
    poly([[r, 0], [f, 0], [f, 0.16], [r, 0.18]], l.dark)
    poly([[r, 0.17], [f, 0.15], [f, 0.185], [r, 0.205]], l.a2)

    // 3) Hero SVG animal silhouette (positioned cleanly on rear haunch when big door letters are active!)
    if (!artCfg.skipExtraSil || !artImg) {
      const silX = bigLetters ? rx + 0.18 : r + c.L * 0.31
      const silY = Math.min(0.66, b * 0.68)
      drawSilhouette(g, l.silhouette, px(silX), py(silY), (bigLetters ? 0.56 : 0.7) * ppm, silCol, silOutline, false, -0.04, 0.94)
    }

    // 4) Oversized Bold Door Typography on Selected Cars (like 'dalli' / 'ŠKODA') + Compact Fender/Door Competition Number!
    if (bigLetters) {
      // Giant bold tilted motorsport brand lettering across the door!
      g.save()
      g.translate(px(c.doorX - 0.08), py(0.43))
      if (leftSide) g.scale(-1, 1)
      g.rotate(-0.11)
      g.font = `italic 900 ${0.215 * ppm}px "Arial Black", Impact, Arial, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineWidth = 0.026 * ppm
      g.strokeStyle = '#07090d'
      g.strokeText(heroWord, 0, 0)
      g.fillStyle = styleIdx === 1 ? '#ffffff' : l.a1 === '#101215' ? '#ffffff' : l.a1
      g.fillText(heroWord, 0, 0)
      g.restore()

      // Compact WRC fender/A-pillar competition number badge (just like #10 on the Fabia RS Rally2 reference!)
      const nx = xa - 0.08
      const ny = b - 0.14
      txt(`#${l.number}`, nx, ny, 0.095, '#ffffff', true, '#06080c')
    } else {
      const nx = Math.min(f - 1.08, c.doorX + 0.34)
      const ny = b - 0.27
      const pw = 0.36 * ppm,
        ph = 0.31 * ppm
      g.save()
      g.translate(px(nx), py(ny))
      g.transform(1, 0, -0.14, 1, 0, 0)
      g.fillStyle = '#f7f7f4'
      g.fillRect(-pw / 2, -ph / 2, pw, ph)
      g.fillStyle = l.a1
      g.fillRect(-pw / 2, -ph / 2, pw, ph * 0.25)
      g.lineWidth = 0.009 * ppm
      g.strokeStyle = '#0a0b0e'
      g.strokeRect(-pw / 2, -ph / 2, pw, ph)
      g.restore()
      txt('FIA WRC', nx + 0.012, ny + 0.115, 0.038, '#ffffff', false)
      txt(l.number, nx - 0.01, ny - 0.03, l.number.length > 2 ? 0.14 : 0.18, '#0a0b0e', false)
    }

    // 5) Crisp High-Contrast Bumper & Haunch Motorsport Sponsor Decals
    txt(l.sponsors[2] ?? 'KAIRO', f - 0.24, 0.24, 0.068, '#ffffff', true, '#06080c')
    txt(l.sponsors[1], r + 0.56, b - 0.04, 0.078, '#ffffff', true, '#06080c')
    txt(l.sponsors[0], r + 0.22, 0.25, 0.058, '#ffffff', true, '#06080c')
    txt(l.name, (r + f) * 0.5 - 0.06, 0.105, 0.048, '#ffffff', true, '#06080c')

    return side
  }

  const sideR = renderSide(false)
  const sideL = renderSide(true)

  // ---------------- TOP (HOOD & ROOF) ------------------
  const TW = 2048,
    TH = 1024
  const top = canvas(TW, TH)
  const t = top.getContext('2d')!
  const tpm = TW / range
  const tx = (x: number) => (x - xmin) * tpm
  const tz = (z: number) => ((z + ZR) / (2 * ZR)) * TH
  t.fillStyle = l.base
  t.fillRect(0, 0, TW, TH)

  if (artImg) {
    t.save()
    t.globalAlpha = Math.min(0.88, artCfg.alpha)
    t.filter = artCfg.filter
    const sw = artCfg.cropHalf ? artImg.width / 2 : artImg.width
    const sh = artCfg.cropHalf ? artImg.height / 2 : artImg.height
    t.drawImage(artImg, 0, 0, sw, sh, 0, 0, TW, TH)
    t.restore()
  }

  const tpoly = (pts: [number, number][], col: string) => {
    t.fillStyle = col
    t.beginPath()
    pts.forEach(([x, z], i) => (i ? t.lineTo(tx(x), tz(z)) : t.moveTo(tx(x), tz(z))))
    t.closePath()
    t.fill()
  }
  // Matte carbon/black anti-glare hood center wedge + silhouette crest
  {
    // gradient wedge + hood shutline speed-hash vents (modeled on Škoda Fabia green/black hood reference!)
    const gx0 = tx(f - 1.28),
      gx1 = tx(f - 0.18)
    const grd = t.createLinearGradient(gx0, 0, gx1, 0)
    grd.addColorStop(0, 'rgba(8,9,12,0.0)')
    grd.addColorStop(0.18, 'rgba(8,9,12,0.68)')
    grd.addColorStop(1, 'rgba(8,9,12,0.84)')
    tpoly([[f - 1.28, -0.64], [f - 0.18, -0.48], [f - 0.18, 0.48], [f - 1.28, 0.64]], grd as unknown as string)
    t.lineWidth = 0.014 * tpm
    for (const [col, k] of [['#ffffff', 1.04], [l.a1, 0.96], [l.a2, 0.8]] as [string, number][]) {
      t.strokeStyle = col
      t.globalAlpha = 0.9
      for (const sg of [-1, 1]) {
        t.beginPath()
        t.moveTo(tx(f - 1.28), tz(sg * 0.64 * k))
        t.lineTo(tx(f - 0.18), tz(sg * 0.48 * k))
        t.stroke()
      }
      t.globalAlpha = 1
    }
    // Diagonal hood crease speed-hashes flanking the center anti-glare wedge!
    for (const sg of [-1, 1]) {
      for (let hi = 0; hi < 8; hi++) {
        const hx = f - 1.16 + hi * 0.115
        const hz0 = sg * (0.68 - hi * 0.018)
        const hz1 = sg * (0.82 - hi * 0.018)
        tpoly([[hx, hz0], [hx + 0.055, hz0], [hx + 0.015, hz1], [hx - 0.04, hz1]], hi % 2 === 0 ? l.dark : l.a1)
      }
    }
  }
  drawSilhouette(t, l.silhouette, tx(f - 0.72), tz(0), 0.68 * tpm, silCol, '#ffffff', false, 0, 0.96)

  // Roof FIA number square
  t.save()
  t.translate(tx(-0.24), tz(0))
  t.fillStyle = '#f7f7f4'
  t.fillRect(-0.26 * tpm, -0.3 * tpm, 0.52 * tpm, 0.6 * tpm)
  t.lineWidth = 0.014 * tpm
  t.strokeStyle = '#0c0d10'
  t.strokeRect(-0.26 * tpm, -0.3 * tpm, 0.52 * tpm, 0.6 * tpm)
  t.rotate(-Math.PI / 2)
  t.fillStyle = '#0c0d10'
  t.font = `900 ${0.26 * tpm}px "Arial Black", Arial`
  t.textAlign = 'center'
  t.textBaseline = 'middle'
  t.fillText(l.number, 0, 0)
  t.restore()

  t.save()
  t.translate(tx(f - 0.24), tz(0))
  t.rotate(-Math.PI / 2)
  t.fillStyle = '#ffffff'
  t.font = `italic 900 ${0.095 * tpm}px "Arial Black", Arial`
  t.textAlign = 'center'
  t.textBaseline = 'middle'
  t.fillText(l.sponsors[0], 0, 0)
  t.restore()

  // ---------------- FRONT & REAR WRAP ------------------
  const FW = 2048,
    FH = 1024
  const front = canvas(FW, FH)
  const fc = front.getContext('2d')!
  const fz = (z: number) => ((z + ZR) / (2 * ZR)) * FW
  const fy = (y: number) => FH - (y / H) * FH
  fc.fillStyle = l.base
  fc.fillRect(0, 0, FW, FH)

  // Apply AI storm/lightning wrap onto front & rear fascias too (just like the M-Sport Puma Rally1 rear tailgate!)
  if (artImg) {
    fc.save()
    fc.globalAlpha = Math.min(0.85, artCfg.alpha)
    fc.filter = artCfg.filter
    const sw = artCfg.cropHalf ? artImg.width / 2 : artImg.width
    const sh = artCfg.cropHalf ? artImg.height / 2 : artImg.height
    fc.drawImage(artImg, 0, 0, sw, sh, 0, 0, FW, FH)
    fc.restore()
  }

  const fpoly = (pts: [number, number][], col: string) => {
    fc.fillStyle = col
    fc.beginPath()
    pts.forEach(([z, y], i) => (i ? fc.lineTo(fz(z), fy(y)) : fc.moveTo(fz(z), fy(y))))
    fc.closePath()
    fc.fill()
  }
  fpoly([[-ZR, 0], [ZR, 0], [ZR, 0.24], [-ZR, 0.24]], l.dark)
  fpoly([[-ZR, 0.24], [ZR, 0.24], [ZR, 0.275], [-ZR, 0.275]], l.a2)

  const mk = (cv: HTMLCanvasElement) => toTex(cv, { aniso: 16 })
  return { side: mk(sideR), sideL: mk(sideL), top: mk(top), front: mk(front), box: new THREE.Vector4(xmin, range, H, ZR) }
}
