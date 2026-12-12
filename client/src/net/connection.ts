// The connection to the online server (D82). Where the server is:
//   ?server=https://host:port   in the address (for testing), else
//   VITE_SERVER_URL             set when the client is built (the published server), else
//   this page's host, port 3001 (running `npm run server` on the same computer or the same Wi-Fi).
import { io, type Socket } from 'socket.io-client'

export function serverUrl(): string {
  const q = new URLSearchParams(location.search).get('server')
  if (q) return q
  const env = import.meta.env.VITE_SERVER_URL as string | undefined
  if (env) return env
  return `${location.protocol}//${location.hostname}:3001`
}

let socket: Socket | null = null
let stopKeepAwake: (() => void) | null = null

/**
 * The server runs on a Heroku eco dyno (user request), which sleeps after 30 minutes without an HTTP
 * request, and WebSocket traffic doesn't count. So while this browser is online (lobby or game) it pings
 * the server every 10 minutes, as E-Football-Two does. Only open games keep it awake: eco hours are a
 * monthly pool shared by all the account's eco apps. The first ping also starts waking a sleeping server.
 */
export const KEEP_AWAKE_MS = 10 * 60 * 1000

export function pingServer(): void {
  try {
    // `no-cors`: the ping only has to arrive; the answer is never read.
    void fetch(`${serverUrl()}/ping`, { cache: 'no-store', mode: 'no-cors', keepalive: true }).catch(() => {})
  } catch {
    /* a keep-awake ping never breaks the game */
  }
}

function startKeepAwake(): () => void {
  pingServer()
  const id = setInterval(pingServer, KEEP_AWAKE_MS)
  return () => clearInterval(id)
}

export function connect(): Socket {
  if (!socket) {
    socket = io(serverUrl(), { transports: ['websocket'], reconnection: true, reconnectionDelay: 800, timeout: 8000 })
    stopKeepAwake = startKeepAwake()
  }
  return socket
}

export function disconnect(): void {
  stopKeepAwake?.()
  stopKeepAwake = null
  socket?.removeAllListeners()
  socket?.close()
  socket = null
}

/** Send and wait for the server's answer (or a timeout). */
export function ask<T>(s: Socket, ev: string, msg: unknown, ms = 6000): Promise<T | { error: string }> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve({ error: 'The server did not answer.' }), ms)
    s.emit(ev, msg, (r: T) => {
      clearTimeout(t)
      resolve(r)
    })
  })
}

const TOKEN_KEY = 'efb3d.net.token'
const SESSION_KEY = 'efb3d.net.session'
const NAME_KEY = 'efb3d.net.name'

/** This browser's id for a seat (so a dropped connection can take its seat back). */
export function myToken(): string {
  let t = localStorage.getItem(TOKEN_KEY)
  if (!t) {
    t = Math.random().toString(36).slice(2) + Date.now().toString(36)
    localStorage.setItem(TOKEN_KEY, t)
  }
  return t
}

export function savedName(): string {
  return localStorage.getItem(NAME_KEY) ?? ''
}

export function saveName(n: string): void {
  localStorage.setItem(NAME_KEY, n)
}

/** The room this browser was last in (to rejoin after a refresh). */
export function savedSession(): { code: string; token: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function saveSession(code: string, token: string): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, token }))
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
}
