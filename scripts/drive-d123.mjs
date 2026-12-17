// D123: the dance studio. A few dances, solo and with the crew.
export async function run(page, { shot, wait }) {
  await wait(2500)
  await shot('ds-first')
  for (const [name, crew] of [['Griddy', false], ['Floss', true], ['The Worm', false], ['Take the L', true]]) {
    const b = page.locator('.ds-dance', { hasText: name }).first()
    if (await b.count()) await b.click()
    const on = await page.locator('.sv-views .btn', { hasText: 'With the crew' }).count()
    if (!!on !== crew) await page.locator('.sv-views .btn').nth(2).click()
    await wait(1600)
    await shot('ds-' + name.replace(/\s/g, ''))
  }
}
