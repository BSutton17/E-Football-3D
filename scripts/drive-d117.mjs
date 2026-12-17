// D117: leave and come back. The page is shrunk (as a stale viewport would be), restored, and told it is
// visible again; then the game's canvas, root and overlay must fill the screen. Logs the sizes.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForFunction(() => window.__runner?.state?.phase === 'presnap', null, { timeout: 240000, polling: 100 })
  const full = page.viewportSize()
  const sizes = () => page.evaluate(() => {
    const r = (el) => { const b = el?.getBoundingClientRect(); return b ? `${Math.round(b.width)}x${Math.round(b.height)}` : 'none' }
    return { win: `${innerWidth}x${innerHeight}`, root: r(document.getElementById('root')), play: r(document.querySelector('.play')), canvas: r(document.querySelector('.play canvas')), vars: getComputedStyle(document.documentElement).getPropertyValue('--app-h') }
  })
  console.log('BEFORE', JSON.stringify(await sizes()))
  await page.setViewportSize({ width: Math.round(full.width * 0.6), height: Math.round(full.height * 0.6) })
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await wait(400)
  console.log('SHRUNK', JSON.stringify(await sizes()))
  await page.setViewportSize(full)
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow')) })
  await wait(1800)
  console.log('BACK', JSON.stringify(await sizes()))
  await shot('back')
}
