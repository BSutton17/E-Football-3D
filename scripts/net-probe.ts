// D82 probe: one client creates a room alone, starts, follows the state, and sends a call and a hike.
import { io } from 'socket.io-client'
import { applyPatch, callingSide, type GameState } from '@efb/sim'
const URL = process.argv[2] ?? 'http://localhost:3001'
const call = (s: any, ev: string, msg: unknown) => new Promise<any>((res) => s.emit(ev, msg, res))
const a = io(URL, { transports: ['websocket'] })
let g: GameState | null = null
a.on('snap', (m: any) => { if (m.full) g = structuredClone(m.full); else if (g && m.patch) applyPatch(g as any, m.patch) })
const c = await call(a, 'create', { name: 'Ann', token: 'probe' + Date.now() })
console.log('pick', await call(a, 'pick', { team: 0, offPos: 'QB', defPos: 'LB' }))
console.log('start', await call(a, 'start', {}))
let seq = 0, sentCall = false, t0 = Date.now(), last = ''
const timer = setInterval(() => {
  seq++
  const st = g as GameState | null
  const hike = !!st && st.phase === 'presnap' && seq % 30 === 0
  a.emit('in', [[seq, { moveX: 0, moveZ: 0, lookYaw: 0, lookPitch: 0, hike, ready: hike }]])
}, 1000 / 60)
while (Date.now() - t0 < 40000) {
  await new Promise((r) => setTimeout(r, 200))
  const st = g as GameState | null
  if (!st) continue
  st.viewSeat = c.seat
  const k = `${st.phase} ${st.awaitingCall} side=${callingSide(st, c.seat)}`
  if (k !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1), k, 'humans', JSON.stringify(st.humans.map((h) => [h.seat, h.team, h.callsOffense, h.callsDefense])), 'poss', st.sit.possession); last = k }
  const side = callingSide(st, c.seat)
  if (side && !sentCall) {
    sentCall = true
    const id = side === 'offense' ? st.offers.offense[0] : st.offers.defense[0]
    console.log('send call', side, id, '->', await call(a, 'cmd', { kind: 'call', side, id, mirror: 1 }))
  }
  if (!side) sentCall = false
}
clearInterval(timer); a.close(); process.exit(0)
