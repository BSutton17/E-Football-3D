import { it } from 'vitest'
import { runPlays } from './lab'
import { PLAY_BY_ID } from '../src/plays/playbook'
it('by source', () => {
  const agg: Record<string, { n: number; sack: number; inc: number; yds: number }> = {}
  for (const seed of [1, 2, 3, 4]) {
    const { rows } = runPlays(seed, 200)
    for (const r of rows as any[]) {
      const p = PLAY_BY_ID[r.off]
      if (!p || p.kind === 'run') continue
      const k = (p.source ?? 'core') + ':' + (p.tags.includes('deep') ? 'deep' : p.tags.includes('quick') ? 'quick' : 'mid')
      const a = (agg[k] ??= { n: 0, sack: 0, inc: 0, yds: 0 })
      a.n++; a.yds += r.yards
      if (r.result === 'sack') a.sack++
      if (r.result === 'incomplete') a.inc++
    }
  }
  for (const [k, a] of Object.entries(agg)) console.log(k, a.n, 'sack%', (100 * a.sack / a.n).toFixed(1), 'inc%', (100 * a.inc / a.n).toFixed(1), 'ypp', (a.yds / a.n).toFixed(1))
}, 120000)
