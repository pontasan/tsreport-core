import { dxfSurfaceFields, type DxfSurface } from './surfaces.js'
import { dxfSectionLineFields, type DxfSectionLine } from './cutplanes.js'
import { coordinationName, type DxfCoordinationModel } from './coordination.js'
import { dxfOleFrameFields, type DxfOleFrame } from './embedded.js'
import { dxfProxyFields, type DxfProxy } from './proxy.js'
import { objectId } from './namedobjects.js'
import { dxfLightFields, type DxfLight } from './lighting.js'
import { dxfBlockBoundaryGroups, type DxfBoundaryStyle } from './blockrecords.js'
import { newPrimitiveFields, type DxfPrimitive } from './primitives.js'
import { dxfTableFields, type DxfTable } from './tables.js'
import { dxfViewportFields, type DxfViewport } from './views.js'
import type { DxfRaster, DxfUnderlay } from './attachments.js'
import type { AttachmentBinding } from './references.js'
import { emitShape, dxfMlineFields, type DxfShape, type DxfMline } from './multilines.js'
import { dxfSplineFields, dxfHelixFields, type DxfSpline, type DxfHelix } from './splines.js'
import { emitPolyline, emitLightweight, dxfLightweightPolyline, type DxfPolyline, type DxfLightweightPolyline } from './polylines.js'
import { dxfDimensionFields, type DxfDimension } from './dimensions.js'
import { dxfLeaderFields, type DxfLeader, type DxfTolerance } from './leaders.js'
import { dxfMultiLeaderFields, type DxfMultiLeader } from './multileader.js'
import { dxfModelerFields, type DxfModeler } from './modeler.js'
import { tag, point, whole } from './fields.js'
import { emitHatch, type DxfHatch } from './hatch.js'
import { emitMesh, type DxfMesh } from './mesh.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { dxfValue } from './document.js'
import { textFields, type DxfTextProperties, type DxfAttributeExtension, type DxfTextAlignment } from './textentities.js'
import { dxf3dLineFields, dxfArcAlignedTextFields, dxfRTextFields, type Dxf3dLine, type DxfArcAlignedText, type DxfRText } from './extentities.js'
import type { DxfMText } from './mtext.js'
export { mtext } from './mtext.js'

export type DxfPoint = readonly [number, number, number?]
export interface DxfVertex {
  x: number
  y: number
  startWidth?: number
  endWidth?: number
  bulge?: number
  id?: number
}
export interface DxfAttribute extends DxfTextProperties {
  tag: string
  flags?: number
  locked?: boolean
  fieldLength?: number
  attributeVersion?: number
  secondaryAlignment?: DxfTextAlignment
  extension?: DxfAttributeExtension
  multiline?: DxfMText
}

export type DxfEntity = {
  material?: string
  entityVisualStyle?: string
  layer?: string
  color?: number
  trueColor?: number
  lineType?: string
  lineWeight?: number
  extrusion?: DxfPoint
  extra?: readonly DxfGroup[]
} & (
    | DxfCoordinationModel
    | DxfOleFrame
    | (DxfProxy & { type: 'ACAD_PROXY_ENTITY' })
    | DxfLight
    | DxfSectionLine
    | DxfPrimitive
    | Dxf3dLine
    | DxfArcAlignedText
    | DxfRText
    | DxfLightweightPolyline
    | (DxfPolyline & { sequenceEnd?: DxfBoundaryStyle })
    | ({ type: 'TEXT' } & DxfTextProperties)
    | DxfMText
    | ({ type: 'ATTDEF'; prompt: string } & DxfAttribute)
    | {
      type: 'INSERT'
      position: DxfPoint
      name: string
      scale?: DxfPoint
      rotation?: number
      columns?: number
      rows?: number
      columnSpacing?: number
      rowSpacing?: number
      attributes?: readonly DxfAttribute[]
      sequenceEnd?: DxfBoundaryStyle
    }
    | DxfTable
    | DxfSpline
    | DxfHelix
    | DxfViewport
    | DxfRaster
    | DxfUnderlay
    | DxfShape
    | DxfMline
    | { type: 'HATCH'; loops: readonly (readonly DxfVertex[])[] }
    | (DxfSurface & { storage: 'inline' })
    | (DxfModeler & { storage: 'inline' })
    | DxfDimension
    | DxfLeader
    | DxfTolerance
    | DxfMultiLeader
    | DxfHatch
    | DxfMesh
    | { type: 'CUSTOM'; name: string; fields: readonly DxfGroup[] }
  )

