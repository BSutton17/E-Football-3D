// D82 smoke test against a running server (npm run server): two clients create/join a room, start the
// game, send inputs for a few seconds, and count snapshots and bytes received.
import { io } from 'socket.io-client'
const URL = process.argv[2] ?? 'http://localhost:3001'
const call = (s, ev, msg) => new Promise((res) => s.emit(ev, msg, res))
const a = io(URL, { transports: ['websocket'] })
const b = io(URL, { transports: ['websocket'] })
const stats = { a: { snaps: 0, bytes: 0, full: 0 }, b: { snaps: 0, bytes: 0, full: 0 } }
for (const [k, s] of [['a', a], ['b', b]]) s.on('snap', (m) => { stats[k].snaps++; stats[k].bytes += JSON.stringify(m).length; if (m.full) stats[k].full++ })
const created = await call(a, 'create', { name: 'Ann', token: 'ta' })
console.log('created', created.code, 'seat', created.seat)
const joined = await call(b, 'join', { code: created.code, name: 'Bo', token: 'tb' })
console.log('joined seat', joined.seat, 'lobby seats', joined.lobby.seats.map((s) => `${s.name}:${s.team}:${s.offPos}/${s.defPos}`).join(' '))
console.log('start', await call(a, 'start', {}))
let seq = 0
const t0 = Date.now()
const timer = setInterval(() => { seq++; for (const s of [a, b]) s.emit('in', [[seq, { moveX: 0, moveZ: 1, lookYaw: 0, lookPitch: 0, hike: seq % 120 === 0 }]]) }, 1000 / 60)
await new Promise((r) => setTimeout(r, 6000))
clearInterval(timer)
const secs = (Date.now() - t0) / 1000
for (const k of ['a', 'b']) console.log(k, `snaps ${stats[k].snaps} (${(stats[k].snaps / secs).toFixed(1)}/s), full ${stats[k].full}, ${(stats[k].bytes / secs / 1024).toFixed(1)} KB/s JSON before compression`)
a.close(); b.close()
process.exit(0)
