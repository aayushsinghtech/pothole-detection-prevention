import { useEffect, useMemo, useRef, useState } from 'react'
import { Stage, type Hour, type Look } from '../components/scene'
import { Choice, Note, Sev, Slider, copy, download } from '../components/ui'
import { LEFT, LOOP, course, dodgeTo, limit } from '../lib/course'
import { demoRoad, DEMO_SPOT, roadAt } from '../lib/demo'
import type { Graph } from '../lib/graph'
import { depthOf, Detector, G, Rig, SPECS, type Detection, type Obstacle, type Sample } from '../lib/physics'
import { get, setFocus, sight, toast } from '../lib/store'
import { PACKET, Roughness, eventsCsv, grade, gradeColor, hex, pack, rawCsv, type Event, type Fix } from '../lib/telemetry'
import type { Vehicle } from '../lib/types'
import { Sound } from '../world/sound'

type Log = Detection & { n: number; truth: string; sent?: string; depth: number; real?: number }
const NAMES = { pothole: 'Pothole', breaker: 'Speed breaker', manhole: 'Manhole or joint', rough: 'Rough patch' }, SIDE = { left: 'Left wheel', right: 'Right wheel', both: 'Both wheels' }
interface Live extends Fix { v: number; lap: number; az: number; roll: number; pitch: number; susp: number[]; s: number; rough: (number | null)[]; raw: number }
const one = (x: number) => (Math.abs(x) < 0.05 ? 0 : x).toFixed(1)
const ZERO: Live = { v: 0, lap: 1, az: 0, roll: 0, pitch: 0, susp: [0, 0, 0, 0], s: 0, rough: Array(9).fill(null), raw: 0, lat: 0, lon: 0, heading: 0 }
export default function Sensor({ graph: g }: { graph: Graph }) {
  const canvas = useRef<HTMLCanvasElement>(null), chart = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null), whole = useRef<HTMLDivElement>(null)
  const [veh, setVeh] = useState<Vehicle>('car'), [speed, setSpeed] = useState(32), [sens, setSens] = useState(1), [run, setRun] = useState(true), [dodge, setDodge] = useState(false), [open, setOpen] = useState(false), [tab, setTab] = useState<'sim' | 'phone'>('sim')
  const [look, setLook] = useState<Look>('chase'), [hour, setHour] = useState<Hour>('day'), [rain, setRain] = useState(false), [slow, setSlow] = useState(false), [loud, setLoud] = useState(false), [full, setFull] = useState(false)
  const [log, setLog] = useState<Log[]>([]), [live, setLive] = useState<Live>(ZERO), [events, setEvents] = useState<Event[]>([]), [flash, setFlash] = useState(''), [warn, setWarn] = useState(''), [labels, setLabels] = useState<{ name: string; text: string; x: number; y: number }[]>([]), [err, setErr] = useState('')
  const ctl = useRef({ veh, speed, sens, run, dodge, open, look, hour, rain, slow, key: 0 }), sim = useRef<{ rig: Rig; det: Detector; stage: Stage } | null>(null), addQ = useRef<Obstacle[]>([]), nextId = useRef(5000), sound = useRef<Sound | null>(null)
  Object.assign(ctl.current, { veh, speed, sens, run, dodge, open, look, hour, rain, slow })
  const road = useMemo(() => demoRoad(g), [g])
  if (import.meta.env.DEV) (window as any).sim = sim

  useEffect(() => {
    if (tab !== 'sim' || !canvas.current) return
    let stage: Stage, cur = ctl.current.veh; try { stage = new Stage(canvas.current, cur) } catch { setErr('This browser cannot draw the 3D road because WebGL is turned off. The other screens still work.'); return }
    let rig: Rig, det: Detector, rough: Roughness, base: Obstacle[], known: { s: number; lat: number }[], shown: { t: number; text: string }[], extra: Obstacle[], home = LEFT, slide = 0, lap = 0, seen = 0, n = 0, raw = 0, raf = 0, last = performance.now(), tick = 0, openT = 0, seenLook = '', seenMood = ''
    const place = () => { rig.obstacles = [lap - 1, lap, lap + 1].filter((l) => l >= 0).flatMap((l) => base.map((o) => ({ ...o, id: o.id + l * 100, s: o.s + l * LOOP }))).concat(extra); rig.obstacles.sort((a, b) => a.s - b.s) }
    const reset = () => { rig = new Rig(cur, LEFT); det = new Detector(cur); rough = new Roughness(LOOP); base = course(cur); known = []; shown = []; extra = []; home = LEFT; slide = lap = seen = n = raw = 0; rig.s = 60; rig.v = ctl.current.speed / 3.6; stage.clear(); sim.current = { rig, det, stage }; setLog([]); setEvents([]); place() }; reset()
    const fit = () => { const w = wrap.current!.clientWidth, h = wrap.current!.clientHeight; stage.size(w, h) }; fit(); const ro = new ResizeObserver(fit); ro.observe(wrap.current!)
    const where = (s: number): Fix => { const at = Math.min(road.metres - 6, ((s % LOOP) + LOOP) % LOOP), a = roadAt(g, road, at), b = roadAt(g, road, at + 5), p = g.toLngLat(g.at(a.edge, a.d).p), q = g.toLngLat(g.at(b.edge, b.d).p); return { lon: p[0], lat: p[1], heading: ((Math.atan2((q[0] - p[0]) * Math.cos((p[1] * Math.PI) / 180), q[1] - p[1]) * 180) / Math.PI + 360) % 360 } }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000, c = ctl.current, dt = Math.min(0.1, real) * (c.slow ? 0.2 : 1); last = now; const W = wrap.current!.clientWidth, H = wrap.current!.clientHeight; openT += ((c.open ? 1 : 0) - openT) * Math.min(1, real * 4)
      if (c.veh !== cur) { cur = c.veh; stage.setVehicle(cur); reset() } if (c.look !== seenLook) stage.view((seenLook = c.look)); if (c.hour + c.rain !== seenMood) { seenMood = c.hour + c.rain; stage.mood(c.hour, c.rain) } det.sensitivity = c.sens
      if (c.open) { if (tick++ % 2 === 0) { // two columns, kept at least 62 px apart
        const L = stage.drawBox(openT, now / 5200, W, H).reverse(); [0, 1].forEach((k) => { const col = L.filter((_, i) => i % 2 === k), gap = Math.min(76, (H - 20) / col.length); col.forEach((l, i) => (l.y = Math.max(l.y, 28 + i * gap, i ? col[i - 1].y + gap : 0))); for (let i = col.length - 1, m = H - 48; i >= 0; i--, m -= gap) col[i].y = Math.min(col[i].y, m) }); setLabels(L) } sound.current?.update(0, false, false, false); return }
      if (c.run && dt > 0) {
        if (addQ.current.length) { extra.push(...addQ.current.map((o) => ({ ...o, s: rig.s + 45 }))); addQ.current = []; extra = extra.filter((o) => o.s > rig.s - 50); place() }
        // Steering: the vehicle stays wherever it is steered. Only the dodge option moves it, and it goes back to that same line afterwards.
        const m = rig.s % LOOP, max = limit(cur), ahead = known.map((q) => ({ ...q, d: ((q.s - m + LOOP + 12) % LOOP) - 12 })), near = ahead.filter((q) => q.d > -SPECS[cur].base - 1.5 && q.d < 40).sort((a, b) => a.d - b.d), next = ahead.filter((q) => q.d > 0 && q.d < 60).sort((a, b) => a.d - b.d)[0]
        setWarn(next ? `Known pothole in ${Math.max(5, Math.round(next.d / 5) * 5)} m` : ''); slide += (c.key * 2.7 - slide) * Math.min(1, dt * 7)
        if (c.key || Math.abs(slide) > 0.06) { rig.lat += slide * dt; home = rig.lat } else { const aim = c.dodge ? dodgeTo(cur, home, near) : home; rig.lat += Math.max(-1.9 * dt, Math.min(1.9 * dt, (aim - rig.lat) * Math.min(1, dt * 3.5) * 1.6)) } rig.lat = Math.max(-max, Math.min(max, rig.lat)); home = Math.max(-max, Math.min(max, home))
        rig.step(Math.max(0.001, Math.round(dt * 1000) / 1000), c.speed)
        const L = Math.floor(rig.s / LOOP); if (L !== lap) { lap = L; place() }
        for (const q of rig.samples) if (q.t > seen) { seen = q.t; raw += 12; rough.push(q); const d = det.push(q); if (!d) continue
          const o = rig.obstacles.filter((o) => d.s > o.s - 3 && d.s < o.s + 14 && o.hit).sort((a, b) => Math.abs(a.s - d.s) - Math.abs(b.s - d.s))[0], depth = d.kind === 'pothole' ? depthOf(cur, d) : 0, item: Log = { ...d, n: ++n, truth: o ? o.kind : 'nothing', depth, real: o?.depth }, kind = d.kind === 'rough' ? 'manhole' : d.kind, at = ((d.s % LOOP) + LOOP) % LOOP, kmh = d.v * 3.6
          const ev: Event = { ...where(at), device: 2026, time: Date.now(), speed: kmh, kind, side: d.side, severity: d.severity, peak: d.peak, depth, ms: d.ms, roll: d.roll, rough: rough.value(Math.floor(at / 100)) ?? 0 }
          if (kind === 'pothole') { rough.at(at).holes++; const side = d.side === 'left' ? -1 : d.side === 'right' ? 1 : 0, lat = rig.lat + (side * SPECS[cur].track) / 2; stage.kick(d.side, c.rain || !!o && o.id % 3 === 0); stage.alert(); sound.current?.beep(); if (!known.some((k) => Math.abs(k.s - at) < 8 && Math.abs(k.lat - lat) < 1)) known.push({ s: at + 0.5, lat }); const spot = roadAt(g, road, Math.min(road.metres - 5, at)), res = sight(spot, 'sensor', d.severity, `In-vehicle sensor: ${SIDE[d.side].toLowerCase()} dropped about ${Math.round(depth * 100)} cm, ${d.peak.toFixed(1)} g jolt at ${Math.round(kmh)} km/h`, undefined); item.sent = res.p.id; if (Math.abs(at - DEMO_SPOT) < 25) { setFocus(res.p.id) } else if (!get().focus) setFocus(res.p.id) }
          sound.current?.thud(d.peak); shown.push({ t: d.t, text: NAMES[d.kind] }); if (shown.length > 12) shown.shift(); setFlash(d.kind === 'pothole' ? `Pothole, ${SIDE[d.side].toLowerCase()}, about ${Math.round(depth * 100)} cm deep` : `${NAMES[d.kind]}, ignored`); setTimeout(() => setFlash(''), 1900); setLog((l) => [item, ...l].slice(0, 60)); setEvents((l) => [ev, ...l].slice(0, 500)) }
        stage.sync(rig.obstacles, rig.s, known.flatMap((k, i) => [lap - 1, lap, lap + 1].filter((l) => l >= 0).map((l) => ({ id: i + l * 1000, s: k.s + l * LOOP, lat: k.lat }))))
        if (tick++ % 6 === 0) { const q = rig.samples[rig.samples.length - 1], A = rig.z, sp = rig.spec, deg = 57.3; if (q) setLive({ ...where(rig.s), v: rig.v * 3.6, lap: lap + 1, az: q.az / G, roll: (Math.atan2((A[0] + A[2] - A[1] - A[3]) / 2, sp.track) * deg), pitch: (Math.atan2((A[0] + A[1] - A[2] - A[3]) / 2, sp.base) * deg), susp: A.map((z, i) => (rig.u[i] - z) * 1000), s: rig.s % LOOP, rough: rough.sections.map((_, i) => rough.value(i)), raw }); draw(chart.current, rig.samples, det, shown) }
      }
      sound.current?.update(rig.v, c.run, c.rain, cur === 'bus' || cur === 'ambulance'); stage.draw(rig, c.run ? dt : 0, real)
    }
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); ro.disconnect(); stage.dispose(); sim.current = null }
  }, [tab, g, road])
  useEffect(() => {
    const on = (d: number) => (e: KeyboardEvent) => { const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (k && !(e.target as HTMLElement).matches('input,select,textarea')) { ctl.current.key = d ? k : 0; e.preventDefault() } }, a = on(1), b = on(0), f = () => setFull(!!document.fullscreenElement)
    addEventListener('keydown', a); addEventListener('keyup', b); document.addEventListener('fullscreenchange', f); return () => { removeEventListener('keydown', a); removeEventListener('keyup', b); document.removeEventListener('fullscreenchange', f); sound.current?.stop(); sound.current = null }
  }, [])
  const hush = () => { if (sound.current) { sound.current.stop(); sound.current = null; setLoud(false) } else { try { sound.current = new Sound(); setLoud(true) } catch { toast('This browser cannot play sound') } } }
  const drop = (kind: Obstacle['kind']) => { const lat = sim.current?.rig.lat ?? LEFT; addQ.current.push({ id: nextId.current++, kind, s: 0, lat: kind === 'breaker' ? 0 : lat + SPECS[veh].track / 2, len: kind === 'breaker' ? 2.8 : kind === 'manhole' ? 0.62 : 1, width: kind === 'breaker' ? 8 : kind === 'manhole' ? 0.62 : 0.95, depth: kind === 'breaker' ? 0.09 : kind === 'manhole' ? 0.012 : 0.11 }); setRun(true); setOpen(false) }
  const steer = (k: number) => ({ onPointerDown: (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); ctl.current.key = k }, onPointerUp: () => (ctl.current.key = 0), onPointerCancel: () => (ctl.current.key = 0), onContextMenu: (e: React.MouseEvent) => e.preventDefault() })
  const holes = log.filter((l) => l.kind === 'pothole'), right = log.filter((l) => l.kind === l.truth).length, sure = holes.filter((l) => l.truth === 'pothole' && l.real), off = sure.length ? sure.reduce((s, l) => s + Math.abs(l.depth - l.real!), 0) / sure.length : 0, ev = events[0], bytes = ev && pack(ev)
  return <div className="view sensor">
    <header className="head"><div><h1>In-vehicle sensor box</h1><p>A small box under the dashboard feels each jolt. It has to tell a pothole from a speed breaker or a manhole cover, using motion alone.</p></div>
      <Choice label="Try it with" value={tab} options={[['sim', 'Simulated drive'], ['phone', 'My phone']]} on={setTab} /></header>
    {tab === 'phone' ? <Phone /> : <div className="split">
      <div className="stagecol">
        <div className="stagebox" ref={whole}>
          <div className="stage3d" ref={wrap}><canvas ref={canvas} role="img" aria-label="3D view of the vehicle driving on New BEL Road" />{err && <p className="map-fail">{err}</p>}
            {!open && <><div className="hud"><b>{Math.round(live.v)}</b> km/h<span>New BEL Road, lap {live.lap}</span></div>{warn && <div className="warn">{warn}</div>}{flash && <div className="flash" role="status">{flash}</div>}<div className="steer"><button aria-label="Steer left" {...steer(-1)}>◀</button><button aria-label="Steer right" {...steer(1)}>▶</button></div></>}
            {open && labels.map((l, i) => <div key={l.name} className={'part ' + (i % 2 ? 'r' : 'l')} style={{ top: l.y - 18 }}><b>{l.name}</b><span>{l.text}</span></div>)}
          </div>
          <div className="stagebar">
            <Choice label="View" value={look} options={[['chase', 'Outside'], ['driver', 'Driver'], ['wheel', 'Wheel']]} on={(v) => { setLook(v); setOpen(false) }} /><Choice label="Time" value={hour} options={[['day', 'Day'], ['evening', 'Evening'], ['night', 'Night']]} on={setHour} />
            <fieldset className="choice"><legend>Extras</legend><div><button aria-pressed={rain} onClick={() => setRain(!rain)}>Rain</button><button aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow motion</button><button aria-pressed={loud} onClick={hush}>Sound</button>{document.fullscreenEnabled && <button aria-pressed={full} onClick={() => (full ? document.exitFullscreen() : whole.current?.requestFullscreen())}>Full screen</button>}</div></fieldset>
          </div>
        </div>
        <figure className="trace"><figcaption>What the box feels <span><i style={{ background: '#17191d' }} />up-down force</span><span><i style={{ background: '#1d5fd1' }} />body roll</span><span><i style={{ background: '#c81e1e' }} />alert level</span></figcaption><canvas ref={chart} role="img" aria-label="Live acceleration and roll chart" /></figure>
        <section className="data"><h2>Data the box collects</h2>
          <dl className="reads"><div><dt>GPS position</dt><dd>{live.lat.toFixed(5)}, {live.lon.toFixed(5)}</dd></div><div><dt>Heading</dt><dd>{Math.round(live.heading)}° {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(live.heading / 45) % 8]}</dd></div><div><dt>Speed</dt><dd>{Math.round(live.v)} km/h</dd></div><div><dt>Up-down force</dt><dd>{live.az.toFixed(2)} g</dd></div><div><dt>Body roll</dt><dd>{one(live.roll)}°</dd></div><div><dt>Body pitch</dt><dd>{one(live.pitch)}°</dd></div></dl>
          <div className="strip"><h3>Road roughness, every 100 m</h3><div className="secs">{live.rough.map((r, i) => <div key={i} style={{ background: gradeColor(r), color: r === null ? '#3d4247' : grade(r) === 'fair' ? '#17191d' : '#fff' }} aria-label={`${i * 100} to ${i * 100 + 100} metres: ${grade(r)}`}>{r === null ? '–' : r.toFixed(1)}</div>)}<i style={{ left: `${(live.s / LOOP) * 100}%` }} /></div><p><span><i style={{ background: gradeColor(0) }} />smooth</span><span><i style={{ background: gradeColor(0.5) }} />fair</span><span><i style={{ background: gradeColor(2) }} />rough</span><span>RMS shake in m/s². Faster driving shakes more.</span></p></div>
          <div className="pair"><div><h3>Wheel movement</h3><div className="susp">{['Front left', 'Front right', 'Rear left', 'Rear right'].map((t, i) => <div key={t}><span>{t}</span><i><b style={{ left: live.susp[i] < 0 ? `${50 + Math.max(-50, live.susp[i] / 1.6)}%` : '50%', width: `${Math.min(50, Math.abs(live.susp[i]) / 1.6)}%` }} /></i><em>{Math.round(live.susp[i])} mm</em></div>)}</div><p className="fine">Comes from the vehicle model, to show why the body moves. A real box has no sensor on the wheels.</p></div>
            <div><h3>Last packet sent</h3>{ev && bytes ? <><code className="hex">{hex(bytes)}</code><p className="fine">{PACKET} bytes: {NAMES[ev.kind].toLowerCase()}, {ev.side === 'both' ? 'both wheels' : ev.side + ' wheel'}, {ev.kind === 'pothole' ? `${(ev.depth * 100).toFixed(0)} cm deep, ` : ''}{ev.peak.toFixed(2)} g for {Math.round(ev.ms)} ms at {Math.round(ev.speed)} km/h, with time, position and a checksum.</p></> : <p className="fine">Nothing yet. A packet goes out after each jolt.</p>}<p className="fine">This drive: {(live.raw / 1000).toFixed(0)} kB of raw motion read, {events.length * PACKET} bytes sent.</p></div></div>
          <div className="row"><button className="btn" disabled={!events.length} onClick={() => download('pothole-events.csv', eventsCsv(events), 'text/csv')}>Save events (CSV)</button><button className="btn" onClick={() => sim.current && download('raw-motion.csv', rawCsv(sim.current.rig.samples), 'text/csv')}>Save raw motion (CSV)</button></div>
        </section>
      </div>
      <aside className="panel">
        <div className="row"><button className="btn dark" onClick={() => setRun(!run)}>{run ? 'Pause' : 'Drive'}</button><button className="btn" aria-pressed={open} onClick={() => setOpen(!open)}>{open ? 'Back to the road' : 'Open the box'}</button></div>
        <Choice label="Vehicle" value={veh} options={[['car', 'Car'], ['auto', 'Auto'], ['bus', 'Bus'], ['ambulance', 'Ambulance']]} on={setVeh} />
        <Slider id="spd" label="Speed" value={speed} min={10} max={60} show={`${speed} km/h`} on={setSpeed} />
        <Slider id="sen" label="Sensitivity" value={sens} min={0.5} max={2} step={0.1} show={sens.toFixed(1) + '×'} on={setSens} />
        <label className="check"><input id="dodge" type="checkbox" checked={dodge} onChange={(e) => setDodge(e.target.checked)} />Steer around potholes the network already knows</label>
        <fieldset className="choice"><legend>Drop something 45 m ahead</legend><div><button onClick={() => drop('pothole')}>Pothole</button><button onClick={() => drop('breaker')}>Speed breaker</button><button onClick={() => drop('manhole')}>Manhole</button></div></fieldset>
        <div className="score"><div><b>{holes.length}</b>potholes reported</div><div><b>{log.length ? `${right}/${log.length}` : '0/0'}</b>named correctly</div><div><b>{sure.length ? `±${(off * 100).toFixed(1)} cm` : '–'}</b>average depth error</div></div>
        <ol className="log" aria-label="Detections">{log.length === 0 && <li className="empty">Drive on. The first pothole is about {DEMO_SPOT - 60} m away.</li>}{log.slice(0, 14).map((l) => <li key={l.n}>{l.kind === 'pothole' ? <Sev v={l.severity} /> : <span className="sev none">·</span>}<div><b>{NAMES[l.kind]}</b><span>{l.kind === 'pothole' ? `${SIDE[l.side]}, ${(l.depth * 100).toFixed(0)} cm deep${l.truth === 'pothole' ? ` (really ${(l.real! * 100).toFixed(0)})` : ''}` : `${l.peak.toFixed(2)} g, roll to pitch ${l.ratio.toFixed(1)}`}</span></div><em className={l.kind === l.truth ? 'ok' : 'no'}>{l.kind === l.truth ? 'correct' : l.truth === 'nothing' ? 'false alarm' : `was a ${NAMES[l.truth as 'pothole'].toLowerCase()}`}</em></li>)}</ol>
        <Note>Use the arrow keys or the arrows on the picture to steer; the vehicle stays where you put it. The forces come from a suspension model of each vehicle, with sensor noise added. The detector never sees the road. Holes and body movement are drawn about twice as large so that you can see them.</Note>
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
