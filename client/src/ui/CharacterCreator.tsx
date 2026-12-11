// The player builder (D27, rebuilt in D81). A player card on the left (body, number, overall); on the
// right an archetype to start from, the body (height and weight inside the position's real range), and
// the ratings, each a bar showing where it starts, where it is, and the ceiling the body allows.
// Overall is the budget: 95 at most. Saved in localStorage per position.
import {
  ARCHETYPES, CREATOR_MAX_OVR, CREATOR_RATINGS, CREATOR_SIZE, SIZE_EFFECT, creatorBase, creatorOverall, fromArchetype, legalize,
  newCustom, ovrPerPoint, ratingCap, roomFor, setRating, setSize,
  type CustomPlayer, type Pos, type RatingKey,
} from '@efb/sim'
import { useState, type CSSProperties } from 'react'

const KEY = 'efb3d.custom'

const LABEL: Partial<Record<RatingKey, string>> = {
  accuracy: 'Accuracy', throwPower: 'Throw power', awareness: 'Awareness', vision: 'Vision', speed: 'Speed',
  acceleration: 'Acceleration', agility: 'Agility', stamina: 'Stamina', runPower: 'Run power', catching: 'Catching',
  strength: 'Strength', routeRunning: 'Route running', runBlock: 'Run block', passBlock: 'Pass block',
  tackling: 'Tackling', coverage: 'Coverage', passRush: 'Pass rush', press: 'Press',
}

const POS_NAME: Partial<Record<Pos, string>> = {
  QB: 'quarterback', RB: 'running back', WR: 'wide receiver', TE: 'tight end', LB: 'linebacker', CB: 'cornerback', S: 'safety', DE: 'defensive end',
}

export function loadCustom(pos: Pos): CustomPlayer {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, CustomPlayer>
    const c = all[pos]
    if (c && c.pos === pos && c.ratings) return legalize({ ...newCustom(pos), ...c, ratings: { ...newCustom(pos).ratings, ...c.ratings } })
  } catch {
    /* fall through */
  }
  return newCustom(pos)
}

export function hasCustom(pos: Pos): boolean {
  try {
    return !!(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>)[pos]
  } catch {
    return false
  }
}

function saveCustom(c: CustomPlayer): void {
  let all: Record<string, CustomPlayer> = {}
  try {
    all = JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    /* start over */
  }
  all[c.pos] = c
  localStorage.setItem(KEY, JSON.stringify(all))
}

export const feetIn = (h: number) => `${Math.floor(h / 12)}'${h % 12}"`

/** The bars run from here to 99. */
const BAR_LO = 40
const pct = (v: number) => `${((Math.max(BAR_LO, Math.min(99, v)) - BAR_LO) / (99 - BAR_LO)) * 100}%`

export interface CreatorTeam {
  abbr: string
  primary: string
  secondary: string
}

