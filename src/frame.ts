import type { Stats } from './sim/sim.ts'

/** One step of traffic. Nine numbers per car: where it was (x, y, heading), where it is now, type, tint, braking. */
export interface Frame { cars: Float32Array<ArrayBuffer>; lights: Uint8Array; stats: Stats; time: number }
export const FIELDS = 9
