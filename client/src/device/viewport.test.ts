import { describe, expect, it } from 'vitest'
import { viewSize } from './viewport'

describe('viewSize (D117)', () => {
  it('uses the visual viewport (what is on screen) over a stale window size', () => {
    const win = { innerWidth: 600, innerHeight: 300, visualViewport: { width: 890.4, height: 580 } } as unknown as Window
    expect(viewSize(win)).toEqual({ w: 890, h: 580 })
  })
  it('falls back to the window without a visual viewport', () => {
    const win = { innerWidth: 1280, innerHeight: 720, visualViewport: null } as unknown as Window
    expect(viewSize(win)).toEqual({ w: 1280, h: 720 })
  })
})
