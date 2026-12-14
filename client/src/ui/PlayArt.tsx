// The picture on a play card (E-Football-Two PlayDiagram.tsx, rebuilt): grass, the line of scrimmage, the
// first-down line, the eleven-on-eleven, routes, blocks, zones and man lines.
//
// `fx`/`fy` set the view: the art is in field-relative yards (x toward sim +x, y downfield for the
// offense). Both sides see it like Madden: the offense at the bottom going up, its own right on the
// right (fx = −dir, fy = 1). Colours follow Madden's play art (D43): the primary route red, other routes
// yellow, block-and-release purple, blocks grey; blitzes red; zones by type (ZONE_COLORS); and each
// player's dot takes the colour of his job.
import { ZONE_COLORS, artBounds, type ArtLine, type PlayArt } from '@efb/sim'
import { useId, type ReactElement } from 'react'

const C = {
  grassA: '#2e7d32',
  grassB: '#2a722e',
  line: 'rgba(255,255,255,0.28)',
  los: '#42a5f5',
  first: '#ffd600',
  off: '#1e88e5',
  def: '#e53935',
  route: '#ffd21f',
  red: '#ff3b30',
  blue: '#b05cff', // E-Football-Two's "blue" route = block, then release: Madden's purple
  block: '#9aa4ab',
  run: '#ff9500',
  rush: '#ff3b30',
  man: '#eceff1',
  motion: '#2f9bff', // pre-snap motion (D96)
}

interface Props {
  art: PlayArt
  fx: number
  fy: number
  /** Owner id to highlight (the human's own job); everything else is dimmed. */
  me?: string
  className?: string
}

