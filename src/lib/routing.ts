import type { Graph, P, Snap } from './graph'
import type { Pothole, Vehicle } from './types'

export type Mode = 'fastest' | 'smoothest' | 'safest'
export type Period = 'peak' | 'day' | 'night'
export interface Conditions { vehicle: Vehicle; period: Period; rain: boolean }
export const VEHICLES: Record<Vehicle, { label: string; speed: number; comfort: number; risk: number }> = {
  bike: { label: 'Two-wheeler', speed: 1.18, comfort: 1.5, risk: 2.6 },
  auto: { label: 'Auto-rickshaw', speed: 1.0, comfort: 1.6, risk: 1.5 },
  car: { label: 'Car', speed: 1.0, comfort: 1, risk: 1 },
  bus: { label: 'Bus', speed: 0.8, comfort: 0.8, risk: 0.8 },
  ambulance: { label: 'Ambulance', speed: 1.35, comfort: 2.4, risk: 1.2 },
}
// Assumed average speed in km/h by road class and time of day.
export const SPEED: Record<Period, number[]> = { peak: [24, 17, 15, 14, 12], day: [36, 25, 22, 19, 16], night: [52, 38, 32, 26, 21] }

export interface Hit { ph: Pothole; at: number }
export interface Route {
  mode: Mode; pts: P[]; cum: number[]; metres: number; seconds: number; edges: { edge: number; fwd: boolean; from: number; to: number }[]
  hits: Hit[]; severe: number
  jolt: number      // summed discomfort of every pothole on this side of the road
  risk: number      // crash risk units: deep potholes, big junctions, highway and dark stretches
  junctions: number // big junctions crossed
  dark: number      // metres on narrow, poorly lit streets (night only)
  comfort: number; safety: number // 0 to 100, set by planRoutes on one shared scale
}
export type ByEdge = Map<number, Pothole[]>
export const isOpen = (p: Pothole) => p.status !== 'closed' && !(p.status === 'repaired' && p.jolts === 0)
export function indexPotholes(ps: Pothole[]): ByEdge {
  const m: ByEdge = new Map(); for (const p of ps) if (isOpen(p)) (m.get(p.edge) ?? m.set(p.edge, []).get(p.edge)!).push(p); return m
}
const comfortCost = (p: Pothole, c: Conditions) => Math.pow(p.severity, 1.5) * 2.2 * VEHICLES[c.vehicle].comfort * p.conf
export function riskCost(p: Pothole, c: Conditions, cls: number) {
  if (p.severity < 4) return 0 // shallow ones are a comfort problem, not a crash risk
  return Math.pow(p.severity, 2) * 0.4 * VEHICLES[c.vehicle].risk * (c.period === 'night' ? 1.6 : 1) * (c.rain ? 1.7 : 1) * (cls <= 1 ? 1.35 : 1) * p.conf
}
/** Crash risk of crossing a junction. Conflicts with other traffic grow with its size. */
const junctionRisk = (g: Graph, n: number, c: Conditions) => { const d = g.nodeDelay[n]; return (d >= 18 ? 9 : d >= 12 ? 6 : d >= 6 ? 2.5 : d ? 0.8 : 0) * Math.sqrt(VEHICLES[c.vehicle].risk) }
/** Crash risk per km of the road itself: fast mixed traffic on highways, unlit narrow streets at night. */
const roadRisk = (cls: number, c: Conditions) => (cls === 0 ? 9 * VEHICLES[c.vehicle].risk : cls === 1 ? 3 : 2) + (c.period === 'night' && cls >= 3 ? 16 : 0)
/** Time lost braking for a pothole. Counted in every mode. */
const brake = (p: Pothole) => 0.5 + p.severity * 0.55

interface Q { n: number; f: number }
class Heap { a: Q[] = []
  push(q: Q) { const a = this.a; let i = a.length; a.push(q); while (i) { const p = (i - 1) >> 1; if (a[p].f <= q.f) break; a[i] = a[p]; i = p } a[i] = q }
  pop() { const a = this.a, top = a[0], q = a.pop()!; if (a.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1].f < a[c].f) c++; if (a[c].f >= q.f) break; a[i] = a[c]; i = c } a[i] = q } return top } }

