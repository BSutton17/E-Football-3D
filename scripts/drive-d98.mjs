// D98: the play-call cards show their art (width of the art box logged), the QB's power bar on the far
// left takes taps, and with HIDE=1 (setting "Throw power bar" off) it isn't there at all.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  if (process.env.HIDE) {
    await page.evaluate(() => {
      const k = 'efb3d.settings.v1'
      const s = JSON.parse(localStorage.getItem(k) ?? '{}')
      localStorage.setItem(k, JSON.stringify({ ...s, powerBar: false }))
    })
    await page.reload()
  }
  await page.waitForSelector('.pcard', { timeout: 90000 })
  await wait(600)
  console.log(name, 'card art sizes', await page.$$eval('.pc-three .pcard-art', (a) => a.map((e) => `${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`)))
  await shot('call')
  const cards = page.locator('.pc-three .pcard')
  const n = await cards.count()
  let picked = false
  for (let i = 0; i < n; i++) {
    const kind = (await cards.nth(i).locator('.pc-kind').innerText()).toUpperCase()
    if (kind.includes('PASS')) { await cards.nth(i).click(); picked = true; break }
  }
  if (!picked) { console.log('no pass card'); return }
  await page.waitForFunction(() => window.__runner?.state.phase === 'presnap', null, { timeout: 30000 })
  await wait(1200)
  if (process.env.HIDE) {
    console.log(name, 'power bars on screen:', await page.locator('.powerbar').count())
    await shot('hidden')
    return
  }
  const box = await page.locator('.pb-track').boundingBox()
  console.log(name, 'track at', Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height))
  await shot('presnap')
  const read = async () => Number(await page.locator('.powerbar b').innerText())
  const tap = async (f) => {
    const x = box.x + box.width / 2, y = box.y + box.height * f
    console.log(name, 'element under', f, await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [x, y]))
    if (name === 'desktop') await page.mouse.click(x, y)
    else await page.touchscreen.tap(x, y)
    await wait(300)
    return read()
  }
  console.log(name, 'power', await read(), '→ low tap', await tap(0.8), '→ high tap', await tap(0.1))
}
