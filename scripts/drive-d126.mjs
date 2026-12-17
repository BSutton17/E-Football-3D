// D126: the playbook editor: drag a defender to a new spot, put a man defender on a chosen receiver.
export async function run(page, { shot, wait }) {
  await wait(800)
  await page.locator('.de-call', { hasText: 'Cover 1' }).first().click()
  await wait(300)
  // Drag the Mike linebacker 6 yd to his left and 3 yd deeper.
  const svg = await page.locator('.de-svg').boundingBox()
  const mike = page.locator('.de-player').filter({ hasText: /^M$/ }).first()
  const b = await mike.boundingBox()
  const yd = svg.width / 54
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx - 6 * yd, cy - 3 * yd, { steps: 8 })
  await page.mouse.up()
  await wait(300)
  await shot('pb-moved')
  // Left corner: man on the right slot (tap the chip), then on the back (tap the dot).
  await page.locator('.de-player').filter({ hasText: /^C$/ }).first().click()
  await wait(200)
  const chip = page.locator('.de-zchip', { hasText: 'Right #2' })
  if (await chip.count()) await chip.click()
  await wait(300)
  await shot('pb-man-r2')
  console.log('stored', await page.evaluate(() => [localStorage.getItem('efb.defEdits.v1'), localStorage.getItem('efb.defAlign.v1')].join(' | ')))
}
