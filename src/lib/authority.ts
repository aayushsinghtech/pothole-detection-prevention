import { CLASS_NAMES, type Graph } from './graph'
import type { Pothole, Status } from './types'
export const STATUS: Record<Status, { label: string; color: string }> = {
  detected: { label: 'Needs a second sighting', color: '#6b7280' }, verified: { label: 'Verified', color: '#c81e1e' }, assigned: { label: 'Crew assigned', color: '#b45309' },
  repaired: { label: 'Repair on trial', color: '#1d5fd1' }, closed: { label: 'Closed', color: '#0f7a43' },
}
// Working assumptions for the prototype. A real deployment needs each agency's official road list.
export const agencyOf = (cls: number) => (cls === 0 ? { name: 'Highway authority', short: 'Highways', days: 2 } : cls <= 2 ? { name: 'City corporation, major roads wing', short: 'Major roads', days: 4 } : { name: 'City corporation, ward engineer', short: 'Ward office', days: 7 })
const TRAFFIC = [1, 0.9, 0.7, 0.5, 0.35]
/** 0 to 100. Severity leads, then traffic exposure, then how long it has waited. */
export function priority(g: Graph, p: Pothole, now = Date.now()) {
  const age = Math.min(1, (now - p.created) / 864e5 / 30); return Math.round(100 * (0.55 * Math.pow(p.severity / 10, 1.2) + 0.3 * TRAFFIC[g.edges[p.edge].cls] + 0.15 * age))
}
export const dueIn = (g: Graph, p: Pothole, now = Date.now()) => agencyOf(g.edges[p.edge].cls).days - (now - p.statusAt) / 864e5
export const patchCost = (sev: number) => Math.round((900 + 420 * sev) / 100) * 100
export const size = (sev: number) => ({ depth: Math.round(2 + sev * 1.1), width: Math.round(25 + sev * 8) })
export function letter(g: Graph, p: Pothole) {
  const [lng, lat] = g.toLngLat(g.at(p.edge, p.d).p), e = g.edges[p.edge], z = size(p.severity), a = agencyOf(e.cls)
  return { subject: `Pothole ${p.id} on ${g.roadName(p.edge)}, severity ${p.severity}/10`, body: `To: ${a.name}

A pothole needs repair at the location below.

Ticket: ${p.id}
Road: ${g.roadName(p.edge)} (${CLASS_NAMES[e.cls].toLowerCase()})
Location: ${lat.toFixed(6)}, ${lng.toFixed(6)}
Map: https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}
Severity: ${p.severity} out of 10 (about ${z.width} cm wide and ${z.depth} cm deep, estimated)
Evidence: ${p.sources.camera} camera, ${p.sources.sensor} in-vehicle sensor and ${p.sources.citizen} citizen sightings
Confidence: ${Math.round(p.conf * 100)}%
First seen: ${new Date(p.created).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}

Requested action: repair within ${a.days} days. After the repair is reported, passing vehicles will check the surface and the ticket closes only when it is smooth.` }
}
export function csv(g: Graph, ps: Pothole[]) {
  const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`
  return ['ticket,road,road_class,latitude,longitude,severity,confidence,status,agency,priority,first_seen', ...ps.map((p) => { const [x, y] = g.toLngLat(g.at(p.edge, p.d).p), c = g.edges[p.edge].cls; return [p.id, g.roadName(p.edge), CLASS_NAMES[c], y.toFixed(6), x.toFixed(6), p.severity, p.conf.toFixed(2), STATUS[p.status].label, agencyOf(c).name, priority(g, p), new Date(p.created).toISOString()].map(q).join(',') })].join('\n')
}
