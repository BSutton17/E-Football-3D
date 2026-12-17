// D128: the tracked dances, held at eight moments each from the front, for a side-by-side check with the
// videos (scripts/mocap/compare.py). OUT=dir (make it first); DANCES=0,1,2 for only some; TIMES=t0,step.
export async function run(page, { wait }) {
  await wait(3000)
  const vp = page.viewportSize()
  const only = (process.env.DANCES || '').split(',').filter(Boolean).map(Number)
  const [t0, step] = (process.env.TIMES || '0.3,0.9').split(',').map(Number)
  const n = await page.locator('.ds-dance').count()
  for (let di = 0; di < n; di++) {
    if (only.length && !only.includes(di)) continue
    await page.locator('.ds-dance').nth(di).click()
    for (let k = 0; k < 8; k++) {
      await page.evaluate((tt) => { window.__danceT = tt }, t0 + k * step)
      await wait(350)
      await page.screenshot({ path: `${process.env.OUT || 'shots/d128'}/${String(di).padStart(2, '0')}-${k}.png`, clip: { x: vp.width / 2 - 170, y: 40, width: 340, height: vp.height - 150 } })
    }
  }
}
