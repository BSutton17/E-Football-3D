import { isTouchDevice } from '../settings'

export interface MenuChoice {
  kind: 'game' | 'free'
}

export function MainMenu({ onPlay, onSettings, gameReady }: {
  onPlay: (c: MenuChoice) => void
  onSettings: () => void
  gameReady: boolean
}) {
  const touch = isTouchDevice()
  const standalone = typeof matchMedia !== 'undefined' && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  return (
    <div className="screen menu">
      <div className="menu-card">
        <div className="logo">
          <span className="logo-e">E-FOOTBALL</span>
          <span className="logo-3d">3D</span>
        </div>
        <p className="tag">Pick your positions. Step into the helmet.</p>
        <div className="menu-buttons">
          <button className="btn primary" disabled={!gameReady} onClick={() => onPlay({ kind: 'game' })}>
            Quick Game {gameReady ? '' : '(coming soon)'}
          </button>
          <button className="btn" onClick={() => onPlay({ kind: 'free' })}>Free Roam</button>
          <button className="btn" onClick={onSettings}>Settings</button>
        </div>
        {touch && !standalone && (
          <p className="hint">Tip: add this page to your Home Screen to play fullscreen.</p>
        )}
      </div>
    </div>
  )
}
