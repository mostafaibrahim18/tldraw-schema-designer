import {
  Rectangle2d,
  resizeBox,
  ShapeUtil,
  T,
  type RecordProps,
  type TLResizeInfo,
  type TLShape,
  type TLShapeUtilCanBindOpts,
} from 'tldraw'
import { RouteMapView } from './RouteMapView'

const ROUTE_MAP_TYPE = 'route-map'

declare module 'tldraw' {
  export interface TLGlobalShapePropsMap {
    [ROUTE_MAP_TYPE]: { w: number; h: number }
  }
}

export type RouteMapShape = TLShape<typeof ROUTE_MAP_TYPE>

/** A map of the row a table is showing. Like a line, it has a column binding for each end. */
export class RouteMapShapeUtil extends ShapeUtil<RouteMapShape> {
  static override type = ROUTE_MAP_TYPE
  static override props: RecordProps<RouteMapShape> = { w: T.positiveNumber, h: T.positiveNumber }

  getDefaultProps(): RouteMapShape['props'] {
    return { w: 590, h: 300 }
  }

  override canBind({ bindingType }: TLShapeUtilCanBindOpts) {
    return bindingType === 'column'
  }
  override hideRotateHandle() {
    return true
  }

  getGeometry({ props }: RouteMapShape) {
    return new Rectangle2d({ width: props.w, height: props.h, isFilled: true })
  }

  override onResize(shape: RouteMapShape, info: TLResizeInfo<RouteMapShape>) {
    return resizeBox(shape, info, { minWidth: 320, minHeight: 180 })
  }

  component(shape: RouteMapShape) {
    return <RouteMapView shape={shape} />
  }

  getIndicatorPath({ props }: RouteMapShape) {
    const path = new Path2D()
    path.roundRect(0, 0, props.w, props.h, 12)
    return path
  }
}
