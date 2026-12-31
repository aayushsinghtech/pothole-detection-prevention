import { LEFT, RIGHT, course, dodgeTo } from './course'
import { pack, unpack } from './telemetry'
import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { Graph, mulberry } from './graph'
import { findRoute, googleMapsUrl, indexPotholes, MINUTE, planRoutes, sameRoad, type Conditions } from './routing'
import { seedPotholes, wearOf } from './seed'
import { depthOf, Detector, Rig, SPECS, type Detection, type Thing } from './physics'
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

describe('sensor drive', () => {
  const run = (v: Vehicle, home: number, dodge = false) => { const rig = new Rig(v, home), base = course(v); rig.s = 60; rig.obstacles = base.map((o) => ({ ...o })); const dip = new Map<number, number>(); while (rig.s < 900) { const near = base.filter((o) => o.kind === 'pothole' && o.s - rig.s < 40 && o.s - rig.s > -rig.spec.base - 1.5).sort((a, b) => a.s - b.s); if (dodge) rig.lat += Math.max(-0.095, Math.min(0.095, dodgeTo(v, home, near) - rig.lat)); rig.step(0.05, 32); for (const o of rig.obstacles) if (o.kind === 'pothole' && rig.s > o.s && rig.s < o.s + o.len + 0.6) dip.set(o.id, Math.min(dip.get(o.id) ?? 0, rig.u[0], rig.u[1])) } return { holes: rig.obstacles.filter((o) => o.kind === 'pothole'), dip } }
  for (const v of ['car', 'auto', 'bus', 'ambulance'] as const) it(`${v}: a wheel drops into every pothole in its lane, on both lanes`, () => {
    for (const lane of [LEFT, RIGHT]) { const { holes, dip } = run(v, lane), mine = holes.filter((o) => Math.sign(o.lat - 0) === Math.sign(lane) || Math.abs(o.lat - lane) < 1.2).filter((o) => Math.abs(Math.abs(o.lat - lane) - SPECS[v].track / 2) < 0.01); expect(mine.length).toBeGreaterThan(6); for (const o of mine) { expect(o.hit).toBe(true); expect(dip.get(o.id)!).toBeLessThan(-o.depth * 0.35) } }
    expect(run(v, LEFT, true).holes.filter((o) => o.hit).length).toBeLessThanOrEqual(1)
  })
  it('names the side and the depth of a pothole from motion alone', () => {
    for (const v of ['car', 'auto', 'bus', 'ambulance'] as const) { const r = mulberry(991), rig = new Rig(v, LEFT, 5), det = new Detector(v), h = SPECS[v].track / 2, err: number[] = []; let side = 0, n = 0, last = 0; for (let i = 0; i < 40; i++) rig.obstacles.push({ id: i, kind: 'pothole', s: 80 + i * 45, lat: LEFT + (r() < 0.5 ? -h : h), len: 0.6 + r() * 0.6, width: 0.65 + r() * 0.35, depth: 0.05 + r() * 0.08 })
      while (rig.s < 1920) { rig.step(0.05, 32); for (const q of rig.samples) if (q.t > last) { last = q.t; const d = det.push(q); if (d?.kind !== 'pothole') continue; const o = rig.obstacles.find((o) => d.s > o.s - 3 && d.s < o.s + 14); if (!o) continue; n++; if (d.side === (o.lat < LEFT ? 'left' : 'right')) side++; err.push(Math.abs(depthOf(v, d) - o.depth)) } }
      const mean = err.reduce((a, b) => a + b, 0) / err.length; console.log(v, 'side', side, 'of', n, 'depth error', (mean * 100).toFixed(1), 'cm'); expect(n).toBeGreaterThan(34); expect(side / n).toBeGreaterThan(0.85); expect(mean).toBeLessThan(0.025) }
  })
  it('packs an event into 24 bytes and reads it back', () => {
    const e = { device: 2026, time: 1767225600000, lat: 13.0301234, lon: 77.5647891, heading: 312, speed: 32, kind: 'pothole' as const, side: 'left' as const, severity: 8.4, peak: 1.34, depth: 0.092, ms: 410, roll: 33, rough: 1.15 }, b = pack(e), q = unpack(b)!; expect(b.length).toBe(24); expect(q.kind).toBe('pothole'); expect(q.side).toBe('left'); expect(q.lat).toBeCloseTo(e.lat, 6); expect(q.lon).toBeCloseTo(e.lon, 6); expect(q.depth).toBeCloseTo(e.depth, 3); expect(q.heading).toBe(312); expect(q.time).toBe(e.time); b[7] ^= 1; expect(unpack(b)).toBeNull()
  })
})
