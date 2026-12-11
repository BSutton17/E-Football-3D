// The radar (minimap): a top-down strip of the field around the ball, drawn on a small 2D canvas at
// 10 Hz. The offense always goes up (offense at the bottom, like the play art, D43), drawn as seen from
// behind it (its right on the right). In first person you can't see behind you or
// far to the side; the radar is how you know where everyone is (M key toggles it).
import { FIELD, absZ, type GameState } from '@efb/sim'
import { useEffect, useRef } from 'react'
import type { GameRunner } from '../game/runner'
import { TEAM_COLORS } from '../render/teamColors'

const W = 150
const H = 120
const SPAN = 40 // yards of field shown top to bottom

function draw(g: CanvasRenderingContext2D, s: GameState) {
  g.clearRect(0, 0, W, H)
  g.fillStyle = 'rgba(10, 60, 25, 0.78)'
  g.fillRect(0, 0, W, H)
  const play = s.play
  if (!play) return
  const me = s.humanId >= 0 ? s.players[s.humanId] : null
  const myTeam = s.human?.team ?? 0
  // Up = the offense's direction of attack.
  void myTeam
  const up = play.dir
  const cz = s.phase === 'live' ? s.ball.z : play.losZ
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
  for (const p of s.players) {
    if (!p.onField) continue
    const x = X(p.x)
    const y = Y(p.z)
    if (y < -4 || y > H + 4) continue
    g.fillStyle = p.team === 0 ? TEAM_COLORS[0].jersey : TEAM_COLORS[1].helmet
    g.beginPath()
    g.arc(x, y, p === me ? 4.5 : 3, 0, Math.PI * 2)
    g.fill()
    if (p === me) {
      g.strokeStyle = '#f2c81d'
      g.lineWidth = 2
      g.stroke()
      // Facing tick.
      const fx = Math.sin(p.lookYaw) * (up === 1 ? -1 : 1)
      const fz = Math.cos(p.lookYaw) * up
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + fx * 10, y - fz * 10)
      g.stroke()
    }
  }
  // The ball.
  const b = s.ball
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(X(b.x), Y(b.z), 2, 0, Math.PI * 2)
  g.fill()
}

export function Radar({ runner }: { runner: GameRunner }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const id = setInterval(() => {
      const g = ref.current?.getContext('2d')
      if (g) draw(g, runner.state)
    }, 100)
    return () => clearInterval(id)
  }, [runner])
  return <canvas ref={ref} className="radar" width={W} height={H} />
}
