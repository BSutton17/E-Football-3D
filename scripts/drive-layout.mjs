// Settings → Arrange phone buttons: drag ACTION and SPRINT, then check a game uses the new spots.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Display' }).click()
  await page.locator('[data-arrange]').click()
  await wait(300)
  await shot('layout-default')
  const vp = page.viewportSize()
  const dragTo = async (cls, fx, fy) => {
    const b = await page.locator(`[data-layout="${cls}"]`).boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(vp.width * fx, vp.height * fy, { steps: 8 })
    await page.mouse.up()
  }
  await dragTo('b-action', 0.62, 0.62)
  await dragTo('b-sprint', 0.9, 0.3)
  await wait(200)
  await shot('layout-moved')
  const saved = await page.evaluate(() => localStorage.getItem('efb3d.settings.v1'))
  console.log('SAVED', saved && JSON.parse(saved).touchLayout && JSON.stringify(JSON.parse(saved).touchLayout))
  await page.getByRole('button', { name: 'Done' }).click()
  await page.goto(page.url().split('?')[0] + '?start=game&off=WR&def=CB&dev=1&seed=4')
  await page.waitForFunction(() => window.__runner?.state?.phase === 'live', null, { timeout: 150000 })
  await wait(800)
  await shot('layout-ingame')
}
