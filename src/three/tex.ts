import * as THREE from 'three'

let seedState = 1337
export function seed(s: number) {
  seedState = s >>> 0 || 1
}
export function rnd() {
  seedState = (seedState * 1664525 + 1013904223) >>> 0
  return seedState / 4294967296
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function toTex(c: HTMLCanvasElement, opts: { srgb?: boolean; repeat?: [number, number]; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = opts.aniso ?? 8
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(opts.repeat[0], opts.repeat[1])
  }
  t.needsUpdate = true
  return t
}

/** tileable fractal value-noise as 0..1 float array */
function noiseField(size: number, cells: number, octaves: number) {
  const out = new Float32Array(size * size)
  let amp = 1
  let total = 0
  for (let o = 0; o < octaves; o++) {
    const n = cells * 2 ** o
    const grid = new Float32Array(n * n)
    for (let i = 0; i < grid.length; i++) grid[i] = rnd()
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n,
          fy = (y / size) * n
        const x0 = Math.floor(fx) % n,
          y0 = Math.floor(fy) % n
        const x1 = (x0 + 1) % n,
          y1 = (y0 + 1) % n
        let tx = fx - Math.floor(fx),
          ty = fy - Math.floor(fy)
        tx = tx * tx * (3 - 2 * tx)
        ty = ty * ty * (3 - 2 * ty)
        const a = grid[y0 * n + x0] * (1 - tx) + grid[y0 * n + x1] * tx
        const b = grid[y1 * n + x0] * (1 - tx) + grid[y1 * n + x1] * tx
        out[y * size + x] += (a * (1 - ty) + b * ty) * amp
      }
    total += amp
    amp *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

const cache = new Map<string, THREE.Texture>()
function memo(key: string, f: () => THREE.Texture) {
  let t = cache.get(key)
  if (!t) {
    t = f()
    cache.set(key, t)
  }
  return t
}
export function disposeTexCache() {
  cache.forEach((t) => t.dispose())
  cache.clear()
}

export function noiseTex(key: string, size = 512, cells = 8, octaves = 4, lo = 0, hi = 255, repeat: [number, number] = [1, 1]) {
  return memo(`n${key}${size}${cells}${octaves}${lo}${hi}${repeat}`, () => {
    const c = canvas(size, size)
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(size, size)
    const f = noiseField(size, cells, octaves)
    for (let i = 0; i < f.length; i++) {
      const v = lo + f[i] * (hi - lo)
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    return toTex(c, { srgb: false, repeat })
  })
}

/** fine speckle / orange-peel micro roughness */
export function microTex(repeat: [number, number] = [8, 8]) {
  return memo('micro' + repeat, () => {
    const size = 256
    const c = canvas(size, size)
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(size, size)
    for (let i = 0; i < size * size; i++) {
      const v = 128 + (rnd() - 0.5) * 110
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    return toTex(c, { srgb: false, repeat })
  })
}

/** 2x2 twill carbon fibre */
export function carbonTex(repeat: [number, number] = [6, 6]) {
  return memo('carbon' + repeat, () => {
    const s = 256
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#0a0a0b'
    ctx.fillRect(0, 0, s, s)
    const cell = 16
    for (let j = 0; j < s / cell; j++)
      for (let i = 0; i < s / cell; i++) {
        const dirX = (Math.floor(i / 1) + Math.floor(j / 1)) % 2 === 0
        const g = dirX ? ctx.createLinearGradient(i * cell, 0, i * cell + cell, 0) : ctx.createLinearGradient(0, j * cell, 0, j * cell + cell)
        g.addColorStop(0, '#050506')
        g.addColorStop(0.5, '#3b3d42')
        g.addColorStop(1, '#08080a')
        ctx.fillStyle = g
        ctx.fillRect(i * cell + 0.5, j * cell + 0.5, cell - 1, cell - 1)
        // fine tows
        ctx.strokeStyle = 'rgba(120,125,135,0.10)'
        ctx.lineWidth = 0.6
        for (let k = 1; k < 5; k++) {
          ctx.beginPath()
          if (dirX) {
            ctx.moveTo(i * cell + k * 3.2, j * cell)
            ctx.lineTo(i * cell + k * 3.2, j * cell + cell)
          } else {
            ctx.moveTo(i * cell, j * cell + k * 3.2)
            ctx.lineTo(i * cell + cell, j * cell + k * 3.2)
          }
          ctx.stroke()
        }
      }
    return toTex(c, { repeat, aniso: 16 })
  })
}

export function fabricTex(base = '#161618', thread = '#2a2a2e', repeat: [number, number] = [5, 5]) {
  return memo('fab' + base + thread + repeat, () => {
    const s = 256
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = base
    ctx.fillRect(0, 0, s, s)
    const st = 8
    for (let j = 0; j < s / st; j++)
      for (let i = 0; i < s / st; i++) {
        const x = i * st + (j % 2) * (st / 2)
        const y = j * st
        ctx.strokeStyle = thread
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.moveTo(x, y + 1)
        ctx.lineTo(x + st / 4, y + st - 1)
        ctx.lineTo(x + st / 2, y + 1)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'
        ctx.beginPath()
        ctx.moveTo(x + st / 2 + 1, y + 2)
        ctx.lineTo(x + st / 2 + 1, y + st)
        ctx.stroke()
      }
    const img = ctx.getImageData(0, 0, s, s)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rnd() - 0.5) * 18
      img.data[i] += n
      img.data[i + 1] += n
      img.data[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
    return toTex(c, { repeat, aniso: 8 })
  })
}

/** suede / alcantara */
export function suedeTex(repeat: [number, number] = [6, 6]) {
  return memo('suede' + repeat, () => {
    const s = 256
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#121214'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 9000; i++) {
      const v = 10 + rnd() * 36
      ctx.fillStyle = `rgba(${v},${v},${v + 3},0.55)`
      ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 1.4, 1 + rnd() * 1.4)
    }
    return toTex(c, { repeat })
  })
}

/** aluminium tread plate (lozenge pattern) */
export function treadPlateTex(repeat: [number, number] = [4, 4], asBump = false) {
  return memo('tread' + repeat + asBump, () => {
    const s = 256
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = asBump ? '#202020' : '#8c9097'
    ctx.fillRect(0, 0, s, s)
    const n = 4
    const cw = s / n
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const cx = i * cw + cw / 2,
          cy = j * cw + cw / 2
        for (const ang of [Math.PI / 4, -Math.PI / 4]) {
          ctx.save()
          ctx.translate(cx + (ang > 0 ? -cw * 0.0 : 0), cy)
          ctx.rotate(ang * ((i + j) % 2 ? 1 : -1))
          ctx.translate(ang > 0 ? -cw * 0.17 : cw * 0.17, 0)
          const g = ctx.createLinearGradient(-cw * 0.28, 0, cw * 0.28, 0)
          if (asBump) {
            g.addColorStop(0, '#999')
            g.addColorStop(0.5, '#fff')
            g.addColorStop(1, '#999')
          } else {
            g.addColorStop(0, '#6d7077')
            g.addColorStop(0.5, '#d4d7dc')
            g.addColorStop(1, '#6d7077')
          }
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.ellipse(0, 0, cw * 0.28, cw * 0.075, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }
    return toTex(c, { srgb: !asBump, repeat, aniso: 16 })
  })
}

export function brushedTex(repeat: [number, number] = [2, 2], light = 150) {
  return memo('brushed' + repeat + light, () => {
    const s = 512
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = `rgb(${light},${light},${light + 4})`
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 2600; i++) {
      const v = light + (rnd() - 0.5) * 70
      ctx.strokeStyle = `rgba(${v},${v},${v + 4},0.35)`
      ctx.lineWidth = 0.5 + rnd()
      const y = rnd() * s
      const x = rnd() * s
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 40 + rnd() * 240, y + (rnd() - 0.5) * 1.2)
      ctx.stroke()
    }
    return toTex(c, { repeat, aniso: 8 })
  })
}

/** hex mesh used behind grilles / intakes */
export function meshTex(repeat: [number, number] = [8, 8]) {
  return memo('mesh' + repeat, () => {
    const s = 128
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#030303'
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = '#4a4d52'
    ctx.lineWidth = 3
    const r = 14
    const h = r * Math.sqrt(3)
    for (let row = -1; row < s / h + 2; row++)
      for (let col = -1; col < s / (r * 1.5) + 2; col++) {
        const cx = col * r * 1.5
        const cy = row * h + (col % 2 ? h / 2 : 0)
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k
          const px = cx + r * 0.92 * Math.cos(a)
          const py = cy + r * 0.92 * Math.sin(a)
          if (k === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.stroke()
      }
    return toTex(c, { repeat, aniso: 8 })
  })
}

/** license plate (fictional) */
export function plateTex(text: string, bg = '#f1f1ec', fg = '#121212', band = '#1c3f94') {
  const w = 1040,
    h = 220
  const c = canvas(w, h)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = band
  ctx.fillRect(0, 0, 90, h)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 40px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('RLY', 45, h - 40)
  // stars-like dots
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    ctx.fillStyle = '#ffd400'
    ctx.beginPath()
    ctx.arc(45 + Math.cos(a) * 24, 62 + Math.sin(a) * 24, 3.2, 0, 7)
    ctx.fill()
  }
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.font = 'bold 168px "Arial Narrow", Arial, sans-serif'
  ctx.shadowColor = 'rgba(255,255,255,0.7)'
  ctx.shadowOffsetY = 3
  ctx.fillText(text, 90 + (w - 90) / 2, 168)
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = 'rgba(0,0,0,0.65)'
  ctx.lineWidth = 8
  ctx.strokeRect(10, 10, w - 20, h - 20)
  const img = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 14
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)
  return toTex(c, { aniso: 16 })
}

