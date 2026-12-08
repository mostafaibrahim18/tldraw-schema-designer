import type { CSSProperties } from 'react'
import { HTMLContainer, SVGContainer, useEditor, useValue, type Editor } from 'tldraw'
import { getBaseSchema } from '../canvas/baseSchema'
import { connection } from '../database/database'
import { getRowName } from '../database/labels'
import { getAppliedColumn, getLinkedRow, getRecord } from '../database/records'
import { getRelationshipBindings } from '../relationship/ColumnBindingUtil'
import { getBoundPoint } from '../relationship/RelationshipShapeUtil'
import { getDistanceKm, getGreatCircle, type Place } from './geo'
import { LAND, LAND_STEP } from './land'
import type { RouteMapShape } from './RouteMapShapeUtil'

const LAND_PATH = LAND.map(([lat, ...edges]) => {
  let path = ''
  for (let i = 0; i < edges.length; i += 2) {
    for (let lng = edges[i]; lng <= edges[i + 1]; lng += LAND_STEP) path += `M${lng} ${-lat}h0`
  }
  return path
}).join('')

export function RouteMapView({ shape }: { shape: RouteMapShape }) {
  const editor = useEditor()
  const { w, h } = shape.props
  const route = useValue('route', () => getRoute(editor, shape), [editor, shape])
  const network = useValue('network', () => getNetwork(editor, shape), [editor, shape.id])
  const leads = useValue('leads', () => getLeads(editor, shape), [editor, shape])

  return (
    <>
      <SVGContainer className="route-leads">
        {leads.map((path, index) => (
          <path key={index} d={path} />
        ))}
      </SVGContainer>
      <HTMLContainer className="route-map">
        {route && <Route key="route" route={route} network={network} w={w} h={h} />}
        {!route && <p>This map needs two columns that point at places.</p>}
      </HTMLContainer>
    </>
  )
}

function Route({ route, network, w, h }: { route: RouteData; network: string; w: number; h: number }) {
  const { from, to, key, title } = route
  const points = getGreatCircle(from, to).map(({ lat, lng }) => ({ x: lng, y: -lat }))
  const path = points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')

  // Zoom in until the route fills most of the map.
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const fit = Math.min((w * 0.62) / (right - left || 1), (h * 0.46) / (bottom - top || 1))
  const scale = Math.min(Math.max(fit, w / 300), w / 125)
  const move = `translate(${w / 2}px, ${h * 0.56}px) scale(${scale}) translate(${-(left + right) / 2}px, ${-(top + bottom) / 2}px)`
  const project = ({ x, y }: { x: number; y: number }) => ({
    x: w / 2 + (x - (left + right) / 2) * scale,
    y: h * 0.56 + (y - (top + bottom) / 2) * scale,
  })
  const screen = points.map(project)
  const screenPath = screen.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const isLeftToRight = screen[0].x < screen.at(-1)!.x

  return (
    <>
      <svg width={w} height={h} aria-label={`${from.city} to ${to.city}`}>
        <g className="route-land" style={{ transform: move }}>
          {/* The same land again on both sides, for routes that cross the edge of the map. */}
          {[-360, 0, 360].map((x) => (
            <g key={x} transform={`translate(${x} 0)`}>
              <path d={LAND_PATH} />
              <path className="route-network" style={{ strokeWidth: 1.1 / scale }} d={network} />
            </g>
          ))}
        </g>
        <g key={key + path}>
          <path className="route-arc" pathLength={1} d={screenPath} />
          <Stop {...screen[0]} place={from} anchor={isLeftToRight ? 'end' : 'start'} />
          <Stop {...screen.at(-1)!} place={to} anchor={isLeftToRight ? 'start' : 'end'} />
          <g className="route-plane" style={{ offsetPath: `path("${screenPath}")` } as CSSProperties}>
            <path d="M 10 0 C 10 -1.4 8 -1.6 6 -1.6 L 2.6 -1.6 L -2.4 -9 L -4.6 -9 L -2.2 -1.6 L -6 -1.5 L -8 -4 L -9.6 -4 L -8.6 0 L -9.6 4 L -8 4 L -6 1.5 L -2.2 1.6 L -4.6 9 L -2.4 9 L 2.6 1.6 L 6 1.6 C 8 1.6 10 1.4 10 0 Z" />
          </g>
        </g>
      </svg>
      <header>
        <strong>
          {from.city} <span>→</span> {to.city}
        </strong>
        <span>
          {title && `${title}, `}
          {Math.round(getDistanceKm(from, to)).toLocaleString('en')} km
        </span>
      </header>
    </>
  )
}

