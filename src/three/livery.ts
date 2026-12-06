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
        ? '#f0f4fa'
        : l.a1 === '#101215'
          ? '#f0f4fa'
          : l.a1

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

    // Matching high-res mirror-chrome foil mask canvas (white = mirror chrome, black = clearcoat paint)
    const CW = 1024,
      CH = 512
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

    // 2) AAA Factory WRC Contoured Livery Graphics (Curved S-Swooshes, Directional Gradients, Micro-Halftone Fades & Keylines — ZERO crude flat polygons!)
    const fx = c.fx ?? f - 0.82
    const rx = c.rx ?? r + 0.72
    const Ra = c.Ra ?? 0.41
    const xa = c.xa ?? 0.64
    const xd = c.xd ?? -1.65
    const tTop = c.tailTop ?? b
    const styleIdx = l.pattern % 4
    const bigLetters = Boolean(c.rearWordmark) || l.pattern % 2 === 0
    const heroWord = (c.rearWordmark ? c.rearWordmark.replace(/\s+/g, ' ').trim().split(' ')[0] : l.sponsors[0].split(' ')[0]).slice(0, 8)
    const doorMinX = rx + Ra + 0.14
    const doorMaxX = fx - Ra - 0.14
    const doorSpan = Math.max(0.62, doorMaxX - doorMinX)
    const doorMidX = (doorMinX + doorMaxX) * 0.5

    /** Draws a curved aerodynamic ribbon/wedge with directional gradient & optional crisp motorsport chrome double-keyline! */
    const drawSwoosh = (
      topCurve: [number, number, number, number, number, number, number, number], // x0,y0, cx1,cy1, cx2,cy2, x1,y1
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
        cGrd.addColorStop(0.28, '#ffffff')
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
        g.lineWidth = (hasChrome ? 0.012 : 0.0085) * ppm
        g.beginPath()
        g.moveTo(px(topCurve[0]), py(topCurve[1]))
        g.bezierCurveTo(px(topCurve[2]), py(topCurve[3]), px(topCurve[4]), py(topCurve[5]), px(topCurve[6]), py(topCurve[7]))
        g.stroke()
        if (cg) {
          cg.strokeStyle = '#ffffff'
          cg.lineWidth = 0.014 * ppm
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
        const wStrip = (0.044 - t * 0.022)
        const x0h = xStart + i * dxStep
        const y0h = yStart + i * dyStep
        g.globalAlpha = 0.88 - t * 0.45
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
      const sillG = g.createLinearGradient(0, py(0.32), 0, py(0.06))
      sillG.addColorStop(0, 'rgba(6,8,12,0.0)')
      sillG.addColorStop(0.55, 'rgba(6,8,12,0.72)')
      sillG.addColorStop(1, 'rgba(4,5,8,0.96)')
      g.fillStyle = sillG
      g.fillRect(px(r - 0.05), py(0.32), px(f + 0.05) - px(r - 0.05), py(0.0) - py(0.32))
    }

    // 2a) Refined Body-Contouring S-Swoosh Flank Accents (4 distinct factory WRC styles + mirror-chrome foil panels!)
    if (styleIdx === 0) {
      drawSwoosh(
        [f - 0.25, 0.34, fx - 0.2, 0.32, doorMidX, 0.56, r - 0.02, tTop + 0.02],
        [f - 0.25, 0.24, fx - 0.25, 0.2, doorMidX - 0.05, 0.42, r - 0.02, 0.62],
        'rgba(8,10,16,0.08)',
        'rgba(8,10,16,0.72)',
        l.a2,
        0.9,
      )
      drawSwoosh(
        [fx - Ra + 0.12, 0.28, doorMidX + 0.25, 0.36, rx + 0.4, b - 0.16, xd + 0.22, c.roofY],
        [fx - Ra + 0.12, 0.22, doorMidX + 0.2, 0.28, rx + 0.32, b - 0.28, xd - 0.06, tTop - 0.04],
        hasChrome ? chromeCol : l.a1,
        hasChrome ? chromeCol : l.dark,
        '#ffffff',
        0.88,
        hasChrome,
      )
      drawSpeedHashes(rx + 0.52, b - 0.18, -0.078, 0.028, 0.24, -0.14, 6, l.a2)
    } else if (styleIdx === 1) {
      drawSwoosh(
        [f - 0.1, 0.24, fx - 0.3, 0.28, doorMidX + 0.1, 0.48, r - 0.04, tTop - 0.02],
        [f - 0.1, 0.15, fx - 0.3, 0.18, doorMidX - 0.1, 0.24, r - 0.04, 0.48],
        'rgba(10,12,16,0.0)',
        'rgba(10,12,16,0.78)',
        '#ffffff',
        0.88,
      )
      drawSwoosh(
        [doorMinX - 0.1, 0.24, doorMidX, 0.38, rx + 0.55, b - 0.12, xd + 0.12, c.roofY],
        [doorMinX - 0.1, 0.18, doorMidX - 0.08, 0.26, rx + 0.42, b - 0.22, r - 0.04, 0.68],
        hasChrome ? chromeCol : l.a1,
        hasChrome ? chromeCol : l.a1,
        '#ffffff',
        0.86,
        hasChrome,
      )
      drawSpeedHashes(rx + 0.34, b - 0.14, -0.072, 0.022, 0.22, -0.12, 7, '#ffffff')
    } else if (styleIdx === 2) {
      drawSwoosh(
        [fx + 0.15, 0.54, xa, b - 0.04, rx + 0.5, b - 0.02, r - 0.04, tTop + 0.02],
        [fx + 0.15, 0.49, xa - 0.05, b - 0.11, rx + 0.42, b - 0.14, r - 0.04, tTop - 0.12],
        'rgba(255,255,255,0.0)',
        hasChrome ? chromeCol : '#f4f6fa',
        l.a1,
        0.86,
        hasChrome,
      )
      drawSwoosh(
        [fx - Ra + 0.08, 0.22, doorMidX + 0.12, 0.26, rx + 0.35, 0.46, r - 0.04, 0.68],
        [fx - Ra + 0.08, 0.17, doorMidX + 0.08, 0.2, rx + 0.28, 0.34, r - 0.04, 0.44],
        l.a1,
        l.a2,
        '#ffffff',
        0.85,
      )
      drawSpeedHashes(doorMaxX - 0.06, 0.22, -0.08, 0.012, 0.12, 0.06, 6, l.a1)
    } else {
      drawSwoosh(
        [f - 0.2, 0.3, fx - 0.1, 0.34, doorMidX, 0.52, xd + 0.18, c.roofY],
        [f - 0.2, 0.22, fx - 0.12, 0.24, doorMidX - 0.08, 0.38, r - 0.04, 0.66],
        'rgba(8,10,14,0.0)',
        hasChrome ? chromeCol : l.a1,
        l.a2,
        0.82,
        hasChrome,
      )
      drawSpeedHashes(rx + 0.44, b - 0.2, -0.075, 0.018, 0.18, -0.1, 6, '#ffffff')
    }

    // 2b) Razor-sharp twin rocker accent pinstripes (mirror-chrome foil on chrome liveries!)
    poly([[r, 0.175], [f, 0.155], [f, 0.176], [r, 0.198]], hasChrome ? chromeCol : l.a1, hasChrome)
    poly([[r, 0.204], [f, 0.182], [f, 0.19], [r, 0.214]], '#ffffff', hasChrome)

    // Subtle angled front & rear lower bumper corner motorsport flashes (blended cleanly via gradient)
    drawSwoosh(
      [f - 0.44, 0.36, f - 0.26, 0.35, f - 0.1, 0.34, f + 0.05, 0.33],
      [f - 0.5, 0.14, f - 0.28, 0.14, f - 0.1, 0.14, f + 0.05, 0.14],
      'rgba(0,0,0,0.0)',
      l.a1,
      '#ffffff',
      0.84,
    )
    drawSwoosh(
      [r - 0.05, 0.42, r + 0.12, 0.4, r + 0.26, 0.36, r + 0.42, 0.28],
      [r - 0.05, 0.16, r + 0.12, 0.16, r + 0.26, 0.16, r + 0.46, 0.16],
      l.a1,
      'rgba(0,0,0,0.0)',
      '#ffffff',
      0.84,
    )

    // 3) Hero SVG animal silhouette (positioned cleanly on rear quarter/door where it never clashes with text!)
    if (!artCfg.skipExtraSil || !artImg) {
      const silX = bigLetters ? rx + 0.04 : r + c.L * 0.31
      const silY = Math.min(0.68, b * 0.7)
      drawSilhouette(g, l.silhouette, px(silX), py(silY), (bigLetters ? 0.5 : 0.68) * ppm, silCol, silOutline, false, -0.04, 0.92)
    }

    // 4) Auto-Fitted Oversized Motorsport Door Typography (strictly bounded inside [doorMinX, doorMaxX] so ZERO letters ever get clipped!)
    if (bigLetters) {
      g.save()
      g.translate(px(doorMidX), py(0.39))
      if (leftSide) g.scale(-1, 1)
      g.rotate(-0.075)
      let fontH = 0.195 * ppm
      g.font = `italic 900 ${fontH}px "Arial Black", Impact, Arial, sans-serif`
      const maxTextW = doorSpan * 0.9 * ppm
      const measured = g.measureText(heroWord).width
      if (measured > maxTextW) {
        fontH *= maxTextW / measured
        g.font = `italic 900 ${fontH}px "Arial Black", Impact, Arial, sans-serif`
      }
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      // Subtle dark motorsport drop-shadow + crisp keyline + metallic white/accent fill!
      g.lineWidth = fontH * 0.14
      g.strokeStyle = 'rgba(5,7,10,0.92)'
      g.strokeText(heroWord, 0, 0)
      const txtG = g.createLinearGradient(0, -fontH * 0.55, 0, fontH * 0.55)
      if (styleIdx === 1 || lightBase) {
        txtG.addColorStop(0, '#ffffff')
        txtG.addColorStop(0.55, '#e8edf5')
        txtG.addColorStop(1, '#bfc8d6')
      } else {
        txtG.addColorStop(0, '#ffffff')
        txtG.addColorStop(0.45, l.a1 === '#101215' ? '#f5f7fb' : l.a1)
        txtG.addColorStop(1, l.a2 === '#141820' ? '#e11d2e' : l.a2)
      }
      g.fillStyle = hasChrome ? chromeCol : txtG
      g.fillText(heroWord, 0, 0)
      g.restore()
      if (cg) {
        cg.save()
        cg.translate(px(doorMidX), py(0.39))
        if (leftSide) cg.scale(-1, 1)
        cg.rotate(-0.075)
        cg.font = `italic 900 ${fontH}px "Arial Black", Impact, Arial, sans-serif`
        cg.textAlign = 'center'
        cg.textBaseline = 'middle'
        cg.fillStyle = '#ffffff'
        cg.fillText(heroWord, 0, 0)
        cg.restore()
      }

      // Compact WRC front-fender competition number cleanly ahead of the mirror/A-pillar
      const nx = Math.min(doorMaxX + 0.04, xa - 0.04)
      const ny = b - 0.15
      txt(`#${l.number}`, nx, ny, 0.086, '#ffffff', true, '#06080c')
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

    // 5) Crisp High-Contrast Bumper & Haunch Motorsport Sponsor Decals
    txt(l.sponsors[2] ?? 'KAIRO', f - 0.22, 0.24, 0.062, '#ffffff', true, '#06080c')
    txt(l.sponsors[1], r + 0.56, b - 0.06, 0.072, '#ffffff', true, '#06080c')
    txt(l.sponsors[0], r + 0.22, 0.26, 0.054, '#ffffff', true, '#06080c')
    txt(l.name, doorMidX, 0.11, 0.046, '#ffffff', true, '#06080c')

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

  const topChromeCanvas = hasChrome ? canvas(1024, 512) : null
  const tc = topChromeCanvas ? topChromeCanvas.getContext('2d')! : null
  if (tc) {
    tc.fillStyle = '#000000'
    tc.fillRect(0, 0, 1024, 512)
    tc.scale(0.5, 0.5)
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
  // Matte carbon/black anti-glare hood center wedge + chrome pin-stripes & hood speed-hashes!
  {
    const gx0 = tx(f - 1.28),
      gx1 = tx(f - 0.18)
    const grd = t.createLinearGradient(gx0, 0, gx1, 0)
    grd.addColorStop(0, 'rgba(8,9,12,0.0)')
    grd.addColorStop(0.18, 'rgba(8,9,12,0.68)')
    grd.addColorStop(1, 'rgba(8,9,12,0.84)')
    tpoly([[f - 1.28, -0.64], [f - 0.18, -0.48], [f - 0.18, 0.48], [f - 1.28, 0.64]], grd as unknown as string)
    t.lineWidth = (hasChrome ? 0.018 : 0.014) * tpm
    for (const [col, k] of [[hasChrome ? chromeCol : '#ffffff', 1.04], [l.a1, 0.96], [l.a2, 0.8]] as [string, number][]) {
      t.strokeStyle = col
      t.globalAlpha = 0.92
      for (const sg of [-1, 1]) {
        t.beginPath()
        t.moveTo(tx(f - 1.28), tz(sg * 0.64 * k))
        t.lineTo(tx(f - 0.18), tz(sg * 0.48 * k))
        t.stroke()
        if (tc && k > 0.9) {
          tc.strokeStyle = '#ffffff'
          tc.lineWidth = 0.02 * tpm
          tc.beginPath()
          tc.moveTo(tx(f - 1.28), tz(sg * 0.64 * k))
          tc.lineTo(tx(f - 0.18), tz(sg * 0.48 * k))
          tc.stroke()
        }
      }
      t.globalAlpha = 1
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
