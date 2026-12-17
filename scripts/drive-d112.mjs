// D112: the settings screen's phone assists, with the new "Steer before the catch" toggle.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.getByText('Settings', { exact: false }).first().click()
  await wait(600)
  await page.locator('.tab', { hasText: /gameplay/i }).click()
  await wait(300)
  const t = page.getByText('Steer before the catch')
  await t.scrollIntoViewIfNeeded()
  await wait(300)
  console.log('FOUND', await t.count())
  await shot('settings-assists')
}