function arcText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, radius: number, center: number, inward: boolean) {
  const total = ctx.measureText(text).width
  const span = total / radius
  let a = center - span / 2
  if (inward) a = center + span / 2
  for (const ch of text) {
    const cw = ctx.measureText(ch).width
    const da = cw / radius
    ctx.save()
    if (!inward) {
      const ang = a + da / 2
      ctx.translate(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius)
      ctx.rotate(ang + Math.PI / 2)
    } else {
      const ang = a - da / 2
      ctx.translate(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius)
      ctx.rotate(ang - Math.PI / 2)
    }
    ctx.fillText(ch, 0, 0)
    ctx.restore()
    a += inward ? -da : da
  }
}

export type TireKind = 'gravel' | 'asphalt' | 'snow' | 'mud'

/** polar texture for sidewall, canvas covers outer tread radius */
export function sidewallTex(kind: TireKind, band: string, size: string, ratio: number, wear = 0.5, stencil = true) {
  return memo(`sidewall:${kind}:${band}:${size}:${ratio.toFixed(3)}:${wear.toFixed(2)}:${stencil ? 1 : 0}`, () => {
    const S = 2048
    const c = canvas(S, S)
    const ctx = c.getContext('2d')!
    const cx = S / 2
    const R = S / 2
    ctx.fillStyle = '#111214'
    ctx.fillRect(0, 0, S, S)

    // Visible sidewall radial zone runs strictly between rIn (ratio) and rOut (~0.91)
    const rIn = Math.max(0.46, Math.min(0.74, ratio))
    const rOut = kind === 'asphalt' ? 0.918 : 0.892
    const rSpan = Math.max(0.14, rOut - rIn)
    const rMid = rIn + rSpan * 0.54

    // Radial vulcanized rubber micro-grain & subtle sidewall contour shading
    const radG = ctx.createRadialGradient(cx, cx, R * rIn, cx, cx, R)
    radG.addColorStop(0, '#090a0b')
    radG.addColorStop(0.28, '#181a1d')
    radG.addColorStop(0.6, '#212328')
    radG.addColorStop(0.88, '#16181b')
    radG.addColorStop(1, '#0d0e10')
    ctx.fillStyle = radG
    ctx.fillRect(0, 0, S, S)

    // Serrated knurled rubber band near inner bead (authentic motorsport mould texture)
    const knurlR0 = R * (rIn + rSpan * 0.06)
    const knurlR1 = R * (rIn + rSpan * 0.24)
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 2.2
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * knurlR0, cx + Math.sin(a) * knurlR0)
      ctx.lineTo(cx + Math.cos(a + 0.004) * knurlR1, cx + Math.sin(a + 0.004) * knurlR1)
      ctx.stroke()
    }

    // Fine concentric moulded ribs
    for (let i = 0; i < 24; i++) {
      const r = R * (rIn + rSpan * (0.04 + (i / 24) * 0.22))
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(82,85,92,0.48)' : 'rgba(0,0,0,0.52)'
      ctx.lineWidth = i % 4 === 0 ? 2.6 : 1.6
      ctx.beginPath()
      ctx.arc(cx, cx, r, 0, Math.PI * 2)
      ctx.stroke()
    }

    const brand =
      kind === 'asphalt'
        ? 'KAIRO  P-ZERO  WRC'
        : kind === 'snow'
          ? 'KAIRO  ICE-ZERO  WRC'
          : kind === 'mud'
            ? 'KAIRO  MUD-PRO  4X4'
            : 'KAIRO  RALLY1  WRC'
    const sub =
      kind === 'asphalt'
        ? 'TARMAC  COMPETITION'
        : kind === 'snow'
          ? 'WINTER  STAGE  SPEC'
          : kind === 'mud'
            ? 'EXTREME  EXPEDITION'
            : 'GRAVEL  COMPETITION'

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    if (stencil) {
      // Bold high-contrast WRC painted tire-stencil arcs + colored compound brackets!
      const rStripeIn = R * (rIn + rSpan * 0.21)
      const rStripeOut = R * (rIn + rSpan * 0.87)

      // Colored compound identification arcs framing top & bottom lettering
      ctx.lineWidth = Math.max(8, R * rSpan * 0.085)
      ctx.strokeStyle = band
      for (const baseAng of [-Math.PI / 2, Math.PI / 2]) {
        ctx.beginPath()
        ctx.arc(cx, cx, rStripeIn, baseAng - 0.82, baseAng + 0.82)
        ctx.stroke()
      }

      // Crisp thin outer motorsport pin-arcs on left & right
      ctx.lineWidth = Math.max(5, R * rSpan * 0.048)
      ctx.strokeStyle = 'rgba(248,249,252,0.88)'
      for (const sideAng of [0, Math.PI]) {
        ctx.beginPath()
        ctx.arc(cx, cx, rStripeOut, sideAng - 0.42, sideAng + 0.42)
        ctx.stroke()
      }

      // Oversized crisp white/colored stencil lettering dead-center in the visible sidewall!
      const mainFontPx = Math.round(Math.min(R * 0.098, R * rSpan * 0.44))
      ctx.font = `italic 900 ${mainFontPx}px "Arial Black", Impact, Arial, sans-serif`
      ctx.fillStyle = '#fafbf8'
      arcText(ctx, brand, cx, cx, R * rMid, -Math.PI / 2, false)
      arcText(ctx, sub, cx, cx, R * rMid, Math.PI / 2, true)

      // Colored compound & tire size badges at 3 o'clock & 9 o'clock
      const sideFontPx = Math.round(Math.min(R * 0.068, R * rSpan * 0.31))
      ctx.font = `italic 900 ${sideFontPx}px "Arial Black", Arial, sans-serif`
      ctx.fillStyle = band
      arcText(ctx, size, cx, cx, R * (rIn + rSpan * 0.52), 0, false)
      arcText(ctx, 'FIA · WRC', cx, cx, R * (rIn + rSpan * 0.52), Math.PI, false)

      // Authentic stage-used worn/distressed stencil pass: gravel chips, kerb abrasion & faded rubber edges!
      const wearAmt = Math.max(0.32, Math.min(1, wear))
      for (let i = 0; i < Math.round(240 * wearAmt); i++) {
        const a = rnd() * Math.PI * 2
        const rr = R * (rIn + rSpan * (0.16 + rnd() * 0.76))
        const sx = cx + Math.cos(a) * rr
        const sy = cx + Math.sin(a) * rr
        const ang = a + (rnd() - 0.5) * 1.35
        const len = 8 + rnd() * 34
        ctx.strokeStyle = `rgba(22,24,27,${0.32 + rnd() * 0.55})`
        ctx.lineWidth = 1.4 + rnd() * 3.6
        ctx.beginPath()
        ctx.moveTo(sx, sy)
        ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len)
        ctx.stroke()
      }
      // Subtle kerb-rash patches where stencil paint rubbed slightly thinner into the rubber grain
      for (let i = 0; i < Math.round(38 * wearAmt); i++) {
        const a = rnd() * Math.PI * 2
        const rr = R * (rIn + rSpan * (0.25 + rnd() * 0.6))
        const px = cx + Math.cos(a) * rr
        const py = cx + Math.sin(a) * rr
        const pr = 14 + rnd() * 32
        const wg = ctx.createRadialGradient(px, py, 2, px, py, pr)
        wg.addColorStop(0, `rgba(24,26,29,${0.36 + rnd() * 0.32})`)
        wg.addColorStop(1, 'rgba(24,26,29,0)')
        ctx.fillStyle = wg
        ctx.beginPath()
        ctx.arc(px, py, pr, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      // Classic / Off-Road clean black rubber: subtle embossed dark-vulcanized lettering only (no bright paint stencil)
      const embFontPx = Math.round(Math.min(R * 0.072, R * rSpan * 0.34))
      ctx.font = `900 ${embFontPx}px "Arial Black", Arial, sans-serif`
      ctx.fillStyle = '#2d3036'
      arcText(ctx, brand, cx, cx, R * rMid, -Math.PI / 2, false)
      arcText(ctx, size, cx, cx, R * rMid, Math.PI / 2, true)
      ctx.font = `bold ${Math.round(embFontPx * 0.55)}px Arial, sans-serif`
      ctx.fillStyle = '#26292e'
      arcText(ctx, 'RADIAL  REINFORCED  ·  OFF-ROAD  SPEC', cx, cx, R * (rIn + rSpan * 0.28), 0, false)
    }

    // Subtle radial vulcanization mould seam lines & vent sprue pips (realistic rubber manufacturing imperfections)
    for (let m = 0; m < 8; m++) {
      const ma = (m / 8) * Math.PI * 2 + 0.19
      ctx.strokeStyle = 'rgba(8,9,11,0.42)'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(ma) * R * (rIn + 0.02), cx + Math.sin(ma) * R * (rIn + 0.02))
      ctx.lineTo(cx + Math.cos(ma) * R * rOut, cx + Math.sin(ma) * R * rOut)
      ctx.stroke()
      const pipR = R * (rOut - 0.022)
      ctx.fillStyle = 'rgba(42,45,50,0.65)'
      ctx.beginPath()
      ctx.arc(cx + Math.cos(ma + 0.04) * pipR, cx + Math.sin(ma + 0.04) * pipR, 2.6, 0, Math.PI * 2)
      ctx.fill()
    }

    // Scuffs, gravel rash arcs and subtle stage rubber dust
    const scuffCount = Math.round(75 * Math.max(0.35, wear))
    for (let i = 0; i < scuffCount; i++) {
      ctx.strokeStyle = i % 3 === 0 ? `rgba(10,11,13,${0.18 + rnd() * 0.26})` : `rgba(128,124,116,${0.04 + rnd() * 0.08})`
      ctx.lineWidth = 1.2 + rnd() * 3.2
      const a = rnd() * Math.PI * 2
      const r = R * (rIn + 0.03 + rnd() * (rSpan - 0.04))
      ctx.beginPath()
      ctx.arc(cx, cx, r, a, a + rnd() * 0.28)
      ctx.stroke()
    }
    return toTex(c, { aniso: 16 })
  })
}

