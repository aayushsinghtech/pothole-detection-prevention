import { useEffect, useRef, useState } from 'react'
import { AttributionControl, LngLatBounds, Map as GLMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Graph, P } from '../lib/graph'
import { isOpen } from '../lib/routing'
import type { Pothole } from '../lib/types'
setWorkerUrl(workerUrl)

export interface Line { id: string; pts: P[]; color: string; active: boolean }
export interface Pin { id: string; p: P; label: string; kind: 'start' | 'end' | 'spot' }
export interface MapApi { map: GLMap; mover: (p: P | null, heading?: number, follow?: boolean) => void; fit: (pts: P[], pad?: number | { top: number; bottom: number; left: number; right: number }) => void }
interface Props {
  graph: Graph; potholes?: Pothole[]; lines?: Line[]; pins?: Pin[]; risk?: Float32Array | null; picked?: number[]; selected?: string | null; strong?: Set<string> | null
  center?: P; zoom?: number; pitch?: number; bearing?: number; quiet?: boolean; onClick?: (p: P) => void; onPothole?: (id: string) => void; onReady?: (a: MapApi) => void; label: string
}
const fc = (features: any[]) => ({ type: 'FeatureCollection' as const, features })
let base: Promise<any> | null = null
const json = (f: string) => fetch(import.meta.env.BASE_URL + 'data/' + f).then((r) => r.json())
const loadBase = () => (base ??= Promise.all([json('base.json'), json('places.json')]).then(([b, places]) => ({ ...b, places })))
export const loadPlaces = () => loadBase().then((b) => b.places as [string, string, number, number][])
export const loadWater = () => loadBase().then((b) => b.water.map((w: any) => w[1]) as number[][])
let streets: Promise<number[][]> | null = null
let roadsCache: any = null

