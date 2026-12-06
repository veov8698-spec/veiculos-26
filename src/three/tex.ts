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

    // Scuffs and subtle stage dust
    for (let i = 0; i < 45 * wear; i++) {
      ctx.strokeStyle = `rgba(145,142,135,${0.03 + rnd() * 0.06})`
      ctx.lineWidth = 1 + rnd() * 2
      const a = rnd() * Math.PI * 2
      const r = R * (rIn + 0.03 + rnd() * (rSpan - 0.04))
      ctx.beginPath()
      ctx.arc(cx, cx, r, a, a + rnd() * 0.22)
      ctx.stroke()
    }
    return toTex(c, { aniso: 16 })
  })
}

/** Polar transparent decal texture for lateral rim-flange motorsport lettering (OZ / Speedline WRC style) */
export function rimLipTex(accent: string, lightText: boolean) {
  return memo(`rimLip:${accent}:${lightText ? 1 : 0}`, () => {
    const S = 1024
    const c = canvas(S, S)
    const ctx = c.getContext('2d')!
    const cx = S / 2
    const R = S / 2
    ctx.clearRect(0, 0, S, S)

    const txtCol = lightText ? '#f6f8fc' : '#101216'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    // RingGeometry(rr * 0.80, rr * 0.99) maps UV radius linearly from 0.80/0.99 (~0.808) to 1.0 of R!
    const rText = R * 0.905
    ctx.font = `italic 900 ${Math.round(R * 0.066)}px "Arial Black", Impact, Arial, sans-serif`
    ctx.fillStyle = txtCol
    arcText(ctx, 'KAIRO  CORSE  ·  FORGED  WRC', cx, cx, rText, -Math.PI / 2, false)
    arcText(ctx, 'RALLY1  MAGNESIUM  SPEC', cx, cx, rText, Math.PI / 2, true)

    // Accent motorsport hash ticks at 0 and PI
    ctx.fillStyle = accent
    ctx.font = `900 ${Math.round(R * 0.062)}px "Arial Black", Arial, sans-serif`
    arcText(ctx, '///  FIA', cx, cx, rText, 0, false)
    arcText(ctx, 'WRC  ///', cx, cx, rText, Math.PI, false)

    return toTex(c, { aniso: 16 })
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

/** digital cluster / telemetry screens */
export function screenTex(kind: 'cluster' | 'telemetry' | 'switch') {
  return memo('scr' + kind, () => {
    const w = 512,
      h = kind === 'cluster' ? 200 : 256
    const c = canvas(w, h)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#05080a'
    ctx.fillRect(0, 0, w, h)
    if (kind === 'cluster') {
      for (let i = 0; i < 40; i++) {
        const t = i / 39
        ctx.fillStyle = i < 26 ? '#35e07a' : i < 33 ? '#f4c430' : '#ff3b30'
        ctx.globalAlpha = i < 31 ? 1 : 0.22
        ctx.fillRect(20 + i * 11.8, 18, 8, 26 + t * 16)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = '#e8f4ff'
      ctx.font = 'bold 118px "Arial Black", Arial'
      ctx.textAlign = 'center'
      ctx.fillText('3', w / 2, 150)
      ctx.font = 'bold 44px Arial'
      ctx.textAlign = 'left'
      ctx.fillText('142', 24, 150)
      ctx.font = '18px Arial'
      ctx.fillStyle = '#7fa0b4'
      ctx.fillText('km/h', 28, 176)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#e8f4ff'
      ctx.font = 'bold 44px Arial'
      ctx.fillText('7480', w - 24, 150)
      ctx.font = '18px Arial'
      ctx.fillStyle = '#7fa0b4'
      ctx.fillText('rpm', w - 26, 176)
      ctx.fillStyle = '#ff9f1c'
      ctx.fillRect(w / 2 - 34, 168, 68, 5)
    } else if (kind === 'telemetry') {
      ctx.fillStyle = '#ff2a1a'
      ctx.font = 'bold 120px "Courier New", monospace'
      ctx.textAlign = 'center'
      ctx.fillText('1.42', w / 2, 140)
      ctx.font = 'bold 46px monospace'
      ctx.fillText('BOOST  bar', w / 2, 200)
      ctx.fillStyle = '#ff6a50'
      ctx.font = '28px monospace'
      ctx.fillText('OIL 98C  WTR 87C  FUEL 61%', w / 2, 240)
    } else {
      ctx.fillStyle = '#ff3b30'
      ctx.font = 'bold 60px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('IGN  ●  START', w / 2, 120)
    }
    // scanline sheen
    const g = ctx.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, 'rgba(255,255,255,0.10)')
    g.addColorStop(0.45, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    return toTex(c, { aniso: 8 })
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

export function groundTex(kind: 'gravel' | 'asphalt' | 'forest' | 'concrete' | 'studio', repeat = 14) {
  return memo('ground' + kind + repeat, () => {
    const s = 1024
    const c = canvas(s, s)
    const ctx = c.getContext('2d')!
    const base = { gravel: [128, 112, 92], asphalt: [58, 59, 62], forest: [70, 58, 40], concrete: [118, 119, 120], studio: [190, 192, 195] }[kind]
    ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`
    ctx.fillRect(0, 0, s, s)
    const f = noiseField(256, 8, 5)
    const img = ctx.getImageData(0, 0, s, s)
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const n = f[(y >> 2) * 256 + (x >> 2)] - 0.5
        const sp = (rnd() - 0.5) * (kind === 'gravel' ? 60 : kind === 'studio' ? 4 : 26)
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
    return toTex(c, { repeat: [repeat, repeat], aniso: 16 })
  })
}

// ---------------------------------------------------------------------------
// Real PBR image maps (CC0, ambientCG) — shared decoded image, per-use texture settings
const imgCache = new Map<string, HTMLImageElement>()
export function imgTex(url: string, o: { srgb?: boolean; repeat?: [number, number]; aniso?: number } = {}) {
  const t = new THREE.Texture()
  t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  const r = o.repeat ?? [1, 1]
  t.repeat.set(r[0], r[1])
  t.anisotropy = o.aniso ?? 8
  let img = imgCache.get(url)
  if (!img) {
    img = new Image()
    img.src = url
    imgCache.set(url, img)
  }
  const apply = () => {
    t.image = img!
    t.needsUpdate = true
  }
  if (img.complete && img.naturalWidth) apply()
  else img.addEventListener('load', apply, { once: true })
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
