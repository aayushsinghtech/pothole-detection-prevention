// Sensor box simulation. Four quarter-car models ride over a road profile; a virtual
// IMU samples the body at 100 Hz; the detector sees only those samples, never the road.
import { mulberry } from './graph'
import type { Vehicle } from './types'

export type Thing = 'pothole' | 'breaker' | 'manhole'
export interface Obstacle { id: number; kind: Thing; s: number; lat: number; len: number; width: number; depth: number; hit?: boolean }
interface Spec { ms: number; mu: number; ks: number; cs: number; kt: number; track: number; base: number; tyre: number }
export const SPECS: Record<Vehicle, Spec> = {
  bike: { ms: 95, mu: 14, ks: 13000, cs: 900, kt: 95000, track: 0.05, base: 1.3, tyre: 0.05 },
  auto: { ms: 110, mu: 14, ks: 15000, cs: 900, kt: 95000, track: 1.15, base: 2.0, tyre: 0.05 },
  car: { ms: 290, mu: 36, ks: 19000, cs: 1500, kt: 185000, track: 1.5, base: 2.5, tyre: 0.09 },
  bus: { ms: 1500, mu: 190, ks: 120000, cs: 10500, kt: 900000, track: 2.1, base: 5.5, tyre: 0.14 },
  ambulance: { ms: 620, mu: 55, ks: 42000, cs: 3600, kt: 300000, track: 1.7, base: 3.4, tyre: 0.1 },
}
export interface Sample { t: number; s: number; az: number; roll: number; pitch: number; v: number }
export interface Detection { t: number; s: number; kind: Thing | 'rough'; peak: number; ratio: number; ms: number; severity: number; side: 'left' | 'right' | 'both'; roll: number; v: number }
export const G = 9.81