function Stop({ x, y, place, anchor }: { x: number; y: number; place: Stop; anchor: 'start' | 'end' }) {
  return (
    <g className="route-stop" transform={`translate(${x} ${y})`}>
      <circle className="route-halo" r={9} />
      <circle r={4} />
      <text x={anchor === 'end' ? -15 : 15} y={5} textAnchor={anchor}>
        {place.label}
      </text>
    </g>
  )
}

interface Stop extends Place {
  city: string
  label: string
}

interface RouteData {
  from: Stop
  to: Stop
  key: string
  title: string | null
}

/** Each end of the map is bound to a foreign key column. Follow it to a row with lat and lng. */
function getRoute(editor: Editor, shape: RouteMapShape): RouteData | null {
  const bindings = getRelationshipBindings(editor, shape.id)
  if (!bindings.from || !bindings.to) return null
  const [from, to] = [bindings.from, bindings.to].map(({ toId, props }): Stop | null => {
    const row = getLinkedRow(editor, { tableId: toId, columnId: props.columnId })
    if (!row || row.lat == null || row.lng == null) return null
    const city = String(row.city ?? row.name ?? '')
    return { lat: Number(row.lat), lng: Number(row.lng), city, label: String(row.code ?? city) }
  })
  const record = getRecord(editor, bindings.from.toId)
  return from && to ? { from, to, key: String(record?.index), title: getRowName(record?.row) } : null
}

/** Every route in the table, drawn faintly behind the one you're looking at. */
function getNetwork(editor: Editor, shape: RouteMapShape) {
  const { from, to } = getRelationshipBindings(editor, shape.id)
  const tables = connection.get(editor)?.tables
  const base = getBaseSchema(editor)
  if (!from || !to || !tables || !base) return ''

  const routes = new Map<string, string>()
  const ends = [from, to].map(({ toId, props }) => {
    const key = base.foreignKeys.find((key) => key.from.columnId === props.columnId)
    const places = new Map<string, Place>()
    const target = key && getAppliedColumn(editor, key.to)?.name
    for (const row of (key && target && tables[key.to.tableId]?.rows) || []) {
      if (row.lat == null || row.lng == null) continue
      places.set(String(row[target!]), { lat: Number(row.lat), lng: Number(row.lng) })
    }
    return { name: getAppliedColumn(editor, { tableId: toId, columnId: props.columnId })?.name, places }
  })
  for (const row of tables[from.toId]?.rows ?? []) {
    const ids = ends.map(({ name }) => String(name && row[name]))
    const [start, end] = ends.map(({ places }, index) => places.get(ids[index]))
    const id = [...ids].sort().join()
    if (!start || !end || routes.has(id)) continue
    routes.set(id, toPath(getGreatCircle(start, end, 24)))
  }
  return [...routes.values()].join('')
}

function toPath(places: Place[]) {
  return places
    .map(({ lat, lng }, index) => `${index ? 'L' : 'M'}${lng.toFixed(1)} ${(-lat).toFixed(1)}`)
    .join('')
}

/** Two thin lines, from the columns to the edge of the map. */
function getLeads(editor: Editor, shape: RouteMapShape) {
  const { from, to } = getRelationshipBindings(editor, shape.id)
  const toLocal = editor.getShapePageTransform(shape).clone().invert()
  return [from, to].flatMap((binding, index) => {
    const table = binding && editor.getShapePageBounds(binding.toId)
    const map = editor.getShapePageBounds(shape.id)
    if (!table || !map) return []
    const side = table.center.x < map.center.x ? 'right' : 'left'
    const point = getBoundPoint(editor, binding, side)
    if (!point) return []
    const start = toLocal.applyToPoint(point)
    const end = { x: side === 'right' ? 0 : shape.props.w, y: shape.props.h * (0.66 + index * 0.12) }
    const bend = Math.max(30, Math.abs(end.x - start.x) / 2) * (side === 'right' ? 1 : -1)
    return [`M ${start.x} ${start.y} C ${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y}`]
  })
}