export function findRoute(g: Graph, idx: ByEdge, from: Snap, to: Snap, mode: Mode, c: Conditions, weight = 1, used?: Map<number, number>): Route | null {
  const v = VEHICLES[c.vehicle], sp = SPEED[c.period].map((k) => (k * v.speed * (c.rain ? 0.82 : 1)) / 3.6), vmax = Math.max(...sp)
  const N = g.nodes.length, goal = g.nodes.length // virtual goal node
  const partial = (edge: number, fwd: boolean, d0: number, d1: number) => {
    const e = g.edges[edge], lo = Math.min(d0, d1), hi = Math.max(d0, d1); let sec = (hi - lo) / sp[e.cls], extra = 0
    if (mode === 'safest') extra += ((hi - lo) / 1000) * roadRisk(e.cls, c)
    for (const p of idx.get(edge) ?? []) if (p.fwd === fwd && p.d >= lo && p.d <= hi) { sec += brake(p); extra += mode === 'smoothest' ? comfortCost(p, c) : mode === 'safest' ? riskCost(p, c, e.cls) : 0 }
    return { sec, cost: sec * (1 + (used?.get(edge) ?? 0)) + extra * weight }
  }
  const dist = new Float64Array(N + 1).fill(Infinity), sec = new Float64Array(N + 1), prev: ({ n: number; edge: number; fwd: boolean } | null)[] = new Array(N + 1).fill(null)
  const h = (n: number) => (n === goal ? 0 : Math.hypot(g.nodes[n][0] - to.p[0], g.nodes[n][1] - to.p[1]) / vmax)
  const heap = new Heap(), relax = (n: number, cost: number, s: number, pr: any) => { if (cost < dist[n]) { dist[n] = cost; sec[n] = s; prev[n] = pr; heap.push({ n, f: cost + h(n) }) } }
  const E0 = g.edges[from.edge], E1 = g.edges[to.edge]
  { const f = partial(from.edge, true, from.d, E0.len); relax(E0.b, f.cost, f.sec, { n: -1, edge: from.edge, fwd: true }) }
  if (!E0.oneway) { const f = partial(from.edge, false, from.d, 0); relax(E0.a, f.cost, f.sec, { n: -1, edge: from.edge, fwd: false }) }
  if (from.edge === to.edge && (to.d >= from.d || !E0.oneway)) { const fwd = to.d >= from.d, f = partial(from.edge, fwd, from.d, to.d); relax(goal, f.cost, f.sec, { n: -2, edge: from.edge, fwd }) }
  const done = new Uint8Array(N + 1)
  while (heap.a.length) {
    const { n } = heap.pop(); if (done[n]) continue; done[n] = 1; if (n === goal) break
    const base = dist[n] + g.nodeDelay[n] + (mode === 'safest' ? weight * junctionRisk(g, n, c) : 0), bs = sec[n] + g.nodeDelay[n]
    if (n === E1.a) { const f = partial(to.edge, true, 0, to.d); relax(goal, base + f.cost, bs + f.sec, { n, edge: to.edge, fwd: true }) }
    if (n === E1.b && !E1.oneway) { const f = partial(to.edge, false, E1.len, to.d); relax(goal, base + f.cost, bs + f.sec, { n, edge: to.edge, fwd: false }) }
    for (const a of g.adj[n]) if (!done[a.to]) { const f = partial(a.edge, a.fwd, 0, g.edges[a.edge].len); relax(a.to, base + f.cost, bs + f.sec, { n, edge: a.edge, fwd: a.fwd }) }
  }
  if (!isFinite(dist[goal])) return null
  const legs: Route['edges'] = [], via: number[] = []; let n = goal
  for (;;) {
    const p = prev[n]!, e = g.edges[p.edge], start = p.n < 0 ? from.d : p.fwd ? 0 : e.len, end = n === goal ? to.d : p.fwd ? e.len : 0
    legs.unshift({ edge: p.edge, fwd: p.fwd, from: start, to: end }); if (p.n < 0) break; n = p.n; via.push(n)
  }
  const pts: P[] = [], cum: number[] = [], hits: Hit[] = []; let m = 0
  for (const l of legs) {
    const e = g.edges[l.edge], lo = Math.min(l.from, l.to), hi = Math.max(l.from, l.to)
    let seg: P[] = [g.at(l.edge, lo).p, ...e.pts.filter((_, i) => e.cum[i] > lo && e.cum[i] < hi), g.at(l.edge, hi).p]; if (!l.fwd) seg.reverse()
    for (const p of idx.get(l.edge) ?? []) if (p.fwd === l.fwd && p.d >= lo && p.d <= hi) hits.push({ ph: p, at: m + Math.abs(p.d - l.from) })
    for (const q of seg) { const last = pts[pts.length - 1]; if (last && last[0] === q[0] && last[1] === q[1]) continue; cum.push(last ? cum[cum.length - 1] + Math.hypot(q[0] - last[0], q[1] - last[1]) : 0); pts.push(q) }
    m += hi - lo
  }
  hits.sort((a, b) => a.at - b.at)
  const jolt = hits.reduce((t, x) => t + comfortCost(x.ph, c), 0)
  let risk = hits.reduce((t, x) => t + riskCost(x.ph, c, g.edges[x.ph.edge].cls), 0), dark = 0
  for (const l of legs) { const cls = g.edges[l.edge].cls, len = Math.abs(l.to - l.from); risk += (len / 1000) * roadRisk(cls, c); if (c.period === 'night' && cls >= 3) dark += len }
  for (const n of via) risk += junctionRisk(g, n, c)
  return { mode, pts, cum, metres: cum[cum.length - 1] || 1, seconds: sec[goal], edges: legs, hits, severe: hits.filter((x) => x.ph.severity >= 7).length, jolt, risk, junctions: via.filter((n) => g.nodeDelay[n] >= 12).length, dark, comfort: 0, safety: 0 }
}
/** Seconds of driving worth one unit of jolt or crash risk. */
export const MINUTE = { jolt: 20, risk: 10 }
export const sameRoad = (a: Route, b: Route) => a.edges.length === b.edges.length && a.edges.every((e, i) => e.edge === b.edges[i].edge && e.fwd === b.edges[i].fwd)
/**
 * Compares real alternative roads, then picks the best for each goal that costs at most `extra` seconds over the fastest.
 * Candidates come from the same search with growing pothole or crash weights, and with the roads already found made
 * less attractive. Nothing is adjusted to look different: if two goals share a road, they return the same road.
 */
