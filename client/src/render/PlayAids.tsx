// On-field aids for the game: the line of scrimmage (blue) and the line to gain (yellow), receiver
// numbers over the targets for a human QB, your route drawn on the grass, and the QB's throw arc while
// charging a free-aim pass. All built once and updated in place (no per-frame allocation).
import { FIELD, absZ, ballAt, freeAimVelocity, releasePoint } from '@efb/sim'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'
import { codeLabel, getSettings, isTouchDevice } from '../settings'
import { Ribbon } from './Ribbon'

const ARC_N = 48
const ROUTE_N = 8

/** A short name for a key, to fit in a receiver's icon ("Left click" → "LMB", "Digit1" → "1"). */
function shortKey(code: string): string {
  const short: Record<string, string> = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Space: 'Spc', CapsLock: 'Caps', Escape: 'Esc' }
  if (short[code]) return short[code]
  if (code.startsWith('Mouse')) return 'M' + (Number(code.slice(5)) + 1)
  if (code.startsWith('Numpad')) return 'N' + code.slice(6).replace('Decimal', '.').slice(0, 3)
  if (code.startsWith('F') && /^F\d+$/.test(code)) return code
  return codeLabel(code).replace(/^(Left|Right) /, '').replace(' arrow', '').slice(0, 5)
}

/** What each receiver's icon says (D69): the key bound to that slot on a computer, else the slot number. */
export function iconLabels(): string[] {
  if (isTouchDevice()) return ['1', '2', '3', '4', '5']
  const kb = getSettings().keybinds
  return (['pass1', 'pass2', 'pass3', 'pass4', 'pass5'] as const).map((a, i) => {
    const code = kb[a].find((c) => c) ?? ''
    return code ? shortKey(code) : String(i + 1)
  })
}

