// Renders client/public/icon.svg to the PNG sizes the web manifest and iOS home screen need.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const svg = readFileSync('client/public/icon.svg', 'utf8')
const browser = await chromium.launch()
for (const size of [180, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
  await page.screenshot({ path: `client/public/icon-${size}.png`, omitBackground: true })
  await page.close()
}
await browser.close()
