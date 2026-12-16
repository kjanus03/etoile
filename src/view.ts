// The fixed view of the scene. Same numbers as art/scene_math.py, which drew the background.
import { AVENUES, STOP_IN, STOP_OUT, laneIn, laneOut } from './sim/geometry.ts'
import { FIELDS, type Frame } from './frame.ts'

export const SCENE = { w: 1280, h: 800, cx: 640, cy: 420 }
const PX = 3, PY = 2.25, PZ = 2, UP = (154 * Math.PI) / 180, RIGHT = UP - Math.PI / 2
const RC = Math.cos(RIGHT), RS = Math.sin(RIGHT), UC = Math.cos(UP), US = Math.sin(UP)
export const toScene = (x: number, y: number, z = 0) => ({ x: SCENE.cx + (x * RC + y * RS) * PX, y: SCENE.cy - (x * UC + y * US) * PY - z * PZ })

const HEADINGS = 32
// Rows of art/vehicles.aseprite: body colours with the lamps off, then the same colours with the lamps on.
const SHEET = [
  { y: 0, w: 22, h: 20, colours: 6, mix: [0.3, 0.55, 0.78, 0.88, 0.96, 1], shadow: 3 },
  { y: 240, w: 12, h: 14, colours: 4, mix: [0.45, 0.6, 0.8, 1], shadow: 2 },
  { y: 352, w: 28, h: 26, colours: 4, mix: [0.6, 0.78, 0.9, 1], shadow: 5 },
  { y: 560, w: 48, h: 44, colours: 2, mix: [0.8, 1], shadow: 7 },
]

const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })
function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true })!); return c
}

export class View {
  scale = 2 // device pixels per scene pixel
  private ox = 0; private oy = 0 // scene pixel at the top left corner
  private w = 0; private h = 0
  private ground: HTMLCanvasElement; private cars: HTMLCanvasElement; private tall: HTMLCanvasElement
  private art!: { ground: HTMLImageElement; tall: HTMLImageElement; lit: HTMLCanvasElement; shade: HTMLCanvasElement; dark: HTMLCanvasElement; deep: HTMLCanvasElement; mask: Uint8Array }

  private stage: HTMLElement
  constructor(stage: HTMLElement) {
    this.stage = stage
    const [a, b, c] = stage.querySelectorAll('canvas'); this.ground = a; this.cars = b; this.tall = c
  }

