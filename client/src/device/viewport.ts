// The page's real size, kept current (D117, the user: "Leaving the duo when in unfolded and joining back
// makes the screen smaller and collapse"). Coming back to Safari from another app (or unlocking), iOS can
// leave the layout viewport, which `position: fixed; inset: 0` and `height: 100%` follow, at a stale,
// smaller size until something makes it lay the page out again. So:
//   - the size the page should be (the visual viewport, what's really on screen) goes into CSS variables,
//     --app-w and --app-h, which the root and the game's full-screen layers use;
//   - when the page comes back (visible again, shown from the back-forward cache, focused, turned), it
//     is measured again a few times over the next second and a half (Safari settles in steps), scrolled
//     back to the top, and a resize event is sent so the 3D canvas measures itself again too.

export interface ViewSize {
  w: number
  h: number
}

/** The visible size: the visual viewport where there is one (Safari), else the window. */
export function viewSize(win: Pick<Window, 'innerWidth' | 'innerHeight' | 'visualViewport'> = window): ViewSize {
  const vv = win.visualViewport
  const w = Math.round(vv?.width || win.innerWidth)
  const h = Math.round(vv?.height || win.innerHeight)
  return { w, h }
}

/** Delays (ms) of the re-measures after the page comes back. */
export const SETTLE_MS = [0, 60, 250, 600, 1000, 1500]

let last = ''

function apply(): void {
  const { w, h } = viewSize()
  if (w <= 0 || h <= 0) return
  const key = `${w}x${h}`
  if (key === last) return
  last = key
  const st = document.documentElement.style
  st.setProperty('--app-w', `${w}px`)
  st.setProperty('--app-h', `${h}px`)
}

let timers: number[] = []

/** Measure again over the next moments; nudge the layout and the canvas to follow. */
function settle(): void {
  for (const t of timers) window.clearTimeout(t)
  timers = SETTLE_MS.map((ms) =>
    window.setTimeout(() => {
      const before = last
      apply()
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0)
      // Something changed (or this is the last check): let everything that measures on resize re-measure.
      if (last !== before || ms === SETTLE_MS[SETTLE_MS.length - 1]) window.dispatchEvent(new Event('resize'))
    }, ms),
  )
}

let started = false

/** Start keeping the size current (once, at startup). */
export function keepViewport(): void {
  if (started || typeof window === 'undefined') return
  started = true
  apply()
  const onResize = () => apply()
  window.addEventListener('resize', onResize)
  window.visualViewport?.addEventListener('resize', onResize)
  window.addEventListener('orientationchange', settle)
  window.addEventListener('pageshow', settle)
  window.addEventListener('focus', settle)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') settle()
  })
}
