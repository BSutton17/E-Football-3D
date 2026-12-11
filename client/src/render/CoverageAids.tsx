// On defense (Settings: "Show coverage on the field"), every defender's job drawn on the grass, so you
// know the call at a glance (the user's request):
//   • zones: a tinted oval at the landmark in E-Football-Two's colours (deep blue, curl yellow, hook
//     purple, flat green); yours is brighter with a white rim;
//   • man: a grey band from the defender to his man; yours is white;
//   • blitz: a red band from the blitzer toward the quarterback.
// Shown before the snap and until the ball is thrown or handed off. Everything is allocated once.
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { getSettings } from '../settings'
import { Ribbon } from './Ribbon'

const MAX = 11

type Kind = 'deep' | 'curl' | 'hook' | 'flat'
const COLORS: Record<Kind, string> = { deep: '#1E88E5', curl: '#FFD700', hook: '#7C3AED', flat: '#b6ff8a' }
/** Half-width (across) and half-depth (along the field) of each zone's oval, yards. */
const SIZE: Record<Kind, [number, number]> = { deep: [8.5, 6.5], curl: [5.5, 4.5], hook: [5.5, 4.5], flat: [5.5, 3.2] }

export function zoneKindOf(zone: string): Kind {
  if (zone.startsWith('deep') || zone.startsWith('quarter') || zone === 'tampaMiddle') return 'deep'
  if (zone.startsWith('curl')) return 'curl'
  if (zone.startsWith('flat')) return 'flat'
  return 'hook'
}

export function CoverageAids({ runner }: { runner: GameRunner }) {
  const objs = useMemo(() => {
    const group = new THREE.Group()
    const disc = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2)
    const ringGeo = new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2)
    const zones = Array.from({ length: MAX }, () => {
      const fill = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false }))
      const rim = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }))
      fill.renderOrder = rim.renderOrder = 1
      fill.position.y = 0.03
      rim.position.y = 0.032
      fill.visible = rim.visible = false
      group.add(fill, rim)
      return { fill, rim }
    })
    const lines = Array.from({ length: MAX }, () => {
      const r = new Ribbon(2, '#9aa3ad', 0.75, 0.04)
      group.add(r.mesh)
      return r
    })
    return { group, zones, lines }
  }, [])

  useFrame(() => {
    const s = runner.state
    const { zones, lines } = objs
    for (const z of zones) z.fill.visible = z.rim.visible = false
    for (const l of lines) l.hide()
    const me = s.humanId >= 0 ? s.players[s.humanId] : null
    const play = s.play
    if (!getSettings().coverageAids || !me || !play || play.special !== '' && play.special !== 'two') return
    if (me.team === s.sit.possession) return
    const live = s.phase === 'live'
    if (s.phase !== 'presnap' && !live) return
    if (live && (play.passThrown || play.handedOff || s.ball.state === 'air')) return
    const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')
    let zi = 0
    let li = 0
    for (const d of s.players) {
      if (!d.onField || d.team === s.sit.possession) continue
      const mine = d.id === me.id
      if (d.ai.role === 'zone' && zi < MAX) {
        const k = zoneKindOf(d.ai.zoneKind)
        const [hw, hd] = SIZE[k]
        const { fill, rim } = zones[zi++]
        fill.position.x = rim.position.x = d.ai.zoneX
        fill.position.z = rim.position.z = d.ai.zoneZ
        fill.scale.set(hw, 1, hd)
        rim.scale.set(hw, 1, hd)
        const fm = fill.material as THREE.MeshBasicMaterial
        const rm = rim.material as THREE.MeshBasicMaterial
        fm.color.set(COLORS[k])
        fm.opacity = mine ? 0.42 : 0.22
        rm.color.set(mine ? '#ffffff' : COLORS[k])
        rm.opacity = mine ? 1 : 0.85
        fill.visible = rim.visible = true
        // A thin line from the defender to his landmark, so you can tell whose zone is whose.
        if (li < MAX) {
          const l = lines[li++]
          l.material.color.set(mine ? '#ffffff' : COLORS[k])
          l.material.opacity = mine ? 0.8 : 0.35
          l.set([{ x: d.x, z: d.z }, { x: d.ai.zoneX, z: d.ai.zoneZ }], mine ? 0.18 : 0.1, false)
        }
      } else if (d.ai.role === 'man' && d.ai.target >= 0 && li < MAX) {
        const t = s.players[d.ai.target]
        const l = lines[li++]
        l.material.color.set(mine ? '#ffffff' : '#9aa3ad')
        l.material.opacity = mine ? 0.9 : 0.6
        l.set([{ x: d.x, z: d.z }, { x: t.x, z: t.z }], mine ? 0.26 : 0.16, true)
      } else if (d.ai.role === 'blitz' && qb && li < MAX) {
        const l = lines[li++]
        l.material.color.set('#e53935')
        l.material.opacity = mine ? 0.9 : 0.55
        l.set([{ x: d.x, z: d.z }, { x: d.x * 0.35 + qb.x * 0.65, z: d.z * 0.35 + qb.z * 0.65 }], mine ? 0.3 : 0.18, true)
      }
    }
  })

  return <primitive object={objs.group} />
}