/** Polar transparent decal texture for lateral rim-flange motorsport lettering (OZ / Speedline WRC style) + subtle realistic kerb/gravel wear */
export function rimLipTex(accent: string, lightText: boolean, showStencil = true, wearLevel = 0.55) {
  const wTag = Math.round(wearLevel * 10)
  return memo(`rimLip:${accent}:${lightText ? 1 : 0}:${showStencil ? 1 : 0}:${wTag}:v3`, () => {
    const S = 1024
    const c = canvas(S, S)
    const ctx = c.getContext('2d')!
    const cx = S / 2
    const R = S / 2
    ctx.clearRect(0, 0, S, S)

    const rText = R * 0.905
    if (showStencil) {
      const txtCol = lightText ? '#eef1f6' : '#12151a'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      // RingGeometry(rr * 0.80, rr * 0.99) maps UV radius linearly from 0.80/0.99 (~0.808) to 1.0 of R!
      ctx.font = `italic 900 ${Math.round(R * 0.066)}px "Arial Black", Impact, Arial, sans-serif`
      ctx.fillStyle = txtCol
      arcText(ctx, 'KAIRO  CORSE  ·  FORGED  WRC', cx, cx, rText, -Math.PI / 2, false)
      arcText(ctx, 'RALLY1  MAGNESIUM  SPEC', cx, cx, rText, Math.PI / 2, true)

      // Accent motorsport hash ticks at 0 and PI
      ctx.fillStyle = accent
      ctx.font = `900 ${Math.round(R * 0.062)}px "Arial Black", Arial, sans-serif`
      arcText(ctx, '///  FIA', cx, cx, rText, 0, false)
      arcText(ctx, 'WRC  ///', cx, cx, rText, Math.PI, false)

      // Subtle stone-chip micro-nicks erasing tiny flecks out of the rim flange lettering
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      const chipN = Math.round(55 + wearLevel * 45)
      for (let i = 0; i < chipN; i++) {
        const a = rnd() * Math.PI * 2
        const rr = rText + (rnd() - 0.5) * R * 0.075
        const px = cx + Math.cos(a) * rr
        const py = cx + Math.sin(a) * rr
        ctx.strokeStyle = `rgba(0,0,0,${0.25 + rnd() * 0.45})`
        ctx.lineWidth = 1.0 + rnd() * 1.9
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px + (rnd() - 0.5) * 11, py + (rnd() - 0.5) * 11)
        ctx.stroke()
      }
      ctx.restore()
    }

    // Subtle realistic kerb-edge & gravel rash micro-scuffs on outer bead edge ("pouca coisa" — localized, never trashed)
    const rashClusters = Math.round(3 + wearLevel * 3)
    for (let k = 0; k < rashClusters; k++) {
      const aBase = rnd() * Math.PI * 2
      const span = 0.09 + rnd() * 0.18
      for (let j = 0; j < 7; j++) {
        const rr = R * (0.955 + rnd() * 0.038)
        const a0 = aBase + (rnd() - 0.5) * span
        const a1 = a0 + 0.018 + rnd() * 0.065
        ctx.strokeStyle = j % 3 === 0 ? `rgba(218,224,232,${0.22 + rnd() * 0.24})` : `rgba(38,34,30,${0.14 + rnd() * 0.18})`
        ctx.lineWidth = 0.9 + rnd() * 1.8
        ctx.beginPath()
        ctx.arc(cx, cx, rr, a0, a1)
        ctx.stroke()
      }
    }

    // Very soft radial brake-dust darkening right along the inner rim-flange corner
    const dustGrd = ctx.createRadialGradient(cx, cx, R * 0.805, cx, cx, R * 0.885)
    dustGrd.addColorStop(0, `rgba(22,19,16,${0.16 + wearLevel * 0.14})`)
    dustGrd.addColorStop(0.55, `rgba(26,22,18,${0.06 + wearLevel * 0.06})`)
    dustGrd.addColorStop(1, 'rgba(26,22,18,0)')
    ctx.fillStyle = dustGrd
    ctx.beginPath()
    ctx.arc(cx, cx, R * 0.89, 0, Math.PI * 2)
    ctx.fill()

    // Tiny scattered dark gravel specks around the outer lip
    for (let i = 0; i < Math.round(40 + wearLevel * 40); i++) {
      const a = rnd() * Math.PI * 2
      const rr = R * (0.83 + rnd() * 0.15)
      ctx.fillStyle = i % 2 === 0 ? `rgba(24,20,16,${0.14 + rnd() * 0.16})` : `rgba(185,178,168,${0.09 + rnd() * 0.12})`
      ctx.fillRect(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr, 1.5 + rnd() * 2.2, 1.2 + rnd() * 2.0)
    }

    return toTex(c, { aniso: 16 })
  })
}

/** Subtle polar brake-dust & lug-pocket wear overlay for wheel faces (soft soot darkening in crevices + faint radial rotor streaks) */
export function wheelBrakeDustTex(wearLevel = 0.5) {
  const wTag = Math.round(wearLevel * 10)
  return memo(`wheelBrakeDust:${wTag}:v1`, () => {
    const S = 512
    const c = canvas(S, S)
    const g = c.getContext('2d')!
    const cx = S / 2
    const R = S / 2
    g.clearRect(0, 0, S, S)

    // Soft annular brake-dust patina inside the spoke dish & outer cooling pocket
    const rad = g.createRadialGradient(cx, cx, R * 0.14, cx, cx, R * 0.98)
    rad.addColorStop(0, `rgba(18,16,14,${0.26 + wearLevel * 0.16})`)
    rad.addColorStop(0.32, `rgba(24,21,18,${0.14 + wearLevel * 0.1})`)
    rad.addColorStop(0.68, `rgba(20,18,15,${0.08 + wearLevel * 0.08})`)
    rad.addColorStop(0.92, `rgba(16,14,12,${0.22 + wearLevel * 0.14})`)
    rad.addColorStop(1, 'rgba(16,14,12,0)')
    g.fillStyle = rad
    g.fillRect(0, 0, S, S)

    // Subtle radial brake-dust centrifugal streaks from rotor outward
    for (let i = 0; i < 64; i++) {
      const a = rnd() * Math.PI * 2
      const r0 = R * (0.28 + rnd() * 0.25)
      const r1 = R * (0.72 + rnd() * 0.24)
      g.strokeStyle = i % 3 === 0 ? `rgba(14,12,10,${0.08 + rnd() * 0.1})` : `rgba(82,72,60,${0.04 + rnd() * 0.06})`
      g.lineWidth = 1.5 + rnd() * 3.5
      g.beginPath()
      g.moveTo(cx + Math.cos(a) * r0, cx + Math.sin(a) * r0)
      g.lineTo(cx + Math.cos(a + 0.04) * r1, cx + Math.sin(a + 0.04) * r1)
      g.stroke()
    }

    // 5 subtle darkened lug-nut socket pockets
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2
      const lx = cx + Math.cos(a) * R * 0.22
      const ly = cx + Math.sin(a) * R * 0.22
      const lg = g.createRadialGradient(lx, ly, 2, lx, ly, R * 0.1)
      lg.addColorStop(0, 'rgba(12,10,9,0.42)')
      lg.addColorStop(1, 'rgba(12,10,9,0)')
      g.fillStyle = lg
      g.beginPath()
      g.arc(lx, ly, R * 0.1, 0, Math.PI * 2)
      g.fill()
    }

    return toTex(c, { aniso: 8 })
  })
}

