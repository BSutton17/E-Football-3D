// D125: on a phone, what each tap sends. Pointer events are fired in the page (a CDP touch takes ~0.8 s in
// headless Chromium, longer than a tap). A tap on open screen sends a click marked noCall; a near miss by a
// button sends nothing; JUMP and BALL CAM send no click; the action button calls only when it says CALL.
export async function run(page, { name, shot, wait }) {
  if (name !== 'phone') return
  await page.waitForFunction(() => !!document.querySelector('[data-touch=jump]') && !!document.querySelector('[data-touch=freeLook]') && document.querySelector('[data-touch=action]')?.textContent === 'CALL', null, { timeout: 300000 })
  const out = await page.evaluate(() => {
    const i = window.__input
    const clicks = []
    const o = i.click.bind(i)
    i.click = (n = false) => { clicks.push(n ? 'click(noCall)' : 'click'); o(n) }
    let pid = 50
    const tap = (x, y) => {
      const el = document.elementFromPoint(x, y)
      const ev = (t) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, pointerId: pid, pointerType: 'touch', isPrimary: true }))
      ev('pointerdown'); ev('pointerup'); pid++
      return el.className
    }
    const res = []
    const rec = (what, el) => res.push([what, el, clicks.splice(0)])
    rec('open-screen tap', tap(560, 140))
    for (const id of ['jump', 'freeLook']) {
      const b = document.querySelector(`[data-touch=${id}]`).getBoundingClientRect()
      rec('near-miss ' + id, tap(b.left + b.width / 2, b.top - 14))
      rec('press ' + id, tap(b.left + b.width / 2, b.top + b.height / 2))
    }
    const a = document.querySelector('[data-touch=action]')
    const label = a.textContent
    const r = a.getBoundingClientRect()
    rec('action button (' + label + ')', tap(r.left + r.width / 2, r.top + r.height / 2))
    i.click = o
    return res
  })
  for (const r of out) console.log(JSON.stringify(r))
  await shot('taps')
}
