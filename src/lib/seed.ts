import { Graph, hash, mulberry } from './graph'
import type { Pothole, Status } from './types'

const DAY = 864e5
/** Fused confidence: independent sources multiply away the doubt. */
export function fuse(s: Pothole['sources']) {
  const miss = Math.pow(1 - 0.72, s.camera) * Math.pow(1 - 0.5, s.sensor) * Math.pow(1 - 0.35, s.citizen)
  return Math.min(0.995, 1 - miss)
}
/** Simulated wear per edge, 0 (new) to 1 (worn out). Same road name, similar condition. */
export function wearOf(g: Graph) {
  return g.edges.map((e) => { const r = mulberry(hash(e.name || 'e' + e.id)); const q = mulberry(e.id + 991)(); return Math.min(1, Math.max(0, r() * 0.7 + q * 0.3)) })
}
/** Simulated starting data so that the city is not empty in a demo. Deterministic. */
export function seedPotholes(g: Graph, wear: number[], now: number): Pothole[] {
  const rnd = mulberry(20260611), out: Pothole[] = [], day0 = Math.floor(now / DAY) * DAY
  const perKm = [1.0, 1.9, 2.0, 1.5, 1.1]
  for (const e of g.edges) {
    if (e.len < 40) continue
    const lambda = (e.len / 1000) * perKm[e.cls] * Math.pow(wear[e.id], 3) * 5.4 * (e.bridge ? 0.3 : 1)
    let n = 0, p = Math.exp(-lambda), s = p, u = rnd()
    while (u > s && n < 9) { n++; p *= lambda / n; s += p }
    for (let i = 0; i < n; i++) {
      const severity = Math.max(1, Math.min(10, Math.round((1.5 + 7 * Math.pow(rnd(), 1.25) + wear[e.id] * 1.8) * 10) / 10))
      const sources = { camera: Math.floor(rnd() * 3), sensor: Math.floor(rnd() * 9), citizen: rnd() < 0.3 ? 1 : 0 }
      if (!sources.camera && !sources.sensor) sources.sensor = 1
      const conf = fuse(sources), age = 1 + Math.floor(Math.pow(rnd(), 1.6) * 46), k = rnd()
      let status: Status = conf < 0.85 ? 'detected' : k < 0.52 ? 'verified' : k < 0.8 ? 'assigned' : k < 0.87 ? 'repaired' : 'closed'
      const created = day0 - age * DAY + Math.floor(rnd() * 9 + 7) * 36e5
      out.push({ id: `BLR-${String(1000 + out.length)}`, edge: e.id, d: Math.round(10 + rnd() * (e.len - 20)), fwd: e.oneway || rnd() < 0.5, severity, sources, conf, status, created,
        statusAt: Math.min(now - 36e5, created + Math.floor(age * 0.4) * DAY), passes: status === 'repaired' ? Math.floor(rnd() * 5) : status === 'closed' ? 10 : 0, jolts: 0, events: [] })
    }
  }
  return out
}
