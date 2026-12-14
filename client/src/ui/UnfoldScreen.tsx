// iPhone Duo (D100): folded, the game asks you to unfold. It covers everything (the game behind it is
// paused by GameScreen) and goes away by itself when the phone opens.
import { useSettings } from '../settings'
import { useFoldState } from '../device/foldable'

export function UnfoldScreen() {
  const s = useSettings()
  const fold = useFoldState(s.foldable)
  if (!fold.duo || fold.unfolded) return null
  return (
    <div className="unfold" role="alertdialog" aria-live="assertive">
      <div className="unfold-phone"><span /><span /></div>
      <p>Please enter unfolded mode</p>
      <small>E-Football 3D plays on your iPhone Duo's big inner screen. Unfold your phone to play; the game waits for you.</small>
    </div>
  )
}
