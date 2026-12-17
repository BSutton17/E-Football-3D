// The regulation field: grass + end zones + numbers in one canvas texture, every painted line in one
// merged mesh (crisp at eye level, one draw call), goalposts and pylons. Measurements: NUMBERS.md.
import { FIELD } from '@efb/sim'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { TEAM_COLORS } from './teamColors'
import { stadiumFor } from './stadiums'
import { loadLogo, logoUrl } from './logos'

// Canvas pixels per yard: 19.2 (1024 px across 53.33 yd) on phones; twice that on computers (or the
// Sharp graphics setting), so the yard numbers and end-zone words stay crisp up close (D62).
let PPY = 19.2

function makeFieldTexture(maxAniso: number, hi: boolean): THREE.CanvasTexture {
  PPY = hi ? 38.4 : 19.2
  const W = Math.round(FIELD.WIDTH * PPY)
  const H = Math.round(FIELD.LENGTH * PPY)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  // Grass with mowed stripes every 5 yards between the goal lines.
  // Graphics pass (D120): a deeper, less neon green under the brighter sun, and the mowing stripes a
  // little stronger, as they look on a broadcast.
  g.fillStyle = '#2b6f2b'
  g.fillRect(0, 0, W, H)
  for (let yd = 10; yd < 110; yd += 5) {
    g.fillStyle = ((yd / 5) | 0) % 2 === 0 ? '#317f31' : '#256225'
    g.fillRect(0, yd * PPY, W, 5 * PPY)
  }
  // Subtle grass noise so the ground reads as texture at eye level.
  const rng = mulberry(7)
  const k = PPY / 19.2
  for (let i = 0; i < 26000 * k * k; i++) {
    const x = rng() * W
    const y = rng() * H
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.028)'
    g.fillRect(x, y, 2 * k, 3 * k)
  }
  // End zones in team colors with the team name. z=0 end zone belongs to HOME, z=120 to AWAY.
  // Both end zones are the home team's, as in the NFL: the city in one, the nickname in the other.
  // Some stadiums stripe them in the team's two colors (D53).
  const stripe = stadiumFor(TEAM_COLORS[0].name).stripes ? TEAM_COLORS[0].fans[2] ?? '#111111' : null
  endZone(g, 0, TEAM_COLORS[0].endZone, TEAM_COLORS[0].city, 0, W, stripe)
  endZone(g, 110, TEAM_COLORS[0].endZone, TEAM_COLORS[0].nick, Math.PI, W, stripe)
  // The home team's logo at midfield, as in the NFL (D102), facing the sideline like a real one. The real
  // logo (D103) is painted in once its image has loaded (see Field); a team without one gets its badge.
  if (!logoUrl(TEAM_COLORS[0].name)) midfieldLogo(g, W, TEAM_COLORS[0])
  // Yard numbers: 6 ft tall, tops ~9 yd from each sideline, bottoms toward the sideline.
  g.fillStyle = 'rgba(255,255,255,0.92)'
  g.font = `bold ${Math.round(2.0 * PPY * 1.25)}px Arial, Helvetica, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let n = 1; n <= 9; n++) {
    const z = 10 + n * 10
    const label = String(n <= 5 ? n * 10 : (10 - n) * 10)
    numberAt(g, 8 * PPY, z * PPY, label, Math.PI / 2, n)
    numberAt(g, (FIELD.WIDTH - 8) * PPY, z * PPY, label, -Math.PI / 2, n)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = maxAniso
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  return tex
}

function numberAt(g: CanvasRenderingContext2D, x: number, y: number, label: string, rot: number, n: number) {
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  // The line runs between the two digits; draw them apart.
  const gap = 0.55 * PPY
  if (label.length === 2) {
    g.textAlign = 'right'
    g.fillText(label[0], -gap, 0)
    g.textAlign = 'left'
    g.fillText(label[1], gap, 0)
  }
  // Direction arrow toward the nearer goal (none at the 50).
  if (n !== 5) {
    const toward = n < 5 ? -1 : 1 // canvas y direction of the nearer goal before rotation
    // After rotation by ±90°, canvas "x" of the text frame runs along the field.
    const ax = (n < 5 ? -1 : 1) * (rot > 0 ? 1 : -1) * 2.35 * PPY
    void toward
    g.beginPath()
    const s = 0.45 * PPY
    g.moveTo(ax + Math.sign(ax) * s, -0.55 * PPY)
    g.lineTo(ax, -0.55 * PPY - s * 0.8)
    g.lineTo(ax, -0.55 * PPY + s * 0.8)
    g.closePath()
    g.fill()
  }
  g.restore()
  g.textAlign = 'center'
}

/** The real logo at midfield (D103): up to 15 yd along the field and 11 yd across, turned to face the
 *  sideline, painted with a touch of transparency so the turf shows through like field paint. */
export const MIDFIELD_REAL = { long: 15, across: 11 }

function paintRealLogo(c: HTMLCanvasElement, img: HTMLImageElement): void {
  const g = c.getContext('2d')
  if (!g) return
  const ppy = c.width / FIELD.WIDTH
  const iw = img.naturalWidth || img.width || 1
  const ih = img.naturalHeight || img.height || 1
  // After the turn its width runs along the field, its height across it.
  const k = Math.min((MIDFIELD_REAL.long * ppy) / iw, (MIDFIELD_REAL.across * ppy) / ih)
  g.save()
  g.translate(c.width / 2, 60 * ppy)
  g.rotate(-Math.PI / 2)
  g.globalAlpha = 0.93
  g.drawImage(img, (-iw * k) / 2, (-ih * k) / 2, iw * k, ih * k)
  g.restore()
}

/** The team badge, painted at midfield: a rounded square in the team's color with a border in its second
 *  color and the abbreviation in white, about 12 yd across (real ones are 10–15). */
export const MIDFIELD_LOGO_YD = 12

function midfieldLogo(g: CanvasRenderingContext2D, W: number, t: (typeof TEAM_COLORS)[number]) {
  const size = MIDFIELD_LOGO_YD * PPY
  const r = size * 0.2
  const border = size * 0.07
  g.save()
  g.translate(W / 2, 60 * PPY)
  g.rotate(Math.PI / 2)
  const box = (inset: number) => {
    const h = size / 2 - inset
    const rr = Math.max(0, r - inset)
    g.beginPath()
    if (typeof g.roundRect === 'function') g.roundRect(-h, -h, h * 2, h * 2, rr)
    else g.rect(-h, -h, h * 2, h * 2) // older browsers: square corners
  }
  // Painted on grass: a touch of transparency so the turf shows through, like real field paint.
  g.globalAlpha = 0.92
  box(0)
  g.fillStyle = t.secondary ?? t.trim
  g.fill()
  box(border)
  g.fillStyle = t.primary ?? t.endZone
  g.fill()
  g.globalAlpha = 0.95
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let px = Math.round(size * 0.42)
  g.font = `900 ${px}px Arial Black, Arial, sans-serif`
  while (g.measureText(t.name).width > size * 0.8 && px > 8) {
    px -= 2
    g.font = `900 ${px}px Arial Black, Arial, sans-serif`
  }
  g.lineWidth = Math.max(2, px * 0.08)
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.strokeText(t.name, 0, px * 0.04)
  g.fillText(t.name, 0, px * 0.04)
  g.restore()
}

function endZone(g: CanvasRenderingContext2D, z0: number, color: string, name: string, rot: number, W: number, stripe: string | null = null) {
  g.fillStyle = color
  g.fillRect(0, z0 * PPY, W, 10 * PPY)
  if (stripe) {
    // Slanted stripes that taper to a point, wide end at alternating sides (a striped-cat look).
    g.save()
    g.beginPath()
    g.rect(0, z0 * PPY, W, 10 * PPY)
    g.clip()
    g.fillStyle = stripe
    const step = 3.4 * PPY
    let k = 0
    for (let x = -12 * PPY; x < W + 12 * PPY; x += step, k++) {
      const top = z0 * PPY
      const bot = (z0 + 10) * PPY
      const wide = (1.15 + ((k * 37) % 5) * 0.12) * PPY
      const lean = 4.5 * PPY
      g.beginPath()
      if (k % 2 === 0) {
        g.moveTo(x, bot)
        g.lineTo(x + wide, bot)
        g.lineTo(x + lean + wide * 0.15, top + 1.5 * PPY)
      } else {
        g.moveTo(x + lean, top)
        g.lineTo(x + lean + wide, top)
        g.lineTo(x + wide * 0.85, bot - 1.5 * PPY)
      }
      g.closePath()
      g.fill()
    }
    g.restore()
  }
  g.save()
  g.translate(W / 2, (z0 + 5) * PPY)
  g.rotate(rot)
  g.fillStyle = 'rgba(255,255,255,0.9)'
  // Shrink long names (SAN FRANCISCO) to fit between the pylons.
  let px = Math.round(6 * PPY)
  g.font = `900 ${px}px Arial Black, Arial, sans-serif`
  while (g.measureText(name).width > W * 0.86 && px > 10) {
    px -= 4
    g.font = `900 ${px}px Arial Black, Arial, sans-serif`
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (stripe) {
    g.lineWidth = Math.max(4, px * 0.09)
    g.strokeStyle = stripe
    g.strokeText(name, 0, 0)
  }
  g.fillText(name, 0, 0)
  g.restore()
}

function mulberry(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** All white paint as flat quads in one geometry. */
function makeLines(): THREE.BufferGeometry {
  const rects: [number, number, number, number][] = [] // x0, z0, x1, z1
  const W = FIELD.WIDTH
  // 6-ft white border outside the sidelines and end lines.
  rects.push([-2, -2, 0, FIELD.LENGTH + 2], [W, -2, W + 2, FIELD.LENGTH + 2])
  rects.push([0, -2, W, 0], [0, FIELD.LENGTH, W, FIELD.LENGTH + 2])
  // Goal lines (8 in) and yard lines every 5 yd (4 in).
  for (const z of [10, 110]) rects.push([0, z - 0.11, W, z + 0.11])
  for (let z = 15; z <= 105; z += 5) rects.push([0, z - 0.055, W, z + 0.055])
  // 1-yard ticks: hashes (2 ft) and sideline ticks, skipping the 5s.
  for (let z = 11; z < 110; z++) {
    if ((z - 10) % 5 === 0) continue
    rects.push([FIELD.HASH_LEFT - 0.67, z - 0.055, FIELD.HASH_LEFT, z + 0.055])
    rects.push([FIELD.HASH_RIGHT, z - 0.055, FIELD.HASH_RIGHT + 0.67, z + 0.055])
    rects.push([0.22, z - 0.055, 0.89, z + 0.055])
    rects.push([W - 0.89, z - 0.055, W - 0.22, z + 0.055])
  }
  // Try marks at the 2-yard lines.
  for (const z of [12, 108]) rects.push([W / 2 - 0.5, z - 0.055, W / 2 + 0.5, z + 0.055])

  const pos = new Float32Array(rects.length * 12)
  const idx = new Uint32Array(rects.length * 6)
  const y = 0.012
  rects.forEach(([x0, z0, x1, z1], i) => {
    pos.set([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], i * 12)
    const b = i * 4
    idx.set([b, b + 2, b + 1, b, b + 3, b + 2], i * 6)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.computeVertexNormals()
  return geo
}

/** One goalpost (gooseneck base behind the end line, crossbar 10 ft, uprights 18'6" apart). */
function makeGoalpost(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => {
    g.rotateX(rx)
    g.rotateZ(rz)
    g.translate(x, y, z)
    parts.push(g)
  }
  const cb = FIELD.CROSSBAR_HEIGHT
  const half = FIELD.GOAL_POST_WIDTH / 2
  add(new THREE.CylinderGeometry(0.12, 0.14, cb - 0.6, 10), 0, (cb - 0.6) / 2, -1.6) // base post
  add(new THREE.CylinderGeometry(0.1, 0.1, 1.7, 8), 0, cb - 0.3, -0.8, Math.PI / 2) // gooseneck arm
  add(new THREE.CylinderGeometry(0.08, 0.08, FIELD.GOAL_POST_WIDTH, 8), 0, cb, 0, 0, Math.PI / 2) // crossbar
  add(new THREE.CylinderGeometry(0.06, 0.06, FIELD.UPRIGHT_HEIGHT, 8), -half, cb + FIELD.UPRIGHT_HEIGHT / 2, 0)
  add(new THREE.CylinderGeometry(0.06, 0.06, FIELD.UPRIGHT_HEIGHT, 8), half, cb + FIELD.UPRIGHT_HEIGHT / 2, 0)
  return mergeGeos(parts)
}

export function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Minimal merge for non-indexed + indexed geometries: position, normal, and uv when all have it.
  let vCount = 0
  let iCount = 0
  const prepared = geos.map((g) => {
    const gi = g.index ? g : g.toNonIndexed()
    vCount += gi.attributes.position.count
    iCount += gi.index ? gi.index.count : gi.attributes.position.count
    return gi
  })
  const pos = new Float32Array(vCount * 3)
  const nor = new Float32Array(vCount * 3)
  // UVs survive only when every part has them (the video board's screen needs its texture).
  const uv = prepared.every((g) => g.attributes.uv) ? new Float32Array(vCount * 2) : null
  const idx = new Uint32Array(iCount)
  let vo = 0
  let io = 0
  for (const g of prepared) {
    pos.set(g.attributes.position.array as Float32Array, vo * 3)
    if (g.attributes.normal) nor.set(g.attributes.normal.array as Float32Array, vo * 3)
    if (uv) uv.set(g.attributes.uv.array as Float32Array, vo * 2)
    if (g.index) {
      const a = g.index.array
      for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo
      io += a.length
    } else {
      for (let i = 0; i < g.attributes.position.count; i++) idx[io + i] = vo + i
      io += g.attributes.position.count
    }
    vo += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

function makePylons(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const z of [0, 10, 110, 120]) {
    for (const x of [0, FIELD.WIDTH]) {
      const g = new THREE.BoxGeometry(0.11, 0.5, 0.11)
      g.translate(x, 0.25, z)
      parts.push(g)
    }
  }
  return mergeGeos(parts)
}

/**
 * Grass up close (graphics pass, D120): a small tiled texture of blades and clumps multiplies the field's
 * own colors, so the turf at your feet has grain instead of a smooth blur. It averages to 1 (mipmaps),
 * so from far away the field's colors are unchanged. One extra texture read; no extra draw call.
 */
let detailTex: THREE.CanvasTexture | null = null
function grassDetailTexture(): THREE.CanvasTexture {
  if (detailTex) return detailTex
  const N = 256
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  g.fillStyle = 'rgb(128,128,128)'
  g.fillRect(0, 0, N, N)
  const rnd = mulberry(11)
  // Soft clumps (lighter and darker patches), then blades: short strokes, mostly along the field.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * N
    const y = rnd() * N
    const r = 10 + rnd() * 26
    const v = rnd() < 0.5 ? 112 : 146
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const rg = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
      rg.addColorStop(0, `rgba(${v},${v},${v},0.35)`)
      rg.addColorStop(1, `rgba(${v},${v},${v},0)`)
      g.fillStyle = rg
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
    }
  }
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * N
    const y = rnd() * N
    const l = 2 + rnd() * 5
    const a = (rnd() - 0.5) * 0.9
    const v = rnd() < 0.5 ? 86 + rnd() * 30 : 160 + rnd() * 40
    g.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},0.55)`
    g.lineWidth = 0.8 + rnd() * 0.8
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l)
    g.stroke()
  }
  detailTex = new THREE.CanvasTexture(c)
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping
  detailTex.generateMipmaps = true
  detailTex.minFilter = THREE.LinearMipmapLinearFilter
  detailTex.anisotropy = 8
  return detailTex
}
/** One tile of grain every ~1.4 yd. */
const DETAIL_REPEAT = [FIELD.WIDTH / 1.4, FIELD.LENGTH / 1.4]
function grassDetail(sh: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) {
  sh.uniforms.grassDetail = { value: grassDetailTexture() }
  sh.fragmentShader = 'uniform sampler2D grassDetail;\n' + sh.fragmentShader.replace(
    '#include <map_fragment>',
    `#include <map_fragment>
    diffuseColor.rgb *= 0.5 + texture2D(grassDetail, vMapUv * vec2(${DETAIL_REPEAT[0].toFixed(2)}, ${DETAIL_REPEAT[1].toFixed(2)})).rgb;`,
  )
}