export function planRoutes(g: Graph, idx: ByEdge, from: Snap, to: Snap, c: Conditions, extra: number): (Record<Mode, Route> & { tried: number }) | null {
  const F = findRoute(g, idx, from, to, 'fastest', c); if (!F) return null
  const all: Route[] = [F], add = (r: Route | null) => { if (r && r.seconds <= F.seconds + extra && !all.some((x) => sameRoad(x, r))) all.push(r) }
  // Home in on the strongest weight that still fits the time the driver accepts.
  for (const m of ['smoothest', 'safest'] as const) { let lo = -2, hi = 5; for (let i = 0; i < 8; i++) { const w = i === 0 ? hi : (lo + hi) / 2, r = findRoute(g, idx, from, to, m, c, Math.exp(w)); add(r); if (r && r.seconds <= F.seconds + extra) { if (i === 0) break; lo = w } else hi = w } }
  const used = new Map<number, number>(); let last: Route | null = F
  for (let i = 0; i < 6 && last; i++) { for (const e of last.edges) used.set(e.edge, (used.get(e.edge) ?? 0) + 0.35); for (const m of ['fastest', 'smoothest', 'safest'] as const) { const r = findRoute(g, idx, from, to, m, c, 3, used); add(r); if (m === 'fastest') last = r } }
  // A minute of extra driving must buy a real gain: about one shallow pothole or one mid-size junction.
  // Neither goal may send the driver over more deep potholes than the fastest road does.
  const pick = (k: 'jolt' | 'risk') => all.filter((r) => r.severe <= F.severe).reduce((a, b) => (b[k] + b.seconds / MINUTE[k] < a[k] + a.seconds / MINUTE[k] - 1e-9 ? b : a))
  const km = Math.max(0.5, F.metres / 1000), v = VEHICLES[c.vehicle]
  for (const r of all) { r.comfort = Math.round(100 * Math.exp(-r.jolt / km / 90)); r.safety = Math.round(100 * Math.exp(-r.risk / km / (50 * Math.sqrt(v.risk)))) }
  return { fastest: F, smoothest: { ...pick('jolt'), mode: 'smoothest' }, safest: { ...pick('risk'), mode: 'safest' }, tried: all.length }
}
export function pointAt(r: Pick<Route, 'pts' | 'cum'>, d: number): { p: P; heading: number } {
  let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++
  const a = r.pts[i - 1], b = r.pts[i] ?? a, s = r.cum[i] - r.cum[i - 1] || 1, t = Math.max(0, Math.min(1, (d - r.cum[i - 1]) / s))
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: Math.atan2(b[0] - a[0], b[1] - a[1]) }
}
/** Google Maps cannot be told to avoid potholes, but it obeys waypoints. Pin the route at the places where it leaves the fastest one. */
export function googleMapsUrl(g: Graph, r: Route, fastest: Route | null, max: number) {
  const f = new Set(fastest?.edges.map((e) => e.edge)), runs: { from: number; to: number }[] = []; let m = 0, cur: { from: number; to: number } | null = null
  for (const l of r.edges) { const len = Math.abs(l.to - l.from); if (!f.has(l.edge)) { cur ? (cur.to = m + len) : runs.push((cur = { from: m, to: m + len })) } else cur = null; m += len }
  const spots: number[] = [], big = runs.filter((x) => x.to - x.from > 120).sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, max), total = big.reduce((s, x) => s + x.to - x.from, 0)
  for (const b of big) { const k = Math.max(1, Math.round((max * (b.to - b.from)) / total)); for (let i = 0; i < k && spots.length < max; i++) spots.push(b.from + ((b.to - b.from) * (i + 0.5)) / k) }
  const ll = (p: P) => { const [x, y] = g.toLngLat(p); return `${y.toFixed(6)},${x.toFixed(6)}` }
  const q = new URLSearchParams({ api: '1', origin: ll(r.pts[0]), destination: ll(r.pts[r.pts.length - 1]), travelmode: 'driving' })
  if (spots.length) q.set('waypoints', spots.sort((a, b) => a - b).map((d) => ll(pointAt(r, d).p)).join('|'))
  return 'https://www.google.com/maps/dir/?' + q
}