function shape(o: Obstacle, x: number) { // smooth-edged height at distance x along the road
  const u = x - o.s; if (u < 0 || u > o.len) return 0
  if (o.kind === 'breaker') return o.depth * Math.sin((Math.PI * u) / o.len)
  const r = Math.min(0.14, o.len / 3), k = Math.min(1, u / r, (o.len - u) / r); return -o.depth * (0.5 - 0.5 * Math.cos(Math.PI * k))
}
export class Rig {
  t = 0; s = 0; v = 0; lat: number; samples: Sample[] = []; obstacles: Obstacle[] = []
  z = [0, 0, 0, 0]; vz = [0, 0, 0, 0]; u = [0, 0, 0, 0]; vu = [0, 0, 0, 0]; az = 0; private acc = 0; private rnd: () => number; private ph: number[]
  constructor(public vehicle: Vehicle, lat = 0, seed = 7) { this.lat = lat; this.rnd = mulberry(seed); this.ph = Array.from({ length: 16 }, () => this.rnd() * 6.28) }
  get spec() { return SPECS[this.vehicle] }
  road(x: number, y: number) { // normal city asphalt plus obstacles
    let h = 0; for (let i = 0; i < 8; i++) h += (0.0021 / (1 + i * 0.55)) * Math.sin(x * (0.5 + i * 0.83) + this.ph[i] + (y > this.lat ? this.ph[i + 8] * 0.35 : 0))
    for (const o of this.obstacles) if (x >= o.s && x <= o.s + o.len && (o.kind === 'breaker' || Math.abs(y - o.lat) < o.width / 2 + this.spec.tyre)) { h += shape(o, x); o.hit = true }
    return h
  }
  /** Advance by dt seconds. Integrates at 1 kHz, samples at 100 Hz. */
  step(dt: number, kmh: number) {
    const sp = this.spec, n = Math.round(dt * 1000), target = kmh / 3.6
    for (let k = 0; k < n; k++) {
      const h = 0.001; this.v += Math.max(-6 * h, Math.min(3 * h, target - this.v)); this.s += this.v * h; this.t += h; let sum = 0
      for (let i = 0; i < 4; i++) {
        const x = this.s - (i < 2 ? 0 : sp.base), y = this.lat + (i % 2 ? sp.track / 2 : -sp.track / 2), zr = this.road(x, y)
        const f = sp.ks * (this.u[i] - this.z[i]) + sp.cs * (this.vu[i] - this.vz[i]), tyre = Math.max(-(sp.ms + sp.mu) * G, sp.kt * (zr - this.u[i])) // tyre cannot pull the road
        const a = f / sp.ms; this.vz[i] += a * h; this.z[i] += this.vz[i] * h; this.vu[i] += ((tyre - f) / sp.mu) * h; this.u[i] += this.vu[i] * h; sum += a
      }
      this.az = sum / 4; this.acc += this.az
      if (Math.round(this.t * 1000) % 10 === 0) {
        const g = () => (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.6, V = this.vz
        this.samples.push({ t: this.t, s: this.s, az: this.acc / 10 + g() * 0.12, roll: ((V[0] + V[2] - V[1] - V[3]) / 2 / sp.track) * 57.3 + g() * 0.25, pitch: ((V[0] + V[1] - V[2] - V[3]) / 2 / sp.base) * 57.3 + g() * 0.25, v: this.v }); this.acc = 0
        if (this.samples.length > 1500) this.samples.splice(0, 500)
      }
    }
  }
}
/** Depth from motion: log-linear fit on simulated holes 4 to 13 cm deep, typically within 1.5 cm on holes it was not fitted to. */
const DEPTH: Record<Vehicle, [number, number, number, number] | null> = { bike: null, auto: [-4.114, 0.508, 0.32, 0.391], car: [-2.265, 0.827, 0.036, 0.113], bus: [-1.985, 0.941, -0.133, 0.15], ambulance: [-2.619, 0.783, 0.125, 0.179] }
/** Estimated hole depth in metres. */
export function depthOf(v: Vehicle, d: Pick<Detection, 'peak' | 'roll' | 'v'>) { const k = DEPTH[v]; return k ? Math.max(0.02, Math.min(0.16, Math.exp(k[0] + k[1] * Math.log(d.peak) + k[2] * Math.log(d.roll + 1) + k[3] * Math.log(Math.max(1, d.v))))) : 0 }
const SMALL: Record<Vehicle, number> = { bike: 3, auto: 3.4, car: 2.6, bus: 2.8, ambulance: 2.5 }
/** What runs on the ESP32. Works one sample at a time with a few bytes of state. */
export class Detector {
  private lp = 0; rms = 0.35; threshold = 1.2; private ev: Sample[] = []; private quiet = 0; private cool = 0
  constructor(public vehicle: Vehicle, public sensitivity = 1) {}
  push(q: Sample): Detection | null {
    this.lp += (q.az - this.lp) * 0.04; const a = q.az - this.lp, two = this.vehicle === 'bike'
    // the bar rises with speed and with how rough the road already is, so a bad road does not spam alerts
    this.threshold = Math.max(0.75, this.rms * 3.4, 0.55 + q.v * 0.05) / this.sensitivity
    const loud = Math.abs(a) > this.threshold || (!two && Math.abs(q.roll) > (6 + q.v * 0.12) / this.sensitivity)
    if (!this.ev.length && !loud) { this.rms += (Math.abs(a) - this.rms) * 0.01; if (this.cool > 0) this.cool--; return null }
    if (!this.ev.length && this.cool > 0) { this.cool--; return null }
    this.ev.push({ ...q, az: a }); this.quiet = loud ? 0 : this.quiet + 1
    // wait long enough for the rear axle to cross as well
    const wait = Math.min(190, Math.max(20, (SPECS[this.vehicle].base / Math.max(2, q.v)) * 100 + 12)); if (this.quiet < wait && this.ev.length < 420) return null
    const E = this.ev; this.ev = []; this.quiet = 0; this.cool = 10
    let side = 0, peak = 0, roll = 0, pitch = 0, first = 0; for (const e of E) { peak = Math.max(peak, Math.abs(e.az)); roll = Math.max(roll, Math.abs(e.roll)); pitch = Math.max(pitch, Math.abs(e.pitch)); if (!side && Math.abs(e.roll) > 5) side = Math.sign(e.roll); if (!first && Math.abs(e.az) > this.threshold * 0.7) first = Math.sign(e.az) }
    const ratio = roll / (pitch + 0.5), v = Math.max(2.5, E[0].v)
    let kind: Detection['kind']
    if (two) kind = first > 0 ? 'breaker' : peak < this.threshold * 1.5 ? 'manhole' : 'pothole' // one track: only the first direction of travel helps
    else if (ratio < 0.42) kind = first >= 0 ? 'breaker' : 'pothole'
    else kind = 'pothole'
    const size = (two ? peak * 1.0 : roll * SPECS[this.vehicle].track * 0.11 + peak * 0.32) * (0.9 + 0.15 * v) // fast wheels skip over a hole, so scale back up
    if (kind === 'pothole' && size < SMALL[this.vehicle] * (0.6 + 0.05 * v)) kind = 'manhole' // too small to be a pothole: a cover or a joint
    return { t: E[0].t, s: E[0].s, kind, peak: peak / G, ratio, ms: (E[E.length - 1].t - E[0].t) * 1000 - wait * 10, severity: Math.max(1, Math.min(10, Math.round(size * 10) / 10)), side: kind !== 'pothole' || !side ? 'both' : side < 0 ? 'left' : 'right', roll, v: E[0].v }
  }
}
