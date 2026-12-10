import { fireEvent, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = []
const marks = []
let theMap = null
// The map comes from the shared package: mock the package, not MapLibre.
vi.mock('@aitt/map', () => {
  const handler = (name) => ({ disable: () => calls.push([name, 'disable']), enable: () => calls.push([name, 'enable']),
    disableRotation: () => calls.push([name, 'disableRotation']) })
  class Map {
    constructor(o) {
      this.o = o; this.handlers = {}
      for (const h of ['dragRotate', 'touchZoomRotate', 'touchPitch', 'keyboard', 'doubleClickZoom']) this[h] = handler(h)
    }
    on(ev, fn) { (this.handlers[ev] ||= []).push(fn) }
    once(ev, fn) { this.on(ev, fn) }
    fire(ev, e) { (this.handlers[ev] || []).forEach((f) => f(e)) }
    fitBounds() {}
    jumpTo() {}
    remove() { this.fire('remove') }
  }
  class Popup { setText() { return this } setLngLat() { return this } addTo() { return this } remove() {} }
  class Marker {
    constructor(o) { this.o = o; marks.push(this) }
    setLngLat(ll) { this.ll = ll; return this }
    getLngLat() { return { lng: this.ll[0], lat: this.ll[1] } }
    addTo() { document.body.appendChild(this.o.element); return this }
    on() { return this }
    remove() { this.o.element.remove() }
  }
  return {
    maplibregl: { Popup, Marker }, ATTRIBUTION: '', skinStyle: (skin, o) => ({ skin, ...o }),
    createMap: async (o) => { theMap = new Map(o); o.onStyle?.(theMap); return theMap },
    addDataLayer: () => {}, setLayerData: () => {},
  }
})
vi.mock('@aitt/map/style.css', () => ({}))

const { default: CorridorMap } = await import('./CorridorMap')
const LINE = [[33.90, -118.33], [33.91, -118.33], [33.92, -118.33]]

describe('CorridorMap', () => {
  beforeEach(() => { calls.length = 0; marks.length = 0; theMap = null; document.body.innerHTML = '' })

  it('stays north-up: turning and tilting the map are switched off', async () => {
    render(<CorridorMap mode="view" line={LINE} intersections={[]} />)
    await waitFor(() => expect(theMap).toBeTruthy())
    expect(calls).toContainEqual(['dragRotate', 'disable'])
    expect(calls).toContainEqual(['touchZoomRotate', 'disableRotation'])
    expect(calls).toContainEqual(['touchPitch', 'disable'])
    expect(calls).toContainEqual(['keyboard', 'disableRotation'])
  })

  it('a double-click on the last point (the B mark) finishes the line while drawing', async () => {
    const onFinish = vi.fn()
    const onAddPoint = vi.fn()
    render(<CorridorMap mode="draw" line={LINE} intersections={[]} onFinish={onFinish} onAddPoint={onAddPoint} />)
    await waitFor(() => expect(document.querySelectorAll('.ciq-end').length).toBe(2))
    fireEvent.dblClick(document.querySelectorAll('.ciq-end')[1])
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onAddPoint).not.toHaveBeenCalled()
  })

  it('a double-click on an end mark does nothing once the line is drawn', async () => {
    const onFinish = vi.fn()
    render(<CorridorMap mode="view" line={LINE} intersections={[]} onFinish={onFinish} />)
    await waitFor(() => expect(document.querySelectorAll('.ciq-end').length).toBe(2))
    fireEvent.dblClick(document.querySelectorAll('.ciq-end')[1])
    expect(onFinish).not.toHaveBeenCalled()
  })
})
