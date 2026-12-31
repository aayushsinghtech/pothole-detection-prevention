// Shared state for every screen. Seeded data is recomputed; only changes are saved,
// and other tabs of the same browser stay in step (open the map and the authority desk side by side).
import { useSyncExternalStore } from 'react'
import { loadGraph, type Graph } from './graph'
import { fuse, seedPotholes, wearOf } from './seed'
import type { Pothole, Source, Status } from './types'

export type View = 'overview' | 'camera' | 'sensor' | 'routes' | 'authority' | 'prevention' | 'about'
interface State { graph: Graph | null; wear: number[]; error: string; potholes: Pothole[]; focus: string | null; guide: number | null; toast: { id: number; text: string } | null }
const KEY = 'pdp-v1'
let s: State = { graph: null, wear: [], error: '', potholes: [], focus: null, guide: null, toast: null }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { s = { ...s, ...p }; subs.forEach((f) => f()) }
export const get = () => s
export const useStore = <T,>(sel: (s: State) => T): T => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => sel(s))

let seeded: Pothole[] = [], changed = new Map<string, Pothole>()
const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(KEY) : null
const readSaved = () => { try { return new Map<string, Pothole>(JSON.parse(localStorage.getItem(KEY) || '[]').map((p: Pothole) => [p.id, p])) } catch { return new Map<string, Pothole>() } }
function save() { try { localStorage.setItem(KEY, JSON.stringify([...changed.values()])) } catch { /* storage full or blocked: the demo still works in memory */ } chan?.postMessage(1) }
const merged = () => { const ids = new Set(seeded.map((p) => p.id)); return [...[...changed.values()].filter((p) => !ids.has(p.id)), ...seeded.map((p) => changed.get(p.id) ?? p)] }

export async function boot() {
  try {
    const graph = await loadGraph(), wear = wearOf(graph); seeded = seedPotholes(graph, wear, Date.now()); changed = readSaved()
    set({ graph, wear, potholes: merged(), error: '' })
    chan?.addEventListener('message', () => { changed = readSaved(); set({ potholes: merged() }) })
  } catch (e) { set({ error: String((e as Error).message || e) }) }
}
function put(p: Pothole) { changed.set(p.id, p); save(); set({ potholes: s.potholes.some((q) => q.id === p.id) ? s.potholes.map((q) => (q.id === p.id ? p : q)) : [p, ...s.potholes] }) }
export function toast(text: string) { const id = Date.now(); set({ toast: { id, text } }); setTimeout(() => s.toast?.id === id && set({ toast: null }), 4200) }
export const setFocus = (focus: string | null) => set({ focus })
export const setGuide = (guide: number | null) => set({ guide })
export const find = (id: string | null) => s.potholes.find((p) => p.id === id) ?? null

/** Report a sighting. Within 25 m of a known pothole on the same side it is the same pothole. */
export function sight(at: { edge: number; d: number; fwd: boolean }, source: Source, severity: number, note: string, photo?: string): { p: Pothole; isNew: boolean } {
  const now = Date.now(), old = s.potholes.find((p) => p.edge === at.edge && p.fwd === at.fwd && p.status !== 'closed' && Math.abs(p.d - at.d) < 25)
  if (old) {
    const sources = { ...old.sources, [source]: old.sources[source] + 1 }, conf = fuse(sources), n = old.sources.camera + old.sources.sensor + old.sources.citizen
    let status = old.status; const events = [...old.events, { t: now, text: note }]
    if (status === 'detected' && conf >= 0.85) { status = 'verified'; events.push({ t: now + 1, text: `Verified at ${Math.round(conf * 100)}% confidence by independent sightings` }) }
    const p: Pothole = { ...old, sources, conf, status, events, photo: photo ?? old.photo, severity: Math.round(((old.severity * n + severity) / (n + 1)) * 10) / 10, jolts: old.status === 'repaired' ? old.jolts + 1 : old.jolts, statusAt: status === old.status ? old.statusAt : now }
    put(p); return { p, isNew: false }
  }
  const sources = { camera: 0, sensor: 0, citizen: 0, [source]: 1 }
  const p: Pothole = { id: 'BLR-N' + (now % 1e5).toString().padStart(5, '0'), ...at, severity: Math.round(severity * 10) / 10, sources, conf: fuse(sources), status: 'detected', created: now, statusAt: now, passes: 0, jolts: 0, photo, mine: true, events: [{ t: now, text: note }] }
  put(p); return { p, isNew: true }
}
export function advance(id: string, status: Status, text: string, extra: Partial<Pothole> = {}) {
  const p = find(id); if (p) put({ ...p, ...extra, status, statusAt: Date.now(), events: [...p.events, { t: Date.now(), text }] })
}
export const PASSES = 10
/** A fleet vehicle drove over a repaired spot. Ten smooth passes close the ticket; two jolts reopen it. */
export function pass(id: string) {
  const p = find(id); if (!p || p.status !== 'repaired') return
  const jolt = !!p.poor && (p.passes + p.jolts) % 3 !== 0, q = { ...p, passes: p.passes + (jolt ? 0 : 1), jolts: p.jolts + (jolt ? 1 : 0) }
  if (q.jolts >= 2) return advance(id, 'assigned', `Reopened: ${q.jolts} of ${q.passes + q.jolts} vehicles still felt a jolt after the repair`, { passes: 0, jolts: 0, poor: false, reopened: (p.reopened ?? 0) + 1 })
  if (q.passes >= PASSES) return advance(id, 'closed', `Closed: ${PASSES} vehicles in a row passed smoothly`, { passes: q.passes, jolts: 0 })
  put(q)
}
export function resetAll() { changed = new Map(); save(); set({ potholes: merged(), focus: null, guide: null }); toast('Demo data restored') }
