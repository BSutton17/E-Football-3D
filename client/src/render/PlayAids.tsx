// On-field aids for the game: the line of scrimmage (blue) and the line to gain (yellow), receiver
// numbers over the targets for a human QB, your route drawn on the grass, and the QB's throw arc while
// charging a free-aim pass. All built once and updated in place (no per-frame allocation).
import { FIELD, absZ, armSpeed, ballAt, releasePoint } from '@efb/sim'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'
import { getSettings } from '../settings'

const ARC_N = 48
const ROUTE_N = 8

function numberTexture(n: number): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#f2c81d'
  g.beginPath()
  g.arc(32, 32, 28, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = 4
  g.strokeStyle = '#111'
  g.stroke()
  g.fillStyle = '#111'
  g.font = 'bold 40px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n), 32, 35)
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
    const arcGeo = new THREE.BufferGeometry()
    arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_N * 3), 3))
    const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }))
    arc.frustumCulled = false
    const routeGeo = new THREE.BufferGeometry()
    routeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROUTE_N * 3), 3))
    const route = new THREE.Line(routeGeo, new THREE.LineBasicMaterial({ color: '#f2c81d', transparent: true, opacity: 0.9 }))
    route.frustumCulled = false
    const group = new THREE.Group()
    group.add(los, first, arc, route, ...icons)
    return { group, los, first, icons, arc, route }
  }, [])

  useFrame(() => {
    const s = runner.state
    const { los, first, icons, arc, route } = objs
    const play = s.play
    const showLines = s.mode === 'game' && !!play && (s.phase === 'presnap' || s.phase === 'live' || s.phase === 'huddle')
    los.visible = first.visible = false
    for (const ic of icons) ic.visible = false
    arc.visible = false
    route.visible = false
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
    const ball = s.ball
    // QB: numbered targets until the ball is out.
    if (me.ai.tag === 'QB' && me.team === s.sit.possession && !play.passThrown && !play.handedOff) {
      play.receivers.forEach((id, i) => {
        const r = s.players[id]
        if (!r || !r.onField || i >= icons.length) return
        icons[i].visible = true
        icons[i].position.set(r.x, r.y + 2.75, r.z)
      })
    }
    // Your route, while it matters.
    const runningRoute = (me.ai.role === 'route' || me.ai.role === 'screenTarget') && me.ai.route.length > 0 && getSettings().routeAid
    const carrier = ball.state === 'held' ? s.players[ball.carrier] : null
    const teammateHasIt = !!carrier && carrier.team === me.team && carrier.ai.tag !== 'QB'
    if (runningRoute && !teammateHasIt && ball.state !== 'air') {
      const pos = route.geometry.getAttribute('position') as THREE.BufferAttribute
      const pts = [{ x: me.x, z: me.z }, ...me.ai.route.slice(me.ai.wp)]
      for (let i = 0; i < ROUTE_N; i++) {
        const p = pts[Math.min(i, pts.length - 1)]
        pos.setXYZ(i, p.x, 0.04, p.z)
      }
      pos.needsUpdate = true
      route.visible = true
    }
    // Free-aim throw arc while charging.
    if (me.ai.tag === 'QB' && ball.state === 'held' && ball.carrier === me.id && me.charge > 0.02) {
      const sp = armSpeed(me.r.throwPower) * (0.38 + 0.62 * Math.min(1, me.charge))
      const pitch = Math.max(-0.3, Math.min(1.0, input.pitch + 0.05))
      const yaw = input.yaw
      const vx = Math.sin(yaw) * Math.cos(pitch) * sp
      const vy = Math.sin(pitch) * sp
      const vz = Math.cos(yaw) * Math.cos(pitch) * sp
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
