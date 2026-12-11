// The character creator (D27): spend points on the ratings that matter at your position, pick a name,
// number, height and weight. Saved in localStorage per position; the picker chooses per side whether
// you take over the team's starter or play as your own player.
import {
  CREATOR_POINTS, CREATOR_RATINGS, CREATOR_SIZE, SIZE_RANGE, creatorBase, creatorOverall, newCustom, pointsSpent, raiseCost,
  type CustomPlayer, type Pos, type RatingKey,
} from '@efb/sim'
import { useState } from 'react'

const KEY = 'efb3d.custom'

const LABEL: Partial<Record<RatingKey, string>> = {
  accuracy: 'Accuracy', throwPower: 'Throw power', awareness: 'Awareness', vision: 'Vision', speed: 'Speed',
  acceleration: 'Acceleration', agility: 'Agility', stamina: 'Stamina', runPower: 'Run power', catching: 'Catching',
  strength: 'Strength', routeRunning: 'Route running', runBlock: 'Run block', passBlock: 'Pass block',
  tackling: 'Tackling', coverage: 'Coverage', passRush: 'Pass rush', press: 'Press',
}

export function loadCustom(pos: Pos): CustomPlayer {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, CustomPlayer>
    const c = all[pos]
    if (c && c.pos === pos && c.ratings) return { ...newCustom(pos), ...c, ratings: { ...newCustom(pos).ratings, ...c.ratings } }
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

export function CharacterCreator({ pos, label, onDone }: { pos: Pos; label: string; onDone: (saved: boolean) => void }) {
  const [c, setC] = useState<CustomPlayer>(() => loadCustom(pos))
  const keys = CREATOR_RATINGS[pos] ?? []
  const base = creatorBase(pos)
  const spent = pointsSpent(c)
  const left = CREATOR_POINTS - spent
  const size = CREATOR_SIZE[pos] ?? { h: 74, w: 230 }
  const dw = c.weightLb - size.w

  /** Set a rating, or as close to it as the points left allow. */
  const setRating = (k: RatingKey, want: number) => {
    setC((cur) => {
      const now = cur.ratings[k] ?? base[k]
      const others = pointsSpent({ ...cur, ratings: { ...cur.ratings, [k]: base[k] } })
      let v = Math.max(base[k], Math.min(99, want))
      while (v > now && v > base[k] && others + raiseCost(base[k], v) > CREATOR_POINTS) v--
      return { ...cur, ratings: { ...cur.ratings, [k]: v } }
    })
  }
  const reset = () => setC((cur) => ({ ...newCustom(pos), name: cur.name, num: cur.num }))
  const save = () => {
    saveCustom({ ...c, name: c.name.trim() || 'Rookie' })
    onDone(true)
  }

  return (
    <div className="screen menu creator-wrap">
      <div className="menu-card creator">
        <div className="cr-head">
          <div className="cr-badge">
            <span className="cr-num">{c.num}</span>
            <span className="cr-pos">{pos}</span>
          </div>
          <div className="cr-id">
            <h2>Create a {label.toLowerCase()}</h2>
            <div className="cr-row">
              <input className="cr-name" value={c.name} maxLength={24} onChange={(e) => setC({ ...c, name: e.target.value })} aria-label="Name" />
              <label className="cr-small">
                #
                <input type="number" min={0} max={99} value={c.num} onChange={(e) => setC({ ...c, num: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })} aria-label="Number" />
              </label>
            </div>
          </div>
          <div className="cr-ovr">
            <b>{creatorOverall(pos, c.ratings)}</b>
            <small>OVR</small>
          </div>
        </div>

        <div className="cr-size">
          <label>
            <span>Height <b>{feetIn(c.heightIn)}</b></span>
            <input type="range" min={size.h - SIZE_RANGE.h} max={size.h + SIZE_RANGE.h} value={c.heightIn} onChange={(e) => setC({ ...c, heightIn: Number(e.target.value) })} />
            <small>Taller: higher hands, longer reach, higher view.</small>
          </label>
          <label>
            <span>Weight <b>{c.weightLb} lb</b></span>
            <input type="range" min={size.w - SIZE_RANGE.w} max={size.w + SIZE_RANGE.w} step={5} value={c.weightLb} onChange={(e) => setC({ ...c, weightLb: Number(e.target.value) })} />
            <small>{dw === 0 ? 'Typical for the position.' : `${dw > 0 ? '+' : ''}${Math.round(dw / 6)} strength, ${dw > 0 ? '' : '+'}${-Math.round(dw / 10)} speed`}</small>
          </label>
        </div>

        <div className={'cr-points' + (left === 0 ? ' out' : '')}>
          <span>Skill points</span>
          <div className="cr-bar"><i style={{ width: `${(left / CREATOR_POINTS) * 100}%` }} /></div>
          <b>{left}</b>
          <small>/ {CREATOR_POINTS} · 2 per point above 80, 3 above 90</small>
        </div>

        <div className="cr-ratings">
          {keys.map((k) => {
            const v = c.ratings[k] ?? base[k]
            const next = v >= 99 ? null : raiseCost(v, v + 1)
            return (
              <div key={k} className="cr-rating">
                <span className="cr-label">{LABEL[k] ?? k}</span>
                <button className="cr-step" onClick={() => setRating(k, v - 1)} disabled={v <= base[k]} aria-label={`Lower ${k}`}>−</button>
                <input type="range" min={base[k]} max={99} value={v} onChange={(e) => setRating(k, Number(e.target.value))} />
                <button className="cr-step" onClick={() => setRating(k, v + 1)} disabled={next === null || next > left} aria-label={`Raise ${k}`}>+</button>
                <b className={'cr-val' + (v >= 90 ? ' elite' : v >= 80 ? ' good' : '')}>{v}</b>
                <small className="cr-cost">{next === null ? 'max' : `+1: ${next}`}</small>
              </div>
            )
          })}
        </div>

        <div className="pick-foot">
          <button className="btn" onClick={() => onDone(false)}>Cancel</button>
          <button className="btn" onClick={reset}>Reset points</button>
          <button className="btn primary" onClick={save}>Save player</button>
        </div>
      </div>
    </div>
  )
}
