// The title screen: the stadium behind (MenuBackdrop), the game's name and the main choices on the left,
// and your next game on the right (the saved matchup and your two players), one click from kickoff.
import { NFL_BY_ID, creatorOverall } from '@efb/sim'
import { MenuBackdrop } from '../render/MenuBackdrop'
import { useTouch } from '../settings'
import { loadCustom } from './CharacterCreator'
import { starterAt, type GameSetup } from './PositionPicker'
import { TeamBadge } from './TeamSelect'

export interface MenuChoice {
  kind: 'game' | 'free' | 'now' | 'online'
}

const POS_NAME: Record<string, string> = {
  QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end',
  LB: 'Linebacker', CB: 'Cornerback', S: 'Safety', DE: 'Defensive end',
}

export type MenuExtra = 'stadiums' | 'playbook' | 'dances'

export function MainMenu({ onPlay, onSettings, onExtra, setup }: {
  onPlay: (c: MenuChoice) => void
  onSettings: () => void
  onExtra: (x: MenuExtra) => void
  setup: GameSetup
}) {
  const touch = useTouch()
  const standalone = typeof matchMedia !== 'undefined' && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  const mine = NFL_BY_ID[setup.mine]
  const opp = NFL_BY_ID[setup.opp]
  const home = setup.home ? mine : opp
  const away = setup.home ? opp : mine
  const player = (side: 'off' | 'def') => {
    const pos = side === 'off' ? setup.offPos : setup.defPos
    if (side === 'off' ? setup.createOff : setup.createDef) {
      const c = loadCustom(pos)
      return { pos, name: c.name, ovr: creatorOverall(pos, c.ratings), mine: true }
    }
    const p = starterAt(mine, pos)
    return { pos, name: p?.[0] ?? pos, ovr: p?.[2] ?? 0, mine: false }
  }
  return (
    <div className="screen title">
      {home && away && <MenuBackdrop home={home.id} away={away.id} />}
      <div className="title-shade" />
      <div className="title-grid">
        <div className="title-main">
          <div className="logo big">
            <span className="logo-e">E-FOOTBALL</span>
            <span className="logo-3d">3D</span>
          </div>
          <p className="tag">Pick your positions. Step into the helmet.</p>
          <div className="menu-buttons">
            <button className="btn primary" onClick={() => onPlay({ kind: 'game' })}>New Game</button>
            <button className="btn" onClick={() => onPlay({ kind: 'online' })}>Play Online</button>
            <button className="btn" onClick={() => onPlay({ kind: 'free' })}>Free Roam</button>
            <button className="btn" onClick={onSettings}>Settings</button>
            <div className="menu-extras">
              <button className="btn small" onClick={() => onExtra('stadiums')}>Stadiums</button>
              <button className="btn small" onClick={() => onExtra('playbook')}>Playbook</button>
              <button className="btn small" onClick={() => onExtra('dances')}>Dances</button>
            </div>
          </div>
          {touch && !standalone && <p className="hint">Tip: add this page to your Home Screen to play fullscreen.</p>}
        </div>
        {mine && opp && (
          <div className="next-game">
            <small className="ng-label">Next game</small>
            <div className="ng-match">
              <div className="ng-team">
                <TeamBadge t={away!} size={56} />
                <span>{away!.name}</span>
              </div>
              <b className="ng-at">@</b>
              <div className="ng-team">
                <TeamBadge t={home!} size={56} />
                <span>{home!.name}</span>
              </div>
            </div>
            <div className="ng-players">
              {(['off', 'def'] as const).map((side) => {
                const p = player(side)
                return (
                  <div key={side} className={'ng-player' + (p.mine ? ' mine' : '')}>
                    <small>{POS_NAME[p.pos] ?? p.pos}</small>
                    <span>{p.name}</span>
                    <b>{p.ovr}</b>
                  </div>
                )
              })}
            </div>
            <button className="btn primary" onClick={() => onPlay({ kind: 'now' })}>Kick off</button>
          </div>
        )}
      </div>
    </div>
  )
}
