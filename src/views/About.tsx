import { useEffect, useState } from 'react'
import { resetAll } from '../lib/store'
import type { Photo } from './Camera'
const ROWS: [string, string, 'real' | 'sim'][] = [
  ['Pothole AI', 'A neural network trained for this project, running live in your browser on any picture', 'real'], ['Road map', '1,571 km of Bengaluru roads from Overture Maps and OpenStreetMap', 'real'], ['Route finding', 'Every route is worked out on the spot from the current potholes', 'real'], ['Phone as sensor', 'Reads the actual motion sensor of a phone', 'real'],
  ['Sensor box', 'The physics and the detector run for real, but on a simulated road and vehicle', 'sim'], ['Potholes in the city', 'Sample data, apart from the ones you add', 'sim'], ['Authority desk', 'The workflow works, but no authority is connected', 'sim'], ['Repair checks', 'Passing vehicles are simulated', 'sim'], ['Forecast', 'Wear, weights and costs are assumptions', 'sim']]
interface Model { map50: number; precision: number; recall: number; images: number; boxes: number; roadcam50: number }
export default function About() {
  const [m, setM] = useState<Model | null>(null), [ph, setPh] = useState<Photo[]>([]); useEffect(() => { const b = import.meta.env.BASE_URL; fetch(b + 'model/metrics.json').then((r) => r.json()).then(setM).catch(() => {}); fetch(b + 'photos/photos.json').then((r) => r.json()).then(setPh).catch(() => {}) }, [])
  const pc = (v: number) => Math.round(v * 100) + '%'
  return <div className="view about"><h1>What is real in this prototype</h1><ul className="truth">{ROWS.map(([a, b, k]) => <li key={a}><em className={k}>{k === 'real' ? 'Real' : 'Simulated'}</em><b>{a}</b><span>{b}</span></li>)}</ul>
    <h2>How good is the AI model?</h2>{m && <p>On {m.images} Indian road photos it had never seen, with {m.boxes} labelled potholes, it found {pc(m.recall)} of them, and {pc(m.precision)} of what it marked was a pothole. Its average precision (mAP50) is {pc(m.map50)} there and {pc(m.roadcam50)} on highway survey images. That is a small test, so treat it as an early reading. Thousands of labelled Indian dashcam frames are the next step.</p>}
    <h2>From prototype to product</h2><ol className="phases"><li><b>Now</b>This prototype</li><li><b>Pilot</b>Ten sensor boxes on campus vehicles, one shared database, and a model retrained on our own dashcam footage</li><li><b>City</b>Bus and cab fleets, and a direct link to the city corporation's complaint system</li><li><b>Market</b>Road-quality data for map makers, fleets and insurers, and forecasts sold to road agencies</li></ol>
    <h2>Credits</h2><ul className="creds">{ph.map((p) => <li key={p.file}>{p.name}: {p.by}, {p.lic}. <a href={p.page} target="_blank" rel="noreferrer">Source</a></li>)}<li>Roads: Overture Maps Foundation, © OpenStreetMap contributors, ODbL</li><li>Model: Ultralytics YOLO11n, AGPL-3.0, trained on the Cracks and Potholes in Road Images dataset (MIT) and hand-labelled Indian road photos</li></ul>
    <h2>Start over</h2><p>Your reports are saved in this browser only.</p><button className="btn dark" onClick={resetAll}>Restore the demo data</button></div>
}
