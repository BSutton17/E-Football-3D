// D94: on a phone, the QB's power bar takes touches (it sat under the touch layer). Call a pass, then
// tap low and high on the track and read the number.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.waitForSelector('.pcard', { timeout: 90000 })
  // A pass play (the power bar only shows for passes).
  const cards = page.locator('.pc-three .pcard')
  const n = await cards.count()
  let picked = false
  for (let i = 0; i < n; i++) {
    const kind = (await cards.nth(i).locator('.pc-kind').innerText()).toUpperCase()
    if (kind.includes('PASS')) { await cards.nth(i).click(); picked = true; break }
  }
  if (!picked) { console.log('no pass card'); return }
  await page.waitForSelector('.powerbar', { timeout: 30000 })
  await wait(500)
  await shot('before')
  const box = await page.locator('.pb-track').boundingBox()
  const topEl = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [box.x + box.width / 2, box.y + box.height * 0.8])
  console.log('element under the track:', topEl)
  const read = async () => Number(await page.locator('.powerbar b').innerText())
  console.log('power before', await read())
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.8)
  await wait(300)
  console.log('power after low tap', await read())
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.1)
  await wait(300)
  console.log('power after high tap', await read())
  await shot('after')
}
