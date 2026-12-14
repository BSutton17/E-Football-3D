// D84: a uniform set drawn flat, front view, for the uniform picker: helmet and facemask, jersey with its
// sleeve stripes and number, pants with their side stripes, socks. Colors only (logos are allowed since D103; none on the kit yet).
import type { Uniform } from '@efb/sim'

const EDGE = 'rgba(0,0,0,0.35)'

export function Kit({ u, num = 10, size = 96 }: { u: Uniform; num?: number; size?: number }) {
  return (
    <svg className="kit" viewBox="0 0 100 160" width={size} height={size * 1.6} aria-hidden>
      {/* Helmet, side on, facing right, with the facemask bars. */}
      <path d="M33 26 Q33 6 52 6 Q70 6 70 24 L70 30 L40 32 Q33 31 33 26 Z" fill={u.helmet} stroke={EDGE} strokeWidth="1" />
      <path d="M64 20 L74 22 L74 32 L62 33 M66 26 L74 27" fill="none" stroke={u.mask} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M64 20 L74 22 L74 32 L62 33 M66 26 L74 27" fill="none" stroke={EDGE} strokeWidth="0.6" />
      {/* Sleeves and their stripes, then the jersey body. */}
      <path d="M22 44 L8 70 L22 76 L32 56 Z" fill={u.jersey} stroke={EDGE} strokeWidth="1" />
      <path d="M78 44 L92 70 L78 76 L68 56 Z" fill={u.jersey} stroke={EDGE} strokeWidth="1" />
      <path d="M12.5 61.5 L25.5 67.5 L23.5 71.5 L10.5 65.5 Z" fill={u.sleeve} />
      <path d="M87.5 61.5 L74.5 67.5 L76.5 71.5 L89.5 65.5 Z" fill={u.sleeve} />
      <path d="M22 44 Q34 38 42 38 L50 46 L58 38 Q66 38 78 44 L74 92 L26 92 Z" fill={u.jersey} stroke={EDGE} strokeWidth="1" />
      <text x="50" y="80" textAnchor="middle" fontSize="26" fontWeight="900" fill={u.numbers} stroke={EDGE} strokeWidth="0.5" fontFamily="Arial Black, Arial, sans-serif">
        {num}
      </text>
      {/* Pants, with a stripe down each side; socks below. */}
      <path d="M27 92 L73 92 L76 128 L54 128 L50 106 L46 128 L24 128 Z" fill={u.pants} stroke={EDGE} strokeWidth="1" />
      <path d="M27.5 93 L30.5 93 L27.5 127 L24.5 127 Z" fill={u.stripe} />
      <path d="M72.5 93 L69.5 93 L72.5 127 L75.5 127 Z" fill={u.stripe} />
      <rect x="27" y="128" width="17" height="24" rx="2" fill={u.socks} stroke={EDGE} strokeWidth="1" />
      <rect x="56" y="128" width="17" height="24" rx="2" fill={u.socks} stroke={EDGE} strokeWidth="1" />
      <rect x="25" y="151" width="21" height="7" rx="3" fill="#161616" />
      <rect x="54" y="151" width="21" height="7" rx="3" fill="#161616" />
    </svg>
  )
}
