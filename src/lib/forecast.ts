// Transparent risk model: which roads will grow potholes in the coming weeks, and what stops them.
// The weights are engineering assumptions, to be replaced by fitted ones once real history exists.
import type { Graph } from './graph'
import type { Pothole } from './types'
import { isOpen } from './routing'
export interface RoadRisk { name: string; cls: number; km: number; edges: number[]; open: number; wear: number; water: number; expected: number; risk: number; why: string; fix: 'seal' | 'drain' | 'overlay'; cost: number; saved: number }
export const FIXES = {
  seal: { label: 'Seal cracks', perKm: 0.4e5, cut: 0.5 }, drain: { label: 'Clear and fix drains', perKm: 0.9e5, cut: 0.62 }, overlay: { label: 'Resurface', perKm: 28e5, cut: 0.9 },
}
const TRAFFIC = [1, 0.85, 0.65, 0.45, 0.3]
/** Distance-based waterlogging tendency, 0 to 1, from real lake and drain outlines. */
export function waterExposure(g: Graph, water: number[][]) {
  const cell = 150, grid = new Set<string>(); for (const w of water) for (let i = 0; i < w.length; i += 2) grid.add(`${Math.floor(w[i] / cell)},${Math.floor(w[i + 1] / cell)}`)
  return g.edges.map((e) => { const [x, y] = e.pts[e.pts.length >> 1], cx = Math.floor(x / cell), cy = Math.floor(y / cell); for (let r = 0; r <= 4; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && grid.has(`${cx + i},${cy + j}`)) return 1 - r / 5; return 0 })
}
export function forecast(g: Graph, wear: number[], water: number[], ps: Pothole[], rainMm: number, weeks: number) {
  const open = new Map<number, number>(); for (const p of ps) if (isOpen(p)) open.set(p.edge, (open.get(p.edge) ?? 0) + 1)
  const rain = rainMm / 100, byEdge = new Float32Array(g.edges.length), roads = new Map<string, RoadRisk & { r: number }>()
  for (const e of g.edges) {
    const w = wear[e.id], h = water[e.id], n = open.get(e.id) ?? 0, perKmWeek = 0.02 + 0.5 * Math.pow(w, 2.4) * (0.35 + TRAFFIC[e.cls]) * (0.35 + rain * (1 + 1.4 * h)) + 0.05 * Math.min(4, n)
    const exp = perKmWeek * (e.len / 1000) * weeks; byEdge[e.id] = 1 - Math.exp(-perKmWeek * weeks)
    if (!e.name || e.bridge) continue
    const k = e.name + '|' + e.cls, r = roads.get(k) ?? { name: e.name, cls: e.cls, km: 0, edges: [], open: 0, wear: 0, water: 0, expected: 0, risk: 0, why: '', fix: 'seal' as const, cost: 0, saved: 0, r: 0 }
    r.km += e.len / 1000; r.edges.push(e.id); r.open += n; r.wear += w * e.len; r.water += h * e.len; r.expected += exp; roads.set(k, r)
  }
  const list = [...roads.values()].filter((r) => r.km > 0.6)
  for (const r of list) {
    r.wear /= r.km * 1000; r.water /= r.km * 1000; r.risk = r.expected / r.km
    r.fix = r.wear > 0.78 ? 'overlay' : r.water > 0.45 ? 'drain' : 'seal'; const f = FIXES[r.fix]; r.cost = r.km * f.perKm; r.saved = r.expected * f.cut
    r.why = [r.wear > 0.78 ? 'badly worn surface' : r.wear > 0.55 ? 'ageing surface' : 'fair surface', r.water > 0.45 ? 'water collects nearby' : '', r.cls <= 1 ? 'heavy traffic' : '', r.open > 4 ? `${r.open} open potholes` : ''].filter(Boolean).join(', ')
  }
  return { byEdge, roads: list.sort((a, b) => b.risk - a.risk) }
}
/** Spend a budget where each rupee prevents the most potholes. */
export function plan(roads: RoadRisk[], budget: number) {
  const pick: RoadRisk[] = []; let cost = 0, saved = 0
  for (const r of [...roads].sort((a, b) => b.saved / b.cost - a.saved / a.cost)) if (cost + r.cost <= budget) { pick.push(r); cost += r.cost; saved += r.saved }
  return { pick, cost, saved }
}
