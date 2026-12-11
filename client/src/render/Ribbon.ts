// A flat band on the grass through a list of points, with an arrowhead at the end. WebGL lines are
// always one pixel wide, which the user found hard to see; this is a real mesh, so it has a width.
// Allocated once with room for `max` points and updated in place (no per-frame allocation).
import * as THREE from 'three'

export class Ribbon {
  readonly mesh: THREE.Mesh
  private pos: THREE.BufferAttribute
  private max: number

  constructor(max: number, color: string, opacity = 0.9, y = 0.035) {
    this.max = max
    // Two vertices per point plus three for the arrowhead.
    const verts = max * 2 + 3
    const g = new THREE.BufferGeometry()
    this.pos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3)
    this.pos.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', this.pos)
    const idx: number[] = []
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const h = max * 2
    idx.push(h, h + 1, h + 2)
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.mesh.position.y = y
    this.mesh.visible = false
  }

  get material() {
    return this.mesh.material as THREE.MeshBasicMaterial
  }

  /** Lay the band through `pts` (x, z), `width` yards wide, with an arrowhead if `arrow`. */
  set(pts: { x: number; z: number }[], width: number, arrow = true) {
    const n = Math.min(pts.length, this.max)
    if (n < 2) {
      this.mesh.visible = false
      return
    }
    const hw = width / 2
    for (let i = 0; i < this.max; i++) {
      const k = Math.min(i, n - 1)
      const a = pts[Math.max(0, Math.min(k, n - 2))]
      const b = pts[Math.max(1, Math.min(k + 1, n - 1))]
      let dx = b.x - a.x
      let dz = b.z - a.z
      const L = Math.hypot(dx, dz) || 1
      dx /= L
      dz /= L
      // Shorten the last segment so the arrowhead sits on the end.
      let p = pts[k]
      if (arrow && k === n - 1) p = { x: p.x - dx * width * 1.6, z: p.z - dz * width * 1.6 }
      this.pos.setXYZ(i * 2, p.x - dz * hw, 0, p.z + dx * hw)
      this.pos.setXYZ(i * 2 + 1, p.x + dz * hw, 0, p.z - dx * hw)
    }
    const h = this.max * 2
    const end = pts[n - 1]
    const prev = pts[n - 2]
    let dx = end.x - prev.x
    let dz = end.z - prev.z
    const L = Math.hypot(dx, dz) || 1
    dx /= L
    dz /= L
    if (arrow) {
      const back = width * 1.8
      const side = width * 1.3
      this.pos.setXYZ(h, end.x, 0, end.z)
      this.pos.setXYZ(h + 1, end.x - dx * back - dz * side, 0, end.z - dz * back + dx * side)
      this.pos.setXYZ(h + 2, end.x - dx * back + dz * side, 0, end.z - dz * back - dx * side)
    } else {
      for (let j = 0; j < 3; j++) this.pos.setXYZ(h + j, end.x, 0, end.z)
    }
    this.pos.needsUpdate = true
    this.mesh.visible = true
  }

  hide() {
    this.mesh.visible = false
  }
}
