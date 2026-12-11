// Checks that headless Chromium can render WebGL on this machine, at the two window sizes the
// project screenshots at (desktop 1280x720, phone landscape 844x390 with touch).
// Usage: node scripts/webgl-smoke.mjs <outDir>
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const outDir = process.argv[2] ?? 'test-results'
mkdirSync(outDir, { recursive: true })

const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#000">
<canvas id="c" style="width:100vw;height:100vh;display:block"></canvas>
<script>
  const c = document.getElementById('c')
  c.width = innerWidth; c.height = innerHeight
  const gl = c.getContext('webgl2') || c.getContext('webgl')
  let result = 'no-webgl'
  if (gl) {
    gl.clearColor(0.2, 0.6, 0.2, 1); gl.clear(gl.COLOR_BUFFER_BIT)
    const px = new Uint8Array(4); gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    result = JSON.stringify({ pixel: Array.from(px),
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      touch: navigator.maxTouchPoints > 0, ontouch: "ontouchstart" in window, coarse: matchMedia("(pointer: coarse)").matches, hoverNone: matchMedia("(hover: none)").matches, w: innerWidth, h: innerHeight })
  }
  document.title = result
</script></body></html>`

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
for (const [name, opts] of [
  ['desktop', { viewport: { width: 1280, height: 720 } }],
  ['phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
]) {
  const ctx = await browser.newContext(opts)
  const p = await ctx.newPage()
  await p.setContent(page)
  console.log(name, await p.title())
  await p.screenshot({ path: join(outDir, `smoke-${name}.png`) })
  await ctx.close()
}
await browser.close()
