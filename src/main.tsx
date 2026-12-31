import { lazy, Suspense, useEffect, useState, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/overpass/latin-400.css'; import '@fontsource/overpass/latin-600.css'; import '@fontsource/overpass/latin-800.css'
import './style.css'
import { Icon } from './components/ui'
import { boot, setGuide, useStore, type View } from './lib/store'
import Overview, { STEPS } from './views/Overview'
const V = { camera: lazy(() => import('./views/Camera')), sensor: lazy(() => import('./views/Sensor')), routes: lazy(() => import('./views/Routes')), authority: lazy(() => import('./views/Authority')), prevention: lazy(() => import('./views/Prevention')), about: lazy(() => import('./views/About')) }
const NAV: [View, string][] = [['overview', 'Overview'], ['camera', 'Camera AI'], ['sensor', 'Sensor box'], ['routes', 'Routes'], ['authority', 'Repair desk'], ['prevention', 'Prevention'], ['about', 'About']]
const read = (): View => { const h = location.hash.slice(1) as View; return NAV.some(([k]) => k === h) ? h : 'overview' }
class Guard extends Component<{ children: ReactNode }, { e: string }> { state = { e: '' }; static getDerivedStateFromError(e: Error) { return { e: e.message } } render() { return this.state.e ? <div className="view about"><h1>This screen stopped working</h1><p>{this.state.e}</p><button className="btn dark" onClick={() => location.reload()}>Reload</button></div> : this.props.children } }
function App() {
  const [view, setView] = useState<View>(read), g = useStore((s) => s.graph), error = useStore((s) => s.error), guide = useStore((s) => s.guide), toast = useStore((s) => s.toast), go = (v: View) => { location.hash = v; setView(v); scrollTo(0, 0) }
  useEffect(() => { boot(); const f = () => setView(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const W = view === 'overview' ? null : V[view], step = guide === null ? null : STEPS[guide]
  return <><nav aria-label="Main"><button className="brand" onClick={() => go('overview')}><img src="icon.svg" alt="" /><b>Pothole Detection and Prevention</b></button><div className="links">{NAV.map(([k, t]) => <button key={k} aria-current={k === view ? 'page' : undefined} onClick={() => go(k)}><Icon n={k} /><span>{t}</span></button>)}</div></nav>
    <main className={step ? 'guided' : ''}>{error ? <div className="view about"><h1>The road map did not load</h1><p>{error}</p><button className="btn dark" onClick={() => location.reload()}>Try again</button></div> : !g ? <p className="wait">Loading the road network…</p> : <Guard key={view}><Suspense fallback={<p className="wait">Loading…</p>}>{W ? <W graph={g} go={go} /> : <Overview graph={g} go={go} />}</Suspense></Guard>}</main>
    {step && <div className="guide" role="region" aria-label="Tour"><div><b>Step {guide! + 1} of 5: {step.name}</b><p>{view === step.v ? step.tip : 'You left the tour screen. Come back when you are ready.'}</p></div><div className="row"><button className="btn ghost" onClick={() => setGuide(null)}>End tour</button>{view !== step.v ? <button className="btn go" onClick={() => go(step.v)}>Back to step {guide! + 1}</button> : <button className="btn go" onClick={() => { const n = guide! + 1; if (n < 5) { setGuide(n); go(STEPS[n].v) } else { setGuide(null); go('about') } }}>{guide === 4 ? 'Finish' : 'Next step'}</button>}</div></div>}
    {toast && <div className="toast" role="status">{toast.text}</div>}</>
}
createRoot(document.getElementById('root')!).render(<App />)
