// D127: every dance at six moments, front view, cropped to the dancer.
// OUT=dir for the frames (make it first); DANCES=0,3,5 for only some.
export async function run(page, { wait }) {
  await wait(2500)
  const names = await page.locator('.ds-dance').allInnerTexts()
  const vp = page.viewportSize()
  const only = (process.env.DANCES || "").split(",").filter(Boolean).map(Number)
  for (const [di, name] of names.entries()) {
    if (only.length && !only.includes(di)) continue
    await page.locator('.ds-dance').nth(di).click()
    for (let k = 0; k < 8; k++) {
      const t = 0.15 + k * 0.85
      await page.evaluate((tt) => { window.__danceT = tt }, t)
      await wait(450)
      await page.screenshot({ path: `${process.env.OUT || 'shots/d127'}/${String(di).padStart(2, '0')}-${k}.png`, clip: { x: vp.width / 2 - 170, y: 40, width: 340, height: vp.height - 150 } })
    }
  }
}
