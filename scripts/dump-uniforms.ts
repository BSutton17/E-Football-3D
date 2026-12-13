// Writes every team's uniform sets as JSON (for comparing against the uniform sheets).
import { writeFileSync } from 'node:fs'
import { NFL_TEAMS } from '../sim/src/teams/nfl'
import { uniformsFor } from '../sim/src/teams/uniforms'
const out: Record<string, unknown> = {}
for (const t of NFL_TEAMS) out[t.abbr] = uniformsFor(t)
writeFileSync(process.argv[2] ?? 'uniforms.json', JSON.stringify(out, null, 1))
