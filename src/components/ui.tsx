import type { ReactNode } from 'react'
import type { Status } from '../lib/types'
import { STATUS } from '../lib/authority'
const I: Record<string, string> = {
  overview: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z', camera: 'M4 7h4l2-3h4l2 3h4v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8', sensor: 'M2 13h4l3-8 4 15 3-10 2 3h4', routes: 'M6 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M18 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8.5 18.500H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.500',
  authority: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', prevention: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5', about: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8v.01',
}
export const Icon = ({ n }: { n: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={I[n]} /></svg>
export const Tag = ({ s }: { s: Status }) => <span className="tag" style={{ color: STATUS[s].color, borderColor: STATUS[s].color }}>{STATUS[s].label}</span>
export const sevColor = (s: number) => (s >= 7 ? '#c81e1e' : s >= 4 ? '#e0660b' : '#d39a00')
export const Sev = ({ v }: { v: number }) => <span className="sev" style={{ background: sevColor(v), color: v < 4 ? '#17191d' : '#fff' }} title="Severity out of 10">{v.toFixed(1)}</span>
export function Slider({ id, label, value, min, max, step = 1, show, on }: { id: string; label: string; value: number; min: number; max: number; step?: number; show: string; on: (v: number) => void }) {
  return <div className="slider"><label htmlFor={id}>{label}<b>{show}</b></label><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => on(+e.target.value)} /></div>
}
export function Choice<T extends string>({ label, value, options, on }: { label: string; value: T; options: [T, string][]; on: (v: T) => void }) {
  return <fieldset className="choice"><legend>{label}</legend><div>{options.map(([k, t]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => on(k)}>{t}</button>)}</div></fieldset>
}
export const Note = ({ children }: { children: ReactNode }) => <p className="note">{children}</p>
export async function copy(text: string) { try { await navigator.clipboard.writeText(text); return true } catch { return false } }
export function download(name: string, text: string, type: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
