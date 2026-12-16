import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import { DT, type Rule } from './sim/sim.ts'
import { level } from './sim/demand.ts'
import { PANELS, type Panel } from './panels.ts'
import { View, toScene } from './view.ts'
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
slider.addEventListener('input', () => { if (+slider.value < before) ask({ trim: 0 }); before = +slider.value; setTraffic() })
for (const r of document.querySelectorAll<HTMLInputElement>('input[name=rule]')) r.addEventListener('change', () => { if (r.checked) ask({ rule: r.value as Rule }) })

let speed = 3 // times real speed
const pace = $<HTMLInputElement>('speed')
function setSpeed() { speed = +pace.value; $('times').textContent = `${speed}×`; pace.setAttribute('aria-valuetext', speed === 1 ? 'real speed' : `${speed} times real speed`) }
pace.addEventListener('input', setSpeed); setSpeed() // browsers may restore an earlier position on reload

// ---- markers and panels
const markers = PANELS.map((p, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'marker'; b.setAttribute('aria-label', `${p.title}. Open panel ${i + 1} of ${PANELS.length}`); b.setAttribute('aria-expanded', 'false')
  b.innerHTML = `<i>${i + 1}</i><span>${p.short}</span>`
  b.addEventListener('click', () => (open === p ? close() : show(p)))
  $('markers').append(b); return b
})
let open: Panel | null = null
function show(p: Panel) {
  open = p; const i = PANELS.indexOf(p)
  panel.innerHTML = `<button type="button" class="close" aria-label="Close">×</button><h2 tabindex="-1"><i>${i + 1}</i>${p.title}</h2>${p.text.map((t) => `<p>${t}</p>`).join('')}<h3>${p.sources.length > 1 ? 'Sources' : 'Source'}</h3><ul>${p.sources.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('')}</ul>`
  panel.hidden = false; panel.querySelector('button')!.addEventListener('click', close); panel.querySelector('h2')!.focus({ preventScroll: true })
  markers.forEach((m, k) => m.setAttribute('aria-expanded', String(k === i)))
}
function close() { if (!open) return; const i = PANELS.indexOf(open); open = null; panel.hidden = true; markers.forEach((m) => m.setAttribute('aria-expanded', 'false')); markers[i].focus({ preventScroll: true }) }
addEventListener('keydown', (e) => { if (e.key === 'Escape') close() })

function layout() {
  const box = stage.getBoundingClientRect(), c = controls.getBoundingClientRect(), title = document.querySelector('.title')!.getBoundingClientRect()
  const free = Math.min(box.bottom, c.top) - box.top
  view.resize(free)
  markers.forEach((m, i) => {
    const { angle, r } = PANELS[i].at, a = (angle * Math.PI) / 180, p = toScene(r * Math.cos(a), r * Math.sin(a)), q = view.place(p.x, p.y)
    const x = Math.max(26, Math.min(box.width - 26, q.x)); let y = Math.max(26, Math.min(free - 26, q.y))
    if (title.bottom > box.top && x < title.right + 24 && y < title.bottom - box.top + 24) y = title.bottom - box.top + 30
    m.style.left = `${x}px`; m.style.top = `${box.top + y}px`; m.classList.toggle('flip', x > box.width - 170)
  })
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