const mudflapCache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }>()

/** Realistic molded polyurethane / vulcanized rubber rally mudflap texture set (pebbled grain, stiffening ribs, printed rally badge & lower gravel/dust wear) */
export function mudflapTex(accentHex: string, dirtLevel = 0.25) {
  const dTag = Math.round(THREE.MathUtils.clamp(dirtLevel, 0, 1) * 10)
  const key = `mudflap:${accentHex}:${dTag}:v1`
  const cached = mudflapCache.get(key)
  if (cached) return cached
  const W = 512,
    H = 512
  const cMap = canvas(W, H)
  const g = cMap.getContext('2d')!
  const cBump = canvas(W, H)
  const b = cBump.getContext('2d')!
  const cRough = canvas(W, H)
  const r = cRough.getContext('2d')!

  // 1) Base heavy vulcanized matte-black polyurethane rubber
  g.fillStyle = '#141518'
  g.fillRect(0, 0, W, H)
  b.fillStyle = '#808080'
  b.fillRect(0, 0, W, H)
  r.fillStyle = '#d4d4d4'
  r.fillRect(0, 0, W, H)

  // 2) Molded pebble rubber micro-texture (albedo + bump + roughness)
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const sz = 1.2 + rnd() * 2.6
    const v = rnd()
    g.fillStyle = v > 0.5 ? `rgba(38,40,46,${0.18 + rnd() * 0.22})` : `rgba(6,7,9,${0.25 + rnd() * 0.25})`
    g.fillRect(x, y, sz, sz)
    const bv = Math.round(92 + v * 72)
    b.fillStyle = `rgb(${bv},${bv},${bv})`
    b.fillRect(x, y, sz, sz)
  }

  // 3) Molded perimeter relief bevel & upper vertical stiffening channels (like real Sparco / Prodrive WRC urethane flaps)
  g.strokeStyle = 'rgba(42,45,52,0.65)'
  g.lineWidth = 8
  g.strokeRect(20, 20, W - 40, H - 40)
  b.strokeStyle = '#b4b4b4'
  b.lineWidth = 10
  b.strokeRect(20, 20, W - 40, H - 40)

  for (let i = 0; i < 5; i++) {
    const rx = 86 + i * 85
    const ribG = g.createLinearGradient(rx - 10, 0, rx + 10, 0)
    ribG.addColorStop(0, 'rgba(6,7,9,0.5)')
    ribG.addColorStop(0.45, 'rgba(42,45,52,0.45)')
    ribG.addColorStop(1, 'rgba(6,7,9,0.5)')
    g.fillStyle = ribG
    g.fillRect(rx - 8, 56, 16, 175)
    b.fillStyle = '#a8a8a8'
    b.fillRect(rx - 6, 56, 12, 175)
  }

  // 4) Crisp screen-printed motorsport lower graphic (angled accent bar + subtle chevrons + WRC spec typography)
  g.save()
  g.fillStyle = accentHex
  g.beginPath()
  g.moveTo(46, H - 82)
  g.lineTo(W - 42, H - 96)
  g.lineTo(W - 50, H - 66)
  g.lineTo(38, H - 52)
  g.closePath()
  g.fill()
  r.fillStyle = '#787878'
  r.beginPath()
  r.moveTo(46, H - 82)
  r.lineTo(W - 42, H - 96)
  r.lineTo(W - 50, H - 66)
  r.lineTo(38, H - 52)
  r.closePath()
  r.fill()

  g.fillStyle = 'rgba(235,238,244,0.84)'
  g.font = 'italic 900 34px "Arial Black", Impact, Arial, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('KAIRO // WRC', W * 0.5, H - 122)

  g.fillStyle = accentHex
  for (let k = 0; k < 3; k++) {
    const cx0 = 56 + k * 24
    g.beginPath()
    g.moveTo(cx0, H - 156)
    g.lineTo(cx0 + 13, H - 156)
    g.lineTo(cx0 + 3, H - 134)
    g.lineTo(cx0 - 10, H - 134)
    g.closePath()
    g.fill()
  }
  g.restore()

  // 5) Realistic gravel abrasion scuffs & lower road-dust splatter gradient (scales naturally with s.dirt)
  const dustA = 0.22 + THREE.MathUtils.clamp(dirtLevel, 0, 1) * 0.58
  const dustGrd = g.createLinearGradient(0, H * 0.42, 0, H)
  dustGrd.addColorStop(0, 'rgba(96,82,64,0)')
  dustGrd.addColorStop(0.55, `rgba(92,78,60,${dustA * 0.42})`)
  dustGrd.addColorStop(1, `rgba(116,98,74,${dustA})`)
  g.fillStyle = dustGrd
  g.fillRect(0, H * 0.42, W, H * 0.58)

  const splatN = Math.round(140 + dirtLevel * 280)
  for (let i = 0; i < splatN; i++) {
    const sx = rnd() * W
    const sy = H * (0.35 + Math.pow(rnd(), 0.55) * 0.65)
    const rad = 1.0 + rnd() * (2.5 + dirtLevel * 3.8)
    g.fillStyle = i % 3 === 0 ? `rgba(138,118,90,${0.18 + rnd() * 0.35})` : `rgba(54,46,36,${0.22 + rnd() * 0.34})`
    g.beginPath()
    g.arc(sx, sy, rad, 0, Math.PI * 2)
    g.fill()
    r.fillStyle = '#f2f2f2'
    r.beginPath()
    r.arc(sx, sy, rad, 0, Math.PI * 2)
    r.fill()
  }
  for (let i = 0; i < 48; i++) {
    const sx = 24 + rnd() * (W - 48)
    const sy = H * (0.55 + rnd() * 0.42)
    g.strokeStyle = `rgba(62,56,48,${0.2 + rnd() * 0.26})`
    g.lineWidth = 1 + rnd() * 1.8
    g.beginPath()
    g.moveTo(sx, sy)
    g.lineTo(sx + (rnd() - 0.5) * 14, sy + 10 + rnd() * 24)
    g.stroke()
    b.strokeStyle = '#585858'
    b.lineWidth = 1.4
    b.beginPath()
    b.moveTo(sx, sy)
    b.lineTo(sx + (rnd() - 0.5) * 14, sy + 10 + rnd() * 24)
    b.stroke()
  }

  const res = {
    map: toTex(cMap, { aniso: 16 }),
    bumpMap: toTex(cBump, { srgb: false, aniso: 8 }),
    roughnessMap: toTex(cRough, { srgb: false, aniso: 8 }),
  }
  mudflapCache.set(key, res)
  return res
}

/** Ultra-subtle realistic polycarbonate / rally glass micro-scratches, wiper-arc haze & vertical slider scuffs */
export function glassScratchTex(asBump = false) {
  return memo(`glassScratch:${asBump ? 'b' : 'r'}:v1`, () => {
    const S = 1024
    const c = canvas(S, S)
    const g = c.getContext('2d')!
    // Base: near-zero roughness (dark #060606) for roughnessMap, neutral #808080 for bump
    g.fillStyle = asBump ? '#808080' : '#050506'
    g.fillRect(0, 0, S, S)

    // 1) Faint curved wiper-blade micro-streaks
    for (let i = 0; i < 28; i++) {
      const rad = S * (0.42 + rnd() * 0.52)
      g.strokeStyle = asBump ? `rgba(205,205,205,${0.06 + rnd() * 0.08})` : `rgba(95,102,112,${0.05 + rnd() * 0.08})`
      g.lineWidth = 0.7 + rnd() * 1.1
      g.beginPath()
      g.arc(S * 0.5, S * 1.08, rad, -Math.PI * 0.82, -Math.PI * 0.18)
      g.stroke()
    }

    // 2) Subtle vertical Lexan window-seal / dust-scraper hairline tracks
    for (let i = 0; i < 55; i++) {
      const x = rnd() * S
      const y0 = rnd() * S * 0.7
      const len = 40 + rnd() * 220
      g.strokeStyle = asBump ? `rgba(215,215,215,${0.08 + rnd() * 0.12})` : `rgba(120,128,138,${0.06 + rnd() * 0.11})`
      g.lineWidth = 0.6 + rnd() * 0.9
      g.beginPath()
      g.moveTo(x, y0)
      g.lineTo(x + (rnd() - 0.5) * 5, y0 + len)
      g.stroke()
    }

    // 3) Sparse random hairline stage-grit micro-scratches catching grazing light
    for (let i = 0; i < 110; i++) {
      const x = rnd() * S
      const y = rnd() * S
      const a = (rnd() - 0.5) * Math.PI
      const len = 12 + rnd() * 54
      g.strokeStyle = asBump ? `rgba(230,230,230,${0.09 + rnd() * 0.14})` : `rgba(145,152,164,${0.07 + rnd() * 0.13})`
      g.lineWidth = 0.5 + rnd() * 0.85
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
      g.stroke()
    }

    return toTex(c, { srgb: false, repeat: [2, 1], aniso: 8 })
  })
}

