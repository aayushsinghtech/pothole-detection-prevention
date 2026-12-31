// What the box keeps from a drive: one 24-byte packet per event, and a roughness score for every 100 m.
import type { Detection, Sample, Thing } from './physics'

export interface Fix { lat: number; lon: number; heading: number }
export interface Event extends Fix { device: number; time: number; speed: number; kind: Thing; side: Detection['side']; severity: number; peak: number; depth: number; ms: number; roll: number; rough: number }
export const PACKET = 24
const KINDS: Thing[] = ['pothole', 'breaker', 'manhole'], SIDES: Detection['side'][] = ['both', 'left', 'right'], u8 = (x: number) => Math.max(0, Math.min(255, Math.round(x)))
export function pack(e: Event): Uint8Array {
  const b = new Uint8Array(PACKET), v = new DataView(b.buffer); v.setUint16(0, e.device); v.setUint32(2, Math.floor(e.time / 1000)); v.setInt32(6, Math.round(e.lat * 1e7)); v.setInt32(10, Math.round(e.lon * 1e7))
  b[14] = u8((((e.heading % 360) + 360) % 360) / 2); b[15] = u8(e.speed); b[16] = KINDS.indexOf(e.kind) | (SIDES.indexOf(e.side) << 4); b[17] = u8(e.severity * 10); b[18] = u8(e.peak * 50); b[19] = u8(e.depth * 1000); b[20] = u8(e.ms / 10); b[21] = u8(e.roll); b[22] = u8(e.rough * 20); b[23] = b.slice(0, 23).reduce((s, x) => (s + x) & 255, 0); return b
}
/** Null when the checksum says the packet was damaged on the way. */
export function unpack(b: Uint8Array): Event | null {
  if (b.length !== PACKET || b.slice(0, 23).reduce((s, x) => (s + x) & 255, 0) !== b[23]) return null; const v = new DataView(b.buffer, b.byteOffset)
  return { device: v.getUint16(0), time: v.getUint32(2) * 1000, lat: v.getInt32(6) / 1e7, lon: v.getInt32(10) / 1e7, heading: b[14] * 2, speed: b[15], kind: KINDS[b[16] & 15], side: SIDES[b[16] >> 4], severity: b[17] / 10, peak: b[18] / 50, depth: b[19] / 1000, ms: b[20] * 10, roll: b[21], rough: b[22] / 20 }
}
export const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ')
/** Roughness: how strongly the body shakes up and down over each 100 m, as an RMS in m/s². */
export class Roughness {
  sections: { sum: number; n: number; holes: number }[]; private mean = 0
  constructor(public loop: number, public step = 100) { this.sections = Array.from({ length: Math.ceil(loop / step) }, () => ({ sum: 0, n: 0, holes: 0 })) }
  at(s: number) { return this.sections[Math.floor((((s % this.loop) + this.loop) % this.loop) / this.step)] }
  push(q: Sample) { this.mean += (q.az - this.mean) * 0.02; const c = this.at(q.s), a = q.az - this.mean; c.sum += a * a; c.n++ }
  value(i: number) { const c = this.sections[i]; return c.n > 100 ? Math.sqrt(c.sum / c.n) : null }
}
export const grade = (r: number | null) => (r === null ? 'not driven yet' : r < 0.35 ? 'smooth' : r < 0.75 ? 'fair' : 'rough')
export const gradeColor = (r: number | null) => ({ 'not driven yet': '#d9dcd6', smooth: '#0f7a43', fair: '#e0a100', rough: '#c81e1e' })[grade(r)]
const row = (a: (string | number)[]) => a.map((x) => (typeof x === 'string' && /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(',')
export const eventsCsv = (E: Event[]) => [row(['time', 'latitude', 'longitude', 'heading_deg', 'speed_kmh', 'type', 'wheel_side', 'severity_10', 'peak_g', 'depth_cm', 'duration_ms', 'roll_rate_deg_s', 'roughness_rms'])].concat(E.map((e) => row([new Date(e.time).toISOString(), e.lat.toFixed(7), e.lon.toFixed(7), Math.round(e.heading), Math.round(e.speed), e.kind, e.side, e.severity, e.peak.toFixed(2), e.kind === 'pothole' ? (e.depth * 100).toFixed(1) : '', Math.round(e.ms), e.roll.toFixed(1), e.rough.toFixed(2)]))).join('\n')
export const rawCsv = (S: Sample[]) => [row(['seconds', 'metres', 'up_down_ms2', 'roll_rate_deg_s', 'pitch_rate_deg_s', 'speed_kmh'])].concat(S.map((q) => row([q.t.toFixed(2), q.s.toFixed(2), q.az.toFixed(3), q.roll.toFixed(2), q.pitch.toFixed(2), (q.v * 3.6).toFixed(1)]))).join('\n')
