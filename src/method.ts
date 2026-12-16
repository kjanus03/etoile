import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import v from './data/validation.json' with { type: 'json' }
import video from './data/video.json' with { type: 'json' }
import sumo from './data/sumo.json' with { type: 'json' }

const $ = (id: string) => document.getElementById(id)!
const table = (id: string, head: string[], rows: (string | number)[][], numeric = 1) => {
  const cell = (tag: string, c: string | number, i: number) => `<${tag}${i >= numeric ? ' class="n"' : ''}>${c}</${tag}>`
  $(id).innerHTML = `<thead><tr>${head.map((h, i) => cell('th', h, i)).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => cell('td', c, i)).join('')}</tr>`).join('')}</tbody>`
}
const times = (s: number) => (s === 1 ? 'Today' : `×${s}`)

const { etoile: e, normal: n } = v.peak, last = v.curve[v.curve.length - 1]
$('finding').textContent = `At today’s busiest hour both work: ${e.out} cars out a minute with the Étoile rule, ${n.out} with the normal one, though the Étoile ring is fuller (${e.cars} cars against ${n.cars}) and slower (${Math.round(e.speed)} km/h against ${Math.round(n.speed)}). At ${last.scale} times that traffic the normal rule still lets out ${Math.round(last.normal.out)} a minute. The Étoile rule lets out ${Math.round(last.etoile.out)}, because cars that can’t leave block the rest.`

table('video', ['Distance from the arch', 'Video', 'Model, all cars', 'Model, from Grande Armée'], video.bands.map((b, i) => [b, `${video.clip[i]}°`, `${video.model[i]}°`, `${video.modelArmee[i]}°`]))

const tag = (p: boolean | null) => (p === null ? '<span class="tag nodata">No data</span>' : p ? '<span class="tag passed">Passed</span>' : '<span class="tag failed">Failed</span>')
table('tests', ['Test', 'Result', 'What happened'], v.tests.map((t) => [t.name, tag(t.pass), t.detail]), 9)

table('curve', ['Traffic', 'Étoile: out a minute', 'cars', 'km/h', 'Normal: out a minute', 'cars', 'km/h'], v.curve.map((c) => [times(c.scale), c.etoile.out, c.etoile.cars, c.etoile.speed, c.normal.out, c.normal.cars, c.normal.speed]))
chart()
let width = $('chart').clientWidth
addEventListener('resize', () => { if ($('chart').clientWidth !== width) { width = $('chart').clientWidth; chart() } })

const moved = (r: 'etoile' | 'normal', s: number) => sumo.rows.find((x) => x.scale === s)![r].out
const stuck = sumo.rows.find((r) => r.etoile.out < 0.2 * r.normal.out)
$('sumo-note').innerHTML = `I gave <a href="https://eclipse.dev/sumo/">SUMO</a>, a traffic simulator used by researchers, the same counts and both rules. With the normal rule it lets out ${Math.round(moved('normal', 1))} cars a minute at today’s busiest hour. With the Étoile rule ${stuck ? `it locks solid from ${Math.round(stuck.scale * 100)}% of that traffic` : `it lets out ${Math.round(moved('etoile', 1))}`}.`
table('sumo', ['Traffic', 'Étoile: out a minute', 'km/h', 'Normal: out a minute', 'km/h'], sumo.rows.map((r) => [times(r.scale), r.etoile.out, r.etoile.speed, r.normal.out, r.normal.speed]))

function chart() {
  const W = Math.max(300, Math.min(680, $('chart').clientWidth)), narrow = W < 500, H = narrow ? 260 : 330, L = 34, R = narrow ? 62 : 128, T = 24, B = 40, x0 = v.curve[0].scale, x1 = last.scale, top = 140
  const X = (s: number) => L + ((s - x0) / (x1 - x0)) * (W - L - R), Y = (o: number) => H - B - (o / top) * (H - B - T)
  const series = [['etoile', '#c8452f', 'Étoile rule'], ['normal', '#2f6db5', 'Normal roundabout']] as const, label = (n: string) => (narrow ? n.split(' ')[0] : n)
  const line = (k: 'etoile' | 'normal') => v.curve.map((c, i) => `${i ? 'L' : 'M'}${X(c.scale).toFixed(1)} ${Y(c[k].out).toFixed(1)}`).join('')
  const ticks = [1, 1.5, 2, 2.5].filter((s) => s >= x0 && s <= x1)
  $('chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart. The numbers are in the table below.">
    ${[0, 40, 80, 120].map((o) => `<line x1="${L}" x2="${W - R}" y1="${Y(o)}" y2="${Y(o)}" stroke="${o ? '#e6ddc9' : '#8b8496'}"/><text x="${L - 8}" y="${Y(o) + 4}" text-anchor="end">${o}</text>`).join('')}
    ${ticks.map((s) => `<text x="${X(s)}" y="${H - B + 20}" text-anchor="middle">${s === 1 ? 'Today' : `×${s}`}</text>`).join('')}
    <line id="cross" y1="${T}" y2="${H - B}" stroke="#5d566e" visibility="hidden"/>
    ${series.map(([k, c, name]) => `<path d="${line(k)}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/><g id="dots-${k}">${v.curve.map((p) => `<circle cx="${X(p.scale)}" cy="${Y(p[k].out)}" r="4" fill="${c}" stroke="#fbf6ea" stroke-width="2"/>`).join('')}</g><text class="name" x="${X(x1) + 10}" y="${Y(last[k].out) + 4}">${label(name)}</text>`).join('')}
  </svg><div class="tip" hidden></div>`
  const box = $('chart'), svg = box.querySelector('svg')!, tip = box.querySelector<HTMLElement>('.tip')!, cross = $('cross')
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden') }
  svg.addEventListener('pointermove', (ev) => {
    const r = svg.getBoundingClientRect(), k = r.width / W, px = (ev.clientX - r.left) / k
    const c = v.curve.reduce((a, b) => (Math.abs(X(b.scale) - px) < Math.abs(X(a.scale) - px) ? b : a))
    cross.setAttribute('x1', String(X(c.scale))); cross.setAttribute('x2', String(X(c.scale))); cross.setAttribute('visibility', 'visible')
    tip.innerHTML = `<b>${times(c.scale)}, ${c.asked} arriving a minute</b><br>Étoile rule: ${c.etoile.out} out, ${c.etoile.speed} km/h<br>Normal: ${c.normal.out} out, ${c.normal.speed} km/h`
    tip.hidden = false; tip.style.top = `${H * k * 0.42}px`; tip.style.left = `${Math.max(0, Math.min(r.width - tip.offsetWidth, X(c.scale) * k + 12))}px`
  })
  svg.addEventListener('pointerleave', hide)
}
