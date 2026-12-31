import * as ort from 'onnxruntime-web/wasm'
// Separate loader file: the runtime starts its helper threads from it, not from this worker.
import loader from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
// YOLO11n pothole detector. Everything runs on this device: no photo is uploaded.
const SIZE = 416
let session: Promise<ort.InferenceSession> | null = null
const post = (m: unknown) => (self as unknown as Worker).postMessage(m)
function load(base: string) {
  return (session ??= (async () => {
    ort.env.wasm.wasmPaths = { mjs: new URL(loader, self.location.href).href, wasm: new URL(wasm, self.location.href).href }
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
    const r = await fetch(base + 'model/pothole.onnx'); if (!r.ok) throw new Error('The model file did not load')
    const total = Number(r.headers.get('content-length')) || 1.06e7, rd = r.body!.getReader(), parts: Uint8Array[] = []; let n = 0
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; post({ type: 'progress', value: Math.min(0.99, n / total) }) }
    const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length }
    return ort.InferenceSession.create(buf, { executionProviders: ['wasm'] })
  })().catch((e) => { session = null; throw e }))
}
const iou = (a: number[], b: number[]) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i) }
self.onmessage = async (ev: MessageEvent) => {
  const { id, base, bitmap } = ev.data
  try {
    const s = await load(base); if (!bitmap) return post({ type: 'ready' })
    const k = Math.min(SIZE / bitmap.width, SIZE / bitmap.height), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k), dx = (SIZE - w) / 2, dy = (SIZE - h) / 2, W = bitmap.width, H = bitmap.height
    const c = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })!; c.fillStyle = 'rgb(114,114,114)'; c.fillRect(0, 0, SIZE, SIZE); c.imageSmoothingQuality = 'high'; c.drawImage(bitmap, dx, dy, w, h); bitmap.close()
    const px = c.getImageData(0, 0, SIZE, SIZE).data, N = SIZE * SIZE, x = new Float32Array(3 * N); for (let i = 0; i < N; i++) { x[i] = px[i * 4] / 255; x[i + N] = px[i * 4 + 1] / 255; x[i + 2 * N] = px[i * 4 + 2] / 255 }
    const t = performance.now(), out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) }), ms = performance.now() - t
    const y = out[s.outputNames[0]], d = y.data as Float32Array, M = y.dims[2], raw: number[][] = []
    for (let i = 0; i < M; i++) { const p = d[4 * M + i]; if (p < 0.1) continue; const cx = d[i], cy = d[M + i], bw = d[2 * M + i], bh = d[3 * M + i]; raw.push([(cx - bw / 2 - dx) / w, (cy - bh / 2 - dy) / h, (cx + bw / 2 - dx) / w, (cy + bh / 2 - dy) / h, p]) }
    raw.sort((a, b) => b[4] - a[4]); const keep: number[][] = []; for (const b of raw) if (keep.length < 40 && keep.every((q) => iou(q, b) < 0.45)) keep.push(b)
    post({ type: 'result', id, ms, w: W, h: H, boxes: keep.map((b) => ({ x0: Math.max(0, b[0]), y0: Math.max(0, b[1]), x1: Math.min(1, b[2]), y1: Math.min(1, b[3]), p: b[4] })) })
  } catch (e) { post({ type: 'error', id, message: String((e as Error).message || e) }) }
}
