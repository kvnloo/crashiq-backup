import { addDataLayer, maplibregl, setLayerData } from '@aitt/map'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EMPTY, MAP_GO, MAP_INK, openMap } from '../lib/map'
import { FT_TO_M } from '../lib/tiles'

const DEFAULT_CENTER = [-118.3266, 33.9038]
const DEFAULT_ZOOM = 13
const POINT_ZOOM = 16
const geojson = { type: 'geojson', data: EMPTY }
const lonLat = ([lat, lon]) => [lon, lat]
const latLon = (ll) => [ll.lat, ll.lng]
const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', geometry: { type, coordinates }, properties })
const collection = (features) => ({ type: 'FeatureCollection', features })

// A circle of `radiusM` metres on the ground, as a polygon ring (the map draws GeoJSON, not true circles).
function ring(lat, lon, radiusM, n = 64) {
  const dLat = radiusM / 111320
  const dLon = dLat / Math.cos((lat * Math.PI) / 180)
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = (k / n) * 2 * Math.PI
    return [lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]
  })
}

// Our data over the package's Day map, in drawing order: study buffer, crash radii, the corridor line.
function dataLayers() {
  return [
    { id: 'buffer', name: 'Study buffer', group: 'data', source: geojson, layers: [
      { id: 'buffer-fill', type: 'fill', source: 'buffer', paint: { 'fill-color': MAP_GO, 'fill-opacity': 0.06 } },
      { id: 'buffer-line', type: 'line', source: 'buffer', paint: { 'line-color': MAP_GO, 'line-width': 1, 'line-opacity': 0.6, 'line-dasharray': [4, 4] } }] },
    { id: 'radii', name: 'Intersection radius', group: 'data', source: geojson, layers: [
      { id: 'radii-fill', type: 'fill', source: 'radii', paint: { 'fill-color': MAP_INK, 'fill-opacity': 0.07 } },
      { id: 'radii-line', type: 'line', source: 'radii', paint: { 'line-color': MAP_INK, 'line-width': 1, 'line-opacity': 0.35 } }] },
    { id: 'line', name: 'Corridor', group: 'data', source: geojson, layers: [
      { id: 'line', type: 'line', source: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': MAP_GO, 'line-width': 6, 'line-opacity': ['get', 'opacity'] } }] },
  ]
}

// An HTML mark on the map (the CSS classes are the ones the Leaflet marks had). `tip` shows on hover.
function mark(map, { className, html = '', size, at, tip, tipAnchor = 'bottom', draggable = false, passive = false }) {
  const el = document.createElement('div')
  el.className = className
  el.innerHTML = html
  Object.assign(el.style, { width: `${size}px`, height: `${size}px` })
  if (passive) el.style.pointerEvents = 'none'
  // a click on a mark is not a click on the map (it must not add a point or an intersection)
  for (const ev of ['click', 'dblclick']) el.addEventListener(ev, (e) => e.stopPropagation())
  const m = new maplibregl.Marker({ element: el, anchor: 'center', draggable }).setLngLat(lonLat(at)).addTo(map)
  let popup = null
  if (tip) {
    popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'ciq-pop', anchor: tipAnchor, offset: size / 2 + 4 }).setText(tip)
    el.addEventListener('mouseenter', () => popup.setLngLat(m.getLngLat()).addTo(map))
    el.addEventListener('mouseleave', () => popup.remove())
    m.on('dragstart', () => popup.remove())
  }
  return { el, marker: m, remove: () => { popup?.remove(); m.remove() } }
}

/**
 * The corridor map. `mode`:
 *  - 'draw'   clicks add line points; double-click finishes
 *  - 'add'    a click adds an intersection at that point
 *  - 'review' A/B draggable; pins selectable
 */
export default function CorridorMap({
  mode, line, intersections = [], radiusFt = 250, bufferRing, selectedId,
  onAddPoint, onFinish, onAddIntersection, onMoveEnd, onSelect, fitKey, fitPoints, padRight = 420,
}) {
  const box = useRef(null)
  const mapRef = useRef(null)
  const lastFit = useRef(null)
  const [ready, setReady] = useState(false)
  // the newest props, for the map's own click handlers (attached once)
  const live = useRef({})
  useEffect(() => { live.current = { mode, onAddPoint, onFinish, onAddIntersection, onMoveEnd, onSelect } })

  const studyInts = useMemo(() => intersections.filter((i) => i.is_study), [intersections])
  const numbered = useMemo(() => {
    let n = 0
    return intersections.map((i) => ({ ...i, n: i.is_study ? ++n : '·' }))
  }, [intersections])

  // create the map once
  useEffect(() => {
    if (!box.current) return undefined
    return openMap(box.current, { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, onStyle: (map) => {
      for (const l of dataLayers()) addDataLayer(map, l)
      map.on('click', (e) => {
        const { mode: m, onAddPoint: add, onAddIntersection: addInt } = live.current
        if (m === 'draw') add?.(latLon(e.lngLat)); else if (m === 'add') addInt?.(latLon(e.lngLat))
      })
      map.on('dblclick', () => { if (live.current.mode === 'draw') live.current.onFinish?.() })
      // the corridor map stays north-up and flat, as it always has: no turning or tilting by mouse, touch or keys
      map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.touchPitch.disable(); map.keyboard.disableRotation()
      map.once('remove', () => { if (mapRef.current === map) { mapRef.current = null; setReady(false) } })
      mapRef.current = map
      setReady(true)
    } })
  }, [])

  // double-click finishes the line while drawing, and zooms otherwise
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    if (mode === 'draw') map.doubleClickZoom.disable(); else map.doubleClickZoom.enable()
  }, [ready, mode])

  // fit the map to `fitPoints` whenever `fitKey` changes (new corridor loaded, search result picked)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !fitKey || fitKey === lastFit.current || !fitPoints?.length) return
    lastFit.current = fitKey
    if (fitPoints.length === 1) { map.jumpTo({ center: lonLat(fitPoints[0]), zoom: POINT_ZOOM }); return }
    const lons = fitPoints.map((p) => p[1]), lats = fitPoints.map((p) => p[0])
    const w = box.current?.clientWidth || 0
    // the side panel covers the right of the map; on a narrow screen there is no room to keep clear of it
    const right = w && padRight > w - 180 ? 60 : padRight
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
      { padding: { top: 60, left: 60, bottom: 60, right }, maxZoom: POINT_ZOOM + 2 })
  }, [ready, fitKey, fitPoints, padRight])

  // shapes: buffer, crash radius around each study intersection, the line
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    setLayerData(map, 'buffer', bufferRing?.length ? collection([feature('Polygon', [bufferRing.map(lonLat)])]) : EMPTY)
  }, [ready, bufferRing])
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    setLayerData(map, 'radii', collection(studyInts.map((i) => feature('Polygon', [ring(i.lat, i.lon, radiusFt * FT_TO_M)]))))
  }, [ready, studyInts, radiusFt])
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    setLayerData(map, 'line', line?.length >= 2
      ? collection([feature('LineString', line.map(lonLat), { opacity: mode === 'draw' ? 0.6 : 0.9 })]) : EMPTY)
  }, [ready, line, mode])

  // marks: line points while drawing, the A and B ends (draggable once drawn), numbered intersection pins
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return undefined
    const marks = []
    if (mode === 'draw') for (const p of line || []) marks.push(mark(map, { className: 'ciq-vertex', size: 10, at: p, passive: true }))
    const end = (idx, letter, tip) => {
      const m = mark(map, { className: 'ciq-end', html: `<span>${letter}</span>`, size: 26, at: line[idx], tip, tipAnchor: 'right', draggable: mode !== 'draw' })
      m.marker.on('dragend', () => live.current.onMoveEnd?.(idx, latLon(m.marker.getLngLat())))
      // while drawing, the last point sits under the B mark, so the finishing double-click lands on the mark
      m.el.addEventListener('dblclick', () => { if (live.current.mode === 'draw') live.current.onFinish?.() })
      marks.push(m)
    }
    if (line?.length >= 1) end(0, 'A', 'Study start (A)')
    if (line?.length >= 2) end(line.length - 1, 'B', 'Study end (B)')
    if (mode !== 'draw') for (const i of numbered) {
      const m = mark(map, { className: `ciq-pin${i.is_study ? '' : ' ciq-pin--off'}${i.id === selectedId ? ' ciq-pin--sel' : ''}`,
        html: `<span>${i.n}</span>`, size: 24, at: [i.lat, i.lon], tip: i.name })
      m.el.addEventListener('click', () => live.current.onSelect?.(i.id))
      marks.push(m)
    }
    return () => marks.forEach((m) => m.remove())
  }, [ready, mode, line, numbered, selectedId])

  return <div ref={box} className="ciq-map ciq-map--corridor" data-testid="corridor-map" />
}