export function CharacterCreator({ pos, label, team, onDone }: { pos: Pos; label: string; team?: CreatorTeam; onDone: (saved: boolean) => void }) {
  const [c, setC] = useState<CustomPlayer>(() => loadCustom(pos))
  const [arch, setArch] = useState<string>('')
  const keys = CREATOR_RATINGS[pos] ?? []
  const base = creatorBase(pos)
  const z = CREATOR_SIZE[pos]!
  const ovr = creatorOverall(pos, c.ratings)
  const full = ovr >= CREATOR_MAX_OVR
  const style = { '--tp': team?.primary ?? '#1f4fbf', '--ts': team?.secondary ?? '#f2c81d' } as CSSProperties

  const rate = (k: RatingKey, v: number) => {
    setArch('')
    setC((cur) => setRating(cur, k, v))
  }
  const body = (h: number, w: number) => {
    setArch('')
    setC((cur) => setSize(cur, h, w))
  }
  const reset = () => {
    setArch('')
    setC((cur) => ({ ...newCustom(pos), name: cur.name, num: cur.num, heightIn: cur.heightIn, weightLb: cur.weightLb }))
  }
  const save = () => {
    saveCustom(legalize({ ...c, name: c.name.trim() || 'Rookie' }))
    onDone(true)
  }

  // What the body does to the ceilings, against a median-size player at the position.
  const effects = keys
    .filter((k) => SIZE_EFFECT[k])
    .map((k) => ({ k, d: ratingCap(pos, k, c.heightIn, c.weightLb) - ratingCap(pos, k, z.h, z.w) }))
    .filter((e) => e.d !== 0)

  return (
    <div className="screen menu builder-wrap" style={style}>
      <div className="builder">
        <aside className="bd-card">
          <div className="bd-card-top">
            <span className="bd-team">{team?.abbr ?? ''}</span>
            <span className="bd-pos">{pos}</span>
          </div>
          <Silhouette pos={pos} h={c.heightIn} w={c.weightLb} num={c.num} />
          <input className="bd-name" value={c.name} maxLength={24} onChange={(e) => setC({ ...c, name: e.target.value })} aria-label="Name" />
          <div className="bd-meta">
            <label className="bd-numin">
              #
              <input type="number" min={0} max={99} value={c.num} onChange={(e) => setC({ ...c, num: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })} aria-label="Number" />
            </label>
            <span>{feetIn(c.heightIn)}</span>
            <span>{c.weightLb} lb</span>
          </div>
          <OvrRing ovr={ovr} />
        </aside>

        <main className="bd-main">
          <header className="bd-head">
            <h2>Build your {POS_NAME[pos] ?? label.toLowerCase()}</h2>
            <span className={'bd-budget' + (full ? ' full' : '')}>
              {full ? 'At the 95 cap: lower a rating to raise another' : `${CREATOR_MAX_OVR - ovr} overall left to spend`}
            </span>
          </header>

          <section className="bd-arch" aria-label="Archetypes">
            {(ARCHETYPES[pos] ?? []).map((a) => (
              <button
                key={a.id}
                className={'bd-arch-btn' + (arch === a.id ? ' on' : '')}
                onClick={() => {
                  setArch(a.id)
                  setC((cur) => fromArchetype(cur, a))
                }}
              >
                <b>{a.name}</b>
                <small>{a.blurb}</small>
              </button>
            ))}
          </section>

          <section className="bd-body">
            <SizeSlider
              label="Height"
              value={c.heightIn}
              show={feetIn(c.heightIn)}
              min={z.hMin}
              max={z.hMax}
              lo={z.hLo}
              hi={z.hHi}
              mid={z.h}
              onChange={(v) => body(v, c.weightLb)}
            />
            <SizeSlider
              label="Weight"
              value={c.weightLb}
              show={`${c.weightLb} lb`}
              min={z.wMin}
              max={z.wMax}
              lo={z.wLo}
              hi={z.wHi}
              mid={z.w}
              onChange={(v) => body(c.heightIn, v)}
            />
            <div className="bd-effects">
              {effects.length === 0 ? (
                <span className="bd-eff even">Typical {POS_NAME[pos] ?? label.toLowerCase()} size: no ceiling moved</span>
              ) : (
                effects.map((e) => (
                  <span key={e.k} className={'bd-eff ' + (e.d > 0 ? 'up' : 'down')}>
                    {LABEL[e.k]} ceiling {e.d > 0 ? '+' : ''}
                    {e.d}
                  </span>
                ))
              )}
            </div>
          </section>

          <section className="bd-ratings">
            {keys.map((k) => {
              const v = c.ratings[k] ?? base[k]
              const cap = ratingCap(pos, k, c.heightIn, c.weightLb)
              const room = roomFor(c, k)
              const weight = Math.round(ovrPerPoint(pos, k) * 36)
              return (
                <div key={k} className="bd-rating">
                  <span className="bd-label">
                    {LABEL[k] ?? k}
                    <i className="bd-weight" title="How much it counts toward overall">
                      {'●'.repeat(Math.max(1, Math.round(weight / 2.7)))}
                    </i>
                  </span>
                  <button className="bd-step" onClick={() => rate(k, v - 1)} disabled={v <= base[k]} aria-label={`Lower ${LABEL[k]}`}>
                    −
                  </button>
                  <div className="bd-bar">
                    <div className="bd-start" style={{ width: pct(base[k]) }} />
                    <div className={'bd-fill' + (v >= 90 ? ' elite' : v >= 80 ? ' good' : '')} style={{ left: pct(base[k]), width: `calc(${pct(v)} - ${pct(base[k])})` }} />
                    <div className="bd-lock" style={{ left: pct(cap) }} />
                    <div className="bd-cap" style={{ left: pct(cap) }} title={`Ceiling for this body: ${cap}`} />
                    <input type="range" min={BAR_LO} max={99} value={v} onChange={(e) => rate(k, Number(e.target.value))} aria-label={LABEL[k]} />
                  </div>
                  <button className="bd-step" onClick={() => rate(k, v + 1)} disabled={room <= v} aria-label={`Raise ${LABEL[k]}`}>
                    +
                  </button>
                  <b className={'bd-val' + (v >= 90 ? ' elite' : v >= 80 ? ' good' : '')}>{v}</b>
                  <small className="bd-capv">/{cap}</small>
                </div>
              )
            })}
          </section>
        </main>

        <footer className="bd-foot">
          <span className="bd-legend">
            <i className="lg-fill" /> rating <i className="lg-cap" /> ceiling for this body <i className="lg-lock" /> out of reach
          </span>
          <button className="btn" onClick={() => onDone(false)}>Cancel</button>
          <button className="btn" onClick={reset}>Reset ratings</button>
          <button className="btn primary" onClick={save}>Save player</button>
        </footer>
      </div>
    </div>
  )
}

