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
import wrapLionUrl from './assets/wrap_lion.jpg'
import wrapVoltUrl from './assets/wrap_volt.jpg'
import wrapSavannaUrl from './assets/wrap_savanna.jpg'
import wrapMirageUrl from './assets/wrap_mirage.jpg'
import wrapHunterUrl from './assets/wrap_hunter.jpg'
import wrapSandriderUrl from './assets/wrap_sandrider.jpg'
import wrapFalconUrl from './assets/wrap_falcon.jpg'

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
  /** Mirror-chrome metallic vinyl accents on selected liveries (keylines, speed-hashes, door wordmark, hood stripes!) */
  chromeStyle?: 'none' | 'silver' | 'gold' | 'accent'
}

export interface LiveryCtx {
  L: number // overall car length
  doorX: number
  beltY: number
  noseTop: number
  roofY: number
  y0?: number
  isDesert?: boolean
  fx?: number
  rx?: number
  Ra?: number
  xa?: number
  xd?: number
  tailTop?: number
  rearWordmark?: string
}

const ZR = 1.25

type WrapKey = 'bull' | 'puma' | 'wolf' | 'crimson' | 'violet' | 'cobalt' | 'toxic' | 'lion' | 'volt' | 'savanna' | 'mirage' | 'hunter' | 'sandrider' | 'falcon'
const WRAP_URLS: Record<WrapKey, string> = {
  bull: wrapBullUrl,
  puma: wrapPumaUrl,
  wolf: wrapWolfUrl,
  crimson: wrapCrimsonUrl,
  violet: wrapVioletUrl,
  cobalt: wrapCobaltUrl,
  toxic: wrapToxicUrl,
  lion: wrapLionUrl,
  volt: wrapVoltUrl,
  savanna: wrapSavannaUrl,
  mirage: wrapMirageUrl,
  hunter: wrapHunterUrl,
  sandrider: wrapSandriderUrl,
  falcon: wrapFalconUrl,
}
const wrapImgs: Record<WrapKey, HTMLImageElement | null> = {
  bull: null,
  puma: null,
  wolf: null,
  crimson: null,
  violet: null,
  cobalt: null,
  toxic: null,
  lion: null,
  volt: null,
  savanna: null,
  mirage: null,
  hunter: null,
  sandrider: null,
  falcon: null,
}
const wrapPromises: Partial<Record<WrapKey, Promise<void>>> = {}
let preloadPromise: Promise<void> | null = null
let bgPrefetchStarted = false

function loadWrapKey(key: WrapKey): Promise<void> {
  if (wrapImgs[key]) return Promise.resolve()
  if (wrapPromises[key]) return wrapPromises[key]!
  const p = new Promise<void>((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      wrapImgs[key] = img
      resolve()
    }
    img.onerror = () => resolve()
    img.src = WRAP_URLS[key]
  })
  wrapPromises[key] = p
  return p
}

/** Loads ONLY the wrap image needed by the target car immediately, then quietly prefetches the rest during browser idle time */
export function preloadWrapForPattern(pattern: number): Promise<void> {
  const key = getArtConfig(pattern).key
  if (!bgPrefetchStarted) {
    bgPrefetchStarted = true
    const keys = (Object.keys(WRAP_URLS) as WrapKey[]).filter((k) => k !== key)
    const schedule = (fn: () => void) =>
      typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 250)
    const next = () => {
      const k = keys.shift()
      if (!k) return
      loadWrapKey(k).then(() => schedule(next))
    }
    setTimeout(() => schedule(next), 400)
  }
  return loadWrapKey(key)
}

export function preloadWrapArts(): Promise<void> {
  if (preloadPromise) return preloadPromise
  preloadPromise = Promise.all((Object.keys(WRAP_URLS) as WrapKey[]).map((k) => loadWrapKey(k))).then(() => undefined)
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
    case 14: // Lion DKR — white/black/red + sun discs
      return { key: 'lion', filter: 'contrast(1.05) saturate(1.1)', alpha: 1.0, skipExtraSil: true }
    case 15: // Volt RS — anthracite pinstripe + signal red
      return { key: 'volt', filter: 'contrast(1.08) saturate(1.1)', alpha: 1.0 }
    case 16: // Savanna GR — white/red/black raid truck
      return { key: 'savanna', filter: 'contrast(1.06) saturate(1.1)', alpha: 1.0 }
    case 17: // Mirage buggy — orange/black
      return { key: 'mirage', filter: 'contrast(1.06) saturate(1.1)', alpha: 1.0 }
    case 18: // Hunter BRX — royal blue/lime
      return { key: 'hunter', filter: 'contrast(1.06) saturate(1.1)', alpha: 1.0 }
    case 19: // Sandrider — sand/bronze/orange/teal
      return { key: 'sandrider', filter: 'contrast(1.05) saturate(1.05)', alpha: 1.0 }
    case 20: // Falcon — teal/white/graphite
      return { key: 'falcon', filter: 'contrast(1.06) saturate(1.1)', alpha: 1.0 }
    default: // Prototype — Cyber Dragon Hyper-Neon Wrap
      return { key: 'puma', filter: 'hue-rotate(20deg) saturate(1.35) contrast(1.12)', alpha: 0.92 }
  }
}