export function PlayArtSvg({ art, fx, fy, me, className }: Props) {
  const uid = useId().replace(/:/g, '')
  const b = artBounds(art)
  // Transformed bounds.
  const xs = [b.left * fx, b.right * fx]
  const ys = [b.lo * fy, b.hi * fy]
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const top = Math.max(...ys)
  const bottom = Math.min(...ys)
  const w = right - left
  const h = top - bottom
  const X = (x: number) => x * fx - left
  const Y = (y: number) => top - y * fy
  const dimOthers = me !== undefined
  const mine = (owner: string) => me !== undefined && owner === me

  const stripes: number[] = []
  for (let y = Math.floor(Math.min(b.lo, b.hi) / 5) * 5 - 5; y <= Math.max(b.lo, b.hi) + 5; y += 5) stripes.push(y)

  const lineColor = (l: ArtLine): string => {
    if (l.kind === 'route') return l.color === 'red' ? C.red : l.color === 'blue' ? C.blue : l.color === 'wheel' ? C.motion : C.route
    if (l.kind === 'block') return C.block
    if (l.kind === 'motion') return C.motion
    if (l.kind === 'run') return C.run
    if (l.kind === 'rush') return C.rush
    if (l.kind === 'zone') {
      const z = art.zones.find((q) => q.owner === l.owner)
      return z ? ZONE_COLORS[z.cat] : C.man
    }
    return C.man
  }

  // Each dot takes the colour of its job (Madden style): route, zone, blitz, man, run or block.
  const jobColor = new Map<string, string>()
  for (const l of art.lines) if (l.kind !== 'fake' && l.kind !== 'motion' && !jobColor.has(l.owner)) jobColor.set(l.owner, lineColor(l))
  const dotFill = (id: string, side: 'off' | 'def') => jobColor.get(id) ?? (side === 'off' ? C.block : C.rush)
  const dark = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150
  }

  return (
    <svg className={'play-art ' + (className ?? '')} viewBox={`0 0 ${w.toFixed(2)} ${h.toFixed(2)}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        {['route', 'red', 'blue', 'run', 'rush', 'motion', 'me'].map((k) => (
          <marker key={k} id={`${uid}-${k}`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={k === 'me' ? '#ffffff' : k === 'motion' ? C.motion : k === 'red' ? C.red : k === 'blue' ? C.blue : k === 'run' ? C.run : k === 'rush' ? C.rush : C.route} />
          </marker>
        ))}
      </defs>
      <rect x={-400} y={-400} width={w + 800} height={h + 800} fill={C.grassA} />
      {stripes.map((y) => (
        <g key={y}>
          {Math.round(y / 5) % 2 === 0 && <rect x={-400} y={Math.min(Y(y), Y(y + 5))} width={w + 800} height={5} fill={C.grassB} />}
          <line x1={-400} x2={w + 400} y1={Y(y)} y2={Y(y)} stroke={C.line} strokeWidth={0.18} />
        </g>
      ))}
      <line x1={-400} x2={w + 400} y1={Y(0)} y2={Y(0)} stroke={C.los} strokeWidth={0.45} />
      {art.firstDown !== undefined && art.firstDown > 0 && (
        <line x1={-400} x2={w + 400} y1={Y(art.firstDown)} y2={Y(art.firstDown)} stroke={C.first} strokeWidth={0.4} />
      )}

      {art.zones.map((z) => (
        <ellipse
          key={'z' + z.owner}
          cx={X(z.x)} cy={Y(z.y)} rx={z.rx} ry={z.ry}
          fill={ZONE_COLORS[z.cat]} fillOpacity={mine(z.owner) ? 0.45 : dimOthers ? 0.12 : 0.26}
          stroke={mine(z.owner) ? '#fff' : ZONE_COLORS[z.cat]} strokeWidth={mine(z.owner) ? 0.45 : 0.25} strokeOpacity={dimOthers && !mine(z.owner) ? 0.4 : 0.9}
        />
      ))}

      {art.lines.map((l, i) => {
        const pts = l.pts.map((p) => `${X(p.x).toFixed(2)},${Y(p.y).toFixed(2)}`).join(' ')
        const col = lineColor(l)
        const hi = mine(l.owner)
        const op = dimOthers && !hi ? 0.35 : 1
        const width = (l.kind === 'motion' ? 0.7 : l.kind === 'route' || l.kind === 'run' ? 0.55 : l.kind === 'block' ? 0.35 : 0.3) * (hi ? 1.9 : 1)
        const dash = l.kind === 'man' || l.kind === 'fake' ? '0.7 0.6' : l.kind === 'zone' ? '0.35 0.45' : undefined
        const arrow = l.kind === 'route' ? (l.color === 'wheel' ? 'motion' : l.color ?? 'route') : l.kind === 'motion' ? 'motion' : l.kind === 'run' ? 'run' : l.kind === 'rush' ? 'rush' : null
        const last = l.pts[l.pts.length - 1]
        const prev = l.pts[l.pts.length - 2] ?? last
        // A block ends in a short "T" bar across its direction.
        let tbar: ReactElement | null = null
        if (l.kind === 'block') {
          const dx = X(last.x) - X(prev.x)
          const dy = Y(last.y) - Y(prev.y)
          const len = Math.hypot(dx, dy) || 1
          const nx = (-dy / len) * 0.7
          const ny = (dx / len) * 0.7
          tbar = <line x1={X(last.x) - nx} y1={Y(last.y) - ny} x2={X(last.x) + nx} y2={Y(last.y) + ny} stroke={hi ? '#fff' : col} strokeWidth={width} opacity={op} />
        }
        return (
          <g key={'l' + i}>
            {(hi || l.kind === 'motion') && <polyline points={pts} fill="none" stroke="#000" strokeOpacity={l.kind === 'motion' ? 0.75 : 0.5} strokeWidth={width + 0.5} strokeLinejoin="round" strokeLinecap="round" />}
            <polyline
              points={pts} fill="none" stroke={hi && l.kind !== 'route' && l.kind !== 'motion' ? '#fff' : col} strokeWidth={width} opacity={op}
              strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round"
              markerEnd={arrow ? `url(#${uid}-${hi && l.kind !== 'route' && l.kind !== 'motion' ? 'me' : arrow})` : undefined}
            />
            {tbar}
          </g>
        )
      })}

      {art.dots.map((d) => {
        const hi = mine(d.id)
        const r = d.dim ? 0.75 : 1.15
        const fill = d.dim ? '#9aa7a0' : dotFill(d.id, d.side)
        return (
          <g key={'d' + d.id} opacity={d.dim ? 0.55 : dimOthers && !hi ? 0.6 : 1}>
            {hi && <circle cx={X(d.x)} cy={Y(d.y)} r={r + 1} fill="none" stroke="#fff" strokeWidth={0.4} className="pa-me-ring" />}
            <circle cx={X(d.x)} cy={Y(d.y)} r={r} fill={fill} stroke={hi ? '#fff' : d.side === 'off' ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.85)'} strokeWidth={hi ? 0.35 : 0.2} />
            {d.label && !d.dim && (
              <text x={X(d.x)} y={Y(d.y) + 0.48} textAnchor="middle" fontSize={d.label.length > 1 ? 1.05 : 1.35} fontWeight={800} fill={dark(fill) ? '#111' : '#fff'}>
                {d.label}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
