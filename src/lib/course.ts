// The stretch of road for the sensor drive. Two lanes, both on the left side of the median.
import { mulberry } from './graph'
import { SPECS, type Obstacle } from './physics'
import type { Vehicle } from './types'
import { DEMO_SPOT } from './demo'
export const LOOP = 900, LEFT = -1.75, RIGHT = 1.75
/** Furthest a vehicle can sit from the centre line before a tyre meets the kerb. */
export const limit = (v: Vehicle) => 3.5 - SPECS[v].track / 2 - SPECS[v].tyre
/** One lap. Potholes sit where this vehicle's own wheels run, in both lanes: a bus has a wider track than a car. The same objects come back each lap, so lap two shows what the network has learnt. */
export function course(v: Vehicle): Obstacle[] {
  const r = mulberry(77), h = SPECS[v].track / 2, o: Obstacle[] = [{ id: 0, kind: 'pothole', s: DEMO_SPOT, lat: LEFT + h, len: 1.0, width: 0.95, depth: 0.1 }], hole = (id: number, s: number, lane: number) => o.push({ id, kind: 'pothole', s, lat: lane + (r() < 0.5 ? -h : h), len: 0.6 + r() * 0.6, width: 0.65 + r() * 0.35, depth: 0.05 + r() * 0.08 })
  const kinds = ['manhole', 'breaker', 'pothole', 'pothole', 'manhole', 'pothole', 'breaker', 'pothole', 'pothole', 'manhole', 'pothole'] as const
  kinds.forEach((k, i) => { const s = 245 + i * 58 + r() * 14; if (k === 'pothole') hole(i + 1, s, LEFT); else if (k === 'breaker') o.push({ id: i + 1, kind: k, s, lat: 0, len: 2.8, width: 8, depth: 0.09 }); else o.push({ id: i + 1, kind: k, s, lat: LEFT + (r() < 0.5 ? -h : h), len: 0.62, width: 0.62, depth: 0.012 }) })
  ;[150, 205, 268, 396, 455, 512, 640, 690, 760, 850].forEach((s, i) => hole(20 + i, s, RIGHT)); return o
}
/** Smallest sideways move from home that keeps every wheel out of the known holes, nearest first. If one line cannot clear them all, it clears the nearest ones and looks again later. */
export function dodgeTo(v: Vehicle, home: number, holes: { lat: number }[]): number {
  const h = SPECS[v].track / 2, need = 0.58 + SPECS[v].tyre, max = limit(v); for (let i = 0; i <= 80; i++) { const x = home + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.12; if (Math.abs(x) <= max && holes.every((q) => Math.abs(x - h - q.lat) > need && Math.abs(x + h - q.lat) > need)) return x } return holes.length > 1 ? dodgeTo(v, home, holes.slice(0, -1)) : home
}
