// three.js view of the sensor simulation. Pure drawing: all numbers come from the Rig.
import * as T from 'three'
import type { Obstacle, Rig } from '../lib/physics'
import { mulberry } from '../lib/graph'
import type { Vehicle } from '../lib/types'

const mat = (c: number | string, o: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.8, ...o })
function cv(w: number, h: number, f: (c: CanvasRenderingContext2D) => void, rep?: [number, number]) { const e = document.createElement('canvas'); e.width = w; e.height = h; f(e.getContext('2d')!); const t = new T.CanvasTexture(e); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep) } return t }
function profile(pts: [number, number][], width: number, m: T.Material, bevel = 0.07) { const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const g = new T.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }); g.translate(0, 0, -width / 2 + bevel); g.rotateY(-Math.PI / 2); const o = new T.Mesh(g, m); o.castShadow = true; return o }
const box = (w: number, h: number, d: number, m: T.Material, x: number, y: number, z: number) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o }
interface Built { body: T.Group; wheels: { m: T.Object3D; i: number }[]; len: number; r: number }
/** Vehicles face +z. */
export function vehicle(k: Vehicle): Built {
  const body = new T.Group(), glass = mat('#1c2733', { roughness: 0.15, metalness: 0.4 }), black = mat('#1b1c1f'), wheels: Built['wheels'] = [], red = mat('#e02020', { emissive: '#a00000', emissiveIntensity: 0.6 })
  const wheel = (x: number, z: number, r: number, i: number, w = 0.2) => { const g = new T.Group(), t = new T.Mesh(new T.CylinderGeometry(r, r, w, 22), black), h = new T.Mesh(new T.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 14), mat('#b9bec4', { metalness: 0.6, roughness: 0.4 })); t.rotation.z = h.rotation.z = Math.PI / 2; t.castShadow = true; g.add(t, h); g.position.set(x, r, z); wheels.push({ m: g, i }) }
  if (k === 'car') {
    const p = mat('#1d5fd1', { roughness: 0.32, metalness: 0.35 })
    body.add(profile([[-1.95, 0.32], [1.95, 0.32], [2.0, 0.7], [1.75, 0.88], [0.95, 0.98], [-1.75, 1.0], [-1.98, 0.85]], 1.7, p), profile([[-1.72, 0.95], [1.02, 0.95], [0.35, 1.46], [-1.35, 1.48]], 1.5, glass), profile([[-1.32, 1.42], [0.34, 1.42], [0.2, 1.53], [-1.2, 1.54]], 1.42, p, 0.04))
    body.add(box(0.36, 0.13, 0.06, red, -0.62, 0.8, -2.0), box(0.36, 0.13, 0.06, red, 0.62, 0.8, -2.0), box(0.5, 0.12, 0.05, mat('#f4f4ee'), 0, 0.58, -2.04), box(1.5, 0.16, 0.1, black, 0, 0.4, -2.0)); [[-0.76, 1.25, 0], [0.76, 1.25, 1], [-0.76, -1.25, 2], [0.76, -1.25, 3]].forEach(([x, z, i]) => wheel(x, z, 0.32, i)); return { body, wheels, len: 4, r: 0.32 }
  }
  if (k === 'auto') {
    const y = mat('#f6c31c', { roughness: 0.5 }), g = mat('#157a3c', { roughness: 0.5 })
    body.add(profile([[-1.3, 0.3], [0.9, 0.3], [1.35, 0.55], [1.2, 1.0], [0.85, 1.05], [-1.3, 1.0]], 1.2, g), profile([[-1.32, 1.42], [0.7, 1.42], [0.5, 1.72], [-1.2, 1.74]], 1.22, y), profile([[-1.32, 1.0], [-0.8, 1.0], [-0.8, 1.5], [-1.32, 1.5]], 1.18, y, 0.03), box(1.0, 0.55, 0.05, glass, 0, 1.25, 0.82), box(0.62, 0.26, 0.03, glass, 0, 1.28, -1.37), box(0.2, 0.12, 0.05, red, -0.45, 0.72, -1.37), box(0.2, 0.12, 0.05, red, 0.45, 0.72, -1.37))
    for (const x of [-0.56, 0.56]) body.add(box(0.05, 0.5, 0.05, black, x, 1.22, 0.7)); wheel(0, 1.05, 0.24, 0, 0.12); wheel(-0.56, -0.95, 0.24, 2, 0.12); wheel(0.56, -0.95, 0.24, 3, 0.12); return { body, wheels, len: 2.7, r: 0.24 }
  }
  if (k === 'bus') {
    const p = mat('#2369b5', { roughness: 0.45 })
    body.add(box(2.35, 2.35, 9.4, p, 0, 1.75, 0), box(2.38, 0.5, 9.42, mat('#f1f3f4'), 0, 1.0, 0), box(2.4, 0.8, 8.6, glass, 0, 2.1, 0), box(1.9, 0.85, 0.05, glass, 0, 2.15, -4.72), box(0.3, 0.25, 0.05, red, -0.95, 1.05, -4.73), box(0.3, 0.25, 0.05, red, 0.95, 1.05, -4.73)); [[-1.05, 2.9, 0], [1.05, 2.9, 1], [-1.05, -2.6, 2], [1.05, -2.6, 3]].forEach(([x, z, i]) => wheel(x, z, 0.48, i, 0.3)); return { body, wheels, len: 9.4, r: 0.48 }
  }
  const w = mat('#f7f8f8', { roughness: 0.4 }), blue = mat('#2f6bff', { emissive: '#1a49ff', emissiveIntensity: 1.2 })
  body.add(profile([[-2.5, 0.4], [2.5, 0.4], [2.55, 0.95], [2.2, 1.2], [1.6, 2.2], [-2.5, 2.25]], 1.85, w), box(1.92, 0.2, 4.9, mat('#d8232a'), 0, 1.15, -0.05), box(1.3, 0.6, 0.05, glass, 0, 1.75, -2.58), box(0.45, 0.16, 0.25, blue, -0.5, 2.36, 0.9), box(0.45, 0.16, 0.25, mat('#e01d1d', { emissive: '#e01d1d', emissiveIntensity: 1 }), 0.5, 2.36, 0.9), box(0.2, 0.3, 0.05, red, -0.8, 0.95, -2.6), box(0.2, 0.3, 0.05, red, 0.8, 0.95, -2.6)); [[-0.85, 1.7, 0], [0.85, 1.7, 1], [-0.85, -1.7, 2], [0.85, -1.7, 3]].forEach(([x, z, i]) => wheel(x, z, 0.36, i)); return { body, wheels, len: 5.1, r: 0.36 }
}
function holeTexture(seed: number, wet: boolean) {
  return cv(256, 256, (c) => {
    const r = mulberry(seed), blob = (k: number, f: string) => { c.beginPath(); for (let i = 0; i <= 26; i++) { const a = (i / 26) * 6.283, q = k * (0.82 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2)); c.lineTo(128 + Math.cos(a) * q, 128 + Math.sin(a) * q) } c.closePath(); c.fillStyle = f; c.fill() }
    c.strokeStyle = 'rgba(15,15,17,.75)'; for (let i = 0; i < 9; i++) { c.lineWidth = 1 + r() * 2; let a = r() * 6.28, x = 128 + Math.cos(a) * 80, y = 128 + Math.sin(a) * 80; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 11; y += Math.sin(a) * 11; c.lineTo(x, y) } c.stroke() }
    blob(108, 'rgba(120,112,100,.95)'); blob(97, '#4a3a2c'); blob(84, '#2a2018'); if (wet) { blob(74, '#8d7350'); c.globalAlpha = 0.5; c.fillStyle = '#d8e3ea'; c.beginPath(); c.ellipse(112, 108, 40, 15, -0.3, 0, 7); c.fill(); c.globalAlpha = 1 } else blob(64, '#17110c')
    for (let i = 0; i < 90; i++) { const a = r() * 6.28, q = 55 + r() * 55; c.fillStyle = ['#8d8478', '#5d554b', '#a79c8d', '#3b342d'][i & 3]; c.beginPath(); c.arc(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, 1 + r() * 3.6, 0, 7); c.fill() }
  })
}
export class Stage {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(48, 1, 0.1, 420); car: Built; holder = new T.Group(); obs = new Map<number, T.Object3D>(); world = new T.Group(); road: T.Mesh; tiles: T.Object3D[] = []; sun: T.DirectionalLight; dust: T.Points; dv: number[] = []; roll = 0; boxScene: T.Scene; boxCam = new T.PerspectiveCamera(34, 1, 0.1, 50); boxRoot = new T.Group(); parts: { name: string; text: string; o: T.Object3D; y: number }[] = []; wheelTurn = 0
  constructor(canvas: HTMLCanvasElement, v: Vehicle) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.toneMapping = T.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.15; this.r.setPixelRatio(Math.min(2, devicePixelRatio))
    const S = this.scene; S.background = new T.Color('#bfe0f5'); S.fog = new T.Fog('#d3e8f3', 70, 300); S.add(new T.HemisphereLight('#e8f5ff', '#8b8468', 1.9)); this.sun = new T.DirectionalLight('#fff0d4', 3); this.sun.position.set(-22, 34, -16); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536); const q = this.sun.shadow.camera; q.left = q.bottom = -34; q.right = q.top = 34; q.far = 110; S.add(this.sun, this.sun.target, this.world, this.holder)
    const R = mulberry(5), asphalt = cv(512, 512, (c) => { c.fillStyle = '#54575b'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const g = 60 + R() * 60; c.fillStyle = `rgba(${g},${g},${g + 3},.5)`; c.fillRect(R() * 512, R() * 512, 1.6, 1.6) } c.fillStyle = 'rgba(48,50,53,.6)'; c.fillRect(70, 0, 60, 512); c.fillRect(200, 0, 50, 512); c.fillRect(290, 0, 55, 512); c.fillRect(410, 0, 50, 512); c.fillStyle = 'rgba(38,39,42,.75)'; c.fillRect(330, 150, 90, 130) }, [1, 40])
    this.road = new T.Mesh(new T.PlaneGeometry(8, 400), mat('#ffffff', { map: asphalt, roughness: 0.95 })); this.road.rotation.x = -Math.PI / 2; this.road.receiveShadow = true; S.add(this.road)
    const ground = new T.Mesh(new T.PlaneGeometry(400, 420), mat('#b9ab86')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; S.add(ground); this.road.userData.g = ground
    // 40 m tiles of roadside that leapfrog ahead of the car
    const win = (a: string, b: string) => cv(128, 128, (c) => { c.fillStyle = a; c.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = R() < 0.25 ? '#ffe9a8' : b; c.fillRect(8 + x * 31, 9 + y * 31, 18, 17) } })
    const walls = [['#e9d3b4', '#4a5866'], ['#d98f6c', '#3d3f4c'], ['#cfd8dc', '#40566b'], ['#f0e3c0', '#5b5145'], ['#9cc3b5', '#35474a'], ['#e8b9a5', '#4c4450']].map(([a, b]) => mat('#fff', { map: win(a, b) })), leaf = [mat('#4b8b3b'), mat('#3a7430'), mat('#6a9e45')], trunk = mat('#6b4e36'), kerbY = mat('#f2c21b'), kerbB = mat('#1f2023'), paint = mat('#f3f3ee'), pole = mat('#7d848a'), shop = ['#c8302b', '#1d5fd1', '#0f7a43', '#e7a417', '#6d35b5'].map((c) => mat(c))
    const kerb = new T.BoxGeometry(0.28, 0.24, 2), dash = new T.PlaneGeometry(0.16, 3), cr = new T.IcosahedronGeometry(1, 1)
    for (let t = 0; t < 8; t++) {
      const g = new T.Group(); for (let i = 0; i < 20; i++) for (const x of [-4.15, 4.15]) { const k = new T.Mesh(kerb, i % 2 ? kerbY : kerbB); k.position.set(x, 0.1, i * 2); k.receiveShadow = true; g.add(k) }
      for (let i = 0; i < 5; i++) { const d = new T.Mesh(dash, paint); d.rotation.x = -Math.PI / 2; d.position.set(0, 0.012, i * 8 + 2); g.add(d) }
      for (const s of [-1, 1]) { g.add(box(3, 0.16, 40, mat('#c9c3b5'), s * 5.85, 0.06, 19)); let z = 0; while (z < 34) { const w = 7 + R() * 5, h = 6 + Math.floor(R() * 5) * 3, b = new T.Mesh(new T.BoxGeometry(9, h, w), walls[Math.floor(R() * 6)]); b.position.set(s * (13 + R() * 1.6), h / 2, z + w / 2); b.castShadow = b.receiveShadow = true; g.add(b, box(0.8, 0.9, w * 0.8, shop[Math.floor(R() * 5)], s * 8.3, 3, z + w / 2)); z += w + 1 + R() * 3 }
        for (let i = 0; i < 2; i++) { const tr = new T.Group(), h = 2.6 + R(); tr.add(box(0.26, h, 0.26, trunk, 0, h / 2, 0)); for (let j = 0; j < 4; j++) { const l = new T.Mesh(cr, leaf[Math.floor(R() * 3)]); l.position.set((R() - 0.5) * 1.8, h + 0.4 + R() * 1.3, (R() - 0.5) * 1.8); l.scale.setScalar(1 + R() * 0.7); l.castShadow = true; tr.add(l) } tr.position.set(s * 6.6, 0, 8 + i * 20 + R() * 5); g.add(tr) } }
      const lamp = new T.Group(); lamp.add(box(0.12, 7, 0.12, pole, 0, 3.5, 0), box(1.7, 0.1, 0.12, pole, -0.8, 6.9, 0)); lamp.position.set(4.7, 0, 30); g.add(lamp)
      if (t % 2) { const p = vehicle('auto'); p.wheels.forEach((w) => p.body.add(w.m)); p.body.position.set(-5.6, 0.12, 14); p.body.rotation.y = 0.12; g.add(p.body) }
      this.tiles.push(g); this.world.add(g)
    }
    this.dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(150), 3)), new T.PointsMaterial({ color: '#8b7a63', size: 0.13, transparent: true, opacity: 0 })); this.dust.frustumCulled = false; S.add(this.dust)
    this.car = this.setVehicle(v); this.boxScene = this.buildBox()
  }
  setVehicle(v: Vehicle) { this.holder.clear(); this.car = vehicle(v); this.holder.add(this.car.body, ...this.car.wheels.map((w) => w.m)); return this.car }
  kick() { const a = this.dust.geometry.attributes.position as T.BufferAttribute, p = this.holder.position; this.dv = []; for (let i = 0; i < 50; i++) { a.setXYZ(i, p.x + (Math.random() - 0.5) * 1.4, 0.15, p.z + 0.8 + (Math.random() - 0.5)); this.dv.push((Math.random() - 0.5) * 2, 1 + Math.random() * 2.6, -Math.random() * 1.5) } a.needsUpdate = true; (this.dust.material as T.PointsMaterial).opacity = 0.9 }
  sync(list: Obstacle[], s: number) {
    const live = new Set<number>()
    for (const o of list) if (o.s > s - 30 && o.s < s + 170) { live.add(o.id); if (this.obs.has(o.id)) continue; let m: T.Object3D
      if (o.kind === 'breaker') { const g = new T.CylinderGeometry(1, 1, 8, 20, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); const t = cv(256, 16, (c) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f4c31d' : '#1d1e20'; c.fillRect(i * 16, 0, 16, 16) } }); t.rotation = Math.PI / 2; m = new T.Mesh(g, mat('#fff', { map: t })); m.rotation.x = -Math.PI / 2; m.scale.set(1, o.len / 2, o.depth); m = new T.Group().add(m); (m as T.Group).position.set(0, 0, 0) }
      else { m = new T.Mesh(o.kind === 'pothole' ? new T.PlaneGeometry(o.width * 1.65, o.len * 1.65) : new T.CircleGeometry(0.36, 24), o.kind === 'pothole' ? mat('#fff', { map: holeTexture(o.id * 7 + 3, o.id % 3 === 0), transparent: true, depthWrite: false }) : mat('#3c3f43', { metalness: 0.7, roughness: 0.5 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.018; m.receiveShadow = true }
      m.position.x = -o.lat; m.position.z = o.s + o.len / 2; if (o.kind === 'breaker') m.position.x = 0; this.obs.set(o.id, m); this.scene.add(m) }
    for (const [id, m] of this.obs) if (!live.has(id)) { this.scene.remove(m); m.traverse((x) => { const q = x as T.Mesh; if (q.isMesh) { q.geometry.dispose(); const k = q.material as T.MeshStandardMaterial; k.map?.dispose(); k.dispose() } }); this.obs.delete(id) }
  }
  size(w: number, h: number) { this.r.setSize(w, h, false); this.cam.aspect = this.boxCam.aspect = w / h; this.cam.fov = w < h ? 62 : 48; this.cam.updateProjectionMatrix(); this.boxCam.fov = w / h < 1.1 ? 46 : 32; this.boxCam.updateProjectionMatrix() }
  draw(rig: Rig, dt: number) {
    const z = rig.s - rig.spec.base / 2, H = this.holder, tr = rig.spec.track, A = rig.z, k = 2.2 // body motion is drawn 2.2 times larger so that it can be seen
    H.position.set(-rig.lat, 0, z); const B = this.car.body; B.position.y = (k * (A[0] + A[1] + A[2] + A[3])) / 4; B.rotation.z = T.MathUtils.clamp((k * (A[0] + A[2] - A[1] - A[3])) / 2 / tr, -0.12, 0.12); B.rotation.x = T.MathUtils.clamp((-k * (A[0] + A[1] - A[2] - A[3])) / 2 / rig.spec.base, -0.1, 0.1)
    this.wheelTurn += (rig.v * dt) / this.car.r; for (const w of this.car.wheels) { w.m.position.y = this.car.r + rig.u[w.i ^ 1] * 1.3; w.m.rotation.x = this.wheelTurn }
    this.road.position.z = Math.floor(z / 10) * 10 + 130; (this.road.userData.g as T.Mesh).position.z = z + 130; const base = Math.floor((z - 40) / 40); this.tiles.forEach((t, i) => { const n = base + ((((i - base) % 8) + 8) % 8); t.position.z = n * 40 })
    this.sun.position.set(-22, 34, z - 10); this.sun.target.position.set(0, 0, z + 12); const back = 4.6 + this.car.len * 0.75, up = 2.5 + this.car.len * 0.17; this.cam.position.lerp(new T.Vector3(-rig.lat * 0.4 - 0.9, up + 1.5 + B.position.y * 0.4, z - back), this.cam.position.lengthSq() < 1 || Math.abs(this.cam.position.z - z) > 60 ? 1 : 0.25); this.cam.position.z = z - back; this.cam.lookAt(-rig.lat * 0.75, 0.2, z + 8)
    const m = this.dust.material as T.PointsMaterial; if (m.opacity > 0.01) { const a = this.dust.geometry.attributes.position as T.BufferAttribute; for (let i = 0; i < 50; i++) { this.dv[i * 3 + 1] -= 6 * dt; a.setXYZ(i, a.getX(i) + this.dv[i * 3] * dt, Math.max(0.02, a.getY(i) + this.dv[i * 3 + 1] * dt), a.getZ(i) + this.dv[i * 3 + 2] * dt) } a.needsUpdate = true; m.opacity *= 0.95 }
    this.r.render(this.scene, this.cam)
  }
  buildBox() {
    const S = new T.Scene(); S.background = new T.Color('#ffc629'); S.add(new T.HemisphereLight('#fff', '#c79a20', 2.4)); const l = new T.DirectionalLight('#fff', 3); l.position.set(3, 6, 4); S.add(l, this.boxRoot); const R = this.boxRoot, dark = mat('#26292e', { roughness: 0.5 }), pcb = mat('#0f7a43', { roughness: 0.6 }), metal = mat('#c8ccd0', { metalness: 0.8, roughness: 0.3 }), chip = mat('#15161a', { roughness: 0.4 }), gold = mat('#d9a520', { metalness: 0.8, roughness: 0.35 })
    const add = (name: string, text: string, y: number, ...m: T.Object3D[]) => { const o = new T.Group(); o.add(...m); R.add(o); this.parts.push({ name, text, o, y }) }
    add('Case', 'Sits under the dashboard, powered from the OBD port', 0, box(3.4, 0.14, 2.2, dark, 0, -0.5, 0), box(3.4, 0.9, 0.12, dark, 0, -0.05, -1.05), box(0.12, 0.9, 2.2, dark, -1.65, -0.05, 0), box(0.12, 0.9, 2.2, dark, 1.65, -0.05, 0), box(3.4, 0.9, 0.12, dark, 0, -0.05, 1.05))
    add('Backup cell', 'Finishes the upload after the engine stops', 0.55, box(1.1, 0.3, 1.5, mat('#2f6bff'), 0.9, -0.2, 0), box(0.5, 0.31, 1.52, mat('#f4f4f4'), 0.9, -0.2, 0))
    add('ESP32 controller', 'Runs the jolt detector 100 times a second', 1.25, box(3, 0.07, 1.85, pcb, 0, 0, 0), box(0.9, 0.12, 0.7, metal, -0.85, 0.1, -0.35), box(0.9, 0.02, 0.22, gold, -0.85, 0.06, -0.8), ...Array.from({ length: 12 }, (_, i) => box(0.06, 0.05, 0.16, gold, -1.3 + i * 0.235, 0.05, 0.82)))
    add('MPU-6050 motion sensor', 'Feels up-down force and body roll', 1.75, box(0.5, 0.05, 0.42, mat('#1d5fd1'), 0.15, 0, 0.35), box(0.18, 0.07, 0.18, chip, 0.15, 0.05, 0.35))
    add('GPS receiver', 'Pins each jolt to a spot on the road', 2.15, box(0.72, 0.05, 0.72, mat('#1d5fd1'), 0.95, 0, -0.35), box(0.56, 0.14, 0.56, mat('#e6dcc4'), 0.95, 0.1, -0.35), box(0.3, 0.02, 0.3, metal, 0.95, 0.18, -0.35))
    add('4G modem', 'Sends about 60 bytes per event, not raw data', 2.15, box(0.75, 0.12, 0.62, metal, -0.85, 0, 0.42), box(0.3, 0.02, 0.2, chip, -0.85, 0.07, 0.42))
    add('Lid', 'Weather sealed, status light on top', 3.0, box(3.4, 0.12, 2.2, dark, 0, 0, 0), box(0.55, 0.03, 0.09, mat('#5ec8ff', { emissive: '#39b8ff', emissiveIntensity: 1.6 }), 0, 0.075, 0.8)); return S
  }
  drawBox(open: number, turn: number, w: number, h: number) {
    this.boxRoot.rotation.y = turn; this.parts.forEach((p) => (p.o.position.y = p.y * open + (1 - open) * (p.y ? 0.1 + p.y * 0.13 : 0))); const mid = 1.35 * open; this.boxCam.position.set(0, 4 + mid, 9.6); this.boxCam.lookAt(0, mid + 0.05, 0); this.r.render(this.boxScene, this.boxCam)
    return this.parts.map((p) => { const v = new T.Vector3(); new T.Box3().setFromObject(p.o).getCenter(v); v.project(this.boxCam); return { name: p.name, text: p.text, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h } })
  }
  dispose() { this.obs.forEach((m) => this.scene.remove(m)); this.r.dispose() }
}
