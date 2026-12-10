import { describe, expect, it, vi } from 'vitest'

vi.mock('@aitt/map', () => ({ ATTRIBUTION: '', createMap: async () => null, skinStyle: (skin, o) => ({ skin, ...o }) }))
vi.mock('@aitt/map/style.css', () => ({}))
const { BASEMAP_URL, FONTS_URL, SPRITE_URL, dayStyle } = await import('./map')

describe('where the map files come from', () => {
  it('the basemap is the online California file, not a file on one PC', () => {
    expect(BASEMAP_URL).toBe('https://tiles.aitransportationtools.com/basemap/v20261114.pmtiles')
  })
  it('fonts and icons come from the app itself (copied out of the package at build time)', () => {
    expect(FONTS_URL).toBe(`${location.origin}/map/fonts/{fontstack}/{range}.pbf`)
    expect(SPRITE_URL).toBe(`${location.origin}/map/sprites/v4/light`)
  })
  it('the Day style reads the basemap through the pmtiles reader', () => {
    expect(dayStyle('https://x/y.pmtiles')).toMatchObject({ skin: 'day', basemapUrl: 'pmtiles://https://x/y.pmtiles', glyphs: FONTS_URL, sprite: SPRITE_URL })
  })
})