export function paintLivery(l: Livery, c: LiveryCtx): LiveryTextures {
  const H = Math.max(1.65, c.roofY + 0.16)
  const sillY = c.y0 ?? 0.2
  const isDesert = Boolean(c.isDesert)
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

  const chromeStyle = l.chromeStyle ?? 'none'
  const hasChrome = chromeStyle !== 'none'
  const chromeCol =
    chromeStyle === 'gold'
      ? '#ffd86b'
      : chromeStyle === 'silver'
        ? '#f2f6fc'
        : l.a1 === '#101215'
          ? '#f2f6fc'
          : l.a1

  /** Collapse letter-spaced specs like "T O R O  W R C" -> "TORO" (NEVER single letter "T"!) */
  const parseHeroWord = (wm?: string, fallback?: string): string => {
    if (wm) {
      const cleaned = wm.trim().split(/\s{2,}/)[0].replace(/\s+/g, '')
      if (cleaned.length >= 2) return cleaned.slice(0, 10).toUpperCase()
    }
    const fb = (fallback ?? l.name ?? 'RALLY').trim().split(/\s+/)[0].replace(/[^A-Za-z0-9+]/g, '')
    return (fb.length >= 2 ? fb : 'RALLY').slice(0, 10).toUpperCase()
  }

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

    // High-res 2048x1024 mirror-chrome foil mask canvas (crisp razor edge between paint and liquid chrome!)
    const CW = 2048,
      CH = 1024
    const cCanvas = hasChrome ? canvas(CW, CH) : null
    const cg = cCanvas ? cCanvas.getContext('2d')! : null
    const cScaleX = CW / W
    const cScaleY = CH / HP
    if (cg) {
      cg.fillStyle = '#000000'
      cg.fillRect(0, 0, CW, CH)
      cg.scale(cScaleX, cScaleY)
    }

    const poly = (pts: [number, number][], col: string, chrome = false) => {
      g.fillStyle = col
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y))))
      g.closePath()
      g.fill()
      if (chrome && cg) {
        cg.fillStyle = '#ffffff'
        cg.beginPath()
        pts.forEach(([x, y], i) => (i ? cg.lineTo(px(x), py(y)) : cg.moveTo(px(x), py(y))))
        cg.closePath()
        cg.fill()
      }
    }

    const txt = (s: string, x: number, y: number, size: number, col: string, ital = true, stroke?: string, maxW?: number) => {
      g.save()
      g.translate(px(x), py(y))
      if (leftSide) g.scale(-1, 1)
      let fPx = size * ppm
      g.font = `${ital ? 'italic ' : ''}900 ${fPx}px "Arial Black", Impact, Arial, sans-serif`
      if (maxW) {
        const mw = g.measureText(s).width
        if (mw > maxW * ppm) {
          fPx *= (maxW * ppm) / mw
          g.font = `${ital ? 'italic ' : ''}900 ${fPx}px "Arial Black", Impact, Arial, sans-serif`
        }
      }
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      if (stroke) {
        g.lineWidth = fPx * 0.13
        g.lineJoin = 'round'
        g.strokeStyle = stroke
        g.strokeText(s, 0, 0)
      }
      g.fillStyle = col
      g.fillText(s, 0, 0)
      g.restore()
    }

    // 1) Composite Nano Banana Pro AI Wrap Artwork across the full car flank height (adapts to tall Dakar trucks!)
    if (artImg) {
      g.save()
      g.globalAlpha = artCfg.alpha
      g.filter = artCfg.filter
      const sw = artCfg.cropHalf ? artImg.width / 2 : artImg.width
      const sh = artCfg.cropHalf ? artImg.height / 2 : artImg.height
      const dstX = px(r - 0.05)
      const dstW = px(f + 0.05) - dstX
      const dstY = py(Math.max(1.42, b + 0.24))
      const dstH = py(Math.max(0.04, sillY - 0.1)) - dstY
      g.drawImage(artImg, 0, 0, sw, sh, dstX, dstY, dstW, dstH)
      g.restore()
    } else {
      poly([[r, 0], [f, 0], [f, sillY + 0.15], [r, sillY + 0.15]], l.dark)
      poly([[r, sillY + 0.15], [r + 2.2, sillY + 0.15], [r + 3.1, b + 0.3], [r, b + 0.3]], l.a1)
    }

    // 2) AAA Factory WRC Contoured Livery Graphics (Curved S-Swooshes, Partial Mirror-Chrome Regions & Speed Hashes!)
    const fx = c.fx ?? f - 0.82
    const rx = c.rx ?? r + 0.72
    const Ra = c.Ra ?? 0.41
    const xa = c.xa ?? 0.64
    const xd = c.xd ?? -1.65
    const tTop = c.tailTop ?? b
    const styleIdx = l.pattern % 4
    const bigLetters = Boolean(c.rearWordmark) || l.pattern % 2 === 0
    const heroWord = parseHeroWord(c.rearWordmark, l.sponsors[0])
    const doorMinX = rx + Ra + (isDesert ? 0.07 : 0.1)
    const doorMaxX = fx - Ra - (isDesert ? 0.07 : 0.1)
    const doorSpan = Math.max(0.7, doorMaxX - doorMinX)
    const doorMidX = (doorMinX + doorMaxX) * 0.5
    const bodySpanY = Math.max(0.45, b - sillY)
    const flankLowY = sillY + bodySpanY * 0.22
    const flankMidY = sillY + bodySpanY * 0.48
    const flankHighY = sillY + bodySpanY * 0.78

    /** Draws a curved aerodynamic ribbon/wedge with directional gradient & optional crisp motorsport chrome foil region! */
    const drawSwoosh = (
      topCurve: [number, number, number, number, number, number, number, number],
      botCurve: [number, number, number, number, number, number, number, number],
      colStart: string,
      colEnd: string,
      keylineCol?: string,
      alpha = 0.92,
      chromeBody = false,
    ) => {
      g.save()
      g.globalAlpha = alpha
      const grd = g.createLinearGradient(px(topCurve[0]), py(topCurve[1]), px(topCurve[6]), py(topCurve[7]))
      grd.addColorStop(0, colStart)
      grd.addColorStop(1, colEnd)
      g.fillStyle = grd
      g.beginPath()
      g.moveTo(px(topCurve[0]), py(topCurve[1]))
      g.bezierCurveTo(px(topCurve[2]), py(topCurve[3]), px(topCurve[4]), py(topCurve[5]), px(topCurve[6]), py(topCurve[7]))
      g.lineTo(px(botCurve[6]), py(botCurve[7]))
      g.bezierCurveTo(px(botCurve[4]), py(botCurve[5]), px(botCurve[2]), py(botCurve[3]), px(botCurve[0]), py(botCurve[1]))
      g.closePath()
      g.fill()
      if (chromeBody && cg) {
        cg.save()
        const cGrd = cg.createLinearGradient(px(topCurve[0]), py(topCurve[1]), px(topCurve[6]), py(topCurve[7]))
        cGrd.addColorStop(0, '#000000')
        cGrd.addColorStop(0.2, '#ffffff')
        cGrd.addColorStop(1, '#ffffff')
        cg.fillStyle = cGrd
        cg.beginPath()
        cg.moveTo(px(topCurve[0]), py(topCurve[1]))
        cg.bezierCurveTo(px(topCurve[2]), py(topCurve[3]), px(topCurve[4]), py(topCurve[5]), px(topCurve[6]), py(topCurve[7]))
        cg.lineTo(px(botCurve[6]), py(botCurve[7]))
        cg.bezierCurveTo(px(botCurve[4]), py(botCurve[5]), px(botCurve[2]), py(botCurve[3]), px(botCurve[0]), py(botCurve[1]))
        cg.closePath()
        cg.fill()
        cg.restore()
      }
      if (keylineCol) {
        g.strokeStyle = hasChrome ? chromeCol : keylineCol
        g.lineWidth = (hasChrome ? 0.013 : 0.0085) * ppm
        g.beginPath()
        g.moveTo(px(topCurve[0]), py(topCurve[1]))
        g.bezierCurveTo(px(topCurve[2]), py(topCurve[3]), px(topCurve[4]), py(topCurve[5]), px(topCurve[6]), py(topCurve[7]))
        g.stroke()
        if (cg) {
          cg.strokeStyle = '#ffffff'
          cg.lineWidth = 0.016 * ppm
          cg.beginPath()
          cg.moveTo(px(topCurve[0]), py(topCurve[1]))
          cg.bezierCurveTo(px(topCurve[2]), py(topCurve[3]), px(topCurve[4]), py(topCurve[5]), px(topCurve[6]), py(topCurve[7]))
          cg.stroke()
        }
      }
      g.restore()
    }

    /** Subtle tapered motorsport speed-hash array (mirror-chrome foil on chrome liveries!) */
    const drawSpeedHashes = (xStart: number, yStart: number, dxStep: number, dyStep: number, hLen: number, tiltX: number, count: number, col: string) => {
      g.save()
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1)
        const wStrip = 0.048 - t * 0.022
        const x0h = xStart + i * dxStep
        const y0h = yStart + i * dyStep
        g.globalAlpha = 0.9 - t * 0.4
        poly(
          [
            [x0h, y0h],
            [x0h + wStrip, y0h],
            [x0h + wStrip + tiltX, y0h + hLen],
            [x0h + tiltX, y0h + hLen],
          ],
          hasChrome ? chromeCol : col,
          hasChrome,
        )
      }
      g.restore()
    }

    /** Soft satin-carbon rocker sill gradient anchoring the lower body visually */
    {
      const ySillTop = sillY + 0.16
      const sillG = g.createLinearGradient(0, py(ySillTop), 0, py(Math.max(0.02, sillY - 0.08)))
      sillG.addColorStop(0, 'rgba(6,8,12,0.0)')
      sillG.addColorStop(0.58, 'rgba(6,8,12,0.72)')
      sillG.addColorStop(1, 'rgba(4,5,8,0.96)')
      g.fillStyle = sillG
      g.fillRect(px(r - 0.05), py(ySillTop), px(f + 0.05) - px(r - 0.05), py(0.0) - py(ySillTop))
    }

    // 2a) Refined Body-Contouring S-Swoosh Flank Accents + Realistic Partial Chrome Foil Panels!
    if (styleIdx === 0) {
      drawSwoosh(
        [f - 0.22, flankLowY + 0.08, fx - 0.2, flankLowY + 0.06, doorMidX, flankMidY + 0.12, r - 0.02, tTop + 0.02],
        [f - 0.22, flankLowY - 0.03, fx - 0.25, flankLowY - 0.05, doorMidX - 0.05, flankMidY - 0.04, r - 0.02, flankMidY + 0.12],
        'rgba(8,10,16,0.08)',
        'rgba(8,10,16,0.72)',
        l.a2,
        0.9,
      )
      drawSwoosh(
        [fx - Ra + 0.1, flankLowY + 0.02, doorMidX + 0.25, flankLowY + 0.12, rx + 0.38, flankHighY + 0.04, xd + 0.22, c.roofY],
        [fx - Ra + 0.1, flankLowY - 0.05, doorMidX + 0.2, flankLowY + 0.02, rx + 0.3, flankHighY - 0.12, xd - 0.06, tTop - 0.06],
        hasChrome ? chromeCol : l.a1,
        hasChrome ? chromeCol : l.dark,
        '#ffffff',
        0.9,
        hasChrome,
      )
      drawSpeedHashes(rx + 0.5, flankHighY - 0.02, -0.078, 0.028, 0.24, -0.14, 6, l.a2)
    } else if (styleIdx === 1) {
      drawSwoosh(
        [f - 0.1, flankLowY - 0.02, fx - 0.3, flankLowY + 0.02, doorMidX + 0.1, flankMidY + 0.04, r - 0.04, tTop - 0.02],
        [f - 0.1, flankLowY - 0.1, fx - 0.3, flankLowY - 0.08, doorMidX - 0.1, flankLowY, r - 0.04, flankMidY],
        'rgba(10,12,16,0.0)',
        'rgba(10,12,16,0.78)',
        '#ffffff',
        0.88,
      )
      drawSwoosh(
        [doorMinX - 0.1, flankLowY - 0.02, doorMidX, flankMidY - 0.04, rx + 0.52, flankHighY + 0.05, xd + 0.12, c.roofY],
        [doorMinX - 0.1, flankLowY - 0.09, doorMidX - 0.08, flankLowY + 0.02, rx + 0.4, flankHighY - 0.09, r - 0.04, flankMidY + 0.18],
        hasChrome ? chromeCol : l.a1,
        hasChrome ? chromeCol : l.a1,
        '#ffffff',
        0.88,
        hasChrome,
      )
      drawSpeedHashes(rx + 0.34, flankHighY + 0.02, -0.072, 0.022, 0.22, -0.12, 7, '#ffffff')
    } else if (styleIdx === 2) {
      drawSwoosh(
        [fx + 0.12, flankMidY + 0.08, xa, b - 0.04, rx + 0.5, b - 0.02, r - 0.04, tTop + 0.02],
        [fx + 0.12, flankMidY + 0.01, xa - 0.05, b - 0.13, rx + 0.42, b - 0.16, r - 0.04, tTop - 0.14],
        'rgba(255,255,255,0.0)',
        hasChrome ? chromeCol : '#f4f6fa',
        l.a1,
        0.88,
        hasChrome,
      )
      drawSwoosh(
        [fx - Ra + 0.08, flankLowY - 0.03, doorMidX + 0.12, flankLowY + 0.02, rx + 0.35, flankMidY, r - 0.04, flankHighY - 0.06],
        [fx - Ra + 0.08, flankLowY - 0.09, doorMidX + 0.08, flankLowY - 0.05, rx + 0.28, flankLowY + 0.1, r - 0.04, flankMidY - 0.04],
        l.a1,
        l.a2,
        '#ffffff',
        0.86,
      )
      drawSpeedHashes(doorMaxX - 0.06, flankLowY - 0.02, -0.08, 0.012, 0.12, 0.06, 6, l.a1)
    } else {
      drawSwoosh(
        [f - 0.18, flankLowY + 0.04, fx - 0.1, flankLowY + 0.08, doorMidX, flankMidY + 0.08, xd + 0.18, c.roofY],
        [f - 0.18, flankLowY - 0.05, fx - 0.12, flankLowY - 0.02, doorMidX - 0.08, flankMidY - 0.06, r - 0.04, flankHighY - 0.08],
        'rgba(8,10,14,0.0)',
        hasChrome ? chromeCol : l.a1,
        l.a2,
        0.86,
        hasChrome,
      )
      drawSpeedHashes(rx + 0.44, flankHighY - 0.04, -0.075, 0.018, 0.18, -0.1, 6, '#ffffff')
    }

    // 2a-bis) Dedicated Premium Partial Chrome Shoulder Blade & Rear-Quarter Aero Accent on Chrome-Enabled Vehicles!
    if (hasChrome) {
      // Sculpted liquid-chrome beltline highlight blade catching specular studio horizon along upper fender crest
      drawSwoosh(
        [fx + 0.24, b - 0.06, fx - 0.18, b - 0.02, doorMidX, b - 0.03, rx - 0.28, tTop - 0.02],
        [fx + 0.16, b - 0.11, fx - 0.22, b - 0.085, doorMidX, b - 0.085, rx - 0.36, tTop - 0.11],
        chromeCol,
        chromeCol,
        '#ffffff',
        0.94,
        true,
      )
      // Twin crisp liquid-chrome rear haunch speed chevrons
      drawSpeedHashes(r + 0.44, flankHighY - 0.08, -0.065, 0.018, 0.17, -0.09, 4, chromeCol)
    }

    // 2b) Razor-sharp twin rocker accent pinstripes (mirror-chrome foil on chrome liveries!)
    const pinY = sillY + 0.045
    poly([[r, pinY + 0.01], [f, pinY - 0.01], [f, pinY + 0.014], [r, pinY + 0.034]], hasChrome ? chromeCol : l.a1, hasChrome)
    poly([[r, pinY + 0.04], [f, pinY + 0.02], [f, pinY + 0.028], [r, pinY + 0.05]], '#ffffff', hasChrome)

    // Subtle angled front & rear lower bumper corner motorsport flashes
    drawSwoosh(
      [f - 0.42, flankLowY + 0.08, f - 0.24, flankLowY + 0.07, f - 0.08, flankLowY + 0.06, f + 0.05, flankLowY + 0.05],
      [f - 0.48, sillY + 0.02, f - 0.26, sillY + 0.02, f - 0.08, sillY + 0.02, f + 0.05, sillY + 0.02],
      'rgba(0,0,0,0.0)',
      hasChrome ? chromeCol : l.a1,
      '#ffffff',
      0.86,
      hasChrome,
    )
    drawSwoosh(
      [r - 0.05, flankMidY - 0.04, r + 0.12, flankMidY - 0.06, r + 0.26, flankLowY + 0.08, r + 0.42, flankLowY],
      [r - 0.05, sillY + 0.04, r + 0.12, sillY + 0.04, r + 0.26, sillY + 0.04, r + 0.46, sillY + 0.04],
      hasChrome ? chromeCol : l.a1,
      'rgba(0,0,0,0.0)',
      '#ffffff',
      0.86,
      hasChrome,
    )

    // 3) Hero SVG animal silhouette (positioned cleanly on rear quarter/shoulder where it NEVER clashes with side typography!)
    if (!artCfg.skipExtraSil || !artImg) {
      const silX = bigLetters ? Math.max(r + 0.34, rx - 0.02) : r + c.L * 0.31
      const silY = Math.min(b - 0.16, flankHighY - 0.02)
      drawSilhouette(g, l.silhouette, px(silX), py(silY), (bigLetters ? 0.42 : 0.64) * ppm, silCol, silOutline, false, -0.04, 0.9)
    }

    // 4) Dynamic Asymmetric Motorsport Side Typography — 5 distinct BIG bold layouts across different flank zones/corners/angles!
    //    (Eliminates monotonous uniform middle-of-door sizing; every car gets its own aggressive racing composition with ZERO clipping!)
    if (bigLetters) {
      const layoutMode = l.pattern % 5
      const setHeroFont = (hPx: number) => `italic 900 ${hPx}px "Arial Black", Impact, "Segoe UI Black", sans-serif`
      const subTag = isDesert ? 'DAKAR T1+ RAID' : l.pattern === 4 ? 'GROUP A 4WD' : 'FACTORY WRC'

      // Helper to render crisp high-impact motorsport wordmark with guaranteed bounding box fit & varied radical treatments
      const renderHeroWord = (opts: {
        cx: number
        cy: number
        maxW: number
        maxH: number
        slant: number
        stretchX?: number
        backdrop: 'raptorStripes' | 'ghostEcho' | 'slashBar' | 'none'
        showSub?: boolean
        subAlign?: 'right' | 'left' | 'center'
      }) => {
        const stretch = opts.stretchX ?? 1.0
        g.save()
        g.translate(px(opts.cx), py(opts.cy))
        if (leftSide) g.scale(-1, 1)
        g.rotate(opts.slant)
        g.scale(stretch, 1)

        let fontH = opts.maxH * ppm
        g.font = setHeroFont(fontH)
        const maxUnscaledW = (opts.maxW * ppm) / stretch
        const measured = g.measureText(heroWord).width
        if (measured > maxUnscaledW) {
          fontH *= maxUnscaledW / measured
          g.font = setHeroFont(fontH)
        }
        const textW = g.measureText(heroWord).width
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.lineJoin = 'round'

        // Distinct graphic backdrop per layout style!
        if (opts.backdrop === 'raptorStripes') {
          const barW = Math.min(maxUnscaledW * 1.04, textW + fontH * 0.45)
          const barH = fontH * 0.84
          for (let si = 0; si < 5; si++) {
            const sy = -barH * 0.5 + (si / 5) * barH
            const sh = (barH / 5) * 0.54
            const skewX = fontH * 0.24
            const shift = (si - 2) * fontH * 0.06
            g.fillStyle = si % 2 === 0 ? (l.a1 === '#101215' ? l.a2 : l.a1) : l.a2 === '#141820' ? '#e11d2e' : l.a2
            g.globalAlpha = 0.8
            g.beginPath()
            g.moveTo(-barW * 0.5 + shift + skewX, sy)
            g.lineTo(barW * 0.5 + shift + skewX, sy)
            g.lineTo(barW * 0.5 + shift - skewX * 0.3, sy + sh)
            g.lineTo(-barW * 0.5 + shift - skewX * 0.3, sy + sh)
            g.closePath()
            g.fill()
          }
          g.globalAlpha = 1
        } else if (opts.backdrop === 'ghostEcho') {
          // Oversized aggressive offset motorsport outline echo behind the main wordmark!
          g.save()
          g.globalAlpha = 0.48
          g.lineWidth = fontH * 0.055
          g.strokeStyle = l.a1 === '#101215' ? '#ffffff' : l.a1
          g.strokeText(heroWord, -fontH * 0.14, -fontH * 0.18)
          g.strokeStyle = '#ffffff'
          g.globalAlpha = 0.24
          g.strokeText(heroWord, fontH * 0.16, fontH * 0.18)
          g.restore()
        } else if (opts.backdrop === 'slashBar') {
          // Single sharp slanted motorsport underline wedge + speed ticks
          const uw = Math.min(maxUnscaledW * 1.05, textW * 1.08)
          g.fillStyle = l.a1 === '#101215' ? l.a2 : l.a1
          g.globalAlpha = 0.9
          g.beginPath()
          g.moveTo(-uw * 0.5 + fontH * 0.12, fontH * 0.42)
          g.lineTo(uw * 0.5 + fontH * 0.2, fontH * 0.42)
          g.lineTo(uw * 0.5, fontH * 0.58)
          g.lineTo(-uw * 0.5 - fontH * 0.08, fontH * 0.58)
          g.closePath()
          g.fill()
          g.globalAlpha = 1
        }

        // Hard 3D extruded dark drop shadow
        g.fillStyle = 'rgba(4,6,10,0.92)'
        g.fillText(heroWord, fontH * 0.06, fontH * 0.08)

        // Thick razor dark motorsport contour + bright inner keyline
        g.lineWidth = fontH * 0.18
        g.strokeStyle = '#05070b'
        g.strokeText(heroWord, 0, 0)
        g.lineWidth = fontH * 0.06
        g.strokeStyle = hasChrome ? chromeCol : '#ffffff'
        g.strokeText(heroWord, 0, 0)

        // Bold metallic / liquid-chrome gradient fill
        const txtG = g.createLinearGradient(0, -fontH * 0.54, 0, fontH * 0.54)
        if (hasChrome) {
          txtG.addColorStop(0, '#ffffff')
          txtG.addColorStop(0.4, chromeCol)
          txtG.addColorStop(0.54, '#ffffff')
          txtG.addColorStop(1, chromeCol)
        } else if (styleIdx === 1 || lightBase) {
          txtG.addColorStop(0, '#ffffff')
          txtG.addColorStop(0.55, '#edf2f8')
          txtG.addColorStop(1, '#bcc7d6')
        } else {
          txtG.addColorStop(0, '#ffffff')
          txtG.addColorStop(0.46, '#f6f8fc')
          txtG.addColorStop(0.53, l.a1 === '#101215' ? '#f2f5fa' : l.a1)
          txtG.addColorStop(1, l.a2 === '#141820' ? '#e11d2e' : l.a2)
        }
        g.fillStyle = txtG
        g.fillText(heroWord, 0, 0)

        // Optional compact sub-tagline nestled asymmetrically
        if (opts.showSub) {
          const subH = Math.max(fontH * 0.18, 0.036 * ppm)
          const subX = opts.subAlign === 'right' ? textW * 0.24 : opts.subAlign === 'left' ? -textW * 0.24 : 0
          g.font = `italic 900 ${subH}px "Arial Black", Impact, sans-serif`
          g.lineWidth = subH * 0.24
          g.strokeStyle = '#05070a'
          g.strokeText(subTag, subX, fontH * 0.64)
          g.fillStyle = l.a1 === '#101215' ? '#ffffff' : l.a1
          g.fillText(subTag, subX, fontH * 0.64)
        }
        g.restore()

        // Mirror-chrome mask synced identically to rendered text transform!
        if (cg) {
          cg.save()
          cg.translate(px(opts.cx), py(opts.cy))
          if (leftSide) cg.scale(-1, 1)
          cg.rotate(opts.slant)
          cg.scale(stretch, 1)
          cg.font = setHeroFont(fontH)
          cg.textAlign = 'center'
          cg.textBaseline = 'middle'
          cg.fillStyle = '#ffffff'
          cg.fillText(heroWord, 0, 0)
          cg.restore()
        }
      }

      if (layoutMode === 0) {
        // LAYOUT A — FORD RAPTOR T1+ REAR-QUARTER HERO WRAP (BIG bold sweeping letters shifted back into the rear flank/haunch!)
        const rearX0 = Math.max(r + 0.18, rx - Ra * 0.45)
        const rearX1 = doorMidX + doorSpan * 0.34
        const rearY = Math.min(b - 0.17, Math.max(sillY + bodySpanY * 0.56, (c.Ra ?? 0.41) * 1.48))
        renderHeroWord({
          cx: (rearX0 + rearX1) * 0.5,
          cy: rearY,
          maxW: Math.max(0.88, rearX1 - rearX0),
          maxH: bodySpanY * (isDesert ? 0.44 : 0.48),
          slant: -0.115,
          stretchX: 1.06,
          backdrop: 'raptorStripes',
          showSub: true,
          subAlign: 'left',
        })
        // Bold race number tucked cleanly into the opposite lower-front door corner!
        txt(`#${l.number}`, Math.min(doorMaxX - 0.08, fx - Ra - 0.22), sillY + bodySpanY * 0.32, 0.135, '#ffffff', true, '#06080c', 0.44)
      } else if (layoutMode === 1) {
        // LAYOUT B — HOONIGAN / M-SPORT MEGA DIAGONAL SLASH (HUGE steep kinetic lettering sweeping across full door slab!)
        renderHeroWord({
          cx: doorMidX - 0.03,
          cy: sillY + bodySpanY * 0.52,
          maxW: doorSpan * 1.08,
          maxH: bodySpanY * (isDesert ? 0.52 : 0.56),
          slant: -0.19,
          stretchX: 0.98,
          backdrop: 'ghostEcho',
          showSub: false,
        })
        txt(`#${l.number}`, Math.max(r + 0.32, rx - 0.12), b - 0.16, 0.12, hasChrome ? chromeCol : l.a1, true, '#06080c', 0.4)
      } else if (layoutMode === 2) {
        // LAYOUT C — ASYMMETRIC FRONT-CORNER PUNCH (pushed forward toward front wheel arch / A-pillar + HUGE ghost number on rear quarter!)
        const frontSpan = doorSpan * 0.94
        renderHeroWord({
          cx: doorMaxX - frontSpan * 0.44,
          cy: sillY + bodySpanY * 0.46,
          maxW: frontSpan,
          maxH: bodySpanY * (isDesert ? 0.42 : 0.46),
          slant: -0.06,
          stretchX: 1.04,
          backdrop: 'slashBar',
          showSub: true,
          subAlign: 'right',
        })
        // Oversized bold competition number anchored dynamically on rear flank/quarter!
        txt(`#${l.number}`, Math.max(r + 0.36, rx + 0.02), Math.min(b - 0.17, sillY + bodySpanY * 0.72), 0.175, '#ffffff', true, '#05070b', 0.56)
      } else if (layoutMode === 3) {
        // LAYOUT D — HIGH-SHOULDER STRETCHED BELTLINE BANNER (sweeping wide & bold high across door + rear quarter crest!)
        const hiX0 = Math.max(r + 0.24, rx - 0.18)
        const hiX1 = Math.min(doorMaxX + 0.06, fx - Ra - 0.06)
        renderHeroWord({
          cx: (hiX0 + hiX1) * 0.5,
          cy: b - Math.min(0.22, bodySpanY * 0.25),
          maxW: Math.max(1.0, hiX1 - hiX0),
          maxH: bodySpanY * (isDesert ? 0.38 : 0.42),
          slant: -0.035,
          stretchX: 1.18,
          backdrop: 'none',
          showSub: false,
        })
        // Large punchy lower-front competition number balancing the asymmetric upper banner!
        txt(`#${l.number}`, doorMaxX - 0.24, sillY + bodySpanY * 0.32, 0.14, hasChrome ? chromeCol : '#ffffff', true, '#06080c', 0.46)
      } else {
        // LAYOUT E — REAR-LOWER AGGRESSIVE CORNER BLOCK (HUGE punchy letters anchored toward rear-lower door corner + upper-front number!)
        const loSpan = doorSpan * 0.98
        renderHeroWord({
          cx: doorMinX + loSpan * 0.46,
          cy: sillY + bodySpanY * 0.4,
          maxW: loSpan,
          maxH: bodySpanY * (isDesert ? 0.46 : 0.5),
          slant: -0.125,
          stretchX: 1.02,
          backdrop: 'raptorStripes',
          showSub: true,
          subAlign: 'right',
        })
        const nx = Math.min(doorMaxX + 0.04, xa - 0.04)
        txt(`#${l.number}`, nx, b - 0.16, 0.115, '#ffffff', true, '#06080c', 0.42)
      }
    } else {
      const nx = Math.min(doorMaxX - 0.16, doorMidX + 0.14)
      const ny = b - 0.26
      const pw = 0.34 * ppm,
        ph = 0.29 * ppm
      g.save()
      g.translate(px(nx), py(ny))
      g.transform(1, 0, -0.14, 1, 0, 0)
      g.fillStyle = '#f7f7f4'
      g.fillRect(-pw / 2, -ph / 2, pw, ph)
      g.fillStyle = l.a1
      g.fillRect(-pw / 2, -ph / 2, pw, ph * 0.25)
      g.lineWidth = 0.008 * ppm
      g.strokeStyle = '#0a0b0e'
      g.strokeRect(-pw / 2, -ph / 2, pw, ph)
      g.restore()
      txt('FIA WRC', nx + 0.012, ny + 0.105, 0.036, '#ffffff', false)
      txt(l.number, nx - 0.01, ny - 0.028, l.number.length > 2 ? 0.135 : 0.17, '#0a0b0e', false)
    }

    // 5) Crisp High-Contrast Bumper & Haunch Motorsport Sponsor Decals (cleanly raised above sill edge so ZERO bottom-edge clipping!)
    txt(l.sponsors[2] ?? 'KAIRO', f - 0.28, sillY + bodySpanY * 0.28, 0.052, '#ffffff', true, '#06080c', 0.34)
    if (l.pattern % 5 !== 0 && l.pattern % 5 !== 3) {
      txt(l.sponsors[1], r + 0.52, b - 0.12, 0.06, '#ffffff', true, '#06080c', 0.48)
    }
    txt(l.sponsors[0], r + 0.3, sillY + bodySpanY * 0.26, 0.048, '#ffffff', true, '#06080c', 0.36)
    if (l.pattern % 5 !== 4) {
      txt(l.name, doorMidX, sillY + Math.max(0.115, bodySpanY * 0.14), 0.042, '#ffffff', true, '#06080c', doorSpan * 0.68)
    }

    return { color: side, chrome: cCanvas }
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

  const topChromeCanvas = hasChrome ? canvas(2048, 1024) : null
  const tc = topChromeCanvas ? topChromeCanvas.getContext('2d')! : null
  if (tc) {
    tc.fillStyle = '#000000'
    tc.fillRect(0, 0, 2048, 1024)
  }

  if (artImg) {
    t.save()
    t.globalAlpha = Math.min(0.88, artCfg.alpha)
    t.filter = artCfg.filter
    const sw = artCfg.cropHalf ? artImg.width / 2 : artImg.width
    const sh = artCfg.cropHalf ? artImg.height / 2 : artImg.height
    t.drawImage(artImg, 0, 0, sw, sh, 0, 0, TW, TH)
    t.restore()
  }

  const tpoly = (pts: [number, number][], col: string, chrome = false) => {
    t.fillStyle = col
    t.beginPath()
    pts.forEach(([x, z], i) => (i ? t.lineTo(tx(x), tz(z)) : t.moveTo(tx(x), tz(z))))
    t.closePath()
    t.fill()
    if (chrome && tc) {
      tc.fillStyle = '#ffffff'
      tc.beginPath()
      pts.forEach(([x, z], i) => (i ? tc.lineTo(tx(x), tz(z)) : tc.moveTo(tx(x), tz(z))))
      tc.closePath()
      tc.fill()
    }
  }
  // Matte carbon/black anti-glare hood center wedge + premium chrome power-dome blades & hood speed-hashes!
  {
    const gx0 = tx(f - 1.28),
      gx1 = tx(f - 0.18)
    const grd = t.createLinearGradient(gx0, 0, gx1, 0)
    grd.addColorStop(0, 'rgba(8,9,12,0.0)')
    grd.addColorStop(0.18, 'rgba(8,9,12,0.68)')
    grd.addColorStop(1, 'rgba(8,9,12,0.84)')
    tpoly([[f - 1.28, -0.64], [f - 0.18, -0.48], [f - 0.18, 0.48], [f - 1.28, 0.64]], grd as unknown as string)
    t.lineWidth = (hasChrome ? 0.024 : 0.014) * tpm
    for (const [col, k] of [[hasChrome ? chromeCol : '#ffffff', 1.04], [l.a1, 0.96], [l.a2, 0.8]] as [string, number][]) {
      t.strokeStyle = col
      t.globalAlpha = 0.94
      for (const sg of [-1, 1]) {
        t.beginPath()
        t.moveTo(tx(f - 1.28), tz(sg * 0.64 * k))
        t.lineTo(tx(f - 0.18), tz(sg * 0.48 * k))
        t.stroke()
        if (tc && k > 0.9) {
          tc.strokeStyle = '#ffffff'
          tc.lineWidth = 0.03 * tpm
          tc.beginPath()
          tc.moveTo(tx(f - 1.28), tz(sg * 0.64 * k))
          tc.lineTo(tx(f - 0.18), tz(sg * 0.48 * k))
          tc.stroke()
        }
      }
      t.globalAlpha = 1
    }
    // Sculpted liquid-chrome hood power-dome contour blades + roof-edge chrome rails on chrome-enabled cars!
    if (hasChrome) {
      for (const sg of [-1, 1]) {
        tpoly(
          [
            [f - 1.22, sg * 0.56],
            [f - 0.22, sg * 0.41],
            [f - 0.22, sg * 0.49],
            [f - 1.22, sg * 0.65],
          ],
          chromeCol,
          true,
        )
        tpoly(
          [
            [-1.08, sg * 0.44],
            [0.14, sg * 0.44],
            [0.14, sg * 0.51],
            [-1.08, sg * 0.51],
          ],
          chromeCol,
          true,
        )
      }
    }
    // Diagonal hood crease speed-hashes flanking the center anti-glare wedge (mirror-chrome on chrome specs!)
    for (const sg of [-1, 1]) {
      for (let hi = 0; hi < 8; hi++) {
        const hx = f - 1.16 + hi * 0.115
        const hz0 = sg * (0.68 - hi * 0.018)
        const hz1 = sg * (0.82 - hi * 0.018)
        const isCh = hasChrome && hi % 2 === 1
        tpoly([[hx, hz0], [hx + 0.055, hz0], [hx + 0.015, hz1], [hx - 0.04, hz1]], isCh ? chromeCol : hi % 2 === 0 ? l.dark : l.a1, isCh)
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
  const mkMask = (cv: HTMLCanvasElement | null) => (cv ? toTex(cv, { srgb: false, aniso: 8 }) : undefined)
  return {
    side: mk(sideR.color),
    sideL: mk(sideL.color),
    top: mk(top),
    front: mk(front),
    chromeSide: mkMask(sideR.chrome),
    chromeSideL: mkMask(sideL.chrome),
    chromeTop: mkMask(topChromeCanvas),
    hasChrome,
    box: new THREE.Vector4(xmin, range, H, ZR),
  }
}
