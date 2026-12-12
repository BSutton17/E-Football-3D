// D84: the uniform picker. Opens the pick screen, goes to the uniforms step, shoots, picks a set, shoots.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await page.evaluate(() => localStorage.setItem('efb3d.setup', JSON.stringify({ mine: 'CIN', opp: 'DAL', home: true, offPos: 'WR', defPos: 'CB' })))
  await page.reload()
  await page.getByText('Next: uniforms').click()
  await wait(800)
  await shot('uniforms')
  // White Bengal for the Bengals: the note should warn against the Cowboys' white road set? (Dallas defaults to navy.)
  await page.locator('.uni-row').first().locator('.uni').last().click()
  await wait(300)
  await shot('picked')
  console.log('note:', await page.locator('.uni-note').textContent())
}
