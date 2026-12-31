// Road graph of Bengaluru, built from Overture Maps / OpenStreetMap data.
// Coordinates inside the app are local metres from `origin`; convert with toLngLat.
export type P = [number, number]
export interface Edge { id: number; a: number; b: number; cls: number; oneway: boolean; name: string; bridge: boolean; pts: P[]; cum: number[]; len: number }
export interface Arc { edge: number; to: number; fwd: boolean }
export interface Snap { edge: number; d: number; dist: number; p: P }
export const CLASS_NAMES = ['National highway / trunk', 'Primary', 'Secondary', 'Tertiary', 'Local connector']

export function mulberry(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }

export class Graph {
  edges: Edge[] = []; adj: Arc[][]; nodes: P[]; nodeDelay: number[]
  origin: P; mlon: number; mlat: number
  constructor(raw: any) {
    this.origin = raw.origin; this.mlon = raw.mlon; this.mlat = raw.mlat
    this.adj = Array.from({ length: raw.n }, () => []); this.nodes = new Array(raw.n)
    raw.edges.forEach((r: any[], id: number) => {
      const f: number[] = r[6]; let x = f[0], y = f[1]; const pts: P[] = [[x, y]], cum = [0]
      for (let i = 2; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; cum.push(cum[cum.length - 1] + Math.hypot(f[i], f[i + 1])); pts.push([x, y]) }
      const e: Edge = { id, a: r[0], b: r[1], cls: r[2], oneway: r[3] === 1, name: raw.names[r[4]], bridge: !!(r[5] & 1), pts, cum, len: Math.max(1, cum[cum.length - 1]) }
      this.edges.push(e); this.nodes[e.a] = pts[0]; this.nodes[e.b] = pts[pts.length - 1]
      this.adj[e.a].push({ edge: id, to: e.b, fwd: true })
      if (!e.oneway) this.adj[e.b].push({ edge: id, to: e.a, fwd: false })
    })
    const deg = new Array(raw.n).fill(0), best = new Array(raw.n).fill(9)
    for (const e of this.edges) for (const n of [e.a, e.b]) { deg[n]++; best[n] = Math.min(best[n], e.cls) }
    // junction delay in seconds: bigger junctions wait longer
    this.nodeDelay = deg.map((d, n) => (d < 3 ? 0 : d === 3 ? 3 : best[n] <= 1 ? 18 : best[n] === 2 ? 12 : 6))
  }
  toLngLat = (p: P): P => [this.origin[0] + p[0] / this.mlon, this.origin[1] + p[1] / this.mlat]
  fromLngLat = (l: P): P => [(l[0] - this.origin[0]) * this.mlon, (l[1] - this.origin[1]) * this.mlat]
  at(edge: number, d: number): { p: P; heading: number } {
    const e = this.edges[edge]; d = Math.max(0, Math.min(e.cum[e.cum.length - 1], d)); let i = 1
    while (i < e.cum.length - 1 && e.cum[i] < d) i++
    const [x0, y0] = e.pts[i - 1], [x1, y1] = e.pts[i], s = e.cum[i] - e.cum[i - 1] || 1, t = (d - e.cum[i - 1]) / s
    return { p: [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], heading: Math.atan2(x1 - x0, y1 - y0) }
  }
  snap(q: P): Snap {
    let best: Snap = { edge: 0, d: 0, dist: Infinity, p: q }
    for (const e of this.edges) for (let i = 1; i < e.pts.length; i++) {
      const [x0, y0] = e.pts[i - 1], [x1, y1] = e.pts[i], dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1
      const t = Math.max(0, Math.min(1, ((q[0] - x0) * dx + (q[1] - y0) * dy) / L)), x = x0 + dx * t, y = y0 + dy * t, dist = Math.hypot(q[0] - x, q[1] - y)
      if (dist < best.dist) best = { edge: e.id, d: e.cum[i - 1] + Math.sqrt(L) * t, dist, p: [x, y] }
    }
    return best
  }
  roadName(edge: number) { const e = this.edges[edge]; return e.name || `Unnamed ${CLASS_NAMES[e.cls].toLowerCase()} road` }
}
let cache: Promise<Graph> | null = null
export const loadGraph = () => (cache ??= fetch(import.meta.env.BASE_URL + 'data/graph.json').then((r) => { if (!r.ok) throw new Error('Road data did not load'); return r.json() }).then((j) => new Graph(j)))