  async load(base: string) {
    const [ground, tall, vehicles, shade] = await Promise.all(['ground', 'tall', 'vehicles', 'shade'].map((n) => image(`${base}art/${n}.png`)))
    const { width: w, height: h } = vehicles
    const tint = (mode: GlobalCompositeOperation, colour: string) => paint(w, h, (g) => {
      g.drawImage(vehicles, 0, 0); g.globalCompositeOperation = mode; g.fillStyle = colour; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; g.drawImage(vehicles, 0, 0)
    })
    const data = paint(SCENE.w, SCENE.h, (g) => g.drawImage(shade, 0, 0)).getContext('2d')!.getImageData(0, 0, SCENE.w, SCENE.h).data
    const mask = new Uint8Array(SCENE.w * SCENE.h); for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4] > 127 ? 1 : 0
    this.art = { ground, tall, lit: paint(w, h, (g) => g.drawImage(vehicles, 0, 0)), shade: tint('multiply', '#8f86b8'), dark: tint('source-over', '#6d6580'), deep: tint('source-over', '#544c69'), mask }
  }

  /** Fit the ring into the part of the stage that the controls leave free. */
  resize(freeHeight: number) {
    const dpr = window.devicePixelRatio || 1, box = this.stage.getBoundingClientRect()
    const dw = Math.round(box.width * dpr), dh = Math.round(box.height * dpr)
    const fit = Math.min(dw / 480, (freeHeight * dpr) / 374)
    this.scale = Math.max(1, Math.floor(fit + 0.35), Math.ceil(dw / SCENE.w), Math.ceil(dh / SCENE.h))
    const s = this.scale; this.w = Math.ceil(dw / s); this.h = Math.ceil(dh / s)
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)))
    this.ox = clamp(SCENE.cx - this.w / 2, SCENE.w - this.w)
    this.oy = clamp(SCENE.cy - 4 - (freeHeight * dpr) / s / 2, SCENE.h - this.h)
    for (const c of [this.ground, this.tall]) { c.width = this.w; c.height = this.h }
    this.cars.width = this.w * s; this.cars.height = this.h * s
    for (const c of [this.ground, this.cars, this.tall]) { c.style.width = `${(this.w * s) / dpr}px`; c.style.height = `${(this.h * s) / dpr}px` }
    this.ground.getContext('2d')!.drawImage(this.art.ground, -this.ox, -this.oy); this.tall.getContext('2d')!.drawImage(this.art.tall, -this.ox, -this.oy)
  }

  /** Scene pixels to CSS pixels on the stage. */
  place(x: number, y: number) { const k = this.scale / (window.devicePixelRatio || 1); return { x: (x - this.ox) * k, y: (y - this.oy) * k } }

  draw(frame: Frame, mix: number, seconds: number) {
    const g = this.cars.getContext('2d')!, s = this.scale, { lit, shade, dark, deep, mask } = this.art
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, this.cars.width, this.cars.height)
    const list: { x: number; y: number; h: number; type: number; tint: number; braking: boolean }[] = []
    for (let i = 0; i < frame.cars.length; i += FIELDS) {
      const [x0, y0, h0, x1, y1, h1, type, tint, brake] = frame.cars.subarray(i, i + FIELDS)
      let dh = h1 - h0; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI
      const p = toScene(x0 + (x1 - x0) * mix, y0 + (y1 - y0) * mix)
      if (p.x < this.ox - 30 || p.x > this.ox + this.w + 30 || p.y < this.oy - 30 || p.y > this.oy + this.h + 30) continue
      list.push({ x: p.x, y: p.y, h: h0 + dh * mix, type, tint, braking: brake > 0 })
    }
    list.sort((a, b) => a.y - b.y)
    const blit = (sheet: HTMLCanvasElement, q: (typeof list)[0], dx: number, dy: number) => {
      const t = SHEET[q.type], col = ((Math.round((q.h / (2 * Math.PI)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS
      const body = t.mix.findIndex((m) => q.tint <= m), row = body + (q.braking ? t.colours : 0)
      g.drawImage(sheet, col * t.w, t.y + row * t.h, t.w, t.h, Math.round((q.x - this.ox - t.w / 2 + dx) * s), Math.round((q.y - this.oy - t.h * 0.62 + dy) * s), t.w * s, t.h * s)
    }
    const inShade = list.map((q) => mask[Math.max(0, Math.min(SCENE.h - 1, Math.round(q.y))) * SCENE.w + Math.max(0, Math.min(SCENE.w - 1, Math.round(q.x)))])
    list.forEach((q, i) => { const d = SHEET[q.type].shadow; for (const k of inShade[i] ? [0.4] : [0.5, 1]) blit(inShade[i] ? deep : dark, q, -d * k, -d * k) })
    list.forEach((q, i) => blit(inShade[i] ? shade : lit, q, 0, 0))
    this.lights(g, frame.lights)
    // the flame under the arch
    const f = toScene(0, 0), flick = Math.floor(seconds * 7) % 3
    g.fillStyle = '#ffe6a0'; g.fillRect(Math.round((f.x - 1 + (flick === 1 ? 1 : 0) - this.ox) * s), Math.round((f.y - 6 - this.oy) * s), s, s)
  }

  private lights(g: CanvasRenderingContext2D, state: Uint8Array) {
    const s = this.scale, dot = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(Math.round((x - this.ox) * s), Math.round((y - this.oy) * s), w * s, h * s) }
    AVENUES.forEach((a, k) => {
      for (const side of ['in', 'out'] as const) {
        if (!(side === 'in' ? a.nIn : a.nOut)) continue
        const u = side === 'in' ? STOP_IN : STOP_OUT, w = side === 'in' ? laneIn(a, 0) + 2.6 : laneOut(a, 0) - 2.6
        const p = toScene(u * a.cos - w * a.sin, u * a.sin + w * a.cos), on = state[k * 2 + (side === 'in' ? 0 : 1)] // 1 red, 2 amber, 3 green
        const x = Math.round(p.x), y = Math.round(p.y)
        dot(x, y - 6, 1, 6, '#2b2640'); dot(x - 1, y - 10, 3, 5, '#2b2640')
        dot(x, y - (12 - on * 2), 1, 1, ['', '#ff3b30', '#ffe6a0', '#7fe08a'][on])
      }
    })
  }
}
