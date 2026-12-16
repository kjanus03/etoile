import traffic from '../data/traffic.json' with { type: 'json' }

export const TAU = Math.PI * 2
export const LANE = 3 // m, width of an avenue lane; four of them fit the 13 m between kerbs
export const R_IN = traffic.radius.inner
export const R_OUT = traffic.radius.outer
export const SPAWN_R = 205 // m from the centre, where cars enter and leave the model
export const STOP_IN = traffic.lights.inbound
export const STOP_OUT = traffic.lights.outbound
const MEDIAN = 0.4

export interface Avenue {
  key: string; name: string; phi: number; cos: number; sin: number; nIn: number; nOut: number; statusIn: string; statusOut: string
}

export const wrap = (a: number) => ((a % TAU) + TAU) % TAU
/** Signed smallest angle, in (-π, π]. */
export const diff = (a: number) => { while (a > Math.PI) a -= TAU; while (a <= -Math.PI) a += TAU; return a }

export const AVENUES: Avenue[] = traffic.avenues.map((a) => {
  const phi = (a.angle * Math.PI) / 180
  return { key: a.key, name: a.name, phi, cos: Math.cos(phi), sin: Math.sin(phi), nIn: a.lanesIn, nOut: a.lanesOut, statusIn: a.statusIn, statusOut: a.statusOut }
})

/** Sideways distance of a lane's middle from the avenue axis. Lane 0 is the right-hand lane, next to the pavement. */
export const laneIn = (a: Avenue, lane: number) => MEDIAN + LANE * (a.nIn - 1 - lane + 0.5)
export const laneOut = (a: Avenue, lane: number) => -(MEDIAN + LANE * (a.nOut - 1 - lane + 0.5))

export interface Pose { x: number; y: number; h: number }
