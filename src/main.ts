import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/jersey-20/latin-400.css'
import './style.css'
import { DT, type Rule } from './sim/sim.ts'
import { level } from './sim/demand.ts'
import { PANELS, type Panel } from './panels.ts'
import { SCENE, View, toScene } from './view.ts'
import type { Frame } from './frame.ts'
import type { Ask } from './worker.ts'

const PEAK = 60 // slider position of the busiest measured hour
const FIRST = 4, BUSIEST = 8, TOP = 2.5
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const slider = $<HTMLInputElement>('traffic'), controls = $('controls'), panel = $('panel'), stage = $('stage')
const traffic = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const ask = (a: Ask) => traffic.postMessage(a)
const view = new View(stage)

// ---- slider: measured hours first, then multiples of the busiest one
const number = new Intl.NumberFormat('en-GB')
function setTraffic() {
  const v = +slider.value, measured = v <= PEAK
  const hour = measured ? FIRST + (v / PEAK) * (BUSIEST - FIRST) : BUSIEST, times = measured ? 1 : 1 + ((v - PEAK) / (100 - PEAK)) * (TOP - 1)
  ask({ level: [hour, times] })
  const total = `${number.format(Math.round(level(hour, times).perHour / 50) * 50)} vehicles an hour`
  const h = Math.floor(hour), m = Math.floor(((hour - h) * 60) / 15) * 15
  const text = measured ? `${h}${m ? `:${m}` : ''} am, ${total}` : `${times.toFixed(1)} times the peak, ${total.replace("vehicles ", "")}`
  $('level').textContent = text; slider.setAttribute('aria-valuetext', text); controls.classList.toggle('beyond', !measured)
  slider.style.setProperty('--at', `${v}%`)
}
let before = +slider.value
slider.addEventListener('input', () => { if (+slider.value < before) ask({ trim: 0 }); before = +slider.value; $('was').textContent = ''; setTraffic() })
for (const r of document.querySelectorAll<HTMLInputElement>('input[name=rule]')) r.addEventListener('change', () => {
  if (r.checked) { ask({ rule: r.value as Rule }); $('was').textContent = `was ${$('r-speed').textContent} km/h` } // fair only while the traffic stays the same
})

let speed = 3 // times real speed
const pace = $<HTMLInputElement>('speed')
function setSpeed() { speed = +pace.value; $('times').textContent = `${speed}×`; pace.setAttribute('aria-valuetext', speed === 1 ? 'real speed' : `${speed} times real speed`) }
pace.addEventListener('input', setSpeed); setSpeed() // browsers may restore an earlier position on reload

// ---- the facts: one drawer, and a pin on the place it talks about
const button = $('facts'), pin = $('pin'), main = document.querySelector('main')!
let open: Panel | null = null, latest = PANELS[0]
function show(p: Panel) {
  open = latest = p
  panel.innerHTML = `<button type="button" class="close" aria-label="Close"></button><h2 tabindex="-1">${p.title}</h2>${p.text.map((t) => `<p>${t}</p>`).join('')}<h3>${p.sources.length > 1 ? 'Sources' : 'Source'}</h3><ul>${p.sources.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('')}</ul><div class="others">${PANELS.filter((o) => o !== p).map((o) => `<button type="button" data-id="${o.id}">${o.title}</button>`).join('')}</div>`
  panel.hidden = false; panel.scrollTop = 0; main.classList.add('open'); button.setAttribute('aria-expanded', 'true')
  panel.querySelector('h2')!.focus({ preventScroll: true }); layout()
}
function close() { if (!open) return; open = null; panel.hidden = true; main.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); button.focus({ preventScroll: true }); layout() }
button.addEventListener('click', () => (open ? close() : show(latest)))
panel.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button'); if (!b) return
  const next = PANELS.find((p) => p.id === b.dataset.id); if (next) show(next); else close()
})
addEventListener('keydown', (e) => { if (e.key === 'Escape') close() })

const RING = 374 // scene pixels from the top of the ring to the bottom
let fitted = ''
function layout() {
  const box = stage.getBoundingClientRect(), top = controls.getBoundingClientRect().top, corner = document.querySelector('.title')!.getBoundingClientRect()
  const free = Math.min(box.bottom, top) - box.top, size = [box.width, box.height, free, devicePixelRatio].join()
  main.style.setProperty('--bar', `${Math.max(0, box.bottom - top)}px`)
  if (size !== fitted) {
    fitted = size
    // The view rounds its scale up, which can cut the ring. If one step smaller still fills the page, ask for that.
    const step = Math.floor((free * devicePixelRatio) / RING + 0.35), cut = step * RING > free * devicePixelRatio * 1.05
    view.resize(cut && main.clientWidth * devicePixelRatio <= SCENE.w * (step - 1) ? (RING * (step - 0.4)) / devicePixelRatio : free)
  }
  pin.hidden = !open; if (!open) return
  const { angle, r } = open.at, a = (angle * Math.PI) / 180, p = toScene(r * Math.cos(a), r * Math.sin(a)), q = view.place(p.x, p.y)
  let x = Math.max(16, Math.min(box.width - 16, q.x)); const y = Math.max(34, Math.min(free - 6, q.y))
  if (corner.bottom > box.top && y < button.getBoundingClientRect().bottom - box.top + 34) x = Math.max(x, corner.right + 20)
  pin.style.left = `${Math.round(x)}px`; pin.style.top = `${Math.round(box.top - main.getBoundingClientRect().top + y)}px`
}

// ---- the clock: the worker stays a few steps ahead, the page draws in between two of them
const AHEAD = 6, steps: Frame[] = []
let asked = 0, last = 0, at = 0, shown = 0
traffic.onmessage = ({ data }: MessageEvent<Frame>) => { steps.push(data); asked-- }
function refill() { const n = AHEAD - steps.length - asked; if (n > 0) { asked += n; ask({ steps: n }) } }
function frame(now: number) {
  requestAnimationFrame(frame)
  at += (Math.min(0.1, (now - last) / 1000) * speed) / DT; last = now
  while (at >= 1 && steps.length > 1) { steps.shift(); at-- }
  at = Math.min(at, 1) // no step ready on a slow phone: the city runs slower, the picture stays smooth
  refill(); if (!steps.length) return
  view.draw(steps[0], at, now / 1000)
  if (now - shown > 400) { shown = now; const s = steps[0].stats; $('r-cars').textContent = String(s.onRing); $('r-speed').textContent = String(Math.round(s.speed)); $('r-out').textContent = String(s.out) }
}

setTraffic(); refill()
view.load(import.meta.env.BASE_URL).then(() => {
  layout(); new ResizeObserver(layout).observe(stage); new ResizeObserver(layout).observe(controls); document.fonts?.ready.then(layout)
  document.body.classList.add('ready'); last = performance.now(); requestAnimationFrame(frame)
}).catch(() => { document.querySelector('.title p')!.textContent = 'The picture did not load. Please reload the page.' })
if (location.hash === '#debug') Object.assign(window, { ask, view, steps }) // used by tools/share.mjs and the browser checks
