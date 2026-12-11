// M4 screenshots: the opening kickoff (broadcast camera), its return, then a short game to the final box score.
export async function run(page, { shot, wait }) {
  const role = process.env.ROLE ?? 'kick'
  if (role === 'kick') {
    await wait(1800)
    await shot('kickoff-presnap')
    await wait(2200)
    await shot('kickoff-air')
    await wait(2600)
    await shot('kickoff-return')
    return
  }
  if (role === 'final') {
    await page.waitForSelector('table.box', { timeout: 240000 })
    await wait(500)
    await shot('final')
  }
}
