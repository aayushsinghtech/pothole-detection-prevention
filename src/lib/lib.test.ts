import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { Graph, mulberry } from './graph'
import { findRoute, googleMapsUrl, indexPotholes, MINUTE, planRoutes, sameRoad, type Conditions } from './routing'
import { seedPotholes, wearOf } from './seed'
import { Detector, Rig, type Detection, type Thing } from './physics'
import type { Vehicle } from './types'

const g = new Graph(JSON.parse(readFileSync('public/data/graph.json', 'utf8'))), wear = wearOf(g), ps = seedPotholes(g, wear, Date.UTC(2026, 11, 31)), idx = indexPotholes(ps)
const ll = (lng: number, lat: number) => g.snap(g.fromLngLat([lng, lat]))
const places = { msrit: ll(77.5651, 13.0307), indira: ll(77.6408, 12.9784), kora: ll(77.6245, 12.9352), majestic: ll(77.5713, 12.9767), hebbal: ll(77.597, 13.0358), jaya: ll(77.5838, 12.925), marat: ll(77.688, 12.956) }
const c: Conditions = { vehicle: 'car', period: 'day', rain: false }
describe('routing', () => {
  it('seeds a plausible city', () => { console.log('potholes', ps.length, 'open', ps.filter((p) => p.status !== 'closed').length); expect(ps.length).toBeGreaterThan(300) })
  it('each mode is best at its own goal', () => {
    const K = Object.keys(places) as (keyof typeof places)[]
    for (const a of K) for (const b of K) if (a !== b) {
      const t0 = performance.now(), F = findRoute(g, idx, places[a], places[b], 'fastest', c)!, S = findRoute(g, idx, places[a], places[b], 'smoothest', c)!, X = findRoute(g, idx, places[a], places[b], 'safest', c)!, ms = performance.now() - t0
      if (a === 'msrit' || a === 'kora') console.log(a, b, [F, S, X].map((r) => `${(r.seconds / 60).toFixed(0)}min ${(r.metres / 1000).toFixed(1)}km ${r.hits.length}ph ${r.severe}sev c${r.comfort} r${r.risk.toFixed(0)}`).join(' | '), ms.toFixed(0) + 'ms')
      expect(F.seconds).toBeLessThanOrEqual(S.seconds + 1e-6); expect(F.seconds).toBeLessThanOrEqual(X.seconds + 1e-6)
      expect(S.metres).toBeGreaterThan(500)
      for (const r of [F, S, X]) for (const l of r.edges) if (g.edges[l.edge].oneway) expect(l.fwd).toBe(true)
    }
  })
  it('offers real alternatives inside the extra time', () => {
    const P = JSON.parse(readFileSync('public/data/places.json', 'utf8')).map((p: any) => g.snap(p.slice(2))), r = mulberry(5); let n = 0, same = 0
    while (n < 60) {
      const a = P[Math.floor(r() * P.length)], b = P[Math.floor(r() * P.length)], R = a === b ? null : planRoutes(g, idx, a, b, c, 300); if (!R || R.fastest.metres < 3000) continue; n++
      const { fastest: F, smoothest: S, safest: X } = R; if (sameRoad(F, S) && sameRoad(F, X)) same++
      for (const q of [S, X]) { expect(q.seconds).toBeGreaterThanOrEqual(F.seconds - 1e-6); expect(q.seconds).toBeLessThanOrEqual(F.seconds + 300) }
      for (const q of [S, X]) expect(q.severe).toBeLessThanOrEqual(F.severe)
      expect(S.comfort).toBeGreaterThanOrEqual(F.comfort); expect(X.safety).toBeGreaterThanOrEqual(F.safety)
      expect(S.jolt).toBeLessThanOrEqual(X.jolt + (X.seconds - S.seconds) / MINUTE.jolt + 1e-6); expect(X.risk).toBeLessThanOrEqual(S.risk + (S.seconds - X.seconds) / MINUTE.risk + 1e-6)
    }
    console.log('identical on all three', same, 'of', n); expect(same / n).toBeLessThan(0.15)
  }, 30000)
  it('builds a Google Maps link within the waypoint limit', () => {
    const F = findRoute(g, idx, places.msrit, places.indira, 'fastest', c)!, S = findRoute(g, idx, places.msrit, places.indira, 'smoothest', c)!, u = new URL(googleMapsUrl(g, S, F, 3))
    console.log(u.toString()); expect((u.searchParams.get('waypoints') ?? '').split('|').length).toBeLessThanOrEqual(3)
  })
})
export function trial(vehicle: Vehicle, kmh: number, seed: number) {
  const r = mulberry(seed), rig = new Rig(vehicle, 0, seed), det = new Detector(vehicle), out: Detection[] = [], half = rig.spec.track / 2
  for (let i = 0; i < 24; i++) {
    const k = r(), kind: Thing = k < 0.6 ? 'pothole' : k < 0.85 ? 'breaker' : 'manhole', side = r() < 0.5 ? -1 : 1
    rig.obstacles.push(kind === 'pothole' ? { id: i, kind, s: 80 + i * 45, lat: side * half, len: 0.45 + r() * 0.7, width: 0.5 + r() * 0.4, depth: 0.04 + r() * 0.09 } : kind === 'breaker' ? { id: i, kind, s: 80 + i * 45, lat: 0, len: 2.2 + r() * 1.2, width: 7, depth: 0.07 + r() * 0.04 } : { id: i, kind, s: 80 + i * 45, lat: side * half, len: 0.6, width: 0.6, depth: 0.008 + r() * 0.012 })
  }
  let n = 0, last = 0; while (rig.s < 80 + 24 * 45) { rig.step(0.05, kmh); for (const q of rig.samples) if (q.t > last) { last = q.t; const d = det.push(q); if (d) out.push(d) } n++ }
  let tp = 0, fp = 0, fn = 0, ok = 0, seen = 0; const sev: [number, number][] = []; const miss: string[] = [], mh: number[] = []
  for (const o of rig.obstacles) { const d = out.find((d) => d.s > o.s - 3 && d.s < o.s + 14); const p = d?.kind === 'pothole'; if (o.kind === 'pothole') { p ? (tp++, sev.push([o.depth, d!.severity])) : (fn++, miss.push(`${(o.depth * 100).toFixed(0)}cm->${d?.kind} r${d?.ratio.toFixed(2)}`)) } else if (p) { fp++; miss.push(`FP ${o.kind} r${d!.ratio.toFixed(2)} pk${d!.peak.toFixed(2)}`) } if (o.kind === 'manhole' && d) mh.push(d.severity); if (d) { seen++; if (d.kind === o.kind) ok++ } }
  return { tp, fp, fn, ok, seen, sev, miss, mh, stray: out.filter((d) => !rig.obstacles.some((o) => d.s > o.s - 3 && d.s < o.s + 14)).length }
}
describe('sensor box', () => {
  for (const v of ['car', 'auto', 'bus', 'ambulance'] as Vehicle[]) it(v, () => {
    for (const kmh of [15, 30, 50]) {
      let tp = 0, fp = 0, fn = 0, stray = 0; const m: string[] = [], mh: number[] = [], sv: [number, number][] = []; for (let s = 1; s <= 5; s++) { const r = trial(v, kmh, s); tp += r.tp; fp += r.fp; fn += r.fn; stray += r.stray; m.push(...r.miss); sv.push(...r.sev); mh.push(...r.mh) }
      const lo = sv.filter((x) => x[0] < 0.065).map((x) => x[1]), hi = sv.filter((x) => x[0] > 0.105).map((x) => x[1]), av = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)
      console.log(v, kmh, 'P', (tp / (tp + fp + stray)).toFixed(2), 'R', (tp / (tp + fn)).toFixed(2), 'stray', stray, 'sev shallow/deep', av(lo), av(hi), 'manhole size max', Math.max(0,...mh), m.slice(0, 3).join('; '))
      { expect(tp / (tp + fn)).toBeGreaterThan(0.8); expect(tp / (tp + fp + stray)).toBeGreaterThan(0.8) }
    }
  })
})
