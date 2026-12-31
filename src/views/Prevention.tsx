import { useEffect, useMemo, useState } from 'react'
import MapView, { loadWater, type MapApi } from '../components/MapView'
import { Note, Slider } from '../components/ui'
import { FIXES, forecast, plan, waterExposure } from '../lib/forecast'
import { CLASS_NAMES, type Graph } from '../lib/graph'
import { useStore } from '../lib/store'
const inr = (v: number) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(1)} crore` : `₹${Math.round(v / 1e5)} lakh`)
export default function Prevention({ graph: g }: { graph: Graph }) {
  const ps = useStore((s) => s.potholes), wear = useStore((s) => s.wear), [rain, setRain] = useState(60), [weeks, setWeeks] = useState(8), [budget, setBudget] = useState(60), [water, setWater] = useState<number[] | null>(null), [api, setApi] = useState<MapApi | null>(null), [show, setShow] = useState(12)
  useEffect(() => { loadWater().then((w) => setWater(waterExposure(g, w))) }, [g])
  const f = useMemo(() => (water ? forecast(g, wear, water, ps, rain, weeks) : null), [g, wear, water, ps, rain, weeks]), pl = useMemo(() => (f ? plan(f.roads, budget * 1e5) : null), [f, budget]), picked = useMemo(() => pl?.pick.flatMap((r) => r.edges) ?? [], [pl]), total = f?.roads.reduce((s, r) => s + r.expected, 0) ?? 0, inPlan = useMemo(() => new Set(pl?.pick), [pl])
  return <div className="view mapview"><aside className="panel"><h1>Stop potholes before they form</h1><p>Water, traffic and worn asphalt make potholes. This forecast marks the roads most likely to fail next, then spends a budget where it prevents the most.</p>
    <Slider id="rain" label="Rain per week" value={rain} min={0} max={150} step={5} show={`${rain} mm`} on={setRain} /><Slider id="wk" label="Look ahead" value={weeks} min={2} max={16} show={`${weeks} weeks`} on={setWeeks} /><Slider id="bud" label="Budget" value={budget} min={10} max={600} step={10} show={inr(budget * 1e5)} on={setBudget} />
    {f && pl && <><div className="prevent"><div><b>{Math.round(total)}</b>new potholes expected</div><div><b>{Math.round(pl.saved)}</b>prevented by this budget</div><div className="bar"><span style={{ width: Math.min(100, (pl.saved / total) * 100) + '%' }} /></div><p>{pl.pick.length} roads treated for {inr(pl.cost)}. This counts only the next {weeks} weeks.</p></div>
      <h2>Highest risk roads</h2><ol className="risks">{f.roads.slice(0, show).map((r) => <li key={r.name + r.cls}><button onClick={() => api?.fit(r.edges.flatMap((e) => g.edges[e].pts), 90)}><span className="tn"><b>{r.name}</b><i>{r.why}</i></span><span className="tp"><b>{r.expected.toFixed(1)}</b><i>in {r.km.toFixed(1)} km</i></span><span className="fix">{FIXES[r.fix].label}, {inr(r.cost)}{inPlan.has(r) ? <em className="ok">in the plan</em> : null}</span></button></li>)}</ol>{show < 40 && <button className="btn wide" onClick={() => setShow(40)}>Show more</button>}</>}
    <Note>Lakes and roads are real. Surface wear is simulated, and the forecast weights and costs are assumptions. With a season of real data they would be fitted instead. Classes used: {CLASS_NAMES.slice(0, 3).join(', ').toLowerCase()} and smaller.</Note></aside>
    <MapView graph={g} risk={f?.byEdge ?? null} picked={picked} label="Pothole risk map" onReady={setApi} /><div className="legend"><span><i style={{ background: '#ffe08a' }} />some risk</span><span><i style={{ background: '#f07b1a' }} />high</span><span><i style={{ background: '#a50f1a' }} />very high</span><span><i style={{ background: '#0f7a43' }} />treated in this plan</span></div></div>
}
