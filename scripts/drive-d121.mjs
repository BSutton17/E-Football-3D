// D121: the defensive playbook editor. Open it, pick Cover 3, drag a zone, change a job.
export async function run(page, { shot, wait }) {
  await wait(800)
  await shot('pb-open')
  const call = page.locator('.de-call', { hasText: 'Cover 3' }).first()
  if (await call.count()) await call.click()
  await wait(300)
  const z = page.locator('.de-zone').first()
  const b = await z.boundingBox()
  if (b) {
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 60, cy + 40, { steps: 6 })
    await page.mouse.up()
  }
  await wait(300)
  await shot('pb-dragged')
  const rush = page.locator('.de-job', { hasText: /Blitz|Rush/ }).first()
  if (await rush.count()) await rush.click()
  await wait(300)
  await shot('pb-blitz')
  console.log('stored', await page.evaluate(() => localStorage.getItem('efb.defEdits.v1')))
}
