import { useCallback, useEffect, useRef, useState } from 'react'
import DetectWorker from '../workers/detect?worker'
import MapView from '../components/MapView'
import { Choice, Note, Sev, Slider, sevColor } from '../components/ui'
import { demoRoad, DEMO_SPOT, roadAt } from '../lib/demo'
import type { Graph } from '../lib/graph'
import { setFocus, sight, toast, useStore } from '../lib/store'
import { size } from '../lib/authority'

interface Box { x0: number; y0: number; x1: number; y1: number; p: number }
type Kind = 'clear' | 'hard' | 'trick'
export interface Photo { file: string; kind: Kind; why?: string; truth?: [number, number, number, number][]; name: string; by: string; lic: string; page: string }
const BASE = import.meta.env.BASE_URL, KINDS: [Kind, string][] = [['clear', 'Clear'], ['hard', 'Difficult'], ['trick', 'Tricks: no pothole']]
/** How many labelled potholes the model found: boxes that overlap by at least 30%, each used once. */
export function matched(truth: number[][], found: Box[]) { const used = new Set<number>(); return truth.filter(([a, b, c, d]) => { let best = -1, top = 0.3; found.forEach((f, i) => { const w = Math.min(c, f.x1) - Math.max(a, f.x0), h = Math.min(d, f.y1) - Math.max(b, f.y0); if (w <= 0 || h <= 0 || used.has(i)) return; const k = (w * h) / ((c - a) * (d - b) + (f.x1 - f.x0) * (f.y1 - f.y0) - w * h); if (k > top) { top = k; best = i } }); if (best < 0) return false; used.add(best); return true }).length }
/** Severity from apparent size. Things low in the frame are close, so they are scaled down. */
export const severity = (b: Box) => { const near = 0.35 + 1.15 * b.y1, w = (b.x1 - b.x0) / near, h = (b.y1 - b.y0) / near; return Math.max(1, Math.min(10, Math.round((1.4 + 15 * Math.sqrt(w * h)) * 10) / 10)) }
let worker: Worker | null = null
export default function Camera({ graph: g, go }: { graph: Graph; go: (v: any) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]), [kind, setKind] = useState<Kind>('clear'), [answers, setAnswers] = useState(false), [src, setSrc] = useState<{ kind: 'photo' | 'video' | 'live'; url: string; name: string; credit?: Photo } | null>(null)
  const [light, setLight] = useState(100), [rain, setRain] = useState(0), [blur, setBlur] = useState(0), [min, setMin] = useState(0.35)
  const [boxes, setBoxes] = useState<Box[]>([]), [ms, setMs] = useState(0), [state, setState] = useState<'loading' | 'busy' | 'ready' | 'error'>('loading'), [prog, setProg] = useState(0), [err, setErr] = useState('')
  const [place, setPlace] = useState<'demo' | 'gps' | 'map'>('demo'), [at, setAt] = useState(() => roadAt(g, demoRoad(g), DEMO_SPOT)), [sent, setSent] = useState<string | null>(null)
  const media = useRef<HTMLImageElement | HTMLVideoElement | null>(null), view = useRef<HTMLCanvasElement>(null), busy = useRef(false), again = useRef(false), seq = useRef(0), stream = useRef<MediaStream | null>(null), cond = useRef({ light, rain, blur }), last = useRef<Box[]>([]), focus = useStore((s) => s.focus)
  cond.current = { light, rain, blur }
  const paint = useCallback(() => {
    const m = media.current, c = view.current; if (!m || !c) return null; const W = 'videoWidth' in m ? m.videoWidth : m.naturalWidth, H = 'videoHeight' in m ? m.videoHeight : m.naturalHeight; if (!W) return null
    const k = Math.min(1, 1280 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    const x = c.getContext('2d')!, q = cond.current; x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, w, h)
    if (q.blur) { const f = 1 + q.blur * 1.1, t = document.createElement('canvas'); t.width = Math.max(8, w / f); t.height = Math.max(8, h / f); t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height); x.drawImage(t, 0, 0, w, h) }
    if (q.light < 100) { x.globalCompositeOperation = 'multiply'; const v = Math.round((q.light / 100) * 255); x.fillStyle = `rgb(${v},${v},${Math.min(255, v + 12)})`; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over' }
    if (q.rain) { x.fillStyle = `rgba(170,182,192,${q.rain * 0.0035})`; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(235,242,248,.5)'; x.lineWidth = Math.max(1, w / 900); let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); x.beginPath(); for (let i = 0; i < q.rain * 7; i++) { const a = r() * w, b = r() * h, L = h * (0.02 + r() * 0.04); x.moveTo(a, b); x.lineTo(a - L * 0.22, b + L) } x.stroke() }
    return c
  }, [])
  // Which picture the latest result belongs to, so "No pothole found" never shows before the model has looked.
  const now = useRef(src), asked = useRef(src), [checked, setChecked] = useState<typeof src>(null); now.current = src
  const detect = useCallback(async () => {
    if (busy.current) { again.current = true; return } const c = paint(); if (!c || !worker) return; busy.current = true; again.current = false; asked.current = now.current; setState((s) => (s === 'loading' ? s : 'busy'))
    try { const bitmap = await createImageBitmap(c); worker.postMessage({ id: ++seq.current, base: new URL(BASE, location.href).href, bitmap }, [bitmap]) } catch (e) { busy.current = false; setErr('This picture could not be read. Try a JPEG or PNG.'); setState('error') }
  }, [paint])
  useEffect(() => {
    fetch(BASE + 'photos/photos.json').then((r) => r.json()).then((p: Photo[]) => { setPhotos(p); pick(p[0]) }).catch(() => setErr('The sample photos did not load. Upload one of your own.'))
    worker = new DetectWorker(); worker.postMessage({ base: new URL(BASE, location.href).href })
    worker.onmessage = (e) => { const m = e.data; if (m.type === 'progress') setProg(m.value); else if (m.type === 'ready') { setState('ready'); detect() } else if (m.type === 'result') { busy.current = false; last.current = m.boxes; setBoxes(m.boxes); setChecked(asked.current); setMs(m.ms); setState('ready'); if (again.current) detect() } else { busy.current = false; setErr(m.message); setState('error') } }
    return () => { worker?.terminate(); worker = null; busy.current = false; stream.current?.getTracks().forEach((t) => t.stop()) }
  }, [detect])
  useEffect(() => { if (src?.kind === 'photo') detect(); else paint() }, [light, rain, blur, src, detect, paint])
  // video and live camera: detect continuously, always on the newest frame
  useEffect(() => {
    if (!src || src.kind === 'photo') return; const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; let raf = 0
    if (src.kind === 'live') v.srcObject = stream.current; else v.src = src.url; media.current = v; v.play().catch(() => {}); const tick = () => { raf = requestAnimationFrame(tick); if (v.readyState >= 2 && !busy.current) detect() }; tick()
    return () => { cancelAnimationFrame(raf); v.pause(); if (src.kind === 'live') { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null } else URL.revokeObjectURL(src.url) }
  }, [src, detect])
  const image = (url: string, name: string, credit?: Photo) => { const i = new Image(); i.onload = () => { media.current = i; setSent(null); setErr(''); setBoxes([]); setSrc({ kind: 'photo', url, name, credit }) }; i.onerror = () => setErr('This picture could not be opened. Try a JPEG or PNG.'); i.src = url }
  const pick = (p: Photo) => image(BASE + 'photos/' + p.file, p.name, p)
  const upload = (f?: File) => { if (!f) return; const u = URL.createObjectURL(f); if (f.type.startsWith('video/')) { setSent(null); setSrc({ kind: 'video', url: u, name: f.name }) } else image(u, f.name) }
  const live = async () => { try { stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); setSent(null); setErr(''); setSrc({ kind: 'live', url: '', name: 'Live camera' }) } catch { setErr('The camera is not available here. Allow camera access, or upload a photo.') } }
  const shown = boxes.filter((b) => b.p >= min).sort((a, b) => severity(b) - severity(a)), worst = shown[0]
  const where = async (k: typeof place) => { setPlace(k); if (k === 'demo') setAt(roadAt(g, demoRoad(g), DEMO_SPOT)); if (k === 'gps') { if (!navigator.geolocation) return toast('Location is not available in this browser'); navigator.geolocation.getCurrentPosition((p) => { const s = g.snap(g.fromLngLat([p.coords.longitude, p.coords.latitude])); if (s.dist > 1500) { toast('You are outside the mapped part of Bengaluru, so the demo road is used'); where('demo') } else setAt({ edge: s.edge, d: s.d, fwd: true }) }, () => { toast('Location was refused, so the demo road is used'); where('demo') }, { timeout: 8000 }) } }
  const send = () => {
    if (!worst) return; const c = view.current!, t = document.createElement('canvas'); t.width = 360; t.height = Math.round((360 * c.height) / c.width); const x = t.getContext('2d')!; x.drawImage(c, 0, 0, t.width, t.height); x.lineWidth = 3; for (const b of shown) { x.strokeStyle = sevColor(severity(b)); x.strokeRect(b.x0 * t.width, b.y0 * t.height, (b.x1 - b.x0) * t.width, (b.y1 - b.y0) * t.height) }
    const { p, isNew } = sight(at, 'camera', severity(worst), `Camera AI found ${shown.length} pothole${shown.length > 1 ? 's' : ''} in the photo, best score ${Math.round(Math.max(...shown.map((b) => b.p)) * 100)}%`, t.toDataURL('image/jpeg', 0.72)); setFocus(p.id); setSent(p.id); toast(isNew ? `${p.id} added to the map` : `Matched to ${p.id}, which was already on the map`)
  }
  const truth = src?.credit?.truth, done = state === 'ready' && checked === src, hits = truth ? matched(truth, shown) : 0, set = photos.filter((p) => p.kind === kind), extra = shown.length - hits
  const score = !truth || !done ? '' : truth.length ? `Answer: ${truth.length} labelled. The AI found ${hits}${extra ? ` and marked ${extra} other spot${extra > 1 ? 's' : ''}` : ''}.` : shown.length ? `Answer: there is no pothole here, so ${shown.length > 1 ? 'these are false alarms' : 'this is a false alarm'}.` : 'Answer: there is no pothole here, and the AI was not fooled.'
  const spot = g.at(at.edge, at.d).p, pins = useRef<any>(null); if (pins.current?.[0].p !== spot && (pins.current?.[0].p[0] !== spot[0] || pins.current?.[0].p[1] !== spot[1])) pins.current = [{ id: 'x', p: spot, label: 'Here', kind: 'spot' }]
  return <div className="view camera">
    <header className="head"><div><h1>Camera and AI</h1><p>A neural network looks for potholes in a photo, a dashcam video or your live camera. It runs inside this browser, so no picture leaves the device.</p></div></header>
    <div className="split">
      <div className="stagecol">
        <div className="shot"><div className="frame"><canvas ref={view} role="img" aria-label={src ? `${src.name}, with ${shown.length} potholes marked` : 'No picture yet'} />
          {answers && truth?.map(([a, b, c, d], i) => <div key={'t' + i} className="bb truth" style={{ left: a * 100 + '%', top: b * 100 + '%', width: (c - a) * 100 + '%', height: (d - b) * 100 + '%' }} />)}{src && shown.map((b, i) => { const s = severity(b); return <div key={i} className="bb" style={{ left: b.x0 * 100 + '%', top: b.y0 * 100 + '%', width: (b.x1 - b.x0) * 100 + '%', height: (b.y1 - b.y0) * 100 + '%', borderColor: sevColor(s) }}><span style={{ background: sevColor(s), color: s < 4 ? '#17191d' : '#fff' }}>{s.toFixed(1)}</span></div> })}</div>
          {state === 'loading' && <div className="loading"><b>Loading the model</b><progress value={prog} max={1} /></div>}
          <div className="verdict" aria-live="polite">{state === 'error' ? err : state === 'loading' ? '' : shown.length ? <><b>{shown.length}</b> pothole{shown.length > 1 ? 's' : ''} found in {Math.round(ms)} ms</> : state === 'busy' || !src || checked !== src ? 'Looking…' : 'No pothole found'}</div></div>
        <div className="row between"><Choice label="Sample photos" value={kind} options={KINDS} on={(k) => { setKind(k); const p = photos.find((p) => p.kind === k); if (p) pick(p) }} /><label className="check"><input id="ans" type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} />Show the answers</label></div>
        <div className="thumbs">{set.map((p) => <button key={p.file} aria-pressed={src?.credit?.file === p.file} onClick={() => pick(p)}><img src={BASE + 'photos/t/' + p.file} alt={p.name} /></button>)}</div>
        {src?.credit?.why && <p className="why"><b>{src.credit.kind === 'trick' ? 'The trick: ' : 'Why it is difficult: '}</b>{src.credit.why}</p>}{answers && src?.credit && <p className="answer" aria-live="polite">{truth ? score : 'Nobody has labelled this photo, so there is no answer to compare with.'}</p>}
        {src?.credit && <p className="credit">{src.credit.name}. Photo: {src.credit.by}, {src.credit.lic}. <a href={src.credit.page} target="_blank" rel="noreferrer">Source</a></p>}{err && state !== 'error' && <p className="bad">{err}</p>}
      </div>
      <aside className="panel">
        <div className="row"><label className="btn dark" htmlFor="up">Upload photo or video</label><input id="up" type="file" accept="image/*,video/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} /><button className="btn" onClick={live}>Use camera</button></div>
        <h2>Make it harder</h2><Slider id="lt" label="Daylight" value={light} min={15} max={100} show={light + '%'} on={setLight} /><Slider id="rn" label="Rain" value={rain} min={0} max={100} show={rain + '%'} on={setRain} /><Slider id="bl" label="Camera shake" value={blur} min={0} max={10} show={blur ? String(blur) : 'none'} on={setBlur} />
        <Slider id="mn" label="Minimum score to count" value={min} min={0.1} max={0.8} step={0.05} show={Math.round(min * 100) + '%'} on={setMin} />
        {worst && <ol className="log">{shown.slice(0, 5).map((b, i) => { const s = severity(b), z = size(s); return <li key={i}><Sev v={s} /><div><b>About {z.width} cm wide</b><span>model score {Math.round(b.p * 100)}%</span></div></li> })}</ol>}
        <h2>Report it</h2><Choice label="Where was this taken?" value={place} options={[['demo', 'New BEL Road'], ['gps', 'My location'], ['map', 'Pick on map']]} on={where} />
        <div className="minimap"><MapView graph={g} label="Report location" quiet center={spot} zoom={14.6} pins={pins.current} onReady={(a) => (mini.current = a)} onClick={(p) => { const s = g.snap(p); setPlace('map'); setAt({ edge: s.edge, d: s.d, fwd: true }) }} /></div><p className="credit">{g.roadName(at.edge)}. Click the map to move the pin.</p>
        {sent && sent === focus ? <div className="done"><b>{sent} is on the map.</b> One camera sighting is not proof. A vehicle has to feel it too.<button className="btn dark" onClick={() => go('sensor')}>Confirm with the sensor box</button></div> : <button className="btn go" disabled={!worst} onClick={send}>{worst ? 'Add to the map' : 'Nothing to report yet'}</button>}
        <Note>Severity and size are estimated from how large the pothole looks and how close it is. A calibrated camera or a depth sensor would measure them.</Note>
      </aside></div></div>
}
const mini: { current: any } = { current: null }
