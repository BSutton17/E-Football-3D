// Playwright driver for M1 screenshots: menu, settings, free roam (standing + running), touch layout.
export async function run(page, { name, shot, wait }) {
  await wait(800)
  if (name === 'portrait') {
    await shot('menu')
    return
  }
  await shot('menu')
  await page.getByText('Settings', { exact: true }).click()
  await wait(300)
  await shot('settings')
  await page.getByText('← Back').click()
  await page.getByText('Free Roam').click()
  await wait(3000)
  await shot('free')
  if (name === 'desktop') {
    await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('KeyW')
    await wait(2200)
    await shot('free-running')
    await page.keyboard.up('KeyW')
    await page.keyboard.up('ShiftLeft')
  }
}
