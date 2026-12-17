// D123: the dance studio (main menu → Dances). Every touchdown dance (D119) on the game's own player
// models, in your team's stadium: pick one, dance alone or with three teammates, look round with the mouse.
import { CELEBRATE, DANCES, FIELD, crewSpot, newGame, type GameState } from '@efb/sim'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useMemo, useState } from 'react'
import type { GameRunner, Interp } from '../game/runner'
import { Field } from '../render/Field'
import { Players } from '../render/Players'
import { SkyDome } from '../render/SkyDome'
import { Stadium } from '../render/Stadium'
import { paintTeams } from '../render/teamColors'
import type { GameSetup } from './PositionPicker'

const CX = FIELD.WIDTH / 2
const CZ = FIELD.LENGTH / 2 - 30

/** A stand-in for the game runner: a still game with one to four players on the grass, dancing. */
function makeStage(mine: string, opp: string, uni?: string): { runner: GameRunner; s: GameState } {
  const s = newGame({ seed: 7, teams: [mine, opp], uniforms: [uni, undefined] })
  paintTeams(s.teams)
  s.phase = 'dead'
  // The home team's skill players: the hero first, then his crew.
  const mineIds = s.players.filter((p) => p.team === 0).map((p) => p.id)
  for (const p of s.players) {
    p.onField = false
    p.vx = 0
    p.vz = 0
  }
  const star = s.players[mineIds[0]]
  star.onField = true
  star.x = CX
  star.z = CZ
  star.y = 0
  star.yaw = Math.PI // facing the camera (toward −z)
  s.ball.state = 'dead'
  s.ball.carrier = -1
  s.celebration = {
    star: star.id, team: 0, kind: 'td', choices: [], wait: 0, dance: 0, t: 0,
    crew: mineIds.slice(1, 4).map((id, slot) => ({ id, slot, delay: 0, at: 0 })),
    rng: { s: 1 },
  }
  const runner = {
    state: s,
    replaying: false,
    playerPos: (i: number, out: Interp) => {
      const p = s.players[i]
      out.x = p.x
      out.y = p.y
      out.z = p.z
      return out
    },
  } as unknown as GameRunner
  return { runner, s }
}

function Stage({ s, dance, crew, speed }: { s: GameState; dance: number; crew: boolean; speed: number }) {
  useFrame((_, dt) => {
    const c = s.celebration!
    if (c.dance !== dance) {
      c.dance = dance
      c.t = 0
    }
    c.t = (c.t + Math.min(dt, 0.1) * speed) % CELEBRATE.len
    // Dev check (D127): a test can hold the dance at one moment.
    const held = (window as unknown as { __danceT?: number }).__danceT
    if (typeof held === 'number') c.t = held
    for (const m of c.crew) {
      const p = s.players[m.id]
      p.onField = crew
      const at = crewSpot(s, c, m.slot)
      p.x = at.x
      p.z = at.z
      p.y = 0
      p.yaw = s.players[c.star].yaw
    }
  })
  return null
}

function AnisoField() {
  const gl = useThree((st) => st.gl)
  const [aniso] = useState(() => Math.min(8, gl.capabilities.getMaxAnisotropy()))
  return <Field maxAniso={aniso} />
}

export function DanceStudio({ setup, onBack }: { setup: GameSetup; onBack: () => void }) {
  const [{ runner, s }] = useState(() => makeStage(setup.mine, setup.opp, setup.uni?.[setup.mine]))
  const [dance, setDance] = useState(0)
  const [crew, setCrew] = useState(false)
  const [slow, setSlow] = useState(false)
  const target = useMemo<[number, number, number]>(() => [CX, 1.0, CZ], [])
  return (
    <div className="screen sviewer dstudio">
      <Canvas className="sv-canvas" dpr={[1, 1.5]} gl={{ antialias: true }} camera={{ fov: 45, near: 0.2, far: 900, position: [CX + 1.6, 1.8, CZ - 5.2] }}>
        <fog attach="fog" args={['#b8d2ea', 220, 700]} />
        <SkyDome />
        <hemisphereLight args={['#ffffff', '#3d6b3a', 1.2]} />
        <directionalLight position={[CX - 30, 60, CZ - 40]} intensity={1.7} />
        <AnisoField />
        <Stadium />
        <Players runner={runner} hideId={-1} />
        <Stage s={s} dance={dance} crew={crew} speed={slow ? 0.4 : 1} />
        <OrbitControls makeDefault target={target} enableDamping dampingFactor={0.1} minDistance={2.5} maxDistance={30} maxPolarAngle={Math.PI * 0.49} />
      </Canvas>
      <div className="sv-head">
        <button className="btn small" onClick={onBack}>← Back</button>
        <div className="sv-name">
          <b>{DANCES[dance]}</b>
          <small>Dance {dance + 1} of {DANCES.length} · drag to look around</small>
        </div>
      </div>
      <div className="ds-list">
        {DANCES.map((d, i) => (
          <button key={d} className={'ds-dance' + (i === dance ? ' on' : '')} onClick={() => setDance(i)}>{d}</button>
        ))}
      </div>
      <div className="sv-views">
        <button className="btn small" onClick={() => setDance((dance + DANCES.length - 1) % DANCES.length)}>◀ Prev</button>
        <button className="btn small" onClick={() => setDance((dance + 1) % DANCES.length)}>Next ▶</button>
        <button className={'btn small' + (crew ? ' primary' : '')} onClick={() => setCrew((c) => !c)}>{crew ? 'With the crew' : 'Solo'}</button>
        <button className={'btn small' + (slow ? ' primary' : '')} onClick={() => setSlow((v) => !v)}>{slow ? 'Slow motion' : 'Full speed'}</button>
      </div>
    </div>
  )
}
