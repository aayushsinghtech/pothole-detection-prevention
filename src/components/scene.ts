// three.js view of the sensor simulation. Pure drawing: all numbers come from the Rig.
import * as T from 'three'
import { SPECS, type Obstacle, type Rig } from '../lib/physics'
import type { Vehicle } from '../lib/types'
import { GLOW, box, canvas, mat, shade, tex } from '../world/kit'
import { HALF, HOLES, Street, bowl, scarMesh, water, type Hour } from '../world/street'
import { vehicle, type Built } from '../world/vehicles'

export type { Hour } from '../world/street'
export type Look = 'chase' | 'driver' | 'wheel'
const DIP = 1.6 // hole depth and wheel drop are drawn 1.6 times deeper so that they can be seen
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
interface Thing { o: Obstacle; g: T.Object3D; wet: boolean }
export interface Pin { id: number; s: number; lat: number }
const pinTex = tex(canvas(128, 160, (c) => { c.translate(64, 60); c.save(); c.rotate(Math.PI / 4); c.fillStyle = '#17191d'; c.beginPath(); c.roundRect(-42, -42, 84, 84, 12); c.fill(); c.fillStyle = '#ffc629'; c.beginPath(); c.roundRect(-36, -36, 72, 72, 9); c.fill(); c.restore(); c.fillStyle = '#17191d'; c.beginPath(); c.roundRect(-5.5, -26, 11, 33, 5); c.fill(); c.beginPath(); c.arc(0, 19, 6.5, 0, 7); c.fill(); c.fillRect(-2.5, 58, 5, 42) }))
export class Stage {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(50, 1, 0.05, 420); street: Street; car: Built; holder = new T.Group(); obs = new Map<number, Thing>(); pins = new Map<number, T.Object3D>(); pinM = new T.SpriteMaterial({ map: pinTex, transparent: true, depthWrite: false }); ringM = new T.MeshBasicMaterial({ color: '#ffc629', transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide })
  dust: T.Points; dv = new Float32Array(270); life = 0; beam: T.SpotLight; beam2: T.Mesh; look: Look = 'chase'; time = 0; yaw = 0; lastLat = NaN; led = 0; wheelTurn = 0; eye = new T.Vector3(); aim = new T.Vector3(); snap = true; slow = 0; frames = 0; level = 0; wide = 1.6; lens = 50
  boxScene: T.Scene; boxCam = new T.PerspectiveCamera(34, 1, 0.1, 50); boxRoot = new T.Group(); parts: { name: string; text: string; o: T.Object3D; y: number }[] = []
  constructor(canvas: HTMLCanvasElement, v: Vehicle) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.toneMapping = T.ACESFilmicToneMapping; this.r.setPixelRatio(Math.min(2, devicePixelRatio))
    this.street = new Street(this.scene, this.r); this.scene.add(this.holder)
    this.dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(270), 3)), new T.PointsMaterial({ color: '#a08d70', size: 0.2, map: GLOW, transparent: true, opacity: 0, depthWrite: false })); this.dust.frustumCulled = false; this.scene.add(this.dust)
    this.beam = new T.SpotLight('#fff0cc', 0, 70, 0.5, 0.65, 1.5); this.beam2 = new T.Mesh(new T.PlaneGeometry(6.5, 17), new T.MeshBasicMaterial({ map: GLOW, color: '#ffedc2', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); this.beam2.rotation.x = -Math.PI / 2
    this.car = this.setVehicle(v); this.boxScene = this.buildBox()
  }
  setVehicle(v: Vehicle) { this.holder.clear(); this.car = vehicle(v); const h = this.car.len / 2; const sh = shade(this.car.len, SPECS[v].track); this.holder.add(sh); this.beam.position.set(0, 0.9, h); this.beam.target.position.set(0, 0, h + 16); this.beam2.position.set(0, 0.035, h + 8.5); this.holder.add(this.car.body, ...this.car.wheels.map((w) => w.m), this.beam, this.beam.target, this.beam2); this.snap = true; this.lamps(); return this.car }
  private lamps() { const on = this.street.hour !== 'day'; this.beam.intensity = this.street.hour === 'night' ? 260 : on ? 60 : 0; (this.beam2.material as T.MeshBasicMaterial).opacity = this.street.hour === 'night' ? 0.16 : 0; this.car.glow.visible = on }
  mood(hour: Hour, rain: boolean) { this.street.mood(hour, rain); this.lamps(); this.slow = this.frames = 0 }
  view(l: Look) { this.look = l; this.snap = true }
  /** The box light turns red when it reports a pothole. */
  alert() { this.led = 1.6 }
  kick(side: 'left' | 'right' | 'both', wet: boolean) { const a = this.dust.geometry.attributes.position as T.BufferAttribute, p = this.holder.position, x = p.x + (side === 'left' ? 1 : side === 'right' ? -1 : 0) * this.half; for (let i = 0; i < 90; i++) { a.setXYZ(i, x + (Math.random() - 0.5) * 0.7, 0.06, p.z + (Math.random() - 0.3) * 1.4); this.dv.set([(Math.random() - 0.5) * (wet ? 5 : 2.6), 0.8 + Math.random() * (wet ? 3.8 : 2.4), Math.random() * 3], i * 3) } a.needsUpdate = true; this.life = 1; const m = this.dust.material as T.PointsMaterial; m.color.set(wet ? '#b7a88e' : '#a08d70'); m.size = wet ? 0.13 : 0.24 }
  private half = 0.75; private flank: 1 | -1 = -1
  sync(list: Obstacle[], s: number, known: Pin[]) {
    const live = new Set<number>(), rain = this.street.raining
    for (const o of list) if (o.s > s - 26 && o.s < s + 170) { live.add(o.id); const old = this.obs.get(o.id), wet = rain || o.id % 3 === 0; if (old && (old.wet === wet || o.kind !== 'pothole')) continue; if (old) this.drop(o.id)
      const g = new T.Group(), z = o.s + o.len / 2, seed = (o.id * 1.7) % 60
      if (o.kind === 'breaker') { const W = 7.4, geo = new T.PlaneGeometry(W, o.len * 1.02, 24, 18), a = geo.attributes.position as T.BufferAttribute; for (let i = 0; i < a.count; i++) a.setZ(i, Math.max(0, Math.cos((a.getY(i) / o.len) * Math.PI)) * o.depth * 1.5 + 0.008); geo.computeVertexNormals(); const m = new T.Mesh(geo, mat('#fff', { roughness: 0.8, map: tex(canvas(1024, 256, (c) => { c.fillStyle = '#3c3e42'; c.fillRect(0, 0, 1024, 256); c.fillStyle = '#e9bd24'; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(i * 128 - 20, 226); c.lineTo(i * 128 + 44, 30); c.lineTo(i * 128 + 84, 30); c.lineTo(i * 128 + 20, 226); c.fill() } for (let i = 0; i < 9000; i++) { const v = 40 + Math.random() * 90; c.fillStyle = `rgba(${v},${v},${v},.35)`; c.fillRect(Math.random() * 1024, Math.random() * 256, 2, 2) } })) })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; g.add(m); g.position.set(0, 0, z) }
      else if (o.kind === 'manhole') { const c = tex(canvas(256, 256, (c) => { c.fillStyle = '#55595e'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.strokeStyle = '#2b2d30'; c.lineWidth = 7; for (const r of [112, 74]) { c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke() } c.fillStyle = '#6d7278'; for (let x = 24; x < 240; x += 17) for (let y = 24; y < 240; y += 17) if (Math.hypot(x - 128, y - 128) < 100) c.fillRect(x - 5, y - 5, 10, 10); c.fillStyle = '#2b2d30'; c.font = '800 34px Overpass, sans-serif'; c.textAlign = 'center'; c.fillText('SEWER', 128, 140) })), m = new T.Mesh(new T.CircleGeometry(0.4, 32), mat('#fff', { map: c, metalness: 0.55, roughness: 0.5 })), r = new T.Mesh(new T.RingGeometry(0.4, 0.52, 32), mat('#8c8983')); m.rotation.x = r.rotation.x = -Math.PI / 2; m.position.y = 0.016; r.position.y = 0.014; m.receiveShadow = r.receiveShadow = true; g.add(m, r); g.position.set(-o.lat, 0, z) }
      else { const hw = o.width * 0.56, hl = o.len * 0.55, d = o.depth * DIP; g.add(bowl(hw, hl, d, seed), scarMesh(hw, hl, seed)); if (wet) { const w = water(hw, hl, seed); w.position.y = -d * 0.6; g.add(w) } g.position.set(-o.lat, 0, z) }
      this.obs.set(o.id, { o, g, wet }); this.scene.add(g) }
    for (const id of [...this.obs.keys()]) if (!live.has(id)) this.drop(id)
    const near = [...this.obs.values()].filter((t) => t.o.kind === 'pothole').sort((a, b) => Math.abs(a.o.s - s) - Math.abs(b.o.s - s)); HOLES.uH.value.forEach((v, i) => { const t = near[i]; if (t) { v.set(t.g.position.x, t.g.position.z, t.o.width * 0.56, t.o.len * 0.55); HOLES.uS.value[i] = (t.o.id * 1.7) % 60 } else v.set(0, -1e4, 1, 1) })
    const on = new Set<number>(); for (const p of known) if (p.s > s - 6 && p.s < s + 120) { on.add(p.id); if (this.pins.has(p.id)) continue; const g = new T.Group(), a = new T.Sprite(this.pinM), r = new T.Mesh(new T.RingGeometry(0.86, 0.97, 40), this.ringM); a.center.set(0.5, 0.02); a.scale.set(0.96, 1.2, 1); r.rotation.x = -Math.PI / 2; r.position.y = 0.03; g.add(a, r); g.position.set(-p.lat, 0, p.s); this.pins.set(p.id, g); this.scene.add(g) }
    for (const [id, g] of this.pins) if (!on.has(id)) { this.scene.remove(g); (g.children[1] as T.Mesh).geometry.dispose(); this.pins.delete(id) }
  }
  private drop(id: number) { const t = this.obs.get(id)!; this.scene.remove(t.g); t.g.traverse((x) => { const q = x as T.Mesh; if (q.isMesh) { q.geometry.dispose(); const k = q.material as T.MeshStandardMaterial; if (t.o.kind !== 'pothole') k.map?.dispose(); k.dispose() } }); this.obs.delete(id) }
  clear() { for (const id of [...this.obs.keys()]) this.drop(id); this.pins.forEach((g) => this.scene.remove(g)); this.pins.clear(); this.snap = true; this.lastLat = NaN }
  size(w: number, h: number) { this.r.setSize(w, h, false); this.wide = w / h; this.cam.aspect = this.boxCam.aspect = w / h; this.boxCam.fov = w / h < 1.1 ? 46 : 32; this.boxCam.updateProjectionMatrix(); this.snap = true }
  /** Slow machine: give up sharpness first, then shadows. */
  private pace(real: number) { this.frames++; if (this.frames < 12 || real > 1) return; this.slow += real; if (this.frames >= 52) { const f = this.slow / 41; this.frames = this.slow = 0; if (f > 0.036 && this.level < 4) { this.level++; const q = [2, 1.25, 1, 0.75, 0.55][this.level]; this.r.setPixelRatio(Math.min(q, devicePixelRatio)); if (this.level === 3) { this.street.sun.castShadow = false } } } }
  draw(rig: Rig, dt: number, real: number) {
    this.pace(real); this.time += dt; const sp = rig.spec, z = rig.s - sp.base / 2, H = this.holder, tr = sp.track, A = rig.z, k = 2, c = this.car, B = c.body; this.half = tr / 2 // body motion is drawn twice as large
    if (Number.isNaN(this.lastLat)) this.lastLat = rig.lat; const side = dt > 0 ? (rig.lat - this.lastLat) / dt : 0; this.lastLat = rig.lat; this.yaw += (Math.atan2(side, Math.max(4, rig.v)) - this.yaw) * Math.min(1, dt * 7)
    H.position.set(-rig.lat, 0, z); H.rotation.y = -this.yaw; B.position.y = (k * (A[0] + A[1] + A[2] + A[3])) / 4; B.rotation.z = T.MathUtils.clamp((k * (A[0] + A[2] - A[1] - A[3])) / 2 / tr, -0.13, 0.13) + this.yaw * 0.16; B.rotation.x = T.MathUtils.clamp((-k * (A[0] + A[1] - A[2] - A[3])) / 2 / sp.base, -0.1, 0.1)
    this.wheelTurn += (rig.v * dt) / c.r; for (const w of c.wheels) { w.m.position.y = c.r + (w.i > 3 ? (rig.u[0] + rig.u[1]) / 2 : rig.u[w.i]) * DIP; w.m.rotation.set(this.wheelTurn, w.i < 2 || w.i > 3 ? -this.yaw * 2.4 : 0, 0, 'YXZ') } c.steer.rotation.z = -this.yaw * 7
    c.siren.forEach((m, i) => (m.emissiveIntensity = (Math.floor(this.time * 5) + i) % 2 ? 0.3 : 6)); this.led = Math.max(0, this.led - dt); c.led.emissive.set(this.led > 0 ? '#ff2a12' : '#0fbf5c'); c.led.color.set(this.led > 0 ? '#d82410' : '#1fae62'); c.led.emissiveIntensity = this.led > 0 ? 1.6 + Math.sin(this.time * 24) : 0.7
    const inside = this.look === 'driver'; c.shell.visible = !inside; c.cabin.visible = inside; const len = c.len, tall = this.wide < 0.9 ? 1.25 : 1; let fov = 50
    if (inside) { this.eye.set(...c.eye); B.updateWorldMatrix(true, false); B.localToWorld(this.eye); this.aim.set(c.eye[0] * 0.55, c.eye[1] - 0.17, c.eye[2] + 4); B.localToWorld(this.aim); if (calm) this.eye.y = c.eye[1]; fov = 64 * tall }
    else if (this.look === 'wheel') { // watch the wheel that is about to drop, and change sides only between holes
      const b = sp.base / 2, h = [...this.obs.values()].filter((t) => t.o.kind === 'pothole' && t.o.s > rig.s - sp.base - 2.5 && Math.abs(Math.abs(t.o.lat - rig.lat) - tr / 2) < 0.6).sort((p, q) => p.o.s - q.o.s)[0], want = h && h.o.s < rig.s + 60 ? (h.o.lat > rig.lat ? -1 : 1) : this.flank; if (want !== this.flank) { this.flank = want; this.snap = true }
      const w = -rig.lat + (want * tr) / 2, x = want > 0 ? Math.min(HALF + 0.35, w + 1.9 + c.r) : w - 1.9 - c.r; this.eye.set(x, 0.62 + c.r * 0.8, z + b + 1.7 + c.r * 2.6 - (Math.abs(x - w) - 2) * 0.9); this.aim.set(w - want * 0.1, 0.08 + c.r * 0.25, z + b - 0.25); fov = 48 }
    else { const back = 4.4 + len * 0.78; this.eye.set(-rig.lat * 0.72 - 0.75, 2 + len * 0.24 + B.position.y * 0.5, z - back); this.aim.set(-rig.lat * 0.85 - 0.1, 0.35 + len * 0.05, z + 6.5 + len * 0.3); fov = this.wide < 1 ? 62 : 47 }
    const e = this.snap || inside ? 1 : Math.min(1, dt * 5); this.cam.position.x += (this.eye.x - this.cam.position.x) * e; this.cam.position.y += (this.eye.y - this.cam.position.y) * e; this.cam.position.z = this.eye.z; this.snap = false
    if (!calm && !inside && dt > 0) { const j = Math.min(0.05, Math.abs(rig.az) * 0.0022); this.cam.position.x += (Math.random() - 0.5) * j; this.cam.position.y += (Math.random() - 0.5) * j } this.cam.lookAt(this.aim); if (inside && !calm) this.cam.rotateZ(B.rotation.z * 0.6); if (this.lens !== fov) { this.lens = fov; this.cam.fov = fov } this.cam.updateProjectionMatrix()
    const pulse = 1 + 0.12 * Math.sin(this.time * 5); for (const g of this.pins.values()) { g.children[1].scale.set(pulse, pulse, 1); g.children[0].position.y = 0.25 + Math.sin(this.time * 3 + g.position.z) * 0.05 }
    if (this.life > 0.01) { const a = this.dust.geometry.attributes.position as T.BufferAttribute, d = this.dv; for (let i = 0; i < 90; i++) { d[i * 3 + 1] -= 8 * dt; a.setXYZ(i, a.getX(i) + d[i * 3] * dt, Math.max(0.03, a.getY(i) + d[i * 3 + 1] * dt), a.getZ(i) + d[i * 3 + 2] * dt) } a.needsUpdate = true; this.life *= Math.exp(-dt * 2.1) } (this.dust.material as T.PointsMaterial).opacity = this.life * 0.75
    this.street.update(z, this.cam.position, rig.lat, rig.v, dt, this.time, [...this.obs.values()].filter((t) => t.o.kind === 'pothole').map((t) => ({ z: t.g.position.z, x: t.g.position.x }))); this.r.render(this.scene, this.cam)
  }
  buildBox() {
    const S = new T.Scene(); S.background = new T.Color('#ffc629'); S.add(new T.HemisphereLight('#fff', '#c79a20', 2.4)); const l = new T.DirectionalLight('#fff', 3); l.position.set(3, 6, 4); S.add(l, this.boxRoot); const R = this.boxRoot, dark = mat('#26292e', { roughness: 0.5 }), pcb = mat('#0f7a43', { roughness: 0.6 }), metal = mat('#c8ccd0', { metalness: 0.8, roughness: 0.3 }), chip = mat('#15161a', { roughness: 0.4 }), gold = mat('#d9a520', { metalness: 0.8, roughness: 0.35 })
    const add = (name: string, text: string, y: number, ...m: T.Object3D[]) => { const o = new T.Group(); o.add(...m); R.add(o); this.parts.push({ name, text, o, y }) }
    add('Case', 'Sits under the dashboard, powered from the OBD port', 0, box(3.4, 0.14, 2.2, dark, 0, -0.5, 0), box(3.4, 0.9, 0.12, dark, 0, -0.05, -1.05), box(0.12, 0.9, 2.2, dark, -1.65, -0.05, 0), box(0.12, 0.9, 2.2, dark, 1.65, -0.05, 0), box(3.4, 0.9, 0.12, dark, 0, -0.05, 1.05))
    add('Backup cell', 'Finishes the upload after the engine stops', 0.55, box(1.1, 0.3, 1.5, mat('#2f6bff'), 0.9, -0.2, 0), box(0.5, 0.31, 1.52, mat('#f4f4f4'), 0.9, -0.2, 0))
    add('ESP32 controller', 'Runs the jolt detector 100 times a second', 1.25, box(3, 0.07, 1.85, pcb, 0, 0, 0), box(0.9, 0.12, 0.7, metal, -0.85, 0.1, -0.35), box(0.9, 0.02, 0.22, gold, -0.85, 0.06, -0.8), ...Array.from({ length: 12 }, (_, i) => box(0.06, 0.05, 0.16, gold, -1.3 + i * 0.235, 0.05, 0.82)))
    add('MPU-6050 motion sensor', 'Feels up-down force and body roll', 1.75, box(0.5, 0.05, 0.42, mat('#1d5fd1'), 0.15, 0, 0.35), box(0.18, 0.07, 0.18, chip, 0.15, 0.05, 0.35))
    add('GPS receiver', 'Pins each jolt to a spot on the road', 2.15, box(0.72, 0.05, 0.72, mat('#1d5fd1'), 0.95, 0, -0.35), box(0.56, 0.14, 0.56, mat('#e6dcc4'), 0.95, 0.1, -0.35), box(0.3, 0.02, 0.3, metal, 0.95, 0.18, -0.35))
    add('4G modem', 'Sends 24 bytes per jolt, not raw data', 2.15, box(0.75, 0.12, 0.62, metal, -0.85, 0, 0.42), box(0.3, 0.02, 0.2, chip, -0.85, 0.07, 0.42))
    add('Lid', 'Weather sealed, status light on top', 3.0, box(3.4, 0.12, 2.2, dark, 0, 0, 0), box(0.55, 0.03, 0.09, mat('#5ec8ff', { emissive: '#39b8ff', emissiveIntensity: 1.6 }), 0, 0.075, 0.8)); return S
  }
  drawBox(open: number, turn: number, w: number, h: number) {
    this.boxRoot.rotation.y = turn; this.parts.forEach((p) => (p.o.position.y = p.y * open + (1 - open) * (p.y ? 0.1 + p.y * 0.13 : 0))); const mid = 1.35 * open; this.boxCam.position.set(0, 4 + mid, 9.6); this.boxCam.lookAt(0, mid + 0.05, 0); this.r.render(this.boxScene, this.boxCam)
    return this.parts.map((p) => { const v = new T.Vector3(); new T.Box3().setFromObject(p.o).getCenter(v); v.project(this.boxCam); return { name: p.name, text: p.text, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h } })
  }
  dispose() { this.clear(); this.street.env?.dispose(); this.scene.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) m.geometry.dispose() }); this.r.dispose() }
}
