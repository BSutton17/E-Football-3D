// D122: the stadium viewer (main menu → Stadiums). Every team's home stadium, in 3D, empty of players:
// drag to look round, pinch or scroll to zoom, or jump to a camera spot.
import { FIELD, NFL_BY_ID, NFL_TEAMS, teamInfo } from '@efb/sim'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import { Field } from '../render/Field'
import { SkyDome } from '../render/SkyDome'
import { Stadium } from '../render/Stadium'
import { stadiumFor } from '../render/stadiums'
import { paintTeams } from '../render/teamColors'
import { TeamBadge } from './TeamSelect'

/** The venues' names (public facts, 2025 season). */
const VENUE: Record<string, string> = {
  ARI: 'State Farm Stadium', ATL: 'Mercedes-Benz Stadium', BAL: 'M&T Bank Stadium', BUF: 'Highmark Stadium',
  CAR: 'Bank of America Stadium', CHI: 'Soldier Field', CIN: 'Paycor Stadium', CLE: 'Huntington Bank Field',
  DAL: 'AT&T Stadium', DEN: 'Empower Field at Mile High', DET: 'Ford Field', GB: 'Lambeau Field',
  HOU: 'NRG Stadium', IND: 'Lucas Oil Stadium', JAX: 'EverBank Stadium', KC: 'GEHA Field at Arrowhead Stadium',
  LV: 'Allegiant Stadium', LAC: 'SoFi Stadium', LAR: 'SoFi Stadium', MIA: 'Hard Rock Stadium',
  MIN: 'U.S. Bank Stadium', NE: 'Gillette Stadium', NO: 'Caesars Superdome', NYG: 'MetLife Stadium',
  NYJ: 'MetLife Stadium', PHI: 'Lincoln Financial Field', PIT: 'Acrisure Stadium', SF: "Levi's Stadium",
  SEA: 'Lumen Field', TB: 'Raymond James Stadium', TEN: 'Nissan Stadium', WAS: 'Northwest Stadium',
}
const ROOF: Record<string, string> = { open: 'Open air', dome: 'Fixed roof', retract: 'Retractable roof', canopy: 'Canopy roof' }

const CX = FIELD.WIDTH / 2
const CZ = FIELD.LENGTH / 2
/** Camera spots: [position, look-at]. */
const VIEWS: { id: string; name: string; pos: [number, number, number]; at: [number, number, number] }[] = [
  { id: 'side', name: 'Sideline', pos: [-8, 20, CZ - 10], at: [CX + 14, 0, CZ + 6] },
  { id: 'end', name: 'End zone', pos: [CX, 24, -18], at: [CX, 2, CZ] },
  { id: 'blimp', name: 'Overhead', pos: [CX + 22, 46, CZ + 52], at: [CX, 0, CZ - 4] },
  { id: 'field', name: 'Field level', pos: [CX + 12, 1.8, CZ + 6], at: [CX - 40, 14, CZ - 10] },
  { id: 'seats', name: 'Upper deck', pos: [CX + 72, 40, CZ + 40], at: [CX, 0, CZ] },
]

function AnisoField() {
  const gl = useThree((s) => s.gl)
  const [aniso] = useState(() => Math.min(8, gl.capabilities.getMaxAnisotropy()))
  return <Field maxAniso={aniso} />
}

/** One team's venue. Keyed by team, so it mounts afresh: colors are painted before the field and stands read them. */
function Venue({ team }: { team: string }) {
  useState(() => {
    const h = NFL_BY_ID[team]
    // The visitors: the team after them in the list, so the away crowd's colors differ.
    const i = NFL_TEAMS.findIndex((t) => t.id === team)
    const a = NFL_TEAMS[(i + 1) % NFL_TEAMS.length]
    if (h && a) paintTeams([teamInfo(h), teamInfo(a)])
    return true
  })
  return (
    <>
      <AnisoField />
      <Stadium />
    </>
  )
}

function Camera({ view, spin }: { view: string; spin: boolean }) {
  const ctl = useRef<OrbitImpl>(null)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const v = VIEWS.find((q) => q.id === view)
    if (!v || !ctl.current) return
    camera.position.set(...v.pos)
    ctl.current.target.set(...v.at)
    ctl.current.update()
  }, [view, camera])
  return (
    <OrbitControls ref={ctl} makeDefault autoRotate={spin} autoRotateSpeed={0.6} enableDamping dampingFactor={0.08}
      minDistance={4} maxDistance={260} maxPolarAngle={Math.PI * 0.495} target={[CX, 0, CZ]} />
  )
}

export function StadiumViewer({ onBack, start }: { onBack: () => void; start?: string }) {
  const [team, setTeam] = useState(() => (start && NFL_BY_ID[start] ? start : NFL_TEAMS[0].id))
  const [view, setView] = useState('side')
  const [spin, setSpin] = useState(true)
  const [nonce, setNonce] = useState(0)
  const t = NFL_BY_ID[team]
  const style = stadiumFor(team)
  const pickView = (v: string) => {
    setView(v)
    setNonce((n) => n + 1)
    setSpin(false)
  }
  return (
    <div className="screen sviewer">
      <Canvas className="sv-canvas" dpr={[1, 1.5]} gl={{ antialias: true }} camera={{ fov: 50, near: 0.5, far: 900, position: VIEWS[0].pos }}>
        <fog attach="fog" args={['#b8d2ea', 320, 1100]} />
        <SkyDome />
        <hemisphereLight args={['#ffffff', '#3d6b3a', 1.35]} />
        <directionalLight position={[60, 90, -40]} intensity={1.6} />
        <Venue key={team} team={team} />
        <Camera key={view + nonce} view={view} spin={spin} />
      </Canvas>
      <div className="sv-head">
        <button className="btn small" onClick={onBack}>← Back</button>
        {t && <TeamBadge t={t} size={40} />}
        <div className="sv-name">
          <b>{VENUE[team] ?? `${t?.name} stadium`}</b>
          <small>{t?.name} · {ROOF[style.roof] ?? style.roof}</small>
        </div>
      </div>
      <div className="sv-list">
        {NFL_TEAMS.map((q) => (
          <button key={q.id} className={'sv-team' + (q.id === team ? ' on' : '')} title={VENUE[q.id]} onClick={() => { setTeam(q.id); setSpin(true) }}>
            <TeamBadge t={q} size={30} />
            <span>{q.abbr}</span>
          </button>
        ))}
      </div>
      <div className="sv-views">
        {VIEWS.map((v) => (
          <button key={v.id} className={'btn small' + (view === v.id ? ' primary' : '')} onClick={() => pickView(v.id)}>{v.name}</button>
        ))}
        <button className={'btn small' + (spin ? ' primary' : '')} onClick={() => setSpin((s) => !s)}>{spin ? 'Spinning' : 'Spin'}</button>
      </div>
    </div>
  )
}