export function dxfPoint(record: DxfRecord, code = 10, occurrence = 0): [number, number, number] {
  const x = dxfValue(record, code, occurrence)
  const y = dxfValue(record, code + 10, occurrence)
  const z = dxfValue(record, code + 20, occurrence)
  if (typeof x !== 'number' || typeof y !== 'number' || (z !== undefined && typeof z !== 'number')) throw new RangeError('Missing DXF point ' + code)
  return [x, y, z ?? 0]
}

export function dxfVertices(record: DxfRecord): DxfVertex[] {
  return Array.from(dxfLightweightPolyline(record).vertices)
}

export function dxfText(record: DxfRecord): string {
  const pieces: string[] = []
  let depth = 0
  for (const g of record.groups) {
    if (g.code === 1001 || g.code === 101) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      continue
    }
    if (depth) continue
    if (g.code === 1 || (record.type === 'MTEXT' && g.code === 3)) {
      if (typeof g.value !== 'string') throw new TypeError('Expected DXF text')
      pieces.push(g.value)
      if (g.code === 1) return pieces.join('')
    }
  }
  throw new SyntaxError('Missing DXF text')
}

function fields(out: DxfGroup[], groups: readonly DxfGroup[]): void {
  for (const g of groups) {
    if (g.code === 0) throw new RangeError('Embedded DXF record in entity fields')
    out.push({ ...g })
  }
}

