// The online server (D82): Socket.io rooms with 4-letter codes, each running the same sim the browser
// runs offline, authoritatively, at 60 Hz. Clients send their inputs and commands; the server sends
// snapshots about 30 times a second (a full state to anyone joining, then only what changed).
//
//   npm run server            (PORT defaults to 3001)
//
// All the game rules live in Room (sim/src/net/room.ts); this file is only the wiring.
import { createServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import { DT, makeCode, Room, type Command, type PlayerInput, type Pos, type TeamId } from '@efb/sim'

const PORT = Number(process.env.PORT) || 3001
/** Snapshots go out every this many sim ticks (2 = 30 Hz). */
const SNAP_EVERY = 2
/** An empty room is closed after this long (ms). */
const EMPTY_TTL = 2 * 60 * 1000

const http = createServer((req, res) => {
  // A plain answer for health checks (and to show the server is up in a browser). Browsers in a lobby
  // or a game hit /ping every 10 minutes: on a Heroku eco dyno that HTTP request is what keeps it awake.
  res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
  res.end(req.url?.startsWith('/ping') ? 'pong\n' : `E-Football-3D server: ${rooms.size} room(s)\n`)
})
const io = new Server(http, {
  cors: { origin: '*' },
  perMessageDeflate: { threshold: 512 },
  pingInterval: 10000,
  pingTimeout: 8000,
})

interface Live {
  room: Room
  /** Socket id → seat. */
  sockets: Map<string, number>
  /** Sockets that need a full snapshot next. */
  needFull: Set<string>
  acc: number
  ticks: number
  emptySince: number
}
const rooms = new Map<string, Live>()

function newCode(): string {
  for (let i = 0; i < 100; i++) {
    const c = makeCode(Math.random)
    if (!rooms.has(c)) return c
  }
  throw new Error('no free room code')
}

function sendLobby(live: Live): void {
  io.to(live.room.code).emit('lobby', live.room.lobby())
}

io.on('connection', (socket: Socket) => {
  let live: Live | null = null
  let seat = -1

  const enter = (l: Live, s: number) => {
    live = l
    seat = s
    l.sockets.set(socket.id, s)
    l.emptySince = 0
    void socket.join(l.room.code)
    if (l.room.started) {
      l.needFull.add(socket.id)
      socket.emit('started', { seat: s })
    }
    sendLobby(l)
  }

  socket.on('create', (msg: { name?: string; token?: string }, cb?: (r: unknown) => void) => {
    if (live) return cb?.({ error: 'Already in a room.' })
    const code = newCode()
    const l: Live = { room: new Room(code), sockets: new Map(), needFull: new Set(), acc: 0, ticks: 0, emptySince: 0 }
    rooms.set(code, l)
    const r = l.room.join(String(msg?.name ?? ''), String(msg?.token ?? socket.id))
    if ('error' in r) return cb?.(r)
    cb?.({ code, seat: r.seat, token: r.token, lobby: l.room.lobby() })
    enter(l, r.seat)
  })

  socket.on('join', (msg: { code?: string; name?: string; token?: string; rejoin?: string }, cb?: (r: unknown) => void) => {
    if (live) return cb?.({ error: 'Already in a room.' })
    const code = String(msg?.code ?? '').toUpperCase().trim()
    const l = rooms.get(code)
    if (!l) return cb?.({ error: `No room ${code}.` })
    const r = l.room.join(String(msg?.name ?? ''), String(msg?.token ?? socket.id), msg?.rejoin ? String(msg.rejoin) : undefined)
    if ('error' in r) return cb?.(r)
    cb?.({ code, seat: r.seat, token: r.token, lobby: l.room.lobby() })
    enter(l, r.seat)
  })

  socket.on('pick', (msg: { team: TeamId; offPos: Pos; defPos: Pos; custom?: unknown }, cb?: (ok: boolean) => void) => {
    if (!live) return cb?.(false)
    const custom = Array.isArray(msg?.custom) ? (msg.custom as never[]) : undefined
    const ok = live.room.pick(seat, Number(msg?.team) as TeamId, msg?.offPos, msg?.defPos, custom)
    cb?.(ok)
    if (ok) sendLobby(live)
  })

  socket.on('settings', (msg: { home: string; away: string; quarterMinutes: number; uniforms?: [string, string] }, cb?: (ok: boolean) => void) => {
    if (!live) return cb?.(false)
    const uni = Array.isArray(msg?.uniforms) ? ([String(msg.uniforms[0] ?? ''), String(msg.uniforms[1] ?? '')] as [string, string]) : undefined
    const ok = live.room.settings(seat, String(msg?.home), String(msg?.away), Number(msg?.quarterMinutes), uni)
    cb?.(ok)
    if (ok) sendLobby(live)
  })

  socket.on('start', (_msg: unknown, cb?: (ok: boolean) => void) => {
    if (!live) return cb?.(false)
    const l: Live = live
    const ok = l.room.start(seat, (Math.random() * 2 ** 31) | 0)
    cb?.(ok)
    if (!ok) return
    for (const [id, s] of l.sockets) {
      l.needFull.add(id)
      io.to(id).emit('started', { seat: s })
    }
    sendLobby(l)
  })

  // Inputs come in small batches: [[seq, input], ...].
  socket.on('in', (batch: [number, PlayerInput][]) => {
    if (!live || !Array.isArray(batch)) return
    for (const item of batch.slice(-12)) if (Array.isArray(item)) live.room.input(seat, Number(item[0]), item[1] ?? {})
  })

  socket.on('cmd', (c: Command, cb?: (ok: boolean) => void) => {
    if (!live || !c || typeof c !== 'object') return cb?.(false)
    // Run the command first: `cb?.(f())` skips f() entirely when the client sent no callback.
    const ok = live.room.command(seat, c)
    cb?.(ok)
  })

  const leave = () => {
    const l: Live | null = live
    if (!l) return
    l.sockets.delete(socket.id)
    l.needFull.delete(socket.id)
    // Another tab of the same seat may still be connected.
    if (![...l.sockets.values()].includes(seat)) l.room.drop(seat)
    void socket.leave(l.room.code)
    if (l.room.empty) l.emptySince = Date.now()
    sendLobby(l)
    live = null
    seat = -1
  }
  socket.on('leave', leave)
  socket.on('disconnect', leave)
})

// The clock: every room steps at 60 Hz and sends a snapshot every SNAP_EVERY steps.
let lastT = performance.now()
setInterval(() => {
  const now = performance.now()
  const dt = Math.min(0.25, (now - lastT) / 1000)
  lastT = now
  for (const [code, l] of rooms) {
    if (l.emptySince && Date.now() - l.emptySince > EMPTY_TTL) {
      rooms.delete(code)
      continue
    }
    if (!l.room.started) continue
    l.acc += dt
    let n = 0
    while (l.acc >= DT && n < 8) {
      l.room.tick()
      l.acc -= DT
      n++
      l.ticks++
      if (l.ticks % SNAP_EVERY === 0) {
        const snap = l.room.snapshot()
        const fresh = [...l.needFull]
        l.needFull.clear()
        for (const id of fresh) io.to(id).emit('snap', snap.full)
        if (snap.patch) io.to(code).except(fresh).emit('snap', snap.patch)
      }
    }
    if (n === 8) l.acc = 0
  }
}, 4)

http.listen(PORT, () => {
  console.log(`E-Football-3D server listening on :${PORT}`)
})
