import type { Graph } from './graph'
import { findRoute, type Route } from './routing'
/** The stretch of New BEL Road, beside Ramaiah Institute of Technology, used by the camera and sensor demos. */
let cache: Route | null = null
export function demoRoad(g: Graph): Route {
  if (cache) return cache
  const E = g.edges.filter((e) => e.name === 'New BEL Road'), mid = E.map((e) => ({ edge: e.id, d: e.len / 2, dist: 0, p: g.at(e.id, e.len / 2).p })); let best: Route | null = null, score = -1
  const xs = [...mid].sort((a, b) => a.p[0] - b.p[0]), ends = [xs[0], xs[1], xs[xs.length - 2], xs[xs.length - 1]]
  for (const a of ends) for (const b of ends) if (a !== b) { const r = findRoute(g, new Map(), a, b, 'fastest', { vehicle: 'car', period: 'day', rain: false }); if (!r) continue; const on = r.edges.reduce((s, l) => s + (g.edges[l.edge].name === 'New BEL Road' ? Math.abs(l.to - l.from) : 0), 0), q = on - (r.metres - on) * 3; if (q > score) { score = q; best = r } }
  return (cache = best!)
}
export function roadAt(g: Graph, r: Route, s: number) { let m = 0; for (const l of r.edges) { const len = Math.abs(l.to - l.from); if (s <= m + len) return { edge: l.edge, d: l.fwd ? l.from + (s - m) : l.from - (s - m), fwd: l.fwd }; m += len } const l = r.edges[r.edges.length - 1]; return { edge: l.edge, d: l.to, fwd: l.fwd } }
export const DEMO_SPOT = 180 // metres along the stretch: where the camera demo reports its pothole
