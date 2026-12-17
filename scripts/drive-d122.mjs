// D122: the stadium viewer. A few teams and camera spots.
export async function run(page, { shot, wait }) {
  await wait(2500)
  await shot('sv-first')
  for (const [abbr, view] of [['DAL', 'Overhead'], ['GB', 'Field level'], ['CHI', 'Sideline'], ['NO', 'Overhead'], ['MIA', 'End zone'], ['SEA', 'Upper deck']]) {
    await page.locator('.sv-team', { hasText: abbr }).first().click()
    await wait(400)
    await page.locator('.sv-views .btn', { hasText: view }).first().click()
    await wait(2500)
    await shot('sv-' + abbr)
  }
}
