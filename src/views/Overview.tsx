import { useMemo } from 'react'
import MapView from '../components/MapView'
import { Icon } from '../components/ui'
import { demoRoad } from '../lib/demo'
import type { Graph } from '../lib/graph'
import { isOpen } from '../lib/routing'
import { setFocus, setGuide, useStore, type View } from '../lib/store'
export const STEPS: { v: View; name: string; line: string; tip: string }[] = [
  { v: 'camera', name: 'Spot it', line: 'A phone or dashcam photo goes through the AI model.', tip: 'The AI has marked the potholes in this Bengaluru photo. Try the rain and daylight sliders, then press "Add to the map".' },
  { v: 'sensor', name: 'Feel it', line: 'The sensor box in a passing vehicle confirms the jolt.', tip: 'Drive on. When the car hits the same pothole, the ticket becomes verified. Then try "Open the box".' },
  { v: 'routes', name: 'Steer around it', line: 'Drivers get a smoother or safer route.', tip: 'Compare the three routes, then open the smoothest one in Google Maps.' },
  { v: 'authority', name: 'Fix it', line: 'The right office gets a ranked, evidence-backed ticket.', tip: 'Verify if needed, assign a crew, then report a poor patch and watch the road reopen the ticket by itself.' },
  { v: 'prevention', name: 'Stop the next one', line: 'A forecast shows which roads to treat before the rain.', tip: 'Raise the rainfall and see the map change. Then move the budget to see what it prevents.' }]
export default function Overview({ graph: g, go }: { graph: Graph; go: (v: View) => void }) {
  const ps = useStore((s) => s.potholes), open = useMemo(() => ps.filter(isOpen), [ps]), mid = useMemo(() => { const r = demoRoad(g); return r.pts[r.pts.length >> 1] }, [g])
  return <div className="view home"><section className="hero"><div className="lead"><h1>Pothole Detection and Prevention</h1><p className="tagl">Smarter roads. Safer journeys.</p><p>Follow one pothole on a real Bengaluru road, from the photo that finds it to the traffic that proves it is fixed.</p><div className="row"><button className="btn go" onClick={() => { setGuide(0); go('camera') }}>Start the 5-step tour</button><button className="btn ghost" onClick={() => go('routes')}>Plan a route</button></div>
    <p className="fact"><b>2,385</b> people died in crashes linked to potholes in India in 2024, the government told Parliament. <a href="https://telanganatoday.com/pothole-related-deaths-rise-53-per-cent-in-five-years-centre-tells-parliament" target="_blank" rel="noreferrer">Source</a></p></div>
    <MapView graph={g} potholes={ps} center={[mid[0] + 2600, mid[1] - 2600]} zoom={12.7} pitch={48} bearing={-18} quiet label="Map of open potholes in Bengaluru" onPothole={(id) => { setFocus(id); go('authority') }} /></section>
    <ol className="steps">{STEPS.map((s, i) => <li key={s.v}><button onClick={() => go(s.v)}><Icon n={s.v} /><b>{s.name}</b><span>{s.line}</span></button></li>)}</ol>
    <section className="nums"><div><b>{open.length.toLocaleString('en-IN')}</b>open potholes on the map</div><div><b>{open.filter((p) => p.severity >= 7).length.toLocaleString('en-IN')}</b>of them severe, rated 7 or more out of 10</div><div><b>{Math.round(g.edges.reduce((s, e) => s + e.len, 0) / 1000).toLocaleString('en-IN')} km</b>of real Bengaluru roads</div><p>The roads are real. The potholes on them are sample data, plus any you add.</p></section></div>
}
