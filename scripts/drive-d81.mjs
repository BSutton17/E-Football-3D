// D81: the player builder. From the team picker: Next, then Create… on the offense side; shoot it fresh,
// then after picking an archetype and a heavy body.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const phone = name !== 'desktop'
  const tap = (loc) => (phone ? loc.tap() : loc.click())
  await page.locator('button', { hasText: 'Next: positions' }).first().waitFor({ timeout: 60000 })
  await tap(page.locator('button', { hasText: 'Next: positions' }).first())
  await wait(500)
  await tap(page.locator('.who-create').first())
  await page.locator('.builder').waitFor({ timeout: 10000 })
  await wait(400)
  await shot('fresh')
  await tap(page.locator('.bd-arch-btn').nth(1))
  await wait(300)
  const w = page.locator('.bd-size-track input').nth(1)
  await w.evaluate((el) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    set.call(el, el.max)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await wait(300)
  await shot('archetype-heavy')
  console.log('ovr', await page.locator('.bd-ovr b').textContent(), 'effects', await page.locator('.bd-effects').textContent())
}
