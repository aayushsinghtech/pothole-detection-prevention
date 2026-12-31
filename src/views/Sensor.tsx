import { useEffect, useMemo, useRef, useState } from 'react'
import { Stage } from '../components/scene'
import { Choice, Note, Sev, Slider, copy } from '../components/ui'
import { demoRoad, DEMO_SPOT, roadAt } from '../lib/demo'
import { mulberry, type Graph } from '../lib/graph'
import { Detector, G, Rig, type Detection, type Obstacle, type Sample } from '../lib/physics'
import { find, get, setFocus, sight, toast } from '../lib/store'
import type { Vehicle } from '../lib/types'

const LOOP = 900, LANE = -1.9 // India drives on the left
/** One lap of road. The same objects come back each lap, so lap two shows what the network has learnt. */
function course(): Obstacle[] {
  const r = mulberry(77), o: Obstacle[] = [{ id: 0, kind: 'pothole', s: DEMO_SPOT, lat: LANE + 0.75, len: 1.0, width: 0.95, depth: 0.1 }]
  const kinds = ['manhole', 'breaker', 'pothole', 'pothole', 'manhole', 'pothole', 'breaker', 'pothole', 'pothole', 'manhole', 'pothole'] as const
  kinds.forEach((kind, i) => { const s = 245 + i * 58 + r() * 14; o.push({ id: i + 1, kind, s, lat: kind === 'breaker' ? 0 : LANE + (r() < 0.5 ? -0.75 : 0.75), len: kind === 'breaker' ? 2.8 : kind === 'manhole' ? 0.62 : 0.6 + r() * 0.6, width: kind === 'breaker' ? 8 : kind === 'manhole' ? 0.62 : 0.65 + r() * 0.35, depth: kind === 'breaker' ? 0.09 : kind === 'manhole' ? 0.012 : 0.05 + r() * 0.08 }) })
  return o
}
type Log = Detection & { n: number; truth: string; sent?: string }
const NAMES = { pothole: 'Pothole', breaker: 'Speed breaker', manhole: 'Manhole or joint', rough: 'Rough patch' }
export default function Sensor({ graph: g }: { graph: Graph }) {
  const canvas = useRef<HTMLCanvasElement>(null), chart = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null)
  const [veh, setVeh] = useState<Vehicle>('car'), [speed, setSpeed] = useState(32), [sens, setSens] = useState(1), [run, setRun] = useState(true), [dodge, setDodge] = useState(false), [open, setOpen] = useState(false), [tab, setTab] = useState<'sim' | 'phone'>('sim')
  const [log, setLog] = useState<Log[]>([]), [hud, setHud] = useState({ v: 0, lap: 1, lat: 0 }), [flash, setFlash] = useState(''), [warn, setWarn] = useState(''), [labels, setLabels] = useState<{ name: string; text: string; x: number; y: number }[]>([]), [err, setErr] = useState('')
  const ctl = useRef({ speed, sens, run, dodge, open, key: 0, user: 0 }), sim = useRef<{ rig: Rig; det: Detector; stage: Stage } | null>(null), addQ = useRef<Obstacle[]>([]), nextId = useRef(5000)
  Object.assign(ctl.current, { speed, sens, run, dodge, open })
  const road = useMemo(() => demoRoad(g), [g]), base = useMemo(course, [])

  useEffect(() => {
    if (tab !== 'sim' || !canvas.current) return
    let stage: Stage; try { stage = new Stage(canvas.current, veh) } catch { setErr('This browser cannot draw the 3D road because WebGL is turned off. The other screens still work.'); return }
    const rig = new Rig(veh, LANE), det = new Detector(veh), known: number[] = [], shown: { t: number; text: string }[] = []; let lap = 0, raf = 0, last = performance.now(), seen = 0, tick = 0, n = 0, openT = 0, extra: Obstacle[] = []
    rig.s = 60; rig.v = ctl.current.speed / 3.6; sim.current = { rig, det, stage }; setLog([])
    const place = () => { rig.obstacles = [lap - 1, lap, lap + 1].filter((l) => l >= 0).flatMap((l) => base.map((o) => ({ ...o, id: o.id + l * 100, s: o.s + l * LOOP }))).concat(extra); rig.obstacles.sort((a, b) => a.s - b.s) }; place()
    const fit = () => { const w = wrap.current!.clientWidth, h = wrap.current!.clientHeight; stage.size(w, h) }; fit(); const ro = new ResizeObserver(fit); ro.observe(wrap.current!)
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; const c = ctl.current; det.sensitivity = c.sens; const W = wrap.current!.clientWidth, H = wrap.current!.clientHeight; openT += ((c.open ? 1 : 0) - openT) * Math.min(1, dt * 4)
      if (c.open) { if (tick++ % 2 === 0) { // two columns, kept at least 62 px apart
        const L = stage.drawBox(openT, now / 5200, W, H).reverse(); [0, 1].forEach((k) => { const col = L.filter((_, i) => i % 2 === k), gap = Math.min(76, (H - 20) / col.length); col.forEach((l, i) => (l.y = Math.max(l.y, 28 + i * gap, i ? col[i - 1].y + gap : 0))); for (let i = col.length - 1, m = H - 48; i >= 0; i--, m -= gap) col[i].y = Math.min(col[i].y, m) }); setLabels(L) } return }
      if (c.run && dt > 0) {
        if (addQ.current.length) { extra.push(...addQ.current.map((o) => ({ ...o, s: rig.s + 45 }))); addQ.current = []; extra = extra.filter((o) => o.s > rig.s - 50); place() }
        // steering: keys win, then alerts, then lane keeping
        const m = rig.s % LOOP, ahead = known.map((s) => ({ s, d: (s - m + LOOP) % LOOP })).filter((q) => q.d < 55).sort((a, b) => a.d - b.d)[0]; let aim = LANE
        if (ahead) { setWarn(`Known pothole in ${Math.max(5, Math.round(ahead.d / 5) * 5)} m`); if (c.dodge && ahead.d < 38) aim = LANE + 2.6 } else setWarn('')
        if (c.key) { c.user = 1.6; rig.lat += c.key * 2.4 * dt } else if (c.user > 0) c.user -= dt; else rig.lat += Math.max(-2.2 * dt, Math.min(2.2 * dt, aim - rig.lat)); rig.lat = Math.max(-3.1, Math.min(3.1, rig.lat))
        rig.step(Math.max(0.001, Math.round(dt * 1000) / 1000), c.speed)
        const L = Math.floor(rig.s / LOOP); if (L !== lap) { lap = L; place() }
        for (const q of rig.samples) if (q.t > seen) { seen = q.t; const d = det.push(q); if (!d) continue
          const o = rig.obstacles.filter((o) => d.s > o.s - 3 && d.s < o.s + 14 && o.hit).sort((a, b) => Math.abs(a.s - d.s) - Math.abs(b.s - d.s))[0], item: Log = { ...d, n: ++n, truth: o ? o.kind : 'nothing' }
          if (d.kind === 'pothole') { stage.kick(); const at = d.s % LOOP; if (!known.some((k) => Math.abs(k - at) < 12)) known.push(at - 1); const spot = roadAt(g, road, Math.min(road.metres - 5, at)), res = sight(spot, 'sensor', d.severity, `In-vehicle sensor felt a ${d.peak.toFixed(1)} g jolt at ${Math.round(q.v * 3.6)} km/h`, undefined); item.sent = res.p.id; if (Math.abs(at - DEMO_SPOT) < 25) { setFocus(res.p.id) } else if (!get().focus) setFocus(res.p.id) }
          shown.push({ t: d.t, text: NAMES[d.kind] }); if (shown.length > 12) shown.shift(); setFlash(d.kind === 'pothole' ? `Pothole, severity ${d.severity.toFixed(1)}` : `${NAMES[d.kind]}, ignored`); setTimeout(() => setFlash(''), 1500); setLog((l) => [item, ...l].slice(0, 60)) }
        stage.sync(rig.obstacles, rig.s); if (tick++ % 6 === 0) { setHud({ v: rig.v * 3.6, lap: lap + 1, lat: rig.lat }); draw(chart.current, rig.samples, det, shown) }
      }
      stage.draw(rig, c.run ? dt : 0)
    }
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); ro.disconnect(); stage.dispose(); sim.current = null }
  }, [veh, tab, base, g, road])
  useEffect(() => {
    const on = (d: number) => (e: KeyboardEvent) => { const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (k && !(e.target as HTMLElement).matches('input,select,textarea')) { ctl.current.key = d ? k : 0; e.preventDefault() } }, a = on(1), b = on(0)
    addEventListener('keydown', a); addEventListener('keyup', b); return () => { removeEventListener('keydown', a); removeEventListener('keyup', b) }
  }, [])
  const drop = (kind: Obstacle['kind']) => { const lat = sim.current?.rig.lat ?? LANE; addQ.current.push({ id: nextId.current++, kind, s: 0, lat: kind === 'breaker' ? 0 : lat + 0.75, len: kind === 'breaker' ? 2.8 : kind === 'manhole' ? 0.62 : 1, width: kind === 'breaker' ? 8 : 0.95, depth: kind === 'breaker' ? 0.09 : kind === 'manhole' ? 0.012 : 0.11 }); setRun(true); setOpen(false) }
  const steer = (k: number) => ({ onPointerDown: (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); ctl.current.key = k }, onPointerUp: () => (ctl.current.key = 0), onPointerCancel: () => (ctl.current.key = 0) })
  const holes = log.filter((l) => l.kind === 'pothole'), right = log.filter((l) => l.kind === l.truth).length
  return <div className="view sensor">
    <header className="head"><div><h1>In-vehicle sensor box</h1><p>A small box under the dashboard feels each jolt. It has to tell a pothole from a speed breaker or a manhole cover, using motion alone.</p></div>
      <Choice label="Try it with" value={tab} options={[['sim', 'Simulated drive'], ['phone', 'My phone']]} on={setTab} /></header>
    {tab === 'phone' ? <Phone /> : <div className="split">
      <div className="stagecol">
        <div className="stage3d" ref={wrap}><canvas ref={canvas} role="img" aria-label="3D view of the vehicle driving on New BEL Road" />{err && <p className="map-fail">{err}</p>}
          {!open && <><div className="hud"><b>{Math.round(hud.v)}</b> km/h<span>New BEL Road, lap {hud.lap}</span></div>{warn && <div className="warn">{warn}</div>}{flash && <div className="flash">{flash}</div>}<div className="steer"><button aria-label="Steer left" {...steer(-1)}>◀</button><button aria-label="Steer right" {...steer(1)}>▶</button></div></>}
          {open && labels.map((l, i) => <div key={l.name} className={'part ' + (i % 2 ? 'r' : 'l')} style={{ top: l.y - 18 }}><b>{l.name}</b><span>{l.text}</span></div>)}
        </div>
        <figure className="trace"><figcaption>What the box feels <span><i style={{ background: '#17191d' }} />up-down force</span><span><i style={{ background: '#1d5fd1' }} />body roll</span><span><i style={{ background: '#c81e1e' }} />alert level</span></figcaption><canvas ref={chart} role="img" aria-label="Live acceleration and roll chart" /></figure>
      </div>
      <aside className="panel">
        <div className="row"><button className="btn dark" onClick={() => setRun(!run)}>{run ? 'Pause' : 'Drive'}</button><button className="btn" aria-pressed={open} onClick={() => setOpen(!open)}>{open ? 'Back to the road' : 'Open the box'}</button></div>
        <Choice label="Vehicle" value={veh} options={[['car', 'Car'], ['auto', 'Auto'], ['bus', 'Bus'], ['ambulance', 'Ambulance']]} on={setVeh} />
        <Slider id="spd" label="Speed" value={speed} min={10} max={60} show={`${speed} km/h`} on={setSpeed} />
        <Slider id="sen" label="Sensitivity" value={sens} min={0.5} max={2} step={0.1} show={sens.toFixed(1) + '×'} on={setSens} />
        <label className="check"><input id="dodge" type="checkbox" checked={dodge} onChange={(e) => setDodge(e.target.checked)} />Steer around potholes the network already knows</label>
        <fieldset className="choice"><legend>Drop something 45 m ahead</legend><div><button onClick={() => drop('pothole')}>Pothole</button><button onClick={() => drop('breaker')}>Speed breaker</button><button onClick={() => drop('manhole')}>Manhole</button></div></fieldset>
        <div className="score"><div><b>{holes.length}</b>potholes reported</div><div><b>{log.length ? `${right}/${log.length}` : '0/0'}</b>named correctly</div></div>
        <ol className="log" aria-label="Detections">{log.length === 0 && <li className="empty">Drive on. The first pothole is about {DEMO_SPOT - 60} m away.</li>}{log.slice(0, 14).map((l) => <li key={l.n}>{l.kind === 'pothole' ? <Sev v={l.severity} /> : <span className="sev none">·</span>}<div><b>{NAMES[l.kind]}</b><span>{l.peak.toFixed(2)} g, roll to pitch {l.ratio.toFixed(1)}</span></div><em className={l.kind === l.truth ? 'ok' : 'no'}>{l.kind === l.truth ? 'correct' : l.truth === 'nothing' ? 'false alarm' : `was a ${NAMES[l.truth as 'pothole'].toLowerCase()}`}</em></li>)}</ol>
        <Note>The forces come from a suspension model of each vehicle, with sensor noise added. The detector never sees the road. A pothole drops one side, so the body rolls. A speed breaker lifts both sides together.</Note>
      </aside></div>}
  </div>
}
function draw(c: HTMLCanvasElement | null, S: Sample[], det: Detector, ev: { t: number; text: string }[]) {
  if (!c || !S.length) return; const w = c.clientWidth, h = c.clientHeight, r = Math.min(2, devicePixelRatio); if (c.width !== w * r) { c.width = w * r; c.height = h * r }
  const x = c.getContext('2d')!, T = 7, now = S[S.length - 1].t, X = (t: number) => w - ((now - t) / T) * w, mid = h * 0.54; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.font = '600 12px Overpass, sans-serif'
  const Y = (a: number) => mid - Math.max(-1, Math.min(1, a / 9)) * h * 0.42; x.strokeStyle = '#d9dbd6'; x.lineWidth = 1; for (const g of [-0.5, 0, 0.5]) { const y = Y(g * G); x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); x.fillStyle = '#5c6268'; x.fillText(`${g} g`, 4, y - 3) }
  x.strokeStyle = '#c81e1e'; x.setLineDash([5, 4]); for (const k of [1, -1]) { x.beginPath(); x.moveTo(0, Y(k * det.threshold)); x.lineTo(w, Y(k * det.threshold)); x.stroke() } x.setLineDash([])
  const line = (f: (s: Sample) => number, col: string, lw: number) => { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); let on = false; for (const s of S) if (now - s.t < T) { const y = f(s); on ? x.lineTo(X(s.t), y) : x.moveTo(X(s.t), y); on = true } x.stroke() }
  line((s) => mid - Math.max(-1, Math.min(1, s.roll / 60)) * h * 0.42, 'rgba(29,95,209,.75)', 1.3); line((s) => Y(s.az), '#17191d', 1.7)
  let lastX = -99; for (const e of ev) if (now - e.t < T) { const px = X(e.t); x.fillStyle = e.text === 'Pothole' ? '#c81e1e' : '#5c6268'; x.fillRect(px, 0, 2, h); if (px - lastX > 92) { x.fillText(e.text, px + 6, 13); lastX = px } }
}
/** The same detector, fed by the phone's own motion sensor. */
function Phone() {
  const [state, setState] = useState<'idle' | 'on' | 'none' | 'denied'>('idle'), [hits, setHits] = useState<{ t: number; g: number }[]>([]), [now, setNow] = useState(0), cv = useRef<HTMLCanvasElement>(null), stop = useRef<() => void>(() => {}), touch = matchMedia('(pointer: coarse)').matches
  useEffect(() => () => stop.current(), [])
  const start = async () => {
    const D = (window as any).DeviceMotionEvent; if (!D) return setState('none')
    if (D.requestPermission) { try { if ((await D.requestPermission()) !== 'granted') return setState('denied') } catch { return setState('denied') } }
    const buf: Sample[] = [], det = new Detector('car'); let grav = 9.81, got = false, t0 = performance.now(), cool = 0, n = 0; det.threshold = 2.5
    const on = (e: DeviceMotionEvent) => { const a = e.accelerationIncludingGravity; if (a?.x == null) return; got = true; setState('on'); const m = Math.hypot(a.x!, a.y!, a.z!), t = (performance.now() - t0) / 1000; grav += (m - grav) * 0.03; const az = m - grav; buf.push({ t, s: 0, az, roll: (e.rotationRate?.gamma ?? 0) / 4, pitch: 0, v: 0 }); if (buf.length > 900) buf.splice(0, 300)
      if (Math.abs(az) > 5 && t > cool) { cool = t + 0.6; setHits((h) => [{ t: Date.now(), g: Math.abs(az) / G }, ...h].slice(0, 12)); navigator.vibrate?.(60) } if (n++ % 4 === 0) { draw(cv.current, buf, Object.assign(det, { threshold: 5 }), []); setNow(Math.abs(az) / G) } }
    addEventListener('devicemotion', on); stop.current = () => removeEventListener('devicemotion', on); setTimeout(() => { if (!got) setState('none') }, 1500)
  }
  return <div className="phone"><div><h2>Turn this phone into the sensor box</h2><p>Hold the phone flat and give it a short, sharp shake, or keep it on your dashboard on the way home. Readings stay on this phone.</p>
    {state !== 'on' && <button className="btn dark" onClick={start}>Start sensing</button>}{state === 'none' && <p className="bad">No motion sensor answered. Open this page on a phone to try it.{!touch && ' '}{!touch && <button className="link" onClick={async () => toast((await copy(location.href)) ? 'Link copied' : location.href)}>Copy the link</button>}</p>}{state === 'denied' && <p className="bad">Motion access was refused. Allow it in the browser settings and start again.</p>}
    {state === 'on' && <p className="big">{now.toFixed(1)} g</p>}<ul className="log">{hits.map((h) => <li key={h.t}><Sev v={Math.min(10, h.g * 4)} /><div><b>Jolt of {h.g.toFixed(1)} g</b><span>{new Date(h.t).toLocaleTimeString()}</span></div></li>)}</ul></div>
    <figure className="trace tall"><figcaption>This phone's motion</figcaption><canvas ref={cv} /></figure></div>
}
