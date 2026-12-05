import * as THREE from 'three'
import { canvas, rnd, toTex } from './tex'
import type { LiveryTextures } from './materials'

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

export function paintLivery(l: Livery, c: LiveryCtx): LiveryTextures {
  const xmin = -c.L / 2 - 0.15
  const range = c.L + 0.3
  // ---------------- SIDE -----------------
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
  const f = c.L / 2
  const r = -c.L / 2
  const b = c.beltY
  const txt = (s: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'center', ital = true, stroke?: string) => {
    g.save()
    g.translate(px(x), py(y))
    g.font = `${ital ? 'italic ' : ''}900 ${size * ppm}px "Arial Black", Impact, Arial, sans-serif`
    g.textAlign = align
    g.textBaseline = 'middle'
    if (stroke) {
      g.lineWidth = size * ppm * 0.09
      g.strokeStyle = stroke
      g.strokeText(s, 0, 0)
    }
    g.fillStyle = col
    g.fillText(s, 0, 0)
    g.restore()
  }

  switch (l.pattern) {
    case 0: // angular blue/white GR-like
      poly([[r, 0], [r + 1.5, 0], [r + 2.7, 0.62], [r + 2.1, b + 0.2], [r, b + 0.2]], l.a1)
      poly([[r + 1.4, 0], [r + 3.2, 0], [r + 3.9, 0.55], [r + 2.8, 0.58]], l.a2)
      poly([[f - 1.4, 0.2], [f, 0.34], [f, b + 0.3], [f - 0.7, b + 0.3]], l.a1)
      poly([[f - 2.2, 0.45], [f - 1.0, 0.3], [f - 0.4, 0.8], [f - 1.5, 0.8]], l.a2)
      break
    case 1: // twin stripes + dark skirts
      poly([[r, b - 0.02], [f, b + 0.06], [f, b + 0.16], [r, b + 0.08]], l.a1)
      poly([[r, b - 0.14], [f, b - 0.07], [f, b - 0.03], [r, b - 0.1]], l.a2)
      poly([[r, 0], [f, 0], [f, 0.34], [r, 0.34]], l.dark)
      break
    case 2: // fade shards
      for (let i = 0; i < 16; i++) {
        const x0 = r + (i / 16) * c.L * 0.95
        poly([[x0, 0.2], [x0 + 0.5, 0.2], [x0 + 0.9, b + 0.3], [x0 + 0.35, b + 0.3]], i % 2 ? l.a1 : l.a2)
      }
      poly([[r, 0], [f, 0], [f, 0.3], [r, 0.3]], l.dark)
      break
    case 3: // split diagonal two-tone
      poly([[r, 0], [f, 0], [f, 0.55], [r, 0.9]], l.dark)
      poly([[r, 0.9], [f, 0.55], [f, 0.62], [r, 0.97]], l.a1)
      poly([[r + 0.6, 0.97], [r + 1.1, 0.97], [r + 0.5, 1.15], [r, 1.15]], l.a2)
      break
    case 4: // 90s horizontal tri-stripe
      poly([[r, 0.52], [f, 0.52], [f, 0.66], [r, 0.66]], l.a1)
      poly([[r, 0.7], [f, 0.7], [f, 0.78], [r, 0.78]], l.a2)
      poly([[r, 0.82], [f, 0.82], [f, 0.9], [r, 0.9]], l.a3)
      poly([[r, 0], [f, 0], [f, 0.38], [r, 0.38]], l.dark)
      break
    case 5: // neon geometry on black
      poly([[r, 0.3], [r + 1.8, 0.3], [r + 2.8, b + 0.25], [r, b + 0.25]], l.a1)
      poly([[f - 1.2, 0.3], [f, 0.3], [f, 1.2], [f - 0.6, 1.2]], l.a1)
      poly([[r + 1.9, 0.3], [r + 2.3, 0.3], [r + 3.3, b + 0.25], [r + 2.9, b + 0.25]], l.a2)
      for (let i = 0; i < 9; i++) poly([[f - 3 + i * 0.22, 0.12], [f - 2.9 + i * 0.22, 0.12], [f - 2.6 + i * 0.22, 0.34], [f - 2.7 + i * 0.22, 0.34]], l.a2)
      break
    case 6: // dirt camo bands
      for (let i = 0; i < 26; i++) {
        const x0 = r + rnd() * c.L
        const y0 = 0.25 + rnd() * 0.6
        poly([[x0, y0], [x0 + 0.5 + rnd() * 0.7, y0 + 0.1], [x0 + 0.4 + rnd() * 0.5, y0 + 0.28 + rnd() * 0.2], [x0 - 0.1, y0 + 0.2]], l.dark)
      }
      poly([[r, 0], [f, 0], [f, 0.3], [r, 0.3]], l.dark)
      poly([[r, b - 0.12], [f, b - 0.12], [f, b - 0.02], [r, b - 0.02]], l.a1)
      break
    case 7: // tarmac slashes
      poly([[r, 0], [f, 0], [f, 0.3], [r, 0.3]], l.dark)
      for (let i = 0; i < 5; i++) poly([[r + 0.6 + i * 0.95, 0.3], [r + 0.95 + i * 0.95, 0.3], [r + 1.7 + i * 0.95, b + 0.12], [r + 1.35 + i * 0.95, b + 0.12]], i % 2 ? l.a2 : l.a1)
      break
    case 8: // mountain vertical bands + snow-white lower
      poly([[r, 0], [f, 0], [f, 0.34], [r, 0.34]], l.a3)
      for (let i = 0; i < 7; i++) poly([[r + i * 0.7, 0.34], [r + i * 0.7 + 0.28, 0.34], [r + i * 0.7 + 0.66, b + 0.2], [r + i * 0.7 + 0.38, b + 0.2]], l.a1)
      poly([[r, b + 0.12], [f, b + 0.12], [f, b + 0.2], [r, b + 0.2]], l.a2)
      break
    default: // prototype gradient flame
      poly([[r, 0.1], [r + 2.5, 0.1], [r + 1.6, b + 0.4], [r, b + 0.5]], l.a1)
      poly([[r, 0.1], [r + 1.7, 0.1], [r + 0.9, b + 0.32], [r, b + 0.4]], l.a2)
      poly([[f - 1.8, 0.1], [f, 0.1], [f, 0.9], [f - 0.9, 0.55]], l.a1)
      poly([[r + 1.8, 0.0], [f, 0.0], [f, 0.2], [r + 1.4, 0.2]], l.dark)
  }

  // number roundel + sponsors
  const nx = c.doorX
  const ny = b - 0.26
  g.fillStyle = '#f5f5f0'
  g.beginPath()
  g.arc(px(nx), py(ny), 0.2 * ppm, 0, 7)
  g.fill()
  g.lineWidth = 0.012 * ppm
  g.strokeStyle = '#0c0c0c'
  g.stroke()
  txt(l.number, nx, ny - 0.005, 0.24, '#0c0c0c', 'center', false)
  const dark = l.base.toLowerCase() === '#f4f4f1' || l.base.toLowerCase() === '#ffffff' || l.base === '#e9ebef'
  const tc = dark ? '#101216' : '#f3f3ef'
  txt(l.sponsors[0], nx + 0.62, ny + 0.03, 0.15, tc, 'left')
  txt(l.sponsors[1], r + 1.15, b - 0.15, 0.12, tc, 'left')
  txt(l.sponsors[2], f - 0.75, b - 0.22, 0.08, tc, 'center')
  txt(l.name, nx - 0.85, 0.46, 0.05, '#e8e8e8', 'center', false)
  g.fillStyle = 'rgba(0,0,0,0.18)'
  g.fillRect(px(r), py(0.05), (f - r) * ppm, 0.05 * ppm)
  // number on rear quarter
  txt(l.number, r + 0.5, b - 0.05, 0.2, tc, 'center', true)
  // sponsor stickers
  const stickers = ['#e8142a', '#1d6bd8', '#f2c200', '#22a05a', '#111']
  for (let i = 0; i < 7; i++) {
    const sx = r + 0.9 + i * ((c.L - 1.8) / 7)
    g.fillStyle = stickers[i % stickers.length]
    g.fillRect(px(sx), py(0.5), 0.2 * ppm, 0.07 * ppm)
    txt(l.sponsors[(i + 1) % l.sponsors.length].split(' ')[0], sx + 0.1, 0.465, 0.04, '#fff', 'center', false)
  }
  // paint microscratches
  for (let i = 0; i < 140; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.02 + rnd() * 0.05})`
    g.lineWidth = 1 + rnd()
    const x = rnd() * W,
      y = rnd() * HP
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (rnd() - 0.5) * 150, y + (rnd() - 0.5) * 30)
    g.stroke()
  }

  // ---------------- TOP ------------------
  const TW = 2048,
    TH = 1024
  const top = canvas(TW, TH)
  const t = top.getContext('2d')!
  const tpm = TW / range
  const tx = (x: number) => (x - xmin) * tpm
  const tz = (z: number) => ((z + ZR) / (2 * ZR)) * TH
  t.fillStyle = l.base
  t.fillRect(0, 0, TW, TH)
  const tpoly = (pts: [number, number][], col: string) => {
    t.fillStyle = col
    t.beginPath()
    pts.forEach(([x, z], i) => (i ? t.lineTo(tx(x), tz(z)) : t.moveTo(tx(x), tz(z))))
    t.closePath()
    t.fill()
  }
  const stripeA = [0, 1, 2, 4, 7, 9].includes(l.pattern)
  if (stripeA) {
    tpoly([[r, -0.3], [f, -0.3], [f, 0.3], [r, 0.3]], l.a1)
    tpoly([[r, -0.36], [f, -0.36], [f, -0.31], [r, -0.31]], l.a2)
    tpoly([[r, 0.31], [f, 0.31], [f, 0.36], [r, 0.36]], l.a2)
  }
  if (l.pattern === 3 || l.pattern === 5) tpoly([[r, -ZR], [r + c.L * 0.5, -ZR], [r + c.L * 0.3, ZR], [r, ZR]], l.dark)
  if (l.pattern === 6 || l.pattern === 8) for (let i = 0; i < 18; i++) tpoly([[r + rnd() * c.L, -1 + rnd() * 2], [r + rnd() * c.L, -1 + rnd() * 2], [r + rnd() * c.L, -1 + rnd() * 2]], l.pattern === 6 ? l.dark : l.a1)
  // anti-glare matt hood panel
  tpoly([[f - 1.25, -0.8], [f - 0.15, -0.72], [f - 0.15, 0.72], [f - 1.25, 0.8]], '#111214')
  t.fillStyle = '#f5f5f0'
  t.beginPath()
  t.arc(tx(0.15), tz(0), 0.26 * tpm, 0, 7)
  t.fill()
  t.fillStyle = '#0c0c0c'
  t.font = `900 ${0.3 * tpm}px "Arial Black", Arial`
  t.textAlign = 'center'
  t.textBaseline = 'middle'
  t.fillText(l.number, tx(0.15), tz(0.02))
  t.fillStyle = '#ddd'
  t.font = `900 ${0.1 * tpm}px "Arial Black", Arial`
  t.fillText(l.sponsors[0], tx(f - 0.7), tz(0))

  // ---------------- FRONT / REAR ------------------
  const FW = 2048,
    FH = 1024
  const front = canvas(FW, FH)
  const fc = front.getContext('2d')!
  const fz = (z: number) => ((z + ZR) / (2 * ZR)) * FW
  const fy = (y: number) => FH - (y / H) * FH
  fc.fillStyle = l.base
  fc.fillRect(0, 0, FW, FH)
  const fpoly = (pts: [number, number][], col: string) => {
    fc.fillStyle = col
    fc.beginPath()
    pts.forEach(([z, y], i) => (i ? fc.lineTo(fz(z), fy(y)) : fc.moveTo(fz(z), fy(y))))
    fc.closePath()
    fc.fill()
  }
  fpoly([[-ZR, 0], [ZR, 0], [ZR, 0.24], [-ZR, 0.24]], l.dark)
  if (stripeA) {
    fpoly([[-0.3, 0.3], [0.3, 0.3], [0.3, 1.4], [-0.3, 1.4]], l.a1)
  }
  fpoly([[-ZR, 0.24], [ZR, 0.24], [ZR, 0.3], [-ZR, 0.3]], l.a2)
  fpoly([[-0.9, 0.52], [-0.5, 0.58], [0.5, 0.58], [0.9, 0.52], [0.9, 0.46], [-0.9, 0.46]], l.a1)
  fc.fillStyle = '#e8e8e8'
  fc.font = `900 ${0.07 * (FW / (2 * ZR))}px "Arial Black", Arial`
  fc.textAlign = 'center'
  fc.fillText(l.sponsors[1], fz(0), fy(0.12))

  const mk = (cv: HTMLCanvasElement) => toTex(cv, { aniso: 16 })
  return { side: mk(side), top: mk(top), front: mk(front), box: new THREE.Vector4(xmin, range, H, ZR) }
}