export function emitEntity(out: DxfGroup[], e: DxfEntity, version: string, owner: string, handle: () => string, attachments: AttachmentBinding, paper = false): string {
  const modern = version >= 'AC1012'
  const name = e.type === 'CUSTOM' ? e.name : coordinationName(e.type)
  if (!/^[A-Za-z0-9_$-]+(?: [A-Za-z0-9_$-]+)*$/.test(name) || ['SECTION', 'ENDSEC', 'EOF', 'BLOCK', 'ENDBLK'].includes(name.toUpperCase())) throw new RangeError('Invalid DXF entity type')
  if ((!modern && ['MTEXT', 'SPLINE'].includes(e.type)) ||
    (version < 'AC1014' && ['HATCH', 'MPOLYGON', 'LWPOLYLINE'].includes(e.type))) throw new RangeError(name + ' requires a newer DXF version')
  if (version < 'AC1018' && e.type === 'MESH') throw new RangeError('MESH requires AC1018 or later')
  if (version < 'AC1015' && e.type === 'MPOLYGON') throw new RangeError('MPOLYGON requires AC1015 or later')
  const sub = (s: string) => { if (modern) out.push(tag(100, 'AcDb' + s)) }
  const begin = (type: string, parent: string) => {
    const id = handle()
    out.push(tag(0, type), tag(5, id))
    if (modern) out.push(tag(330, parent))
    sub('Entity')
    if (paper) out.push(tag(67, 1))
    out.push(tag(8, e.layer ?? '0'))
    return id
  }
  function endSequence(parent: string, style?: DxfBoundaryStyle) {
    for (const field of dxfBlockBoundaryGroups({
      layer: e.layer ?? '0', paper: paper || undefined, ...style, type: 'SEQEND', handle: handle(), owner: modern ? parent : undefined
    }, version)) out.push(field)
  }
  const id = begin(name, owner)
  if (e.lineType !== undefined) out.push(tag(6, e.lineType))
  if (e.color !== undefined) out.push(tag(62, whole(e.color, 0, 256)))
  if (e.trueColor !== undefined) {
    if (version < 'AC1018') throw new RangeError('DXF true color requires AC1018')
    out.push(tag(420, whole(e.trueColor, 0, 0xffffff)))
  }
  if (e.material !== undefined || e.entityVisualStyle !== undefined) {
    if (version < 'AC1021') throw new RangeError('DXF appearance references require AC1021')
    if (e.material !== undefined) out.push(tag(347, objectId(e.material)))
    if (e.entityVisualStyle !== undefined) out.push(tag(348, objectId(e.entityVisualStyle)))
  }
  if (e.lineWeight !== undefined) {
    if (version < 'AC1015') throw new RangeError('DXF line weight requires AC1015')
    out.push(tag(370, e.lineWeight))
  }
  switch (e.type) {
    case 'ACAD_TABLE':
      for (const field of dxfTableFields(e, version)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'OLEFRAME': case 'OLE2FRAME':
      if (!modern) throw new RangeError('DXF OLE frame requires AC1012')
      if (e.extra?.length) throw new RangeError('Use DXF OLE frame XDATA for application data')
      if (e.type === 'OLE2FRAME' && e.paper !== undefined && e.paper !== paper) throw new RangeError('DXF OLE frame space mismatch')
      for (const g of dxfOleFrameFields(e.type === 'OLE2FRAME' ? { ...e, paper } : e)) out.push(g)
      return id
    case 'ACAD_PROXY_ENTITY':
      if (!modern) throw new RangeError('DXF proxy requires AC1012')
      if (e.extra?.length) throw new RangeError('Use DXF proxy XDATA for application data')
      for (const g of dxfProxyFields(e)) out.push(g)
      return id
    case 'SECTIONLINE':
      if (version < 'AC1027') throw new RangeError('DXF SECTIONLINE requires AC1027')
      if (e.extra?.length || e.extrusion) throw new RangeError('Use DXF section line vertices and XDATA')
      for (const g of dxfSectionLineFields(e)) out.push(g)
      return id
    case 'LIGHT':
      if (version < 'AC1015') throw new RangeError('DXF LIGHT requires AC1015')
      for (const g of dxfLightFields(e)) out.push(g)
      if (e.extra) fields(out, e.extra)
      return id
    case 'VIEWPORT':
      if (!paper) throw new RangeError('DXF VIEWPORT requires paper space')
      for (const g of dxfViewportFields(e, version)) out.push(g)
      if (e.extra) fields(out, e.extra)
      return id
    case 'COORDINATION MODEL': case 'IMAGE': case 'WIPEOUT': case 'PDFUNDERLAY': case 'DWFUNDERLAY': case 'DGNUNDERLAY':
      if (e.type === 'COORDINATION MODEL' && version < 'AC1027') throw new RangeError('DXF coordination models require AC1027')
      if (!modern) throw new RangeError('DXF attachments require AC1012')
      for (const field of attachments.fields(e, id)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'DIMENSION': case 'ARC_DIMENSION': case 'LARGE_RADIAL_DIMENSION':
      for (const field of dxfDimensionFields(e, version)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'LEADER': case 'TOLERANCE':
      if (!modern) throw new RangeError('DXF leader and tolerance require AC1012')
      for (const field of dxfLeaderFields(e)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'MULTILEADER': case 'MLEADER':
      if (version < 'AC1015') throw new RangeError('DXF multileader requires AC1015')
      for (const field of dxfMultiLeaderFields(e)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'POINT': case 'LINE': case 'RAY': case 'XLINE': case 'CIRCLE': case 'ARC':
    case 'ELLIPSE': case '3DFACE': case 'SOLID': case 'TRACE':
      for (const field of newPrimitiveFields(e, version)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case '3DLINE':
      for (const field of dxf3dLineFields(e, version)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'ARCALIGNEDTEXT':
      if (!modern) throw new RangeError('ARCALIGNEDTEXT requires AC1012')
      for (const field of dxfArcAlignedTextFields(e)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'RTEXT':
      if (!modern) throw new RangeError('RTEXT requires AC1012')
      for (const field of dxfRTextFields(e)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'SHAPE':
      sub('Shape')
      emitShape(out, e)
      break
    case 'MLINE':
      if (!modern) throw new RangeError('MLINE requires AC1012')
      for (const field of dxfMlineFields(e)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'LWPOLYLINE':
      emitLightweight(out, e)
      break
    case 'POLYLINE':
      emitPolyline(out, e, modern, () => begin('VERTEX', id), () => { if (e.extra) fields(out, e.extra) })
      endSequence(id, e.sequenceEnd)
      return id
    case 'TEXT': case 'MTEXT': case 'ATTDEF':
      for (const field of textFields(e, version, true)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'INSERT':
      if (e.sequenceEnd && !e.attributes?.length) throw new RangeError('DXF attribute sequence is empty')
      sub((e.rows ?? 1) > 1 || (e.columns ?? 1) > 1 ? 'MInsertBlock' : 'BlockReference')
      if (e.attributes?.length) out.push(tag(66, 1))
      out.push(tag(2, e.name), ...point(10, e.position))
      if (e.scale) {
        const [x, y, z = 1] = e.scale
        if (!x || !y || !z) throw new RangeError('Zero DXF insert scale')
        out.push(tag(41, x), tag(42, y), tag(43, z))
      }
      if (e.rotation !== undefined) out.push(tag(50, e.rotation))
      if (e.columns !== undefined) out.push(tag(70, whole(e.columns, 1, 32767)))
      if (e.rows !== undefined) out.push(tag(71, whole(e.rows, 1, 32767)))
      if (e.columnSpacing !== undefined) out.push(tag(44, e.columnSpacing))
      if (e.rowSpacing !== undefined) out.push(tag(45, e.rowSpacing))
      if (e.attributes?.length) {
        if (e.extrusion) out.push(...point(210, e.extrusion))
        if (e.extra) fields(out, e.extra)
        for (const a of e.attributes) {
          begin('ATTRIB', id)
          for (const field of textFields({ ...a, type: 'ATTRIB' }, version, true)) out.push(field)
        }
        endSequence(id, e.sequenceEnd)
        return id
      }
      break
    case 'SPLINE': case 'HELIX':
      if (e.type === 'HELIX' && version < 'AC1021') throw new RangeError('HELIX requires AC1021')
      for (const field of e.type === 'SPLINE' ? dxfSplineFields(e) : dxfHelixFields(e)) out.push(field)
      if (e.extra) fields(out, e.extra)
      return id
    case 'HATCH':
    case 'MPOLYGON':
      if ('loops' in e) {
        const paths = e.loops.map((vertices, i) => ({ vertices, flags: i ? 2 : 3 }))
        emitHatch(out, { type: 'HATCH', paths, extrusion: e.extrusion }, version)
      } else emitHatch(out, e, version)
      break
    case 'MESH': emitMesh(out, e); break
    case 'SURFACE': case 'PLANESURFACE': case 'EXTRUDEDSURFACE':
    case 'LOFTEDSURFACE': case 'REVOLVEDSURFACE': case 'SWEPTSURFACE':
      if (version < 'AC1018' || version >= 'AC1027' || e.storage !== 'inline') throw new RangeError('Inline DXF surfaces require AC1018 through AC1024')
      if (e.extra?.length || e.extrusion) throw new RangeError('Use DXF surface parameters and XDATA')
      for (const field of dxfSurfaceFields(e)) out.push(field)
      return id
    case 'BODY':
    case '3DSOLID':
    case 'REGION':
      if (!modern || version >= 'AC1027') throw new RangeError('Inline DXF modeler data requires AC1012 through AC1024')
      for (const field of dxfModelerFields(e)) out.push(field)
      break
    case 'CUSTOM': fields(out, e.fields); break
    default: throw new TypeError('Unknown DXF entity')
  }
  if (e.extrusion && !['HATCH', 'MPOLYGON'].includes(e.type)) out.push(...point(210, e.extrusion))
  if (e.extra) fields(out, e.extra)
  return id
}
