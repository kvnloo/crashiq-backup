// The map comes from the shared package @aitt/map, and only from its public functions. Moving to a new map version
// is one line: the "@aitt/map" dependency in package.json.
import '@aitt/map/style.css'
import { ATTRIBUTION, createMap, skinStyle } from '@aitt/map'

// Where the map files live. The US pieces are not online yet, so the defaults are the local map server
// (aitt-map on port 5199); set these in .env for another place.
const env = import.meta.env || {}
export const BASEMAP_URL = env.VITE_MAP_BASEMAP_URL || 'http://localhost:5199/data/us/pieces.json'
export const FONTS_URL = env.VITE_MAP_FONTS_URL || 'http://localhost:5199/fonts/{fontstack}/{range}.pbf'
export const SPRITE_URL = env.VITE_MAP_SPRITE_URL || 'http://localhost:5199/sprites/v4/light'

// Marks drawn on the map. The Day skin is light, so outlines and rings are dark ink.
export const MAP_INK = '#14181C'
export const MAP_GO = '#0B8F5E'        // the corridor line: --go darkened to read on the light map
export const EMPTY = { type: 'FeatureCollection', features: [] }

/** The Day skin over our own basemap. `url` is the absolute basemap address createMap hands in. */
export const dayStyle = (url) => skinStyle('day', { basemapUrl: `pmtiles://${url}`, glyphs: FONTS_URL, sprite: SPRITE_URL, attribution: ATTRIBUTION })

/**
 * Open a map in its own box inside `host`, so a second open (React StrictMode mounts twice) never shares a container.
 * `onStyle(map)` runs as soon as layers can be added, before the first tiles arrive.
 * @returns {() => void} call it to close the map
 */
export function openMap(host, { center, zoom, onStyle }) {
  const el = document.createElement('div')
  el.className = 'ciq-map-box'
  host.appendChild(el)
  let map = null
  let closed = false
  const got = (m) => {
    if (!m || map) return
    map = m
    if (closed) m.remove(); else onStyle(m)
  }
  // No WebGL: createMap shows a message and gives null; the rest of the page still works.
  Promise.resolve(createMap({ container: el, basemapUrl: BASEMAP_URL, style: dayStyle, center, zoom, controls: false, onStyle: got }))
    .then(got).catch(() => {})
  return () => { closed = true; map?.remove(); el.remove() }
}