export default function MapView(props: Props) {
  const { graph: g } = props, box = useRef<HTMLDivElement>(null), api = useRef<MapApi | null>(null), latest = useRef(props), [ready, setReady] = useState(false), [fail, setFail] = useState(''), pins = useRef<Marker[]>([])
  latest.current = props
  useEffect(() => {
    let dead = false, map: GLMap, car: Marker | null = null
    loadBase().then((b) => {
      if (dead || !box.current) return
      const pairs = (f: number[]) => { const o: P[] = []; for (let i = 0; i < f.length; i += 2) o.push(g.toLngLat([f[i], f[i + 1]])); return o }
      roadsCache ??= fc(g.edges.map((e) => ({ type: 'Feature', id: e.id, properties: { c: e.cls, n: e.name, id: e.id, b: e.bridge ? 1 : 0 }, geometry: { type: 'LineString', coordinates: e.pts.map(g.toLngLat) } })))
      const poly = (l: any[]) => fc(l.map((w) => ({ type: 'Feature', properties: { n: w[0] }, geometry: { type: 'Polygon', coordinates: [pairs(w[1])] } })))
      const wide = (k: number): any => ['interpolate', ['exponential', 1.6], ['zoom'], 10, ['match', ['get', 'c'], 0, 1.7 * k, 1, 1.2 * k, 2, 0.8 * k, 0.5 * k], 14, ['match', ['get', 'c'], 0, 7 * k, 1, 5.5 * k, 2, 4.2 * k, 3 * k], 18, ['match', ['get', 'c'], 0, 34 * k, 1, 28 * k, 2, 22 * k, 16 * k]]
      const round: any = { 'line-cap': 'round', 'line-join': 'round' }, empty = { type: 'geojson', data: fc([]) } as any
      try {
        map = new GLMap({
          container: box.current, attributionControl: false, center: props.center ? g.toLngLat(props.center) : [77.607, 12.985], zoom: props.zoom ?? 11.6, pitch: props.pitch ?? 0, bearing: props.bearing ?? 0, maxBounds: [[77.40, 12.83], [77.83, 13.14]], minZoom: 10, maxZoom: 18.5,
          style: { version: 8, sources: {
            parks: { type: 'geojson', data: poly(b.parks) }, water: { type: 'geojson', data: poly(b.water) }, streets: empty, roads: { type: 'geojson', data: roadsCache, tolerance: 0.3 }, risk: empty,
            metro: { type: 'geojson', data: fc(b.metro.map((m: number[]) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pairs(m) } }))) },
            lines: empty, holes: empty,
            places: { type: 'geojson', data: fc(b.places.map((p: any) => ({ type: 'Feature', properties: { n: p[0], t: p[1] }, geometry: { type: 'Point', coordinates: g.toLngLat([p[2], p[3]]) } }))) } },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': '#eceee9' } },
            { id: 'parks', type: 'fill', source: 'parks', paint: { 'fill-color': '#cbe0bd' } }, { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': '#9fcbe6' } },
            { id: 'streets', type: 'line', source: 'streets', minzoom: 12.2, layout: round, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.5, 14, 1.8, 18, 11] } },
            { id: 'metro', type: 'line', source: 'metro', paint: { 'line-color': '#7a5ea8', 'line-width': 1.4, 'line-dasharray': [3, 2], 'line-opacity': 0.55 } },
            { id: 'case', type: 'line', source: 'roads', layout: { ...round, 'line-sort-key': ['-', 0, ['get', 'c']] }, paint: { 'line-color': '#a9aea6', 'line-width': wide(1.34) } },
            { id: 'roads', type: 'line', source: 'roads', layout: { ...round, 'line-sort-key': ['-', 0, ['get', 'c']] }, paint: { 'line-color': ['match', ['get', 'c'], 0, '#ffd257', 1, '#ffe9a6', '#ffffff'], 'line-width': wide(1) } },
            { id: 'risk', type: 'line', source: 'risk', layout: round, paint: { 'line-color': ['interpolate', ['linear'], ['get', 'r'], 0.15, '#ffe08a', 0.6, '#f07b1a', 0.95, '#a50f1a'], 'line-width': wide(1.15) } },
            { id: 'picked', type: 'line', source: 'risk', filter: ['==', ['get', 'k'], 1], layout: round, paint: { 'line-color': '#0f7a43', 'line-width': wide(1.6) } },
            { id: 'lines-case', type: 'line', source: 'lines', layout: { ...round, 'line-sort-key': ['get', 'z'] }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5, 14, 11, 18, 26], 'line-opacity': ['case', ['==', ['get', 'z'], 1], 1, 0.75] } },
            { id: 'lines', type: 'line', source: 'lines', layout: { ...round, 'line-sort-key': ['get', 'z'] }, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 14, 7, 18, 18], 'line-opacity': ['case', ['==', ['get', 'z'], 1], 1, 0.4] } },
            { id: 'road-names', type: 'symbol', source: 'roads', minzoom: 13.2, filter: ['all', ['!=', ['get', 'n'], ''], ['<=', ['get', 'c'], 3]], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Overpass', 'sans-serif'], 'text-size': 12, 'symbol-spacing': 380 }, paint: { 'text-color': '#3c4147', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
            { id: 'holes', type: 'circle', source: 'holes', layout: { 'circle-sort-key': ['+', ['get', 's'], ['*', 20, ['get', 'o']]] }, paint: { 'circle-color': ['interpolate', ['linear'], ['get', 's'], 2, '#ffc629', 5.5, '#f07b1a', 8, '#c81e1e'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10.5, ['+', 0.7, ['*', 0.17, ['get', 's']]], 14, ['+', 3, ['*', 0.45, ['get', 's']]], 17, ['+', 6, ['*', 0.9, ['get', 's']]]], 'circle-stroke-color': ['case', ['==', ['get', 'on'], 1], '#17191d', '#fff'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, ['case', ['==', ['get', 'on'], 1], 4, 0.3], 14, ['case', ['==', ['get', 'on'], 1], 4, 1.4]], 'circle-opacity': ['get', 'o'], 'circle-stroke-opacity': ['get', 'o'] } },
            { id: 'areas', type: 'symbol', source: 'places', filter: ['==', ['get', 't'], 'area'], maxzoom: 15, layout: { 'text-field': ['get', 'n'], 'text-font': ['Overpass', 'sans-serif'], 'text-size': ['interpolate', ['linear'], ['zoom'], 10.5, 11, 13, 15], 'text-padding': 8 }, paint: { 'text-color': '#17191d', 'text-halo-color': 'rgba(255,255,255,.92)', 'text-halo-width': 1.8 } },
            { id: 'marks', type: 'symbol', source: 'places', filter: ['==', ['get', 't'], 'landmark'], minzoom: 12.4, layout: { 'text-field': ['get', 'n'], 'text-font': ['Overpass', 'sans-serif'], 'text-size': 12, 'text-max-width': 8 }, paint: { 'text-color': '#5b3a8c', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
          ] },
        })
      } catch { setFail('This browser cannot draw the map because WebGL is turned off.'); return }
      map.addControl(new AttributionControl({ compact: true, customAttribution: 'Roads: Overture Maps, © OpenStreetMap contributors' }))
      if (!props.quiet) map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
      if (props.quiet) map.scrollZoom.disable()
      map.on('load', () => {
        if (dead) return
        const a: MapApi = { map, fit: (pts, pad = 60) => { const bb = new LngLatBounds(); pts.forEach((p) => bb.extend(g.toLngLat(p))); map.fitBounds(bb, { padding: pad, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900, maxZoom: 15.5 }) },
          mover: (p, heading = 0, follow = false) => {
            if (!p) { car?.remove(); car = null; return } const l = g.toLngLat(p)
            if (!car) { const el = document.createElement('div'); el.className = 'mover'; el.innerHTML = '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="20" r="18" fill="#17191d" stroke="#fff" stroke-width="3"/><path d="M20 8l9 21-9-5-9 5z" fill="#ffc629"/></svg>'; car = new Marker({ element: el, rotationAlignment: 'map' }).setLngLat(l).addTo(map) }
            car.setLngLat(l).setRotation((heading * 180) / Math.PI); if (follow) map.jumpTo({ center: l })
          } }
        api.current = a; setReady(true); latest.current.onReady?.(a)
        streets ??= json('streets.json')
        streets.then((s) => { if (!dead) (map.getSource('streets') as GeoJSONSource)?.setData(fc([{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: s.map((f) => { let x = f[0], y = f[1]; const o = [g.toLngLat([x, y])]; for (let i = 2; i < f.length; i += 2) o.push(g.toLngLat([(x += f[i]), (y += f[i + 1])])); return o }) } }])) }).catch(() => { streets = null })
      })
      map.on('click', (e) => {
        const L = latest.current; if (L.onPothole) { const r = 9, h = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['holes'] })[0]; if (h) return L.onPothole(h.properties.id) }
        L.onClick?.(g.fromLngLat([e.lngLat.lng, e.lngLat.lat]))
      })
      map.on('mousemove', 'holes', () => { if (latest.current.onPothole) map.getCanvas().style.cursor = 'pointer' }); map.on('mouseleave', 'holes', () => { map.getCanvas().style.cursor = '' })
    }).catch((e) => setFail('The map data did not load. ' + e.message))
    return () => { dead = true; pins.current.forEach((m) => m.remove()); map?.remove(); api.current = null }
  }, [g])

  const { potholes, selected, strong, lines, risk, picked } = props
  useEffect(() => { if (ready) (api.current!.map.getSource('holes') as GeoJSONSource).setData(fc((potholes ?? []).filter((p) => isOpen(p) || p.id === selected).map((p) => ({ type: 'Feature', properties: { id: p.id, s: p.severity, on: p.id === selected && !strong ? 1 : 0, o: strong ? (strong.has(p.id) ? 1 : 0.22) : p.id === selected ? 1 : p.status === 'detected' ? 0.6 : 0.95 }, geometry: { type: 'Point', coordinates: g.toLngLat(g.at(p.edge, p.d).p) } })))) }, [ready, potholes, selected, strong])
  useEffect(() => { if (ready) (api.current!.map.getSource('lines') as GeoJSONSource).setData(fc((lines ?? []).map((l) => ({ type: 'Feature', properties: { color: l.color, z: l.active ? 1 : 0 }, geometry: { type: 'LineString', coordinates: l.pts.map(g.toLngLat) } })))) }, [ready, lines])
  useEffect(() => { if (!ready) return; const k = new Set(picked); (api.current!.map.getSource('risk') as GeoJSONSource).setData(risk ? fc(g.edges.filter((e) => risk[e.id] > 0.1 || k.has(e.id)).map((e) => ({ type: 'Feature', properties: { r: risk[e.id], k: k.has(e.id) ? 1 : 0 }, geometry: { type: 'LineString', coordinates: e.pts.map(g.toLngLat) } }))) : fc([])) }, [ready, risk, picked])
  useEffect(() => {
    if (!ready) return; pins.current.forEach((m) => m.remove())
    pins.current = (props.pins ?? []).map((p) => { const el = document.createElement('div'); el.className = 'pin ' + p.kind; el.textContent = p.label; return new Marker({ element: el, anchor: 'bottom' }).setLngLat(g.toLngLat(p.p)).addTo(api.current!.map) })
  }, [ready, props.pins])
  return <div className="map" role="region" aria-label={props.label}><div ref={box} className="map-gl" />{fail && <p className="map-fail">{fail}</p>}{!ready && !fail && <p className="map-fail">Drawing the map…</p>}</div>
}
