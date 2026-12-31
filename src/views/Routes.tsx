import { useEffect, useMemo, useRef, useState } from 'react'
import MapView, { loadPlaces, type MapApi } from '../components/MapView'
import { Choice, Note } from '../components/ui'
import type { Graph, P, Snap } from '../lib/graph'
import { findRoute, googleMapsUrl, indexPotholes, pointAt, VEHICLES, type Mode, type Period, type Route } from '../lib/routing'
import { useStore } from '../lib/store'
import type { Vehicle } from '../lib/types'

export const MODES: Record<Mode, { label: string; color: string; text: string }> = { fastest: { label: 'Fastest', color: '#1d5fd1', text: 'Least time' }, smoothest: { label: 'Smoothest', color: '#0f7a43', text: 'Fewest jolts for a little more time' }, safest: { label: 'Safest', color: '#6d35b5', text: 'Avoids deep potholes, big junctions and dark lanes' } }
const SAY = { en: ['en-IN', (m: number) => `Pothole in ${m} metres. Slow down.`], hi: ['hi-IN', () => 'आगे गड्ढा है, धीरे चलाएं'], kn: ['kn-IN', () => 'ಮುಂದೆ ಗುಂಡಿ ಇದೆ, ನಿಧಾನವಾಗಿ ಚಲಿಸಿ'], off: ['', () => ''] } as const
type Place = { name: string; p: P }
function Search({ id, label, value, places, on, onMap, arming }: { id: string; label: string; value: string; places: Place[]; on: (p: Place) => void; onMap: () => void; arming: boolean }) {
  const [q, setQ] = useState<string | null>(null), [i, setI] = useState(0), list = q === null ? [] : places.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 7), take = (p?: Place) => { if (p) { on(p); setQ(null) } }
  return <div className="search"><label htmlFor={id}>{label}</label><input id={id} role="combobox" aria-expanded={!!list.length} aria-controls={id + 'l'} autoComplete="off" value={q ?? value} placeholder="Search a place" onFocus={(e) => { setQ(''); setI(0); e.target.select() }} onChange={(e) => { setQ(e.target.value); setI(0) }} onBlur={() => setTimeout(() => setQ(null), 160)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { setI(Math.min(list.length - 1, i + 1)); e.preventDefault() } else if (e.key === 'ArrowUp') { setI(Math.max(0, i - 1)); e.preventDefault() } else if (e.key === 'Enter') { take(list[i]); e.currentTarget.blur() } else if (e.key === 'Escape') e.currentTarget.blur() }} />
    <button type="button" aria-pressed={arming} onClick={onMap}>{arming ? 'Click map' : 'On map'}</button>{q !== null && <ul id={id + 'l'} role="listbox">{list.map((p, k) => <li key={p.name} role="option" aria-selected={k === i} onPointerDown={() => take(p)}>{p.name}</li>)}{!list.length && <li className="empty">No place by that name in the mapped area</li>}</ul>}</div>
}
export default function Routes({ graph: g }: { graph: Graph }) {
  const potholes = useStore((s) => s.potholes), [places, setPlaces] = useState<Place[]>([]), [from, setFrom] = useState<Place | null>(null), [to, setTo] = useState<Place | null>(null), [arm, setArm] = useState<'from' | 'to' | null>(null)
  const [vehicle, setVehicle] = useState<Vehicle>('car'), [period, setPeriod] = useState<Period>('day'), [rain, setRain] = useState(false), [mode, setMode] = useState<Mode>('smoothest'), [api, setApi] = useState<MapApi | null>(null), [drive, setDrive] = useState<{ at: number; next: string } | null>(null), [lang, setLang] = useState<keyof typeof SAY>('en'), lr = useRef(lang), stop = useRef(0)
  lr.current = lang
  useEffect(() => { loadPlaces().then((l) => { const q = l.map(([name, , x, y]) => ({ name, p: [x, y] as P })); setPlaces(q); setFrom(q.find((p) => p.name.startsWith('Ramaiah Inst'))!); setTo(q.find((p) => p.name === 'HSR Layout')!) }) }, [])
  const idx = useMemo(() => indexPotholes(potholes), [potholes])
  const ends = useMemo(() => (from && to ? ([g.snap(from.p), g.snap(to.p)] as [Snap, Snap]) : null), [from, to, g])
  const routes = useMemo(() => { if (!ends) return null; const o = {} as Record<Mode, Route>; for (const m of Object.keys(MODES) as Mode[]) { const r = findRoute(g, idx, ends[0], ends[1], m, { vehicle, period, rain }); if (!r) return null; o[m] = r } return o }, [ends, idx, vehicle, period, rain, g])
  const pins = useMemo(() => (from && to ? [{ id: 'a', p: from.p, label: from.name, kind: 'start' as const }, { id: 'b', p: to.p, label: to.name, kind: 'end' as const }] : []), [from, to])
  const lines = useMemo(() => (routes ? (Object.keys(MODES) as Mode[]).map((m) => ({ id: m, pts: routes[m].pts, color: MODES[m].color, active: m === mode })) : []), [routes, mode])
  const strong = useMemo(() => (routes ? new Set(routes[mode].hits.map((h) => h.ph.id)) : null), [routes, mode])
  const pad = () => (innerWidth > 900 ? { top: 90, bottom: 60, left: 60, right: 60 } : { top: 60, bottom: 40, left: 40, right: 40 })
  useEffect(() => { if (api && routes) api.fit([...routes.fastest.pts, ...routes.smoothest.pts], pad()) }, [api, ends])
  const halt = () => { cancelAnimationFrame(stop.current); stop.current = 0; setDrive(null); api?.mover(null); try { speechSynthesis.cancel() } catch { /* no speech here */ } }
  useEffect(() => halt, [mode, routes, api])
  const go = () => {
    if (!routes || !api) return; if (stop.current) { halt(); api.fit(routes[mode].pts, pad()); return }
    const r = routes[mode], speed = Math.max(110, r.metres / 75); let at = 0, last = performance.now(), said = -1, tick = 0; api.map.jumpTo({ center: g.toLngLat(r.pts[0]), zoom: 15.2 })
    const f = (now: number) => {
      at = Math.min(r.metres, at + (speed * Math.min(80, now - last)) / 1000); last = now; const q = pointAt(r, at); api.mover(q.p, q.heading, true); const n = r.hits.findIndex((h) => h.at > at), h = r.hits[n]
      if (h && h.at - at < speed * 1.6 && said !== n) { said = n; const [code, fn] = SAY[lr.current]; if (code) try { const u = new SpeechSynthesisUtterance(fn(80)); u.lang = code; speechSynthesis.cancel(); speechSynthesis.speak(u) } catch { /* no speech here */ } }
      if (tick++ % 5 === 0) setDrive({ at, next: h ? (h.at - at < speed * 1.6 ? `Pothole ahead on ${g.roadName(h.ph.edge)}, severity ${h.ph.severity.toFixed(1)}` : `Clear for ${((h.at - at) / 1000).toFixed(1)} km`) : 'Clear to the end' }); if (at >= r.metres) { halt(); api.fit(r.pts, pad()); return } stop.current = requestAnimationFrame(f)
    }; stop.current = requestAnimationFrame(f)
  }
  const F = routes?.fastest, R = routes?.[mode], mins = (r: Route) => Math.round(r.seconds / 60), extra = F && R ? mins(R) - mins(F) : 0, max = Math.max(1, ...(routes ? Object.values(routes).map((r) => r.hits.length) : [1])), url = R ? googleMapsUrl(g, R, mode === 'fastest' ? null : F!, matchMedia('(pointer: coarse)').matches ? 3 : 8) : '#', same = !!(F && R && mode !== 'fastest' && F.metres === R.metres && F.hits.length === R.hits.length)
  return <div className="view mapview"><aside className="panel">
    <h1>Smoother, safer routes</h1><Search id="from" label="From" value={from?.name ?? ''} places={places} on={setFrom} onMap={() => setArm(arm === 'from' ? null : 'from')} arming={arm === 'from'} /><Search id="to" label="To" value={to?.name ?? ''} places={places} on={setTo} onMap={() => setArm(arm === 'to' ? null : 'to')} arming={arm === 'to'} />
    <Choice label="Travelling by" value={vehicle} options={(Object.keys(VEHICLES) as Vehicle[]).map((k) => [k, VEHICLES[k].label])} on={setVehicle} /><div className="two"><Choice label="When" value={period} options={[['day', 'Midday'], ['peak', 'Peak'], ['night', 'Night']]} on={setPeriod} /><Choice label="Weather" value={rain ? 'r' : 'd'} options={[['d', 'Dry'], ['r', 'Rain']]} on={(v) => setRain(v === 'r')} /></div>
    <div className="routes">{routes && (Object.keys(MODES) as Mode[]).map((m) => { const r = routes[m]; return <button key={m} className="route" aria-pressed={m === mode} style={{ ['--c' as any]: MODES[m].color }} onClick={() => setMode(m)}><span className="rl"><b>{MODES[m].label}</b><i>{MODES[m].text}</i></span><span className="rt">{mins(r)} min<i>{(r.metres / 1000).toFixed(1)} km</i></span><span className="rb"><span style={{ width: (r.hits.length / max) * 100 + '%' }} /></span><span className="rh"><b>{r.hits.length}</b> potholes, {r.severe} deep</span><span className="rh">Ride comfort <b>{r.comfort}</b>/100</span></button> })}{ends && !routes && <p className="bad">No drivable road links these two places.</p>}</div>
    {F && R && <p className="sum">{mode === 'fastest' ? `The quickest way crosses ${F.hits.length} potholes.` : same ? 'The fastest route is already the best one here.' : <>For <b>{extra <= 0 ? 'under a minute' : `${extra} more minute${extra > 1 ? 's' : ''}`}</b>, this route avoids <b>{Math.max(0, F.hits.length - R.hits.length)}</b> of {F.hits.length} potholes.</>}</p>}
    <div className="row"><button className="btn dark" disabled={!routes} onClick={go}>{drive ? 'Stop' : 'Preview the drive'}</button><a className="btn go" href={url} target="_blank" rel="noreferrer">Open in Google Maps</a></div>
    <Choice label="Spoken alerts" value={lang} options={[['en', 'English'], ['hi', 'हिन्दी'], ['kn', 'ಕನ್ನಡ'], ['off', 'Off']]} on={setLang} />
    <Note>Bright dots are potholes on your side of this route. Faded ones are elsewhere or on the opposite side. Google Maps has no pothole setting, so this app finds the route and hands Google stops along it. Google may still choose its own roads between stops. Times use average speeds, not live traffic.</Note></aside>
    <MapView graph={g} potholes={potholes} strong={strong} lines={lines} pins={pins} label="Route map" onReady={setApi} onClick={(p) => { const n = { name: g.roadName(g.snap(p).edge), p }; if (arm === 'from') setFrom(n); else if (arm === 'to') setTo(n); setArm(null) }} />
    {drive && <div className="driving"><b>{drive.next}</b><progress value={drive.at} max={R?.metres ?? 1} /></div>}</div>
}