export function Field({ maxAniso, hi = false }: { maxAniso: number; hi?: boolean }) {
  const tex = useMemo(() => makeFieldTexture(maxAniso, hi), [maxAniso, hi])
  // The home team's real logo at midfield (D103), once it has loaded.
  useEffect(() => {
    let live = true
    loadLogo(TEAM_COLORS[0].name).then((img) => {
      if (!live || !img) return
      paintRealLogo(tex.image as HTMLCanvasElement, img)
      tex.needsUpdate = true
    })
    return () => {
      live = false
    }
  }, [tex])
  const lines = useMemo(makeLines, [])
  const post = useMemo(makeGoalpost, [])
  const pylons = useMemo(makePylons, [])
  return (
    <group>
      {/* Apron around the field, out to the stands. */}
      <mesh rotation-x={-Math.PI / 2} position={[FIELD.WIDTH / 2, -0.02, FIELD.LENGTH / 2]} receiveShadow>
        <planeGeometry args={[FIELD.WIDTH + 40, FIELD.LENGTH + 40]} />
        <meshLambertMaterial color="#255f29" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[FIELD.WIDTH / 2, 0, FIELD.LENGTH / 2]} receiveShadow>
        <planeGeometry args={[FIELD.WIDTH, FIELD.LENGTH]} />
        <meshLambertMaterial map={tex} onBeforeCompile={grassDetail} />
      </mesh>
      <mesh geometry={lines} receiveShadow>
        <meshLambertMaterial color="#f4f4f0" emissive="#3a3a3a" />
      </mesh>
      <mesh geometry={post} position={[FIELD.WIDTH / 2, 0, 0]}>
        <meshLambertMaterial color="#f2c81d" />
      </mesh>
      <mesh geometry={post} position={[FIELD.WIDTH / 2, 0, FIELD.LENGTH]} rotation-y={Math.PI}>
        <meshLambertMaterial color="#f2c81d" />
      </mesh>
      <mesh geometry={pylons}>
        <meshBasicMaterial color="#ff6a13" />
      </mesh>
    </group>
  )
}
