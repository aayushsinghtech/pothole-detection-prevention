// Small building blocks for the 3D street. Everything is drawn in code: no downloaded models or textures.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Std = T.MeshStandardMaterial
export const mat = (c: T.ColorRepresentation, o: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })
export function canvas(w: number, h: number, f: (c: CanvasRenderingContext2D) => void) { const e = document.createElement('canvas'); e.width = w; e.height = h; f(e.getContext('2d')!); return e }
export function tex(e: HTMLCanvasElement, o: { rep?: [number, number]; data?: boolean } = {}) { const t = new T.CanvasTexture(e); if (!o.data) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (o.rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...o.rep) } return t }
export function box(w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0, ry = 0) { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; return o }
export function cyl(r0: number, r1: number, h: number, m: T.Material, x = 0, y = 0, z = 0, n = 12) { const o = new T.Mesh(new T.CylinderGeometry(r0, r1, h, n), m); o.position.set(x, y, z); o.castShadow = true; return o }
export function ball(r: number, m: T.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const o = new T.Mesh(new T.SphereGeometry(r, 12, 9), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o }
/** A bar between two points. */
export function bar(a: [number, number, number], b: [number, number, number], r: number, m: T.Material, n = 6) { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = cyl(r, r, A.distanceTo(B), m, 0, 0, 0, n); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o }
/** Lies flat on the ground at height y. */
export function flat(w: number, l: number, m: T.Material, x: number, y: number, z: number, turn = 0) { const o = new T.Mesh(new T.PlaneGeometry(w, l), m); o.rotation.set(-Math.PI / 2, 0, turn); o.position.set(x, y, z); return o }

const MATTE = [mat('#fff', { vertexColors: true, roughness: 0.88 }), mat('#fff', { vertexColors: true, roughness: 0.32, metalness: 0.35 })]
/** Merge a group into one mesh per material. Plain colours become vertex colours and share a material, so a whole street block costs a handful of draw calls. */
export function bake(root: T.Object3D) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map<string, { m: T.Material; cast: boolean; g: T.BufferGeometry[] }>()
  root.traverse((o) => {
    const k = o as T.Mesh; if (!k.isMesh) return; const m = k.material as Std, g = k.geometry.index ? k.geometry.toNonIndexed() : k.geometry.clone(); g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, k.matrixWorld)); const n = g.attributes.position.count
    const plain = m.isMeshStandardMaterial && !m.map && !m.transparent && !m.userData.keep, c = plain ? m.color : new T.Color(1, 1, 1)
    if (!g.attributes.color) { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)) }
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2)); for (const q of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(q)) g.deleteAttribute(q)
    const to = plain ? MATTE[m.roughness < 0.5 ? 1 : 0] : m, id = to.uuid + k.castShadow, e = by.get(id) ?? { m: to, cast: k.castShadow, g: [] }; e.g.push(g); by.set(id, e)
  })
  const out = new T.Group(); for (const e of by.values()) { const k = new T.Mesh(mergeGeometries(e.g), e.m); k.castShadow = e.cast; k.receiveShadow = true; out.add(k); e.g.forEach((g) => g.dispose()) } return out
}
/** Side view outline, pushed out to a width. Outline x runs along the vehicle, so shapes face +z. */
export function slab(s: T.Shape, width: number, m: T.Material, bevel = 0.05, seg = 3) { const b = Math.min(bevel, width / 2.2), g = new T.ExtrudeGeometry(s, { depth: width - b * 2, bevelEnabled: b > 0.001, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: seg, curveSegments: 14 }); g.translate(0, 0, -width / 2 + b); g.rotateY(-Math.PI / 2); const o = new T.Mesh(g, m); o.castShadow = true; return o }
export const poly = (p: [number, number][]) => { const s = new T.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s }
/** Narrow a part towards its top, like a car cabin. */
export function taper(o: T.Mesh, y0: number, y1: number, k: number) { const a = o.geometry.attributes.position as T.BufferAttribute; for (let i = 0; i < a.count; i++) { const f = Math.min(1, Math.max(0, (a.getY(i) + o.position.y - y0) / (y1 - y0))); a.setX(i, (a.getX(i) + o.position.x) * (1 - f * k) - o.position.x) } o.geometry.computeVertexNormals(); return o }
export function label(text: string, w: number, h: number, bg: string, fg: string, size = 0.62, font = 'Overpass, sans-serif') { return tex(canvas(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = `800 ${h * size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h * 0.55, w * 0.92) })) }
/** Plane that faces along z (dir 1 forwards, -1 backwards) or sideways (x). */
export function sign(map: T.Texture, w: number, h: number, x: number, y: number, z: number, ry: number, glow = 0) { const m = mat('#fff', { map, roughness: 0.6 }); if (glow) { m.emissive.set('#fff'); m.emissiveMap = map; m.emissiveIntensity = glow } const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; return o }
export const GLOW = tex(canvas(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64) }))
const under = new T.MeshBasicMaterial({ map: GLOW, color: '#000', transparent: true, opacity: 0.62, depthWrite: false })
/** Soft contact shadow under a vehicle. */
export function shade(len: number, w: number) { const g = new T.Group(); for (const [a, b] of [[w + 1.5, len + 1.6], [w + 0.9, len + 0.4]]) { const m = flat(a, b, under, 0, 0.018, 0); m.renderOrder = 1; g.add(m) } return g }
