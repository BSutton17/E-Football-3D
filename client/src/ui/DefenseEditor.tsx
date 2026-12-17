// D121: the defensive playbook editor (main menu → Playbook). Pick any defensive call, tap a defender and
// give him a job: rush, man, spy, or a zone. A zone's bubble can be dragged anywhere on the field. Edits
// are saved in this browser and used in offline games and on the play-call cards.
import {
  DEF_CALLS, FRONT_NAME, FRONT_ROLES, MAN_TARGETS, ZONES, ZONE_COLORS, defKind, defenseArt, nearestZone, originalJobs, zoneCat,
  type DefAligns, type DefEdits, type DefJob, type DefRole, type ManTarget, type ZoneId,
} from '@efb/sim'
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { loadDefAligns, loadDefEdits, saveDefEdits } from '../game/defEdits'

const ROLE_NAME: Record<DefRole, string> = {
  DE_L: 'Left end', DT_L: 'Left tackle', DT_R: 'Right tackle', DE_R: 'Right end', NT: 'Nose tackle',
  SAM: 'Sam linebacker', MIKE: 'Mike linebacker', WILL: 'Will linebacker', OLB_L: 'Left outside backer', OLB_R: 'Right outside backer',
  NB: 'Nickel back', DB: 'Dime back', CB_L: 'Left corner', CB_R: 'Right corner', FS: 'Free safety', SS: 'Strong safety', S3: 'Third safety',
}
/** The named zones offered as quick picks (the rest of the field: drag the bubble). */
const PICKS: ZoneId[] = ['deepThirdL', 'deepMiddle', 'deepThirdR', 'deepHalfL', 'deepHalfR', 'quarter1', 'quarter2', 'quarter3', 'quarter4',
  'curlFlatL', 'hookL', 'middleHook', 'hookR', 'curlFlatR', 'flatL', 'flatR', 'robber', 'tampaMiddle']
const SIDE: Partial<Record<ZoneId, string>> = { deepThirdL: 'L', deepThirdR: 'R', deepHalfL: 'L', deepHalfR: 'R', curlFlatL: 'L', curlFlatR: 'R', hookL: 'L', hookR: 'R', flatL: 'L', flatR: 'R', quarter1: '1', quarter2: '2', quarter3: '3', quarter4: '4' }
const zoneName = (z: ZoneId) => ZONES[z].label + (SIDE[z] ? ` ${SIDE[z]}` : '')
/** D126: man targets, as the panel names them. */
const TARGET_NAME: Record<ManTarget, string> = { L1: 'Left #1', L2: 'Left #2', L3: 'Left #3', R3: 'Right #3', R2: 'Right #2', R1: 'Right #1', RB: 'Back' }
/** The card's receivers (Doubles) and the target each one is. */
const DOT_TARGET: Record<string, ManTarget> = { X: 'L1', SL: 'L2', SR: 'R2', Z: 'R1', RB: 'RB' }

// The view, in yards: x across (from the middle), y downfield from the line (defense up).
const VX0 = -27
const VX1 = 27
const VY0 = -9
const VY1 = 25

