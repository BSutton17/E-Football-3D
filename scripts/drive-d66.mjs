// D66: offense stances. A computer offense waiting on the snap (the human on defense): standing at first,
// each man down on his own between 1 and 3 s, then all set however long the snap takes.
export async function run(page, { shot, wait }) {
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play && !s.play.special && s.timer > 5 }, null, { timeout: 240000 })
  await wait(300)
  await shot('a-0s')
  await wait(1500)
  await shot('b-2s')
  await wait(2700)
  await shot('c-4s')
}
