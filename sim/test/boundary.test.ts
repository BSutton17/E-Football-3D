// The one important rule (docs/ARCHITECTURE.md): sim/ knows nothing about rendering, input devices or
// the client, and never uses Math.random. This test fails the build if that rule is broken.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

function filesUnder(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...filesUnder(p))
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(p)
  }
  return out
}

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src')
const FORBIDDEN_IMPORTS = [/from\s+['"]three/, /from\s+['"]react/, /from\s+['"]@react-three/, /client\//, /from\s+['"]@efb\/client/]

describe('sim boundary', () => {
  const files = filesUnder(SRC)

  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  for (const f of files) {
    it(`${f.slice(SRC.length + 1)} has no rendering/client imports and no Math.random`, () => {
      const text = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '') // block comments
        .replace(/^\s*\/\/.*$/gm, '') // whole-line comments
        .replace(/\s\/\/.*$/gm, '') // trailing comments
      for (const re of FORBIDDEN_IMPORTS) expect(text, `matches ${re}`).not.toMatch(re)
      expect(text).not.toMatch(/Math\.random/)
      expect(text).not.toMatch(/\b(window|document|navigator|localStorage)\./)
    })
  }
})