/** Optical prismatic micro-flute + Fresnel ring normal/bump map for realistic automotive headlamp & taillamp lens refraction */
export function lampOpticsTex(repeat: [number, number] = [1, 1]) {
  return memo(`lampOptics:${repeat}`, () => {
    const S = 512
    const c = canvas(S, S)
    const g = c.getContext('2d')!
    const img = g.createImageData(S, S)
    const cx = S / 2,
      cy = S / 2
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x - cx) / cx
        const v = (y - cy) / cy
        const r = Math.hypot(u * 0.75, v)
        // Subtle vertical optical flutes + concentric Fresnel lens curvature + micro-hex facets
        const flute = Math.cos(x * 0.42) * 0.35 + Math.cos((x + y * 0.5) * 0.22) * 0.2
        const fresnel = Math.sin(r * 26.0) * 0.25 * Math.min(1, r * 1.2)
        const nx = 128 + Math.round((flute + u * 0.35 + fresnel * (u / (r + 0.01))) * 52)
        const ny = 128 + Math.round((v * 0.45 + Math.sin(y * 0.36) * 0.22 + fresnel * (v / (r + 0.01))) * 52)
        const i = (y * S + x) * 4
        img.data[i] = Math.max(0, Math.min(255, nx))
        img.data[i + 1] = Math.max(0, Math.min(255, ny))
        img.data[i + 2] = 245
        img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
    return toTex(c, { srgb: false, repeat, aniso: 8 })
  })
}

/** Deep black ribbed rubber/velour motorsport floor mat texture */
export function floorMatTex(repeat: [number, number] = [3, 3], asBump = false) {
  return memo(`floormat:${repeat}:${asBump}`, () => {
    const S = 512
    const c = canvas(S, S)
    const g = c.getContext('2d')!
    g.fillStyle = asBump ? '#505050' : '#0b0c0e'
    g.fillRect(0, 0, S, S)
    // Diagonal & longitudinal anti-slip rubber channels
    for (let y = 0; y < S; y += 16) {
      g.fillStyle = asBump ? '#b8b8b8' : '#14161a'
      g.fillRect(0, y, S, 9)
      g.fillStyle = asBump ? '#222222' : '#070809'
      g.fillRect(0, y + 9, S, 7)
    }
    for (let x = 0; x < S; x += 64) {
      g.fillStyle = asBump ? '#383838' : '#090a0c'
      g.fillRect(x, 0, 5, S)
    }
    // Fine velour/rubber micro-pebble grain
    const img = g.getImageData(0, 0, S, S)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rnd() - 0.5) * (asBump ? 28 : 10)
      img.data[i] = Math.max(0, Math.min(255, img.data[i] + n))
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n))
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n))
    }
    g.putImageData(img, 0, 0)
    return toTex(c, { srgb: !asBump, repeat, aniso: 8 })
  })
}

