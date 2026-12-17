// The radar (minimap) and the play sheet in one (D56): a top-down strip of the field around the ball in
// the top right, drawn on a 2D canvas at 10 Hz. The offense always goes up (offense at the bottom, like
// the play art, D43), drawn as seen from behind it (its right on the right). In first person you can't
// see behind you or far to the side; the radar is how you know where everyone is (M toggles it).
//
// Before the snap it carries your side's play art: routes, blocks and the run on offense; zones, man
// matchups and rushes on defense; your own job highlighted. After the snap the offense's lines go (you
// know your route by then), and on defense your zones and man matchups stay, following the play.
import { FIELD, absZ, liveArt, DEF_BY_ID, PLAY_BY_ID, ZONE_COLORS, type ArtLine, type GameState, type PlayArt } from '@efb/sim'
import { useEffect, useRef, useState } from 'react'
import type { GameRunner } from '../game/runner'
import { TEAM_COLORS } from '../render/teamColors'
import { iconLabels } from '../render/PlayAids'
import { getSettings } from '../settings'

const W = 300
const H = 240
const SPAN = 40 // yards of field shown top to bottom
const DPR = 2 // drawn at twice the size, so it stays sharp when a phone opens it big

// Madden's play-art colours (PlayArt.tsx, D43).
const C = { route: '#ffd21f', red: '#ff3b30', blue: '#b05cff', block: '#9aa4ab', run: '#ff9500', rush: '#ff3b30', man: '#eceff1', motion: '#2f9bff' }

function lineColor(l: ArtLine, art: PlayArt): string {
  if (l.kind === 'route') return l.color === 'red' ? C.red : l.color === 'blue' ? C.blue : l.color === 'wheel' ? C.motion : C.route
  if (l.kind === 'block') return C.block
  if (l.kind === 'motion') return C.motion
  if (l.kind === 'run') return C.run
  if (l.kind === 'rush') return C.rush
  if (l.kind === 'zone') {
    const z = art.zones.find((q) => q.owner === l.owner)
    return z ? ZONE_COLORS[z.cat] : C.man
  }
  return C.man
}

/** The play art to show now: your side's, before the snap; on defense, zones and man during the play. */
function artNow(s: GameState): { art: PlayArt; me: string } | null {
  const play = s.play
  const me = s.humanId >= 0 ? s.players[s.humanId] : null
  if (!play || !me || play.special || !getSettings().presnapArt) return null
  const onOffense = me.team === s.sit.possession
  if (s.phase === 'presnap') {
    const art = liveArt(s, onOffense ? 'off' : 'def')
    return art ? { art, me: String(me.id) } : null
  }
  if (s.phase !== 'live' || onOffense) return null
  const art = liveArt(s, 'def')
  if (!art) return null
  art.lines = art.lines.filter((l) => l.kind === 'zone' || l.kind === 'man')
  return { art, me: String(me.id) }
}