export function DefenseEditor({ onBack }: { onBack: () => void }) {
  const [edits, setEdits] = useState<DefEdits>(() => loadDefEdits())
  const [aligns, setAligns] = useState<DefAligns>(() => loadDefAligns())
  /** D126: a defender being dragged to a new spot (yards), and whether it has moved past a tap. */
  const [move, setMove] = useState<{ role: DefRole; x: number; y: number; moved: boolean; x0: number; y0: number } | null>(null)
  const [id, setId] = useState(DEF_CALLS[0].id)
  const [sel, setSel] = useState<DefRole | null>(null)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const call = DEF_CALLS.find((d) => d.id === id)!
  // Edits are applied to the sim's calls on save, so the art is drawn from them.
  const art = useMemo(() => defenseArt(id), [id, edits, aligns])
  const roles = FRONT_ROLES[call.front].map((f) => f.role)
  const jobOf = (r: DefRole): DefJob => call.jobs[r] ?? { kind: 'rush' }

  const commit = (next: DefEdits, nextAl: DefAligns = aligns) => {
    saveDefEdits(next, nextAl)
    setEdits(next)
    setAligns(nextAl)
  }
  const setSpot = (r: DefRole, spot: { x: number; depth: number } | null) => {
    const mine = { ...(aligns[id] ?? {}) }
    if (spot) mine[r] = spot
    else delete mine[r]
    commit(edits, { ...aligns, [id]: mine })
  }
  const setJob = (r: DefRole, job: DefJob | null) => {
    const mine = { ...(edits[id] ?? {}) }
    const orig = originalJobs(id)[r]
    if (job === null || JSON.stringify(job) === JSON.stringify(orig)) delete mine[r]
    else mine[r] = job
    commit({ ...edits, [id]: mine })
  }

  const toYards = (e: RPointerEvent, player = false): { x: number; y: number } | null => {
    const el = svg.current
    const m = el?.getScreenCTM()
    if (!el || !m) return null
    const pt = el.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(m.inverse())
    // A player stands from half a yard off the ball to 22 deep; a zone from 1 to 24.
    return { x: Math.max(-25, Math.min(25, p.x)), y: player ? Math.max(0.5, Math.min(22, -p.y)) : Math.max(1, Math.min(24, -p.y)) }
  }
  const onMove = (e: RPointerEvent) => {
    if (move) {
      const p = toYards(e, true)
      if (!p) return
      const moved = move.moved || Math.hypot(p.x - move.x0, p.y - move.y0) > 0.6
      setMove({ ...move, x: p.x, y: p.y, moved })
      return
    }
    if (!sel || !drag) return
    const p = toYards(e)
    if (p) setDrag(p)
  }
  const onUp = () => {
    if (move) {
      if (move.moved) setSpot(move.role, { x: Math.round(move.x * 2) / 2, depth: Math.round(move.y * 2) / 2 })
      setMove(null)
      return
    }
    if (sel && drag) {
      const x = Math.round(drag.x * 2) / 2
      const depth = Math.round(drag.y * 2) / 2
      setJob(sel, { kind: 'zone', zone: nearestZone(x, depth), x, depth })
    }
    setDrag(null)
  }

  const edited = (cid: string) => (!!edits[cid] && Object.keys(edits[cid]).length > 0) || (!!aligns[cid] && Object.keys(aligns[cid]).length > 0)
  const groups = Object.keys(FRONT_NAME).map((f) => ({ front: f, calls: DEF_CALLS.filter((d) => d.front === f) })).filter((g) => g.calls.length)
  const job = sel ? jobOf(sel) : null
  const kind = defKind(call)

  // Stripes every 5 yd, the line of scrimmage, the offense's 2x2 look dimmed.
  const stripes: number[] = []
  for (let y = -10; y < VY1; y += 5) stripes.push(y)

  return (
    <div className="screen settings deditor">
      <div className="settings-head">
        <button className="btn small" onClick={onBack}>← Back</button>
        <h2>Defensive Playbook</h2>
        <button className="btn small" disabled={!Object.keys(edits).some(edited)} onClick={() => { commit({}, {}); setSel(null) }}>Reset all</button>
      </div>
      <div className="de-body">
        <div className="de-list">
          {groups.map((g) => (
            <div key={g.front} className="de-group">
              <small>{FRONT_NAME[g.front as keyof typeof FRONT_NAME]}</small>
              {g.calls.map((d) => (
                <button key={d.id} className={'de-call' + (d.id === id ? ' on' : '')} onClick={() => { setId(d.id); setSel(null) }}>
                  {d.name}
                  {edited(d.id) && <span className="de-dot" title="Edited" />}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="de-field">
          <div className="de-title">
            <b>{call.name}</b> <span className={'de-badge k-' + kind}>{kind.toUpperCase()}</span>
            <span className="de-front">{FRONT_NAME[call.front]}</span>
            {edited(id) && <button className="btn small" onClick={() => { commit({ ...edits, [id]: {} }, { ...aligns, [id]: {} }); setSel(null) }}>Reset play</button>}
          </div>
          <svg ref={svg} className="de-svg" viewBox={`${VX0} ${-VY1} ${VX1 - VX0} ${VY1 - VY0}`} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
            onPointerDown={(e) => { if (e.target === svg.current) setSel(null) }}>
            {stripes.map((y, i) => (
              <rect key={y} x={VX0} y={-(y + 5)} width={VX1 - VX0} height={5} fill={i % 2 ? '#2a722e' : '#2e7d32'} pointerEvents="none" />
            ))}
            <line x1={VX0} x2={VX1} y1={0} y2={0} stroke="#42a5f5" strokeWidth={0.35} pointerEvents="none" />
            {/* Zones, then lines, then players. */}
            {art.zones.map((z) => {
              const mine = z.owner === sel
              const at = mine && drag ? { x: drag.x, y: drag.y } : { x: z.x, y: z.y }
              const cat = mine && drag ? zoneCat(nearestZone(drag.x, drag.y)) : z.cat
              return (
                <ellipse key={'z' + z.owner} cx={at.x} cy={-at.y} rx={z.rx} ry={z.ry} fill={ZONE_COLORS[cat]} fillOpacity={mine ? 0.55 : 0.3}
                  stroke={mine ? '#fff' : ZONE_COLORS[cat]} strokeWidth={mine ? 0.35 : 0.15} className="de-zone"
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    ;(e.target as Element).setPointerCapture?.(e.pointerId)
                    setSel(z.owner as DefRole)
                    setDrag({ x: z.x, y: z.y })
                  }} />
              )
            })}
            {art.lines.map((l, i) => {
              const pts = l.pts.map((p, k) => (k === l.pts.length - 1 && l.kind === 'zone' && l.owner === sel && drag ? drag : k === 0 && move?.moved && l.owner === move.role ? move : p))
              const color = l.kind === 'rush' ? '#ff3b30' : l.kind === 'man' ? '#eceff1' : l.kind === 'zone' ? ZONE_COLORS[art.zones.find((q) => q.owner === l.owner)?.cat ?? 'hook'] : '#9aa4ab'
              const dim = sel !== null && l.owner !== sel
              return (
                <polyline key={i} points={pts.map((p) => `${p.x},${-p.y}`).join(' ')} fill="none" stroke={color} strokeWidth={0.4}
                  strokeDasharray={l.kind === 'man' ? '1 0.7' : undefined} opacity={dim ? 0.35 : 0.95} pointerEvents="none" />
              )
            })}
            {art.dots.map((d) => {
              const def = d.side === 'def'
              const on = d.id === sel
              const at = move && move.role === d.id && move.moved ? move : d
              // D126: with a man defender selected, tap a receiver to put him on that man.
              const tgt = !def && sel && job?.kind === 'man' ? DOT_TARGET[d.id] : undefined
              const mine = tgt && job?.kind === 'man' && job.target === tgt
              return (
                <g key={d.id} transform={`translate(${at.x},${-at.y})`} className={def ? 'de-player' : tgt ? 'de-target' : ''} opacity={def || tgt ? 1 : 0.45}
                  onPointerDown={def ? (e) => {
                    e.stopPropagation()
                    ;(svg.current as Element | null)?.setPointerCapture?.(e.pointerId)
                    setSel(d.id as DefRole)
                    setMove({ role: d.id as DefRole, x: d.x, y: d.y, x0: d.x, y0: d.y, moved: false })
                  } : tgt ? (e) => { e.stopPropagation(); setJob(sel!, { kind: 'man', target: tgt }) } : undefined}>
                  {(def || tgt) && <circle r={2.1} fill="transparent" />}
                  {tgt && <circle r={1.6} fill="none" stroke={mine ? '#ffd21f' : '#fff'} strokeWidth={mine ? 0.4 : 0.2} strokeDasharray={mine ? undefined : '0.6 0.4'} />}
                  <circle r={def ? 1.15 : 0.8} fill={def ? (on ? '#ffd21f' : '#e53935') : '#1e88e5'} stroke={on ? '#fff' : '#111'} strokeWidth={on ? 0.35 : 0.15} />
                  {def && <text y={0.45} textAnchor="middle" fontSize={1.2} fontWeight={800} fill={on ? '#111' : '#fff'} pointerEvents="none">{d.label}</text>}
                </g>
              )
            })}
          </svg>
          <p className="de-hint">Tap a defender to change his job; drag him to move where he lines up. Drag a zone bubble anywhere. In man, tap a receiver to put him on that man. Saved on this device; used in offline games.</p>
        </div>
        <div className="de-panel">
          {!sel && <p className="de-empty">Tap a defender on the field.</p>}
          {sel && job && (
            <>
              <h3>{ROLE_NAME[sel]}</h3>
              <div className="de-jobs">
                {(['rush', 'man', 'spy', 'zone'] as const).map((k) => (
                  <button key={k} className={'de-job' + (job.kind === k ? ' on' : '')}
                    onClick={() => setJob(sel, k === 'zone' ? (job.kind === 'zone' ? job : { kind: 'zone', zone: 'middleHook' }) : { kind: k })}>
                    {k === 'rush' ? (['MIKE', 'SAM', 'WILL', 'NB', 'SS', 'FS', 'DB', 'S3'].includes(sel) ? 'Blitz' : 'Rush') : k === 'man' ? 'Man' : k === 'spy' ? 'Spy QB' : 'Zone'}
                  </button>
                ))}
              </div>
              {job.kind === 'zone' && (
                <>
                  <small className="de-sub">{job.x !== undefined ? `Custom spot: ${Math.abs(job.depth ?? 0)} yd deep, ${job.x === 0 ? 'middle' : `${Math.abs(job.x)} yd ${job.x < 0 ? 'left' : 'right'}`}` : zoneName(job.zone)}</small>
                  <div className="de-zones">
                    {PICKS.map((z) => (
                      <button key={z} className={'de-zchip' + (job.zone === z && job.x === undefined ? ' on' : '')} style={{ borderColor: ZONE_COLORS[zoneCat(z)] }}
                        onClick={() => setJob(sel, { kind: 'zone', zone: z })}>
                        {zoneName(z)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {job.kind === 'man' && (
                <>
                  <small className="de-sub">Covers: {job.target ? TARGET_NAME[job.target] : 'the nearest receiver (automatic)'}. Or tap a receiver on the field.</small>
                  <div className="de-zones">
                    <button className={'de-zchip' + (!job.target ? ' on' : '')} style={{ borderColor: '#eceff1' }} onClick={() => setJob(sel, { kind: 'man' })}>Auto</button>
                    {MAN_TARGETS.map((t) => (
                      <button key={t} className={'de-zchip' + (job.target === t ? ' on' : '')} style={{ borderColor: '#eceff1' }} onClick={() => setJob(sel, { kind: 'man', target: t })}>
                        {TARGET_NAME[t]}
                      </button>
                    ))}
                  </div>
                  <small className="de-sub de-note">#1 is the widest receiver on that side, #2 the next one in. If the offense has no such receiver, he takes the nearest one.</small>
                </>
              )}
              <small className="de-sub">{aligns[id]?.[sel] ? `Lines up ${aligns[id]![sel]!.depth} yd off the ball, ${aligns[id]![sel]!.x === 0 ? 'over the ball' : `${Math.abs(aligns[id]![sel]!.x)} yd ${aligns[id]![sel]!.x < 0 ? 'left' : 'right'}`}.` : 'Drag him to move where he lines up.'}</small>
              <div className="de-resets">
                {edits[id]?.[sel] && <button className="btn small" onClick={() => setJob(sel, null)}>Job as drawn</button>}
                {aligns[id]?.[sel] && <button className="btn small" onClick={() => setSpot(sel, null)}>Spot as drawn</button>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