/** High-resolution FIA WRC Rally1 OLED digital displays (MoTeC C187 Driver Cluster, Center ECU/Diff Console, Co-Driver Monit Pace-Note Computer) */
export function screenTex(kind: 'cluster' | 'center' | 'telemetry' | 'switch') {
  return memo('scr_v3_' + kind, () => {
    const w = kind === 'switch' ? 512 : 1024
    const h = kind === 'cluster' ? 420 : kind === 'center' ? 600 : kind === 'telemetry' ? 480 : 256
    const c = canvas(w, h)
    const ctx = c.getContext('2d')!

    // Deep anti-glare OLED black substrate + subtle micro-grid
    ctx.fillStyle = '#040609'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(38, 54, 74, 0.18)'
    ctx.lineWidth = 1
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }

    const panelBox = (x: number, y: number, bw: number, bh: number, title: string, accent = '#00d4ff') => {
      ctx.fillStyle = 'rgba(12, 17, 25, 0.92)'
      ctx.fillRect(x, y, bw, bh)
      ctx.strokeStyle = 'rgba(72, 96, 128, 0.42)'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, bw, bh)
      ctx.fillStyle = accent
      ctx.fillRect(x, y, bw, 4)
      ctx.fillStyle = '#7d93ad'
      ctx.font = 'bold 18px "Arial Narrow", Arial, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(title, x + 12, y + 24)
    }

    if (kind === 'cluster') {
      // Top FIA MoTeC C187 RPM Bar Graph (0..8500 RPM with redline zone)
      ctx.fillStyle = '#0a0f16'
      ctx.fillRect(24, 18, w - 48, 68)
      ctx.strokeStyle = '#1e2b3c'
      ctx.lineWidth = 2
      ctx.strokeRect(24, 18, w - 48, 68)

      const segs = 54
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1)
        const col = t < 0.58 ? '#00e5a3' : t < 0.78 ? '#ffb800' : '#ff2438'
        ctx.fillStyle = col
        ctx.globalAlpha = i < 45 ? 0.96 : 0.16
        const sx = 34 + i * ((w - 68) / segs)
        const sh = 28 + Math.pow(t, 1.2) * 24
        ctx.fillRect(sx, 76 - sh, (w - 68) / segs - 4, sh)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = '#6c829c'
      ctx.font = 'bold 15px monospace'
      for (let r = 1; r <= 8; r++) {
        ctx.textAlign = 'center'
        ctx.fillText(String(r), 34 + (r / 8.5) * (w - 68), 104)
      }

      // Center Giant Gear Indicator Block
      ctx.fillStyle = '#0d141e'
      ctx.fillRect(w / 2 - 92, 114, 184, 212)
      ctx.strokeStyle = '#00d4ff'
      ctx.lineWidth = 3
      ctx.strokeRect(w / 2 - 92, 114, 184, 212)
      ctx.fillStyle = '#7d93ad'
      ctx.font = 'bold 18px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('GEAR', w / 2, 140)
      ctx.fillStyle = '#ffffff'
      ctx.font = '900 162px "Arial Black", Impact, sans-serif'
      ctx.fillText('4', w / 2, 286)
      ctx.fillStyle = '#00e5a3'
      ctx.fillRect(w / 2 - 64, 306, 128, 8)

      // Left Column: Speed, Boost & Brake Bias
      panelBox(24, 114, w / 2 - 132, 108, 'GROUND SPEED', '#00e5a3')
      ctx.fillStyle = '#f4f8ff'
      ctx.font = '900 72px "Arial Black", Arial, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText('164', w / 2 - 190, 202)
      ctx.fillStyle = '#00e5a3'
      ctx.font = 'bold 22px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('KM/H', w / 2 - 180, 198)

      panelBox(24, 234, w / 2 - 132, 92, 'TURBO / ALS BOOST', '#ffb800')
      ctx.fillStyle = '#ffb800'
      ctx.font = 'bold 44px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('2.08', 40, 304)
      ctx.fillStyle = '#93a8c2'
      ctx.font = 'bold 20px monospace'
      ctx.fillText('BAR · ALS ON', 158, 302)

      // Right Column: Live RPM, Temperatures & Hybrid SOC
      panelBox(w / 2 + 108, 114, w / 2 - 132, 108, 'ENGINE RPM', '#ff2438')
      ctx.fillStyle = '#f4f8ff'
      ctx.font = 'bold 58px monospace'
      ctx.textAlign = 'right'
      ctx.fillText('7,640', w - 42, 200)

      panelBox(w / 2 + 108, 234, w / 2 - 132, 92, 'TEMPS · OIL / WTR', '#00d4ff')
      ctx.fillStyle = '#e2eefc'
      ctx.font = 'bold 30px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('96°C   88°C', w / 2 + 124, 300)
      ctx.fillStyle = '#00e5a3'
      ctx.font = 'bold 20px monospace'
      ctx.textAlign = 'right'
      ctx.fillText('OK', w - 40, 300)

      // Bottom Status Strip
      ctx.fillStyle = '#0c131d'
      ctx.fillRect(24, 342, w - 48, 58)
      ctx.strokeStyle = '#1f2e42'
      ctx.strokeRect(24, 342, w - 48, 58)
      ctx.font = 'bold 22px monospace'
      ctx.textAlign = 'left'
      ctx.fillStyle = '#00e5a3'
      ctx.fillText('MAP: STAGE 1 WRC', 42, 378)
      ctx.fillStyle = '#00d4ff'
      ctx.fillText('HYB SOC: 94%', 315, 378)
      ctx.fillStyle = '#ffb800'
      ctx.fillText('BIAS: 58.5% F', 545, 378)
      ctx.fillStyle = '#ff3b30'
      ctx.textAlign = 'right'
      ctx.fillText('ALS: BANG', w - 42, 378)
    } else if (kind === 'center') {
      // Center Angled Multi-Function ECU / AWD Torque / Tire Matrix Screen
      ctx.fillStyle = '#0b121c'
      ctx.fillRect(20, 18, w - 40, 54)
      ctx.fillStyle = '#00d4ff'
      ctx.fillRect(20, 18, 10, 54)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px Arial, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('WRC RALLY1 · CHASSIS & POWERTRAIN TELEMETRY', 46, 54)
      ctx.fillStyle = '#00e5a3'
      ctx.font = 'bold 22px monospace'
      ctx.textAlign = 'right'
      ctx.fillText('LIVE ECU · 200Hz', w - 38, 53)

      // Left: 4-Corner Tire Temp & Pressure Matrix
      panelBox(20, 90, 475, 250, '4-WHEEL TIRE TEMP / PRESSURE (BAR)', '#00e5a3')
      const tires = [
        ['FL', '84°C', '1.92', 45, 138],
        ['FR', '87°C', '1.94', 265, 138],
        ['RL', '81°C', '1.88', 45, 238],
        ['RR', '83°C', '1.89', 265, 238],
      ] as const
      for (const [lbl, tmp, bar, tx, ty] of tires) {
        ctx.fillStyle = '#121c2a'
        ctx.fillRect(tx, ty, 200, 84)
        ctx.strokeStyle = '#00e5a3'
        ctx.lineWidth = 2
        ctx.strokeRect(tx, ty, 200, 84)
        ctx.fillStyle = '#7f97b2'
        ctx.font = 'bold 20px monospace'
        ctx.textAlign = 'left'
        ctx.fillText(lbl, tx + 12, ty + 28)
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 30px monospace'
        ctx.fillText(tmp, tx + 12, ty + 68)
        ctx.fillStyle = '#00e5a3'
        ctx.textAlign = 'right'
        ctx.fillText(bar, tx + 188, ty + 68)
      }

      // Right: AWD Active Differential & Hybrid Boost Map
      panelBox(515, 90, 489, 250, 'AWD ACTIVE DIFF & BOOST CURVE', '#ffb800')
      ctx.strokeStyle = '#ffb800'
      ctx.lineWidth = 4
      ctx.beginPath()
      const pts = [0.15, 0.28, 0.52, 0.78, 0.92, 0.96, 0.94, 0.98, 0.95]
      pts.forEach((v, idx) => {
        const px = 540 + idx * 54
        const py = 308 - v * 150
        if (idx === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('SPLIT  42% F / 58% R', 540, 326)

      // Bottom: Engine Sensors Bar (replaces old blank 3-gauge box with crisp digital bars!)
      panelBox(20, 358, w - 40, 220, 'ENGINE VITALS · OIL P / FUEL P / EXHAUST EGT / BATTERY', '#ff2438')
      const bars = [
        ['OIL PRESS', '5.4 BAR', 0.78, '#00e5a3'],
        ['FUEL RAIL', '6.2 BAR', 0.84, '#00d4ff'],
        ['TURBO EGT', '910 °C', 0.88, '#ffb800'],
        ['HYB VOLT', '396 V', 0.92, '#a855f7'],
      ] as const
      bars.forEach(([nm, val, frac, col], idx) => {
        const by = 404 + idx * 40
        ctx.fillStyle = '#9bb0c9'
        ctx.font = 'bold 21px monospace'
        ctx.textAlign = 'left'
        ctx.fillText(nm, 42, by + 18)
        ctx.fillStyle = '#141e2c'
        ctx.fillRect(210, by, 540, 22)
        ctx.fillStyle = col
        ctx.fillRect(210, by, 540 * frac, 22)
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'right'
        ctx.fillText(val, w - 44, by + 18)
      })
    } else if (kind === 'telemetry') {
      // Co-Driver FIA Stage Timing & Pace-Note Rally Computer (Monit / Terratrip WRC)
      panelBox(18, 18, w - 36, 148, 'STAGE ELAPSED · SS08 COL DE TURINI', '#ffb800')
      ctx.fillStyle = '#ffffff'
      ctx.font = '900 92px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('08:42.6', 38, 138)
      ctx.fillStyle = '#00e5a3'
      ctx.font = '900 62px monospace'
      ctx.textAlign = 'right'
      ctx.fillText('-02.84s', w - 42, 134)

      panelBox(18, 184, 480, 152, 'TRIP DISTANCE', '#00d4ff')
      ctx.fillStyle = '#00d4ff'
      ctx.font = '900 76px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('14.82', 38, 298)
      ctx.fillStyle = '#93a8c2'
      ctx.font = 'bold 30px monospace'
      ctx.fillText('KM', 340, 298)

      panelBox(518, 184, w - 536, 152, 'NEXT PACE NOTE', '#ff2438')
      ctx.fillStyle = '#ffb800'
      ctx.font = '900 54px "Arial Black", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('6R CREST -> 3L', 518 + (w - 536) / 2, 292)

      panelBox(18, 352, w - 36, 110, 'FIA GPS TELEMETRY', '#00e5a3')
      ctx.fillStyle = '#e2eefc'
      ctx.font = 'bold 32px monospace'
      ctx.textAlign = 'left'
      ctx.fillText('AVG: 119.4 KM/H   ·   STAGE OK   ·   18 SAT', 38, 428)
    } else {
      ctx.fillStyle = '#0a0f16'
      ctx.fillRect(12, 12, w - 24, h - 24)
      ctx.strokeStyle = '#ff2438'
      ctx.lineWidth = 4
      ctx.strokeRect(12, 12, w - 24, h - 24)
      ctx.fillStyle = '#ff3b30'
      ctx.font = 'bold 54px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('IGN  ●  ENGINE START', w / 2, 108)
      ctx.fillStyle = '#00e5a3'
      ctx.font = 'bold 34px monospace'
      ctx.fillText('ALS · PUMP · DIFF · RAIN', w / 2, 185)
    }

    // Subtle anti-reflective glass diagonal sheen
    const g = ctx.createLinearGradient(0, 0, w * 0.6, h)
    g.addColorStop(0, 'rgba(255,255,255,0.06)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.015)')
    g.addColorStop(0.5, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    return toTex(c, { aniso: 16 })
  })
}

/** Backlit FIA WRC CAN-bus membrane keypad texture (emissiveOnly = true produces #000000 background so rubber face stays jet-black!) */
export function keypadTex(emissiveOnly = false) {
  return memo(`wrc_keypad_v2:${emissiveOnly ? 'e' : 'd'}`, () => {
    const w = 768,
      h = 512
    const c = canvas(w, h)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = emissiveOnly ? '#000000' : '#06080b'
    ctx.fillRect(0, 0, w, h)
    if (!emissiveOnly) {
      ctx.strokeStyle = '#18202c'
      ctx.lineWidth = 4
      ctx.strokeRect(8, 8, w - 16, h - 16)
    }

    const keys = [
      ['START', 'ENGINE', '#00e5a3', true],
      ['ALS', 'ANTI-LAG', '#ff3b30', true],
      ['HYB', 'BOOST', '#00d4ff', true],
      ['LAUNCH', 'MODE', '#ffb800', false],
      ['DIFF', 'MAP +', '#00d4ff', false],
      ['SPRAY', 'IC WATER', '#00e5a3', false],
      ['RAIN', 'FIA LED', '#ff3b30', true],
      ['PUMP', 'FUEL 1/2', '#ffb800', true],
      ['WIPER', 'STAGE', '#9ab0c8', false],
      ['FAN', 'RAD OVR', '#9ab0c8', false],
      ['STAGE', 'LOGGING', '#00e5a3', true],
      ['RADIO', 'PELTOR', '#00d4ff', false],
    ] as const

    const cols = 4,
      rows = 3
    const padX = 26,
      padY = 26
    const cellW = (w - padX * 2) / cols
    const cellH = (h - padY * 2) / rows

    keys.forEach(([top, sub, col, active], idx) => {
      const gx = idx % cols
      const gy = Math.floor(idx / cols)
      const x = padX + gx * cellW + 8
      const y = padY + gy * cellH + 8
      const bw = cellW - 16
      const bh = cellH - 16

      if (!emissiveOnly) {
        ctx.fillStyle = active ? '#0b1119' : '#080b10'
        ctx.fillRect(x, y, bw, bh)
      }
      ctx.strokeStyle = active ? col : emissiveOnly ? '#142030' : '#243040'
      ctx.lineWidth = active ? 3.5 : 2
      ctx.strokeRect(x, y, bw, bh)

      // Top LED status pill
      ctx.fillStyle = active ? col : emissiveOnly ? '#081018' : '#1b2430'
      ctx.fillRect(x + bw / 2 - 22, y + 12, 44, 7)

      ctx.fillStyle = active ? '#ffffff' : emissiveOnly ? '#6e8299' : '#b8c7d9'
      ctx.font = '900 28px "Arial Black", Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(top, x + bw / 2, y + 66)

      ctx.fillStyle = col
      ctx.font = 'bold 17px monospace'
      ctx.fillText(sub, x + bw / 2, y + 98)
    })

    return toTex(c, { aniso: 16 })
  })
}

/** red/yellow label for extinguisher, sticker etc. */
export function labelTex(lines: string[], bg = '#f2f0e8', fg = '#c0141c') {
  const c = canvas(256, 256)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = fg
  ctx.fillRect(0, 0, 256, 54)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 34px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(lines[0], 128, 40)
  ctx.fillStyle = '#222'
  ctx.font = '24px Arial'
  lines.slice(1).forEach((l, i) => ctx.fillText(l, 128, 96 + i * 34))
  return toTex(c)
}

export function groundTex(kind: 'gravel' | 'asphalt' | 'forest' | 'concrete' | 'studio' | 'sand', repeat = 14) {
  return memo('ground' + kind + repeat, () => {
    const s = 1024
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    const base = { gravel: [128, 112, 92], asphalt: [58, 59, 62], forest: [70, 58, 40], concrete: [118, 119, 120], studio: [190, 192, 195], sand: [206, 160, 104] }[kind]
    ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`
    ctx.fillRect(0, 0, s, s)
    const f = noiseField(256, 8, 5)
    const img = ctx.getImageData(0, 0, s, s)
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const n = f[(y >> 2) * 256 + (x >> 2)] - 0.5
        const sp = (rnd() - 0.5) * (kind === 'gravel' ? 60 : kind === 'studio' ? 4 : kind === 'sand' ? 14 : 26)
        const k = (y * s + x) * 4
        const m = kind === 'studio' ? 40 : 90
        img.data[k] = base[0] + n * m + sp
        img.data[k + 1] = base[1] + n * m + sp
        img.data[k + 2] = base[2] + n * m * 0.9 + sp
      }
    ctx.putImageData(img, 0, 0)
    if (kind === 'gravel' || kind === 'forest') {
      for (let i = 0; i < 2600; i++) {
        const v = 70 + rnd() * 120
        ctx.fillStyle = `rgba(${v},${v * 0.92},${v * 0.8},0.55)`
        ctx.beginPath()
        ctx.ellipse(rnd() * s, rnd() * s, 1 + rnd() * 3.5, 1 + rnd() * 2.5, rnd() * 3, 0, 7)
        ctx.fill()
      }
    }
    if (kind === 'sand') {
      // wind ripples
      for (let i = 0; i < 90; i++) {
        const y0 = rnd() * s
        const amp = 3 + rnd() * 7
        const ph = rnd() * 6
        ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,226,170,0.16)' : 'rgba(110,70,34,0.15)'
        ctx.lineWidth = 1 + rnd() * 2.2
        ctx.beginPath()
        for (let x = 0; x <= s; x += 16) {
          const y = y0 + Math.sin(x * 0.012 + ph) * amp
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }
    return toTex(c, { repeat: [repeat, repeat], aniso: 16 })
  })
}

// ---------------------------------------------------------------------------
// Real PBR image maps (CC0, ambientCG) — shared decoded image AND shared GPU texture per (url, srgb, repeat, aniso)
const imgCache = new Map<string, HTMLImageElement>()
export function imgTex(url: string, o: { srgb?: boolean; repeat?: [number, number]; aniso?: number; noCache?: boolean } = {}) {
  const srgb = Boolean(o.srgb)
  const r = o.repeat ?? [1, 1]
  const aniso = o.aniso ?? 8
  const key = `img|${url}|${srgb ? 1 : 0}|${r[0]}|${r[1]}|${aniso}`
  if (!o.noCache) {
    const hit = cache.get(key)
    if (hit) return hit
  }
  const t = new THREE.Texture()
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(r[0], r[1])
  t.anisotropy = aniso
  if (!o.noCache) cache.set(key, t)

  let img = imgCache.get(url)
  if (!img) {
    img = new Image()
    img.decoding = 'async'
    img.src = url
    imgCache.set(url, img)
  }
  const apply = () => {
    t.image = img!
    t.needsUpdate = true
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rally:texload'))
    }
  }
  if (img.complete && img.naturalWidth) {
    t.image = img
    t.needsUpdate = true
  } else {
    img.addEventListener('load', apply, { once: true })
  }
  return t
}

// ======================================================================
// Leather / perforated leather / protective film / glass stickers
// ======================================================================

/** pebbled automotive leather grain. asBump=false -> albedo with subtle tonal variation, true -> height map */
export function leatherTex(repeat: [number, number] = [8, 2], asBump = false, tone = '#17171a') {
  return memo(`leather${repeat}${asBump}${tone}`, () => {
    const w = 512
    const h = 256
    const c = canvas(w, h)
    const g = c.getContext('2d')!
    g.fillStyle = asBump ? '#808080' : tone
    g.fillRect(0, 0, w, h)
    // pebbles: voronoi-like cells approximated by soft dark rings on a jittered grid
    const cell = 9
    for (let gy = -1; gy <= h / cell + 1; gy++) {
      for (let gx = -1; gx <= w / cell + 1; gx++) {
        const jx = gx * cell + (gy % 2) * cell * 0.5 + (rnd() - 0.5) * cell * 0.5
        const jy = gy * cell + (rnd() - 0.5) * cell * 0.5
        const r = cell * (0.46 + rnd() * 0.16)
        for (const [ox, oy] of [[0, 0], [-w, 0], [w, 0], [0, -h], [0, h]]) {
          const cx = jx + ox
          const cy = jy + oy
          if (cx < -r || cx > w + r || cy < -r || cy > h + r) continue
          const gr = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r)
          if (asBump) {
            gr.addColorStop(0, 'rgba(200,200,200,0.9)')
            gr.addColorStop(0.75, 'rgba(120,120,120,0.9)')
            gr.addColorStop(1, 'rgba(24,24,24,0.95)')
          } else {
            gr.addColorStop(0, 'rgba(255,255,255,0.05)')
            gr.addColorStop(0.8, 'rgba(0,0,0,0)')
            gr.addColorStop(1, 'rgba(0,0,0,0.42)')
          }
          g.fillStyle = gr
          g.beginPath()
          g.arc(cx, cy, r, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    return toTex(c, { srgb: !asBump, repeat, aniso: 16 })
  })
}

/** perforated leather insert (round holes in staggered grid) */
export function perforatedTex(repeat: [number, number] = [8, 1], asBump = false) {
  return memo(`perf${repeat}${asBump}`, () => {
    const w = 512
    const h = 128
    const c = canvas(w, h)
    const g = c.getContext('2d')!
    g.fillStyle = asBump ? '#9a9a9a' : '#1a1a1d'
    g.fillRect(0, 0, w, h)
    const step = 10
    for (let y = 0; y < h / step + 1; y++) {
      for (let x = 0; x < w / step + 1; x++) {
        const px = x * step + (y % 2) * step * 0.5
        const py = y * step
        g.fillStyle = asBump ? '#000' : '#020203'
        g.beginPath()
        g.arc(px, py, 2.4, 0, Math.PI * 2)
        g.fill()
      }
    }
    return toTex(c, { srgb: !asBump, repeat, aniso: 16 })
  })
}

/** shrink-wrap protective plastic film for steering wheels: faint haze, creases and printed lettering along the rim */
export function wrapFilmTex(text: string, accent = '#1b5be0') {
  return memo(`wrapfilm${text}${accent}`, () => {
    const w = 2048
    const h = 256
    const c = canvas(w, h)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, w, h)
    g.fillStyle = 'rgba(235,242,250,0.10)'
    g.fillRect(0, 0, w, h)
    // glossy streaks / creases
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w
      const y = rnd() * h
      const len = 30 + rnd() * 160
      const a = (rnd() - 0.5) * 0.9
      g.strokeStyle = `rgba(255,255,255,${0.06 + rnd() * 0.12})`
      g.lineWidth = 1 + rnd() * 2.2
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * 0.25)
      g.stroke()
    }
    // two printed bands (visible both from driver side and top)
    for (const by of [h * 0.28, h * 0.78]) {
      g.save()
      g.translate(0, by)
      // film brand strip
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.fillRect(0, -26, w, 52)
      g.fillStyle = accent
      g.fillRect(0, -26, w, 7)
      g.fillRect(0, 19, w, 7)
      g.font = '900 36px "Arial Black", Arial, sans-serif'
      g.textBaseline = 'middle'
      g.textAlign = 'left'
      const unit = `${text.toUpperCase()}   ★   `
      const uw = g.measureText(unit).width
      const reps = Math.max(1, Math.round(w / Math.max(uw, 200)))
      const fit = w / (uw * reps)
      g.scale(fit, 1)
      for (let k = 0; k < reps; k++) {
        g.fillStyle = k % 2 ? '#111317' : accent
        g.fillText(unit, k * uw, 2)
      }
      g.restore()
    }
    const t = toTex(c, { repeat: [1, 1] })
    t.wrapS = THREE.RepeatWrapping
    return t
  })
}

/** wrinkle normal-ish bump for the plastic film (soft wide noise) */
export function filmWrinkleTex() {
  return noiseTex('filmwr', 256, 6, 3, 60, 200, [10, 1])
}

export interface GlassDecalOpts {
  /** physical size in metres (for aspect ratio) */
  w: number
  h: number
  kind: 'sunstrip' | 'names' | 'number' | 'rearstrip'
  name: string
  number: string
  sponsors: string[]
  colors: { base: string; dark: string; a1: string; a2: string; a3: string }
  crew: [string, string]
  flip?: boolean
}

function flagBars(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cols: string[]) {
  const bw = w / cols.length
  cols.forEach((col, i) => {
    g.fillStyle = col
    g.fillRect(x + i * bw, y, bw + 0.5, h)
  })
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.lineWidth = 1
  g.strokeRect(x, y, w, h)
}

/** printed vinyl for windows: windshield sunstrip, crew names, car number */
export function glassDecalTex(o: GlassDecalOpts) {
  const key = `gdecal${o.kind}${o.name}${o.number}${o.crew.join('|')}${o.colors.a1}${o.colors.a2}${o.colors.dark}${Math.round(o.w * 100)}x${Math.round(o.h * 100)}`
  return memo(key, () => {
    const cw = 1024
    const ch = Math.max(96, Math.min(512, Math.round((cw * o.h) / Math.max(o.w, 0.05))))
    const c = canvas(cw, ch)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, cw, ch)
    const cols = [o.colors.a1, '#ffffff', o.colors.a2]
    if (o.kind === 'sunstrip' || o.kind === 'rearstrip') {
      // solid die-cut vinyl band: gradient dark base, tricolour stripes and big italic team name
      const gr = g.createLinearGradient(0, 0, 0, ch)
      gr.addColorStop(0, o.colors.dark)
      gr.addColorStop(0.7, '#0a0c12')
      gr.addColorStop(1, o.colors.a2 === '#ffffff' ? '#111' : o.colors.dark)
      g.fillStyle = gr
      g.fillRect(0, 0, cw, ch)
      // stripes along the lower edge
      const sh = Math.max(4, ch * 0.05)
      g.fillStyle = o.colors.a1
      g.fillRect(0, ch - sh * 3.2, cw, sh)
      g.fillStyle = '#ffffff'
      g.fillRect(0, ch - sh * 2.0, cw, sh * 0.7)
      g.fillStyle = o.colors.a2
      g.fillRect(0, ch - sh * 1.0, cw, sh)
      // diagonal accent wedges
      g.fillStyle = o.colors.a1
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(cw * 0.14, 0)
      g.lineTo(cw * 0.085, ch)
      g.lineTo(0, ch)
      g.fill()
      g.beginPath()
      g.moveTo(cw, 0)
      g.lineTo(cw * 0.86, 0)
      g.lineTo(cw * 0.915, ch)
      g.lineTo(cw, ch)
      g.fill()
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const fs = Math.round(ch * 0.46)
      g.font = `italic 900 ${fs}px "Arial Black", Impact, Arial, sans-serif`
      let label = o.name.toUpperCase()
      while (g.measureText(label).width > cw * 0.64 && label.length > 4) label = label.slice(0, -1)
      g.fillStyle = 'rgba(0,0,0,0.55)'
      g.fillText(label, cw * 0.5 + 3, ch * 0.4 + 3)
      g.fillStyle = '#ffffff'
      g.fillText(label, cw * 0.5, ch * 0.4)
      g.font = `800 ${Math.round(ch * 0.15)}px Arial, sans-serif`
      g.fillStyle = '#e9edf3'
      g.fillText(o.sponsors.slice(0, 3).join('   ·   ').toUpperCase(), cw * 0.5, ch * 0.7)
      // flags + number plates at the wedge ends
      flagBars(g, cw * 0.17, ch * 0.28, cw * 0.05, ch * 0.2, cols)
      flagBars(g, cw * 0.78, ch * 0.28, cw * 0.05, ch * 0.2, cols)
      g.font = `italic 900 ${Math.round(ch * 0.3)}px "Arial Black", Arial, sans-serif`
      g.fillStyle = o.colors.a3
      g.fillText(o.number, cw * 0.075, ch * 0.45)
      g.fillText(o.number, cw * 0.925, ch * 0.45)
    } else if (o.kind === 'names') {
      // white vinyl crew names with a mini flag, like WRC side windows
      g.textBaseline = 'middle'
      g.textAlign = 'left'
      const fs = Math.round(ch * 0.3)
      g.font = `italic 900 ${fs}px "Arial Black", Arial, sans-serif`
      const rows = [o.crew[0], o.crew[1]]
      rows.forEach((n, i) => {
        const y = ch * (0.3 + i * 0.42)
        const label = n.toUpperCase()
        let tw = g.measureText(label).width
        const maxW = cw * 0.76
        const sc = Math.min(1, maxW / tw)
        g.save()
        g.translate(cw * 0.2, y)
        g.scale(sc, 1)
        g.fillStyle = 'rgba(0,0,0,0.5)'
        g.fillText(label, 3, 3)
        g.fillStyle = '#ffffff'
        g.fillText(label, 0, 0)
        g.restore()
        tw *= sc
        flagBars(g, cw * 0.06, y - ch * 0.09, cw * 0.1, ch * 0.18, i === 0 ? cols : [o.colors.a2, '#ffffff', o.colors.a1])
      })
    } else {
      // big italic racing number in accent colour with dark outline
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const fs = Math.round(ch * 0.9)
      g.font = `italic 900 ${fs}px "Arial Black", Impact, Arial, sans-serif`
      g.lineWidth = Math.max(6, ch * 0.05)
      g.strokeStyle = 'rgba(0,0,0,0.7)'
      g.lineJoin = 'round'
      g.strokeText(o.number, cw * 0.5, ch * 0.54)
      g.fillStyle = o.colors.a3
      g.fillText(o.number, cw * 0.5, ch * 0.54)
    }
    return toTex(c, { aniso: 16 })
  })
}

/**
 * Scuffed-trim roughness map (tileable, greyscale): soft blotches + random hairline scratches and rubbing marks.
 * Light = rougher (scratched / sanded), so satin & gloss black plastics pick up believable worn highlights.
 */
export function scuffTex(repeat: [number, number] = [1, 1], density = 1, key = 'scuff') {
  return memo(`scuff:${key}:${repeat}:${density}`, () => {
    const S = 1024
    const c = canvas(S, S)
    const g = c.getContext('2d')!
    const f = noiseField(S / 2, 6, 4)
    const img = g.createImageData(S, S)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const v = f[(y >> 1) * (S / 2) + (x >> 1)]
        const k = 150 + Math.round(v * 46)
        const i = (y * S + x) * 4
        img.data[i] = img.data[i + 1] = img.data[i + 2] = k
        img.data[i + 3] = 255
      }
    g.putImageData(img, 0, 0)
    g.lineCap = 'round'
    const wrapLine = (x0: number, y0: number, x1: number, y1: number, w: number, a: number) => {
      g.strokeStyle = `rgba(255,255,255,${a})`
      g.lineWidth = w
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          g.beginPath()
          g.moveTo(x0 + ox, y0 + oy)
          g.lineTo(x1 + ox, y1 + oy)
          g.stroke()
        }
    }
    const n = Math.round(260 * density)
    for (let i = 0; i < n; i++) {
      const x = rnd() * S,
        y = rnd() * S
      const a = rnd() * Math.PI
      const l = 10 + Math.pow(rnd(), 2) * 150
      wrapLine(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.6 + rnd() * 1.3, 0.25 + rnd() * 0.6)
    }
    // broader rubbing smears
    for (let i = 0; i < Math.round(26 * density); i++) {
      const x = rnd() * S,
        y = rnd() * S
      const a = rnd() * Math.PI
      const l = 60 + rnd() * 200
      wrapLine(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 4 + rnd() * 9, 0.05 + rnd() * 0.08)
    }
    return toTex(c, { srgb: false, repeat, aniso: 8 })
  })
}
