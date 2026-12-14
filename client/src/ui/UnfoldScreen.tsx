// iPhone Duo (D100): folded, the game asks you to unfold. It covers everything (the game behind it is
// paused by GameScreen) and goes away by itself when the phone opens. If detection guesses wrong, "Play
// anyway" turns the iPhone Duo setting off (Settings → Device brings it back), and the numbers it used are
// shown small so a wrong guess can be reported (D101).
import { updateSettings, useSettings } from '../settings'
import { deviceSummary, useFoldState } from '../device/foldable'

export function UnfoldScreen() {
  const s = useSettings()
  const fold = useFoldState(s.foldable)
  if (!fold.duo || fold.unfolded) return null
  return (
    <div className="unfold" role="alertdialog" aria-live="assertive">
      <div className="unfold-phone"><span /><span /></div>
      <p>Please enter unfolded mode</p>
      <small>E-Football 3D plays on your iPhone Duo's big inner screen. Unfold your phone to play; the game waits for you.</small>
      <button className="unfold-anyway" onClick={() => updateSettings({ foldable: 'off' })}>It's unfolded: play anyway</button>
      <code className="unfold-info">{deviceSummary()}</code>
    </div>
  )
}
