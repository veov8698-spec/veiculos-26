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

    // 2) Sharp lower carbon rocker sill accent + racing belt pinstripe
    poly([[r, 0], [f, 0], [f, 0.18], [r, 0.2]], l.dark)
    poly([[r, 0.19], [f, 0.17], [f, 0.205], [r, 0.225]], l.a2)

    // 3) Hero SVG animal silhouette for patterns whose AI wrap is lightning/camo (Bull & Wolf already have full AI beasts!)
    if (!artCfg.skipExtraSil || !artImg) {
      const silX = r + c.L * 0.31
      const silY = Math.min(0.62, b * 0.64)
      drawSilhouette(g, l.silhouette, px(silX), py(silY), 0.72 * ppm, silCol, silOutline, false, -0.04, 0.96)
    }

    // 4) FIA / WRC Competition Door Number Panel (positioned forward on front door so flank art shines clearly!)
    const nx = Math.min(f - 1.08, c.doorX + 0.34)
    const ny = b - 0.27
    const pw = 0.4 * ppm,
      ph = 0.35 * ppm
    g.save()
    g.translate(px(nx), py(ny))
    g.transform(1, 0, -0.14, 1, 0, 0)
    g.fillStyle = '#f7f7f4'
    g.fillRect(-pw / 2, -ph / 2, pw, ph)
    g.fillStyle = l.a1
    g.fillRect(-pw / 2, -ph / 2, pw, ph * 0.25)
    g.lineWidth = 0.01 * ppm
    g.strokeStyle = '#0a0b0e'
    g.strokeRect(-pw / 2, -ph / 2, pw, ph)
    g.restore()
    txt('FIA RALLY1', nx + 0.015, ny + 0.13, 0.042, '#ffffff', false)
    txt(l.number, nx - 0.01, ny - 0.035, l.number.length > 2 ? 0.155 : 0.2, '#0a0b0e', false)

    // 5) Crisp High-Contrast Motorsport Sponsor Decals
    txt(l.sponsors[0], f - 0.56, 0.44, 0.088, '#ffffff', true, '#06080c')
    txt(l.sponsors[1], r + 0.62, b - 0.06, 0.082, '#ffc400', true, '#06080c')
    txt(l.name, (r + f) * 0.5 - 0.1, 0.12, 0.052, '#ffffff', true, '#06080c')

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
    // gradient wedge (fades out at the edges, lets the wrap art breathe through) + accent pin-stripes instead of a flat slab
    const gx0 = tx(f - 1.28),
      gx1 = tx(f - 0.18)
    const grd = t.createLinearGradient(gx0, 0, gx1, 0)
    grd.addColorStop(0, 'rgba(8,9,12,0.0)')
    grd.addColorStop(0.18, 'rgba(8,9,12,0.62)')
    grd.addColorStop(1, 'rgba(8,9,12,0.78)')
    tpoly([[f - 1.28, -0.64], [f - 0.18, -0.48], [f - 0.18, 0.48], [f - 1.28, 0.64]], grd as unknown as string)
    t.lineWidth = 0.012 * tpm
    for (const [col, k] of [[l.a1, 1], [l.a2, 0.78]] as [string, number][]) {
      t.strokeStyle = col
      t.globalAlpha = 0.85
      for (const sg of [-1, 1]) {
        t.beginPath()
        t.moveTo(tx(f - 1.28), tz(sg * 0.64 * k))
        t.lineTo(tx(f - 0.18), tz(sg * 0.48 * k))
        t.stroke()
      }
      t.globalAlpha = 1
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