/** Height or weight: the track spans the position's limits; the shaded band is where 90% of the
 *  league's players are; the tick is the median. */
function SizeSlider(props: { label: string; value: number; show: string; min: number; max: number; lo: number; hi: number; mid: number; onChange: (v: number) => void }) {
  const { label, value, show, min, max, lo, hi, mid, onChange } = props
  const at = (v: number) => `${((v - min) / Math.max(1, max - min)) * 100}%`
  const typical = value >= lo && value <= hi
  return (
    <label className="bd-size">
      <span className="bd-size-top">
        {label} <b>{show}</b>
        <small className={typical ? '' : 'rare'}>{typical ? 'typical' : value < lo ? 'rare: small' : 'rare: big'}</small>
      </span>
      <span className="bd-size-track">
        <i className="bd-band" style={{ left: at(lo), width: `calc(${at(hi)} - ${at(lo)})` }} />
        <i className="bd-mid" style={{ left: at(mid) }} />
        <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      </span>
      <span className="bd-size-ends">
        <small>{label === 'Height' ? feetIn(min) : `${min} lb`}</small>
        <small>{label === 'Height' ? feetIn(max) : `${max} lb`}</small>
      </span>
    </label>
  )
}

/** Overall as a ring: full at 99, with a tick at the 95 cap. */
function OvrRing({ ovr }: { ovr: number }) {
  const r = 34
  const len = 2 * Math.PI * r
  const capA = (CREATOR_MAX_OVR / 99) * 2 * Math.PI - Math.PI / 2
  return (
    <div className="bd-ovr">
      <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden>
        <circle cx="42" cy="42" r={r} className="ring-bg" />
        <circle cx="42" cy="42" r={r} className="ring-fg" strokeDasharray={`${(ovr / 99) * len} ${len}`} transform="rotate(-90 42 42)" />
        <line x1={42 + Math.cos(capA) * 28} y1={42 + Math.sin(capA) * 28} x2={42 + Math.cos(capA) * 40} y2={42 + Math.sin(capA) * 40} className="ring-cap" />
      </svg>
      <b>{ovr}</b>
      <small>OVR</small>
    </div>
  )
}

/** A front-on figure that grows with height and fills out with weight, in the team's colors, next to
 *  a faint outline of a median-size player at the position. */
function Silhouette({ pos, h, w, num }: { pos: Pos; h: number; w: number; num: number }) {
  const z = CREATOR_SIZE[pos]!
  const fig = (hh: number, ww: number) => {
    const sy = hh / 80
    const sx = Math.sqrt(ww / 240) * 1.02
    const H = 150 * sy
    const top = 160 - H
    const cx = 60
    const sh = 27 * sx
    const hip = 17 * sx
    const head = 10.5 * Math.min(1.08, Math.max(0.94, sx))
    const neck = top + head * 2 + 2
    const waist = top + H * 0.5
    const knee = top + H * 0.76
    return {
      head: { cx, cy: top + head, r: head },
      torso: `M${cx - sh},${neck + 6} Q${cx},${neck - 2} ${cx + sh},${neck + 6} L${cx + hip + 2},${waist} L${cx - hip - 2},${waist} Z`,
      armL: `M${cx - sh},${neck + 7} L${cx - sh - 7 * sx},${waist + 6} L${cx - sh - 1 * sx},${waist + 8} L${cx - sh + 4},${neck + 18} Z`,
      armR: `M${cx + sh},${neck + 7} L${cx + sh + 7 * sx},${waist + 6} L${cx + sh + 1 * sx},${waist + 8} L${cx + sh - 4},${neck + 18} Z`,
      legs: `M${cx - hip - 2},${waist} L${cx + hip + 2},${waist} L${cx + hip},${knee} L${cx + hip - 3},160 L${cx + 3},160 L${cx},${waist + 14} L${cx - 3},160 L${cx - hip + 3},160 L${cx - hip},${knee} Z`,
      numY: neck + (waist - neck) * 0.6,
      numSize: 13 * sx,
    }
  }
  const me = fig(h, w)
  const avg = fig(z.h, z.w)
  return (
    <svg className="bd-fig" viewBox="0 0 120 164" aria-hidden>
      <g className="fig-ghost">
        <circle {...avg.head} />
        <path d={avg.torso} />
        <path d={avg.legs} />
      </g>
      <g className="fig-me">
        <path className="fig-pants" d={me.legs} />
        <path className="fig-jersey" d={me.armL} />
        <path className="fig-jersey" d={me.armR} />
        <path className="fig-jersey" d={me.torso} />
        <circle className="fig-helmet" {...me.head} />
        <text x={60} y={me.numY} fontSize={me.numSize} textAnchor="middle" dominantBaseline="middle" className="fig-num">
          {num}
        </text>
      </g>
      <line x1="6" y1="160.5" x2="114" y2="160.5" className="fig-ground" />
    </svg>
  )
}
