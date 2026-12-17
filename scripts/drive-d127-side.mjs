// D127: side views of a few dances, then the crew, as the user sees them.
export async function run(page, { shot, wait }) {
  await wait(2500)
  const vp = page.viewportSize()
  if (vp.width > 1000) {
    await page.mouse.move(vp.width / 2, vp.height / 2)
    await page.mouse.down()
    await page.mouse.move(vp.width / 2 + 160, vp.height / 2, { steps: 12 })
    await page.mouse.up()
    await wait(800)
    for (const di of (process.env.DANCES || "10,16,1").split(",").map(Number)) {
      await page.locator('.ds-dance').nth(di).click()
      for (let k = 0; k < 8; k++) {
        await page.evaluate((tt) => { window.__danceT = tt }, 0.15 + k * 0.85)
        await wait(450)
        await page.screenshot({ path: `${process.env.OUT || 'shots/d127'}/side${String(di).padStart(2, '0')}-${k}.png`, clip: { x: vp.width / 2 - 220, y: 40, width: 440, height: vp.height - 150 } })
      }
    }
    await page.evaluate(() => { window.__danceT = undefined })
  }
  await page.locator('.ds-dance', { hasText: 'Orange Justice' }).first().click()
  await page.locator('.sv-views .btn').nth(2).click()
  await wait(1500)
  await shot('crew-oj')
  await page.locator('.ds-dance', { hasText: 'Hit It' }).first().click()
  await wait(1300)
  await shot('crew-hitit')
}