function draw(g: CanvasRenderingContext2D, s: GameState) {
  g.setTransform(DPR, 0, 0, DPR, 0, 0)
  g.clearRect(0, 0, W, H)
  g.fillStyle = 'rgba(10, 60, 25, 0.8)'
  g.fillRect(0, 0, W, H)
  const play = s.play
  if (!play) return
  const me = s.humanId >= 0 ? s.players[s.humanId] : null
  // Up = the offense's direction of attack. Before the snap, centred a little past the line so the
  // routes and deep zones fit.
  const up = play.dir
  const cz = s.phase === 'live' ? s.ball.z : play.losZ + up * 5
  const k = H / SPAN
  const sx = W / FIELD.WIDTH
  // Facing +z your right is −x (CameraRig), so +x is drawn on the left when up = +z.
  const X = (x: number) => (up === 1 ? FIELD.WIDTH - x : x) * sx
  const Y = (z: number) => H / 2 - (z - cz) * up * k
  // Yard lines every 5.
  g.strokeStyle = 'rgba(255,255,255,0.18)'
  g.lineWidth = 1
  for (let z = Math.ceil((cz - SPAN) / 5) * 5; z <= cz + SPAN; z += 5) {
    g.beginPath()
    g.moveTo(0, Y(z))
    g.lineTo(W, Y(z))
    g.stroke()
  }
  // LOS and line to gain.
  g.strokeStyle = '#2f6bff'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, Y(play.losZ))
  g.lineTo(W, Y(play.losZ))
  g.stroke()
  const toGain = s.sit.yardLine + s.sit.distance
  if (toGain < 100) {
    g.strokeStyle = '#f2d21d'
    g.beginPath()
    g.moveTo(0, Y(absZ(toGain, play.dir)))
    g.lineTo(W, Y(absZ(toGain, play.dir)))
    g.stroke()
  }

  // The play art, in art coordinates (x across from the ball, y downfield from the line).
  const shown = artNow(s)
  if (shown) {
    const { art } = shown
    const bx = s.sit.ballX
    const AX = (x: number) => X(bx + x)
    const AY = (y: number) => Y(play.losZ + y * up)
    for (const z of art.zones) {
      const mine = z.owner === shown.me
      g.fillStyle = ZONE_COLORS[z.cat]
      g.globalAlpha = mine ? 0.45 : 0.2
      g.beginPath()
      g.ellipse(AX(z.x), AY(z.y), z.rx * sx, z.ry * k, 0, 0, Math.PI * 2)
      g.fill()
      g.globalAlpha = mine ? 1 : 0.7
      g.strokeStyle = mine ? '#ffffff' : ZONE_COLORS[z.cat]
      g.lineWidth = mine ? 2 : 1
      g.stroke()
    }
    g.globalAlpha = 1
    for (const l of art.lines) {
      if (l.kind === 'fake' || l.pts.length < 2) continue
      const mine = l.owner === shown.me
      const col = mine && l.kind !== 'route' && l.kind !== 'motion' ? '#ffffff' : lineColor(l, art)
      g.strokeStyle = col
      g.globalAlpha = mine ? 1 : 0.8
      g.lineWidth = (l.kind === 'route' || l.kind === 'run' || l.kind === 'motion' ? 2 : 1.4) * (mine ? 1.8 : 1)
      g.setLineDash(l.kind === 'man' ? [4, 3] : l.kind === 'zone' ? [2, 3] : [])
      g.lineJoin = 'round'
      if (l.kind === 'motion') {
        // A dark edge so it stands out from the blue line of scrimmage it runs along (D96).
        g.save()
        g.strokeStyle = 'rgba(0,0,0,0.8)'
        g.lineWidth += 2
        g.beginPath()
        l.pts.forEach((p, i) => (i ? g.lineTo(AX(p.x), AY(p.y)) : g.moveTo(AX(p.x), AY(p.y))))
        g.stroke()
        g.restore()
      }
      g.beginPath()
      l.pts.forEach((p, i) => (i ? g.lineTo(AX(p.x), AY(p.y)) : g.moveTo(AX(p.x), AY(p.y))))
      g.stroke()
      g.setLineDash([])
      // Arrowheads on routes, the run and rushes; a T on blocks.
      const a = l.pts[l.pts.length - 1]
      const b = l.pts[l.pts.length - 2]
      const ex = AX(a.x)
      const ey = AY(a.y)
      const dx = ex - AX(b.x)
      const dy = ey - AY(b.y)
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len
      const uy = dy / len
      if (l.kind === 'route' || l.kind === 'run' || l.kind === 'rush' || l.kind === 'motion') {
        const s2 = mine ? 7 : 5
        g.fillStyle = col
        g.beginPath()
        g.moveTo(ex + ux * 2, ey + uy * 2)
        g.lineTo(ex - ux * s2 - uy * s2 * 0.6, ey - uy * s2 + ux * s2 * 0.6)
        g.lineTo(ex - ux * s2 + uy * s2 * 0.6, ey - uy * s2 - ux * s2 * 0.6)
        g.fill()
      } else if (l.kind === 'block') {
        g.beginPath()
        g.moveTo(ex - uy * 4, ey + ux * 4)
        g.lineTo(ex + uy * 4, ey - ux * 4)
        g.stroke()
      }
    }
    g.globalAlpha = 1
  }

  // As the QB (until the ball is out): each receiver's throw number in his circle, the same number or
  // key as the icon over his head (D110), so a glance at the map says which button throws to whom.
  const qbView = !!me && me.ai.tag === 'QB' && me.team === s.sit.possession && !play.special && !play.passThrown && !play.handedOff
  const labels = qbView ? iconLabels() : []
  const numberOf = new Map<number, number>()
  if (qbView) play.receivers.forEach((id, i) => numberOf.set(id, i))
  for (const p of s.players) {
    if (!p.onField) continue
    const x = X(p.x)
    const y = Y(p.z)
    if (y < -4 || y > H + 4) continue
    const n = numberOf.get(p.id)
    if (n !== undefined && labels[n]) {
      const kept = !!play.keptIn?.[p.id]
      g.fillStyle = kept ? '#9aa4ab' : '#f2c81d'
      g.strokeStyle = 'rgba(0,0,0,0.7)'
      g.lineWidth = 1.2
      g.beginPath()
      g.arc(x, y, 7, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = '#111111'
      g.font = `bold ${labels[n].length > 1 ? 7 : 10}px system-ui, sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(labels[n], x, y + 0.5)
      continue
    }
    g.fillStyle = p.team === 0 ? TEAM_COLORS[0].jersey : TEAM_COLORS[1].helmet
    g.strokeStyle = 'rgba(0,0,0,0.55)'
    g.lineWidth = 1
    g.beginPath()
    g.arc(x, y, p === me ? 5.5 : 4, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    if (p === me) {
      g.strokeStyle = '#f2c81d'
      g.lineWidth = 2.5
      g.stroke()
      // Facing tick.
      const fx = Math.sin(p.lookYaw) * (up === 1 ? -1 : 1)
      const fz = Math.cos(p.lookYaw) * up
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + fx * 13, y - fz * 13)
      g.stroke()
    }
  }
  // The ball.
  const b = s.ball
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(X(b.x), Y(b.z), 2.5, 0, Math.PI * 2)
  g.fill()
}

/** The play's name and your job, over the map before the snap. */
function titleOf(s: GameState): string {
  const play = s.play
  const me = s.humanId >= 0 ? s.players[s.humanId] : null
  if (!play || !me || play.special || s.phase !== 'presnap' || !getSettings().presnapArt) return ''
  const name = me.team === s.sit.possession ? PLAY_BY_ID[play.call.offense]?.name : DEF_BY_ID[play.call.defense]?.name
  return `${name ?? ''} · ${me.ai.label}`
}

export function Radar({ runner, touch }: { runner: GameRunner; touch: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [title, setTitle] = useState('')
  // Phones: the corner map is small, so a tap opens it big (and another tap closes it).
  const [big, setBig] = useState(false)
  useEffect(() => {
    const id = setInterval(() => {
      const g = ref.current?.getContext('2d')
      if (g) draw(g, runner.state)
      setTitle(titleOf(runner.state))
    }, 100)
    return () => clearInterval(id)
  }, [runner])
  return (
    <div
      className={'radar' + (touch ? ' tappable' : '') + (big ? ' big' : '')}
      onPointerDown={touch ? (e) => { e.stopPropagation(); setBig(!big) } : undefined}
    >
      <canvas ref={ref} width={W * DPR} height={H * DPR} />
      {title && <div className="radar-title">{title}</div>}
      {touch && <span className="pa-tap">{big ? '✕' : '⤢'}</span>}
    </div>
  )
}