function numberTexture(n: number | string, fill = '#f2c81d'): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = fill
  g.beginPath()
  g.arc(32, 32, 28, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = 4
  g.strokeStyle = '#111'
  g.stroke()
  g.fillStyle = '#111'
  const text = String(n)
  g.font = `bold ${text.length <= 1 ? 40 : text.length === 2 ? 32 : text.length === 3 ? 24 : 18}px system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 32, 35, 52)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function PlayAids({ runner }: { runner: GameRunner }) {
  const objs = useMemo(() => {
    const lineGeo = new THREE.BoxGeometry(FIELD.WIDTH, 0.02, 0.16)
    const los = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: '#2f6bff', transparent: true, opacity: 0.85 }))
    const first = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: '#f2d21d', transparent: true, opacity: 0.85 }))
    los.position.x = first.position.x = FIELD.CENTER_X
    los.position.y = first.position.y = 0.025
    los.renderOrder = first.renderOrder = 1
    const icons = [1, 2, 3, 4, 5].map((n) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberTexture(n), depthTest: false, transparent: true }))
      sp.scale.set(0.9, 0.9, 1)
      sp.renderOrder = 5
      return sp
    })
    // A back or tight end kept in to block (D74): a grey "BLK" in place of his number.
    const blk = [1, 2, 3, 4, 5].map(() => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberTexture('BLK', '#9a9a9a'), depthTest: false, transparent: true }))
      sp.scale.set(0.9, 0.9, 1)
      sp.renderOrder = 5
      return sp
    })
    const arcGeo = new THREE.BufferGeometry()
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_N * 3), 3))
    const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }))
    arc.frustumCulled = false
    // Your route: a wide yellow band with an arrowhead (thin lines were hard to see, D23).
    const route = new Ribbon(ROUTE_N, '#f2c81d', 0.85)
    // Pre-snap motion (D96): a blue band with an arrowhead along the man in motion's path.
    const motion = new Ribbon(ROUTE_N, '#2f9bff', 0.9, 0.04)
    const group = new THREE.Group()
    group.add(los, first, arc, route.mesh, motion.mesh, ...icons, ...blk)
    return { group, los, first, icons, blk, arc, route, motion, labels: '1|2|3|4|5' }
  }, [])

  useFrame(() => {
    const s = runner.state
    const { los, first, icons, blk, arc, route, motion } = objs
    const play = s.play
    const showLines = s.mode === 'game' && !!play && (s.phase === 'presnap' || s.phase === 'live' || s.phase === 'huddle')
    los.visible = first.visible = false
    for (const ic of icons) ic.visible = false
    for (const ic of blk) ic.visible = false
    arc.visible = false
    route.hide()
    motion.hide()
    if (!showLines || !play) return
    los.visible = true
    los.position.z = play.losZ
    const toGain = s.sit.yardLine + s.sit.distance
    if (toGain < 100) {
      first.visible = true
      first.position.z = absZ(toGain, play.dir)
    }
    const me = s.humanId >= 0 ? s.players[s.humanId] : null
    if (!me) return
    // The man in motion's path, for anyone on the offense, until the snap (D96).
    const mo = play.motion
    const mover = mo && s.phase === 'presnap' ? s.players[mo.id] : null
    if (mo && mover?.onField && me.team === s.sit.possession) {
      const pts = [{ x: mover.x, z: mover.z }, ...mo.pts.slice(Math.max(0, mo.leg))].filter((p, i, a) => i === 0 || Math.hypot(p.x - a[i - 1].x, p.z - a[i - 1].z) > 0.3)
      if (pts.length >= 2) motion.set(pts, 0.5, true)
    }
    const ball = s.ball
    // QB: numbered targets until the ball is out, labelled with the keys that throw to them.
    if (me.ai.tag === 'QB' && me.team === s.sit.possession && !play.passThrown && !play.handedOff) {
      const labels = iconLabels()
      const key = labels.join('|')
      if (key !== objs.labels) {
        objs.labels = key
        icons.forEach((ic, i) => {
          ic.material.map?.dispose()
          ic.material.map = numberTexture(labels[i])
          ic.material.needsUpdate = true
        })
      }
      play.receivers.forEach((id, i) => {
        const r = s.players[id]
        if (!r || !r.onField || i >= icons.length) return
        const ic = play.keptIn?.[id] ? blk[i] : icons[i]
        ic.visible = true
        ic.position.set(r.x, r.y + 2.75, r.z)
      })
    }
    // Your route, while it matters.
    const runningRoute = (me.ai.role === 'route' || me.ai.role === 'screenTarget') && me.ai.route.length > 0 && getSettings().routeAid
    const carrier = ball.state === 'held' ? s.players[ball.carrier] : null
    const teammateHasIt = !!carrier && carrier.team === me.team && carrier.ai.tag !== 'QB'
    if (runningRoute && !teammateHasIt && ball.state !== 'air' && me.team === s.sit.possession) {
      const start = mover === me && mo ? mo.pts[mo.pts.length - 1] : { x: me.x, z: me.z }
      const pts = [start, ...me.ai.route.slice(me.ai.wp)].filter((p, i, a) => i === 0 || Math.hypot(p.x - a[i - 1].x, p.z - a[i - 1].z) > 0.3)
      if (pts.length >= 2) route.set(pts, 0.45, true)
    }
    // Free-aim throw arc while charging.
    if (me.ai.tag === 'QB' && ball.state === 'held' && ball.carrier === me.id && me.charge > 0.02) {
      const yaw = input.yaw
      const { vx, vy, vz } = freeAimVelocity(me.r.throwPower, me.charge, yaw, input.pitch)
      const from = releasePoint({ ...me, lookYaw: yaw })
      const pos = arc.geometry.getAttribute('position') as THREE.BufferAttribute
      let last = { x: from.x, y: from.y, z: from.z }
      for (let i = 0; i < ARC_N; i++) {
        const p = ballAt(from.x, from.y, from.z, vx, vy, vz, i * 0.06)
        if (p.y < 0) {
          pos.setXYZ(i, last.x, 0.05, last.z)
          continue
        }
        last = p
        pos.setXYZ(i, p.x, p.y, p.z)
      }
      pos.needsUpdate = true
      arc.visible = true
    }
  })

  return <primitive object={objs.group} />
}
