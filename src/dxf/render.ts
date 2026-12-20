import type { Font } from '../font.js'
import { winAnsiCodeForCodePoint } from '../pdf/pdf-encoding.js'
import type { ImageDrawOptions, PaintValue, RenderBackend, TextDrawOptions } from '../renderer/backend.js'
import { renderPage } from '../renderer/renderer.js'
import type {
  RenderDocument,
  RenderGroup,
  RenderImage,
  RenderLine,
  RenderNode,
  RenderPage,
  RenderPath,
  RenderRect,
  RenderText,
} from '../types/render.js'
import {
  dxfExternalDefinition,
  dxfRaster,
  dxfRasterPoint,
  dxfUnderlay,
  dxfUnderlayTransform,
  type DxfImageDefinition,
  type DxfUnderlayDefinition,
} from './attachments.js'
import { readDxf } from './codec.js'
import {
  composeDxfTransforms,
  dxfInsert,
  dxfInsertTransform,
  dxfOcsTransform,
  dxfTransformPoint,
  type DxfTransform,
} from './coordinates.js'
import { dxfSectionLine } from './cutplanes.js'
import { dxfDimensionGeometry } from './dimblocks.js'
import { dxfDimension } from './dimensions.js'
import { dxfHeader, dxfRecords, dxfValue, type DxfRecord } from './document.js'
import type { DxfLayer } from './drawing.js'
import type { DxfEntity, DxfPoint } from './entities.js'
import { dxf3dLine, dxfArcAlignedGlyphs, dxfArcAlignedText, dxfRText } from './extentities.js'
import type { DxfDocument } from './groups.js'
import { dxfHatch, type DxfGradient, type DxfHatch } from './hatch.js'
import {
  generateDxfHatchPatternSegments,
  sampleDxfHatchRings,
  selectActiveDxfHatchRings,
} from './hatchrender.js'
import { dxfLayouts, dxfPlotScale, dxfPrintableSize, type DxfLayoutEntry } from './layouts.js'
import { dxfLeader, dxfTolerance } from './leaders.js'
import { dxfMesh } from './mesh.js'
import { dxfModelerPayload, modelerStorage } from './modeler.js'
import { dxfModelCurvePoint, dxfModelSurfacePoint } from './modeleval.js'
import { dxfModelGeometry } from './modelgeometry.js'
import {
  decodeDxfSpecialChars,
  dxfPlainText,
  parseDxfMText,
  parseDxfSingleText,
  type DxfTextRunStyle,
} from './mtextformat.js'
import { dxfMultiLeader } from './multileader.js'
import { dxfMline, dxfMlineStyle, dxfShape, type DxfMlineStyle } from './multilines.js'
import { dxfNamedObject, objectId, type DxfSortTable } from './namedobjects.js'
import { dxfBulgePoint, dxfLightweightPolyline, dxfPolyline } from './polylines.js'
import { dxfFaceEdges, dxfPrimitiveBounds, dxfPrimitivePoint } from './primitivegeometry.js'
import { dxfPrimitive, type DxfPrimitive } from './primitives.js'
import { dxfGraphicCommand, type DxfGraphicString } from './proxycommands.js'
import { dxfProxyGraphics } from './proxygraphics.js'
import { readSab, type DxfSabDocument } from './sab.js'
import { dxfSabTopology } from './sabgeometry.js'
import { dxfSat, readSatText, type DxfSatDocument } from './sat.js'
import { dxfSatTopology, type DxfSatTopology } from './sattopology.js'
import { dxfDictionary, dxfSequences, type DxfSequence } from './sections.js'
import type { DxfSlide } from './slide.js'
import { dxfEvaluateSpline, dxfHelix, dxfHelixPoint, dxfSpline } from './splines.js'
import {
  dxfAciHex,
  dxfLineWeightPt,
  dxfRgbHex,
  dxfTransparencyToOpacity,
  dxfUnitToPt,
} from './styles.js'
import { dxfLayer, dxfLayerTransparency, dxfLineType, type DxfLineType } from './symbols.js'
import { dxfTableGeometry } from './tableblocks.js'
import { dxfTable } from './tables.js'
import { dxfTableStyle, dxfTableStyles, type DxfTableStyle } from './tabular.js'
import { dxfTextEntity, type DxfTextProperties } from './textentities.js'
import { dxfTextStyle, type DxfTextStyle } from './textstyle.js'
import { dxfVariable } from './variables.js'
import { dxfViewport, dxfViewportLinks, dxfViewportScale, dxfViewportTransform } from './views.js'

export type DxfInput = DxfDocument | Uint8Array | ArrayBuffer | string

export interface DxfBounds {
  min: [number, number, number]
  max: [number, number, number]
  empty: boolean
}

export interface DxfRenderOptions {
  /** Target space: 'model' (default), 'active' (active layout/model), 'layouts' (all paper layouts, or model if none), or a specific layout name. */
  space?: 'model' | 'active' | 'layouts' | (string & {})
  /** Page or target box X offset in pt (default 0). */
  x?: number
  /** Page or target box Y offset in pt (default 0). */
  y?: number
  /** Page width in pt when fitting or when paper size is absent (default 595.28 = A4 portrait or auto-oriented). */
  width?: number
  /** Page height in pt when fitting or when paper size is absent (default 841.89). */
  height?: number
  /** Margin padding in pt around fitted model drawings (default 18). */
  padding?: number
  /** Explicit scale in pt per drawing unit. Omit to fit into width x height (or use layout plot scale). */
  scale?: number
  /** Page background hex color (default '#ffffff'; pass undefined or '' for transparent). */
  background?: string
  /** Adapt ACI index 7 for light backgrounds (default true -> '#000000'; false -> '#ffffff'). */
  lightBackground?: boolean
  /** View direction vector from target toward eye for 3D model projection (default [0, 0, 1] or active VPORT). */
  viewDirection?: DxfPoint
  /** View target point in WCS (default [0, 0, 0] or active VPORT). */
  viewTarget?: DxfPoint
  /** View twist angle in degrees (default 0). */
  viewTwist?: number
  /** Registered OpenType fonts keyed by font ID or style/family name. */
  fonts?: Readonly<Record<string, Font>>
  /** Fallback font ID when `fonts` is supplied (default 'default'). */
  defaultFontId?: string
  /** External raster image bytes keyed by definition key, file path, or basename. */
  images?: Readonly<Record<string, string | Uint8Array>>
  /** Respect layer plot=false flag (default false for screen/Web preview, true in dxfToPdf when plotMode is enabled). */
  plotMode?: boolean
  /** Minimum hairline stroke width in pt (default 0.35). */
  minStrokeWidth?: number
  /** Whether to scale lineweights physically into pt (default true). */
  useLineWeights?: boolean
  /** Force synthesizing dimension geometry even when a *D anonymous block exists (default false). */
  regenerateDimensions?: boolean
  /** Emit PDF Optional Content Group metadata per DXF layer on top-level model/paper groups (default false). */
  emitOptionalContent?: boolean
}

const IDENTITY_TRANSFORM: DxfTransform = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]

interface BlockDef {
  name: string
  handle?: string
  base: [number, number, number]
  sequences: DxfSequence[]
}

interface ResolvedStyle {
  color: string
  trueColor?: number
  aci: number
  opacity: number
  strokeWidth: number
  dash?: number[]
  complexText?: { lt: DxfLineType; patternUnitToPt: number }
  layerName: string
  visible: boolean
}

interface InheritedContext {
  layerName: string
  blockColorAci?: number
  blockTrueColor?: number
  blockLineWeight?: number
  blockLineType?: string
  transform: DxfTransform
}

interface Camera2D {
  right: [number, number, number]
  up: [number, number, number]
  forward: [number, number, number]
  target: [number, number, number]
  isStandard2D: boolean
}

interface ViewportMapper {
  camera: Camera2D
  scale: number
  ltScalePtPerUnit?: number
  centerU: number
  centerV: number
  pageCenterX: number
  pageCenterY: number
  viewMinU: number
  viewMinV: number
  viewMaxU: number
  viewMaxV: number
}

interface DrawingEnvironment {
  doc: DxfDocument
  layers: Map<string, DxfLayer>
  layerHandles: Map<string, string>
  lineTypes: Map<string, DxfLineType>
  textStyles: Map<string, DxfTextStyle>
  textStylesByHandle: Map<string, DxfTextStyle>
  mlineStyles: Map<string, DxfMlineStyle>
  tableStyles: Map<string, DxfTableStyle>
  blocks: Map<string, BlockDef>
  blocksByHandle: Map<string, BlockDef>
  blockHandles: Map<string, string>
  sortTables: Map<string, DxfSortTable>
  imageDefs: Map<string, DxfImageDefinition>
  underlayDefs: Map<string, DxfUnderlayDefinition>
  ltscale: number
  celtscale: number
  psltscale: number
  celweight: number
  lwdefaultMm: number
  lwdisplay: boolean
  pdmode: number
  pdsize: number
  fillmode: boolean
  mirrtext: boolean
  insunits: number
  lightBackground: boolean
  plotMode: boolean
  minStrokeWidth: number
  useLineWeights: boolean
  regenerateDimensions: boolean
  background: string
  fonts?: Readonly<Record<string, Font>>
  defaultFontId: string
  inputImages?: Readonly<Record<string, string | Uint8Array>>
  outputImages: Record<string, string | Uint8Array>
}

export function ensureDxfDocument(input: DxfInput): DxfDocument {
  if (typeof input === 'string' || input instanceof Uint8Array || input instanceof ArrayBuffer) {
    return readDxf(input)
  }
  return input
}

function headerVar<T>(doc: DxfDocument, name: string, fallback: T): T {
  const v = dxfVariable(doc, name)
  return (v as T | undefined) ?? fallback
}

function buildCamera(direction?: DxfPoint, target?: DxfPoint, twistDeg = 0): Camera2D {
  const tx = target?.[0] ?? 0
  const ty = target?.[1] ?? 0
  const tz = target?.[2] ?? 0
  const dx = direction?.[0] ?? 0
  const dy = direction?.[1] ?? 0
  const dz = direction?.[2] ?? 1
  const len = Math.hypot(dx, dy, dz) || 1
  const fx = dx / len, fy = dy / len, fz = dz / len

  let rx: number, ry: number, rz: number
  if (Math.abs(fx) < 1 / 64 && Math.abs(fy) < 1 / 64) {
    // Looking nearly along +-Z: align world +Y as screen up.
    rx = fz >= 0 ? 1 : -1
    ry = 0
    rz = 0
  } else {
    // right = normalize([0, 0, 1] x forward) = normalize([-fy, fx, 0])
    const rLen = Math.hypot(-fy, fx) || 1
    rx = -fy / rLen
    ry = fx / rLen
    rz = 0
  }
  // up = forward x right
  let ux = fy * rz - fz * ry
  let uy = fz * rx - fx * rz
  let uz = fx * ry - fy * rx
  const uLen = Math.hypot(ux, uy, uz) || 1
  ux /= uLen; uy /= uLen; uz /= uLen

  if (twistDeg !== 0) {
    const rad = (twistDeg * Math.PI) / 180
    const c = Math.cos(rad), s = Math.sin(rad)
    const nrx = rx * c + ux * s
    const nry = ry * c + uy * s
    const nrz = rz * c + uz * s
    const nux = -rx * s + ux * c
    const nuy = -ry * s + uy * c
    const nuz = -rz * s + uz * c
    rx = nrx; ry = nry; rz = nrz
    ux = nux; uy = nuy; uz = nuz
  }

  const isStandard2D = Math.abs(fx) < 1e-9 && Math.abs(fy) < 1e-9 && fz > 0 && twistDeg === 0 && tx === 0 && ty === 0 && tz === 0
  return {
    right: [rx, ry, rz],
    up: [ux, uy, uz],
    forward: [fx, fy, fz],
    target: [tx, ty, tz],
    isStandard2D,
  }
}

function projectToCamera(cam: Camera2D, p: DxfPoint): [number, number] {
  if (cam.isStandard2D) return [p[0], p[1]]
  const px = p[0] - cam.target[0]
  const py = p[1] - cam.target[1]
  const pz = (p[2] ?? 0) - cam.target[2]
  return [
    px * cam.right[0] + py * cam.right[1] + pz * cam.right[2],
    px * cam.up[0] + py * cam.up[1] + pz * cam.up[2],
  ]
}

function mapWorldToPage(m: ViewportMapper, p: DxfPoint): [number, number] {
  const [u, v] = projectToCamera(m.camera, p)
  return [
    m.pageCenterX + (u - m.centerU) * m.scale,
    m.pageCenterY - (v - m.centerV) * m.scale,
  ]
}

function ocsToWorldTransform(extrusion?: DxfPoint): DxfTransform {
  if (!extrusion) return IDENTITY_TRANSFORM
  const [nx, ny, nz = 1] = extrusion
  if (Math.abs(nx) < 1e-12 && Math.abs(ny) < 1e-12 && nz > 0) return IDENTITY_TRANSFORM
  return dxfOcsTransform(extrusion)
}

function applyOcsAndTransform(localPt: DxfPoint, extrusion: DxfPoint | undefined, outer: DxfTransform): [number, number, number] {
  const ocs = ocsToWorldTransform(extrusion)
  const world = ocs === IDENTITY_TRANSFORM ? [localPt[0], localPt[1], localPt[2] ?? 0] as [number, number, number] : dxfTransformPoint(ocs, localPt)
  return outer === IDENTITY_TRANSFORM ? world : dxfTransformPoint(outer, world)
}

function readNamedBlocks(doc: DxfDocument): { name: string; header: DxfRecord; records: DxfRecord[] }[] {
  const result: { name: string; header: DxfRecord; records: DxfRecord[] }[] = []
  let header: DxfRecord | undefined
  let records: DxfRecord[] = []
  for (const record of dxfRecords(doc, 'BLOCKS')) {
    if (record.type === 'BLOCK') {
      header = record
      records = []
    } else if (record.type === 'ENDBLK') {
      if (header) {
        const name = dxfValue(header, 2)
        if (typeof name === 'string' && name.length > 0) {
          result.push({ name, header, records })
        }
      }
      header = undefined
      records = []
    } else if (header) {
      records.push(record)
    }
  }
  return result
}

function buildEnvironment(doc: DxfDocument, options: DxfRenderOptions): DrawingEnvironment {
  const lightBackground = options.lightBackground ?? (
    options.background === undefined || options.background === '' ? true : !isDarkHex(options.background)
  )
  const layers = new Map<string, DxfLayer>()
  const layerHandles = new Map<string, string>()
  const lineTypes = new Map<string, DxfLineType>()
  const textStyles = new Map<string, DxfTextStyle>()
  const textStylesByHandle = new Map<string, DxfTextStyle>()
  const blockHandles = new Map<string, string>()

  for (const r of dxfRecords(doc, 'TABLES')) {
    const name = dxfValue(r, 2)
    if (typeof name !== 'string' || !name.trim()) continue
    if (r.type === 'LAYER') {
      const l = dxfLayer(r)
      const key = l.name.toUpperCase()
      layers.set(key, l)
      const h = dxfValue(r, 5)
      if (typeof h === 'string' && /^[a-f0-9]+$/i.test(h)) layerHandles.set(objectId(h), key)
    } else if (r.type === 'LTYPE') {
      const lt = dxfLineType(r)
      lineTypes.set(lt.name.toUpperCase(), lt)
    } else if (r.type === 'STYLE') {
      const st = dxfTextStyle(r)
      if (st.name) textStyles.set(st.name.toUpperCase(), st)
      const h = dxfValue(r, 5)
      if (typeof h === 'string' && /^[a-f0-9]+$/i.test(h)) textStylesByHandle.set(objectId(h), st)
    } else if (r.type === 'BLOCK_RECORD') {
      const h = dxfValue(r, 5)
      if (typeof h === 'string' && /^[a-f0-9]+$/i.test(h)) {
        blockHandles.set(name.toUpperCase(), objectId(h))
      }
    }
  }
  if (!layers.has('0')) layers.set('0', { name: '0', color: 7, lineType: 'CONTINUOUS' })

  const mlineStyles = new Map<string, DxfMlineStyle>()
  const sortTables = new Map<string, DxfSortTable>()
  const objects = dxfRecords(doc, 'OBJECTS')
  const rootDict = objects[0]?.type === 'DICTIONARY' ? dxfDictionary(objects[0]) : undefined
  if (rootDict) {
    const mlHandle = rootDict.get('ACAD_MLINESTYLE')
    if (mlHandle) {
      const mlDictRec = objects.find(r => r.type === 'DICTIONARY' && objectId(String(dxfValue(r, 5) ?? '0')) === objectId(mlHandle))
      if (mlDictRec) {
        for (const [k, target] of dxfDictionary(mlDictRec)) {
          const rec = objects.find(r => r.type === 'MLINESTYLE' && objectId(String(dxfValue(r, 5) ?? '0')) === objectId(target))
          if (rec) {
            mlineStyles.set(k.toUpperCase(), dxfMlineStyle(rec))
          }
        }
      }
    }
  }
  const imageDefs = new Map<string, DxfImageDefinition>()
  const underlayDefs = new Map<string, DxfUnderlayDefinition>()
  for (const r of objects) {
    if (r.type === 'SORTENTSTABLE') {
      const data = dxfNamedObject(r).data
      if (data.type === 'SORTENTSTABLE') {
        sortTables.set(objectId(data.block), data)
      }
    } else if (r.type === 'IMAGEDEF') {
      const h = dxfValue(r, 5)
      const def = dxfExternalDefinition(r)
      if (typeof h === 'string' && /^[a-f0-9]+$/i.test(h) && def.type === 'IMAGEDEF') {
        imageDefs.set(objectId(h), def)
      }
    } else if (r.type === 'PDFDEFINITION' || r.type === 'DWFDEFINITION' || r.type === 'DGNDEFINITION') {
      const h = dxfValue(r, 5)
      const def = dxfExternalDefinition(r)
      if (typeof h === 'string' && /^[a-f0-9]+$/i.test(h) && (def.type === 'PDFDEFINITION' || def.type === 'DWFDEFINITION' || def.type === 'DGNDEFINITION')) {
        underlayDefs.set(objectId(h), def)
      }
    }
  }

  const tableStyles = new Map<string, DxfTableStyle>()
  for (const [name, rec] of dxfTableStyles(doc)) {
    tableStyles.set(name.toUpperCase(), dxfTableStyle(rec))
  }

  const blocks = new Map<string, BlockDef>()
  const blocksByHandle = new Map<string, BlockDef>()
  for (const b of readNamedBlocks(doc)) {
    const key = b.name.toUpperCase()
    const bx = Number(dxfValue(b.header, 10) ?? 0)
    const by = Number(dxfValue(b.header, 20) ?? 0)
    const bz = Number(dxfValue(b.header, 30) ?? 0)
    const bh = blockHandles.get(key)
    const orderedRecords = bh && sortTables.has(bh)
      ? sortSequenceRecords(sortTables.get(bh)!, b.records)
      : b.records
    const def: BlockDef = {
      name: b.name,
      ...(bh ? { handle: bh } : {}),
      base: [Number.isFinite(bx) ? bx : 0, Number.isFinite(by) ? by : 0, Number.isFinite(bz) ? bz : 0],
      sequences: dxfSequences(orderedRecords),
    }
    blocks.set(key, def)
    if (bh) blocksByHandle.set(bh, def)
    const hdrHandle = dxfValue(b.header, 5)
    if (typeof hdrHandle === 'string' && /^[a-f0-9]+$/i.test(hdrHandle)) {
      blocksByHandle.set(objectId(hdrHandle), def)
    }
  }

  const lwdisplayRaw = headerVar<number | boolean>(doc, '$LWDISPLAY', true)
  const lwdisplay = typeof lwdisplayRaw === 'boolean' ? lwdisplayRaw : Number(lwdisplayRaw) !== 0
  const lwdefaultRaw = Number(dxfHeader(doc, '$LWDEFAULT')[0]?.value ?? 25)
  const lwdefaultMm = Number.isFinite(lwdefaultRaw) && lwdefaultRaw >= 0 ? Math.max(0.05, lwdefaultRaw / 100) : 0.25

  return {
    doc,
    layers,
    layerHandles,
    lineTypes,
    textStyles,
    textStylesByHandle,
    mlineStyles,
    tableStyles,
    blocks,
    blocksByHandle,
    blockHandles,
    sortTables,
    imageDefs,
    underlayDefs,
    ltscale: Math.max(1e-4, Number(headerVar(doc, '$LTSCALE', 1)) || 1),
    celtscale: Math.max(1e-4, Number(headerVar(doc, '$CELTSCALE', 1)) || 1),
    psltscale: Number(headerVar(doc, '$PSLTSCALE', 1)),
    celweight: Number(headerVar(doc, '$CELWEIGHT', -1)),
    lwdefaultMm,
    lwdisplay,
    pdmode: Number(headerVar(doc, '$PDMODE', 0)) || 0,
    pdsize: Number(headerVar(doc, '$PDSIZE', 0)) || 0,
    fillmode: Number(headerVar(doc, '$FILLMODE', 1)) !== 0,
    mirrtext: Number(headerVar(doc, '$MIRRTEXT', 0)) !== 0,
    insunits: Number(headerVar(doc, '$INSUNITS', 0)) || 0,
    lightBackground,
    plotMode: options.plotMode ?? false,
    minStrokeWidth: options.minStrokeWidth ?? 0.35,
    useLineWeights: options.useLineWeights ?? lwdisplay,
    regenerateDimensions: options.regenerateDimensions ?? false,
    background: options.background ?? '#ffffff',
    fonts: options.fonts,
    defaultFontId: options.defaultFontId ?? 'default',
    inputImages: options.images,
    outputImages: {},
  }
}

function isDarkHex(hex: string): boolean {
  const s = hex.trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(s)) return false
  const r = parseInt(s.slice(1, 3), 16)
  const g = parseInt(s.slice(3, 5), 16)
  const b = parseInt(s.slice(5, 7), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b < 128
}

function parseHexHandleKey(raw: string): bigint | undefined {
  const id = objectId(raw)
  return /^[0-9A-F]+$/.test(id) ? BigInt('0x' + id) : undefined
}

function sortSequenceRecords(table: DxfSortTable, records: readonly DxfRecord[]): DxfRecord[] {
  // Sort top-level sequences as indivisible units so POLYLINE..VERTEX..SEQEND and INSERT..ATTRIB..SEQEND stay intact.
  const keys = new Map<string, bigint>()
  for (const e of table.entries) {
    const id = objectId(e.entity)
    if (id === '0' || keys.has(id)) continue
    const sort = parseHexHandleKey(e.sort)
    if (sort !== undefined) keys.set(id, sort)
  }
  if (keys.size === 0) return [...records]
  const seqs = dxfSequences(records)
  const indexed = seqs.map((seq, index) => {
    const h = dxfValue(seq.header, 5)
    const id = typeof h === 'string' ? objectId(h) : ''
    const fallback = typeof h === 'string' ? parseHexHandleKey(h) : undefined
    const key = keys.get(id) ?? fallback ?? BigInt(index)
    return { seq, key, index }
  })
  indexed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.index - b.index))
  const out: DxfRecord[] = []
  for (const item of indexed) {
    out.push(item.seq.header)
    for (const c of item.seq.children) out.push(c)
    if (item.seq.end) out.push(item.seq.end)
  }
  return out
}

function entityCommonField(record: DxfRecord, code: number): number | string | undefined {
  let depth = 0
  for (let i = 1; i < record.groups.length; i++) {
    const g = record.groups[i]!
    if (g.code === 1001) break
    if (g.code === 100 && g.value !== 'AcDbEntity') break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      continue
    }
    if (depth === 0 && g.code === code && (typeof g.value === 'number' || typeof g.value === 'string')) {
      return g.value
    }
  }
  return undefined
}

function resolveEntityStyle(
  env: DrawingEnvironment,
  record: DxfRecord,
  ctx: InheritedContext,
  frozenLayers: ReadonlySet<string> | undefined,
  scalePtPerUnit: number,
): ResolvedStyle {
  const rawLayer = String(entityCommonField(record, 8) ?? '0')
  const effLayerName = rawLayer === '0' && ctx.layerName !== '0' ? ctx.layerName : rawLayer
  const layerKey = effLayerName.toUpperCase()
  const layer = env.layers.get(layerKey) ?? env.layers.get('0')!

  const hidden = entityCommonField(record, 60) === 1
  const layerOff = (layer.color ?? 7) < 0
  const layerFrozen = ((layer.flags ?? 0) & 1) !== 0 || (frozenLayers?.has(layerKey) ?? false)
  const nonPlottable = env.plotMode && layer.plot === false
  if (hidden || layerOff || layerFrozen || nonPlottable) {
    return { color: '#000000', aci: 7, opacity: 1, strokeWidth: env.minStrokeWidth, layerName: effLayerName, visible: false }
  }

  const entTrueColor = entityCommonField(record, 420)
  const entAciRaw = entityCommonField(record, 62)
  const entAci = typeof entAciRaw === 'number' ? entAciRaw : 256

  let colorHex: string
  let resolvedTrueColor: number | undefined
  let resolvedAci = 7

  if (typeof entTrueColor === 'number' && entTrueColor >= 0 && entTrueColor <= 0xffffff) {
    resolvedTrueColor = entTrueColor
    colorHex = dxfRgbHex(entTrueColor)
  } else if (entAci === 0) {
    // ByBlock
    if (ctx.blockTrueColor !== undefined) {
      resolvedTrueColor = ctx.blockTrueColor
      colorHex = dxfRgbHex(ctx.blockTrueColor)
    } else if (ctx.blockColorAci !== undefined && ctx.blockColorAci >= 1 && ctx.blockColorAci <= 255) {
      resolvedAci = ctx.blockColorAci
      colorHex = dxfAciHex(resolvedAci, env.lightBackground)
    } else if (layer.trueColor !== undefined) {
      resolvedTrueColor = layer.trueColor
      colorHex = dxfRgbHex(layer.trueColor)
    } else {
      resolvedAci = Math.max(1, Math.min(255, Math.abs(layer.color ?? 7) || 7))
      colorHex = dxfAciHex(resolvedAci, env.lightBackground)
    }
  } else if (entAci >= 1 && entAci <= 255) {
    resolvedAci = entAci
    colorHex = dxfAciHex(entAci, env.lightBackground)
  } else {
    // ByLayer (256 or omitted)
    if (layer.trueColor !== undefined) {
      resolvedTrueColor = layer.trueColor
      colorHex = dxfRgbHex(layer.trueColor)
    } else {
      resolvedAci = Math.max(1, Math.min(255, Math.abs(layer.color ?? 7) || 7))
      colorHex = dxfAciHex(resolvedAci, env.lightBackground)
    }
  }

  // Transparency: entity 440 overrides layer AcCmTransparency
  const entTrans = entityCommonField(record, 440)
  const layerTrans = dxfLayerTransparency(layer)
  const opacity = typeof entTrans === 'number'
    ? dxfTransparencyToOpacity(entTrans)
    : dxfTransparencyToOpacity(layerTrans)

  // Lineweight: entity 370 (-1 ByLayer, -2 ByBlock, -3 Default, >=0 1/100 mm)
  const entLwRaw = entityCommonField(record, 370)
  let lw = typeof entLwRaw === 'number' ? entLwRaw : -1
  if (lw === -2) lw = ctx.blockLineWeight ?? -1
  if (lw === -1) lw = layer.lineWeight ?? -3
  const strokeWidth = env.useLineWeights
    ? Math.max(env.minStrokeWidth, dxfLineWeightPt(lw, env.lwdefaultMm, env.minStrokeWidth))
    : env.minStrokeWidth

  // Linetype
  const entLtRaw = entityCommonField(record, 6)
  let ltName = typeof entLtRaw === 'string' ? entLtRaw.toUpperCase() : 'BYLAYER'
  if (ltName === 'BYBLOCK') ltName = (ctx.blockLineType ?? 'BYLAYER').toUpperCase()
  if (ltName === 'BYLAYER') ltName = (layer.lineType ?? 'CONTINUOUS').toUpperCase()

  let dash: number[] | undefined
  let complexText: { lt: DxfLineType; patternUnitToPt: number } | undefined
  if (ltName !== 'CONTINUOUS') {
    const lt = env.lineTypes.get(ltName)
    if (lt && lt.elements.length > 0) {
      const entLtScaleRaw = entityCommonField(record, 48)
      const entLtScale = typeof entLtScaleRaw === 'number' && entLtScaleRaw > 0 ? entLtScaleRaw : 1
      const patternUnitToPt = env.ltscale * env.celtscale * entLtScale * scalePtPerUnit
      const arr: number[] = []
      for (let i = 0; i < lt.elements.length; i++) {
        const el = lt.elements[i]!
        if (el.length > 0) {
          arr.push(Math.max(0.5, el.length * patternUnitToPt))
        } else if (el.length === 0) {
          // Dot
          arr.push(Math.max(0.6, strokeWidth))
        } else {
          // Negative = gap
          if (arr.length % 2 === 0) arr.push(Math.max(0.6, strokeWidth))
          arr.push(Math.max(0.5, -el.length * patternUnitToPt))
        }
      }
      if (arr.length >= 2) {
        if (arr.length % 2 === 1) arr.push(arr[arr.length - 1]!)
        dash = arr
      }
      if (lt.elements.some(e => typeof e.text === 'string' && e.text.length > 0)) {
        complexText = { lt, patternUnitToPt }
      }
    }
  }

  return {
    color: colorHex,
    ...(resolvedTrueColor !== undefined ? { trueColor: resolvedTrueColor } : {}),
    aci: resolvedAci,
    opacity,
    strokeWidth,
    ...(dash ? { dash } : {}),
    ...(complexText ? { complexText } : {}),
    layerName: effLayerName,
    visible: true,
  }
}

function transformMatrixScale(m: DxfTransform): number {
  const sx = Math.hypot(m[0], m[4], m[8])
  const sy = Math.hypot(m[1], m[5], m[9])
  return Math.max(1e-9, (sx + sy) * 0.5)
}

function resolveDxfFontId(
  env: DrawingEnvironment,
  styleName: string | undefined,
  fontOverride: string | undefined,
  bold: boolean,
  italic: boolean,
): { fontId: string; widthFactor: number; oblique: number; fixedHeight: number } {
  const style = styleName ? env.textStyles.get(styleName.toUpperCase()) : env.textStyles.get('STANDARD')
  const widthFactor = style?.widthFactor && style.widthFactor > 0 ? style.widthFactor : 1
  const oblique = style?.oblique ?? 0
  const fixedHeight = style?.fixedHeight && style.fixedHeight > 0 ? style.fixedHeight : 0
  const rawFont = (fontOverride ?? style?.font ?? '').trim()
  const baseName = rawFont.replace(/\.(?:shx|ttf|ttc|otf)$/i, '')

  if (env.fonts) {
    const keys = Object.keys(env.fonts)
    if (styleName && env.fonts[styleName]) return { fontId: styleName, widthFactor, oblique, fixedHeight }
    if (baseName && env.fonts[baseName]) return { fontId: baseName, widthFactor, oblique, fixedHeight }
    const lowerStyle = styleName?.toLowerCase()
    const lowerBase = baseName.toLowerCase()
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]!
      const lk = k.toLowerCase()
      if ((lowerStyle && lk === lowerStyle) || (lowerBase && lk === lowerBase)) {
        return { fontId: k, widthFactor, oblique, fixedHeight }
      }
    }
    if (env.fonts[env.defaultFontId]) {
      return { fontId: env.defaultFontId, widthFactor, oblique, fixedHeight }
    }
    if (keys.length > 0) {
      return { fontId: keys[0]!, widthFactor, oblique, fixedHeight }
    }
  }

  const lower = baseName.toLowerCase()
  if (lower.includes('cour') || lower.includes('mono')) {
    const id = bold && italic ? 'Courier-BoldOblique' : bold ? 'Courier-Bold' : italic ? 'Courier-Oblique' : 'Courier'
    return { fontId: id, widthFactor, oblique, fixedHeight }
  }
  if (lower.includes('times') || lower === 'romanc' || lower === 'romant') {
    const id = bold && italic ? 'Times-BoldItalic' : bold ? 'Times-Bold' : italic ? 'Times-Italic' : 'Times-Roman'
    return { fontId: id, widthFactor, oblique, fixedHeight }
  }
  const id = bold && italic ? 'Helvetica-BoldOblique' : bold ? 'Helvetica-Bold' : italic ? 'Helvetica-Oblique' : 'Helvetica'
  return { fontId: id, widthFactor, oblique, fixedHeight }
}

function hasValidPrimitiveMetrics(rec: DxfRecord): boolean {
  if (rec.type === 'CIRCLE' || rec.type === 'ARC') {
    const r = dxfValue(rec, 40)
    return typeof r === 'number' && Number.isFinite(r) && r > 0
  }
  if (rec.type === 'ELLIPSE') {
    const ratio = dxfValue(rec, 40)
    const mx = Number(dxfValue(rec, 11) ?? 0)
    const my = Number(dxfValue(rec, 21) ?? 0)
    const mz = Number(dxfValue(rec, 31) ?? 0)
    return typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0 && Math.hypot(mx, my, mz) > 1e-12
  }
  if (rec.type === 'RAY' || rec.type === 'XLINE') {
    const dx = Number(dxfValue(rec, 11) ?? 0)
    const dy = Number(dxfValue(rec, 21) ?? 0)
    const dz = Number(dxfValue(rec, 31) ?? 0)
    return Math.hypot(dx, dy, dz) > 1e-12
  }
  return true
}

function hasValidProxyGraphics(rec: DxfRecord): boolean {
  const native = rec.type === 'ACAD_PROXY_ENTITY'
  const begin = rec.groups.findIndex(g => g.code === 100 && (native
    ? g.value === 'AcDbProxyEntity' || g.value === 'AcDbZombieEntity'
    : g.value === 'AcDbEntity'))
  if (begin < 0) return false
  let sizeIdx = -1
  let endIdx = begin + 1
  for (let j = begin + 1; j < rec.groups.length; j++) {
    const code = rec.groups[j]!.code
    if (code === 100 || code === 1001) break
    if (code === 92 || code === 160) {
      sizeIdx = j
      endIdx = j + 1
      while (endIdx < rec.groups.length && (rec.groups[endIdx]!.code === 310 || rec.groups[endIdx]!.code === 999)) {
        endIdx++
      }
      break
    }
  }
  if (sizeIdx < 0) return false
  const size = Number(rec.groups[sizeIdx]!.value)
  if (!Number.isFinite(size) || size < 8) return false
  const chunks: Uint8Array[] = []
  let total = 0
  for (let i = sizeIdx + 1; i < endIdx; i++) {
    const g = rec.groups[i]!
    if (g.code === 999) continue
    if (!(g.value instanceof Uint8Array)) return false
    chunks.push(g.value)
    total += g.value.length
  }
  if (total !== size) return false
  const bytes = new Uint8Array(total)
  let at = 0
  for (const b of chunks) {
    bytes.set(b, at)
    at += b.length
  }
  const view = new DataView(bytes.buffer)
  if (view.getUint32(0, true) !== size) return false
  let cmdCount = 0
  for (let offset = 8; offset < size;) {
    if (size - offset < 8) return false
    const n = view.getUint32(offset, true)
    if (n < 8 || offset + n > size) return false
    cmdCount++
    offset += n
  }
  return view.getUint32(4, true) === cmdCount
}

function accumulateProxyGraphicsBounds(rec: DxfRecord, outer: DxfTransform, bounds: DxfBounds): void {
  if (!hasValidProxyGraphics(rec)) return
  const gfx = dxfProxyGraphics(rec)
  if (!gfx) return
  const tfStack: DxfTransform[] = [outer]
  for (const chunk of gfx.commands) {
    if (!SUPPORTED_PROXY_COMMANDS.has(chunk.type)) continue
    const cmd = dxfGraphicCommand(chunk)
    if (!cmd) continue
    const curTf = tfStack[tfStack.length - 1]!
    if ((cmd.type === 29 || cmd.type === 30) && cmd.matrix.length >= 12) {
      const mx = cmd.matrix
      tfStack.push(composeDxfTransforms(curTf, [
        mx[0]!, mx[1]!, mx[2]!, mx[3]!,
        mx[4]!, mx[5]!, mx[6]!, mx[7]!,
        mx[8]!, mx[9]!, mx[10]!, mx[11]!,
      ]))
    } else if (cmd.type === 31) {
      if (tfStack.length > 1) tfStack.pop()
    } else if (cmd.type === 1) {
      includeBoundsPoint(bounds, dxfTransformPoint(curTf, cmd.minimum))
      includeBoundsPoint(bounds, dxfTransformPoint(curTf, cmd.maximum))
    } else if (cmd.type === 2 || cmd.type === 4) {
      for (const f of [0, 0.25, 0.5, 0.75]) {
        includeBoundsPoint(bounds, dxfPrimitivePoint({ type: 'CIRCLE', center: cmd.center, radius: cmd.radius, extrusion: cmd.normal }, f, curTf))
      }
    } else if (cmd.type === 3 || cmd.type === 5) {
      includeBoundsPoint(bounds, dxfTransformPoint(curTf, cmd.first))
      includeBoundsPoint(bounds, dxfTransformPoint(curTf, cmd.second))
      includeBoundsPoint(bounds, dxfTransformPoint(curTf, cmd.third))
    } else if (cmd.type === 6 || cmd.type === 7) {
      for (const p of cmd.points) includeBoundsPoint(bounds, dxfTransformPoint(curTf, p))
    } else if (cmd.type === 8 || cmd.type === 9) {
      for (const v of cmd.vertices) includeBoundsPoint(bounds, dxfTransformPoint(curTf, v))
    } else if (cmd.type === 32) {
      for (const p of cmd.points) includeBoundsPoint(bounds, applyOcsAndTransform(p, cmd.normal, curTf))
    } else if (cmd.type === 10 || cmd.type === 11 || cmd.type === 36 || cmd.type === 38) {
      includeBoundsPoint(bounds, dxfTransformPoint(curTf, cmd.position))
    }
  }
}
function includeBoundsPoint(b: DxfBounds, p: DxfPoint): void {
  const x = p[0], y = p[1], z = p[2] ?? 0
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return
  if (x < b.min[0]) b.min[0] = x
  if (y < b.min[1]) b.min[1] = y
  if (z < b.min[2]) b.min[2] = z
  if (x > b.max[0]) b.max[0] = x
  if (y > b.max[1]) b.max[1] = y
  if (z > b.max[2]) b.max[2] = z
  b.empty = false
}

/**
 * Compute the 3D world-space (or camera-projected) bounding box of visible DXF entities.
 */
export function dxfBounds(
  input: DxfInput,
  options: { space?: 'model' | 'paper' | (string & {}); plotMode?: boolean } = {},
): DxfBounds {
  const doc = ensureDxfDocument(input)
  const env = buildEnvironment(doc, { plotMode: options.plotMode })
  const bounds: DxfBounds = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
    empty: true,
  }

  let targetSequences: DxfSequence[]
  const spaceOpt = options.space ?? 'model'
  if (spaceOpt === 'model') {
    const modelRecords = dxfRecords(doc).filter(r => dxfValue(r, 67) !== 1)
    targetSequences = dxfSequences(modelRecords)
  } else if (spaceOpt === 'paper') {
    const paperRecords = dxfRecords(doc).filter(r => dxfValue(r, 67) === 1)
    targetSequences = dxfSequences(paperRecords)
  } else {
    const entry = dxfLayouts(doc).find(l => l.layout.name.toUpperCase() === spaceOpt.toUpperCase())
    targetSequences = entry ? dxfSequences(entry.entities) : dxfSequences(dxfRecords(doc).filter(r => dxfValue(r, 67) !== 1))
  }

  const activeBlocks = new Set<string>()
  const visitSequences = (seqs: readonly DxfSequence[], ctx: InheritedContext): void => {
    for (let i = 0; i < seqs.length; i++) {
      const seq = seqs[i]!
      const rec = seq.header
      const style = resolveEntityStyle(env, rec, ctx, undefined, 1)
      if (!style.visible) continue
      accumulateSequenceBounds(env, seq, ctx, activeBlocks, visitSequences, bounds)
    }
  }

  visitSequences(targetSequences, { layerName: '0', transform: IDENTITY_TRANSFORM })

  if (bounds.empty && spaceOpt === 'model') {
    const extMin = headerVar<readonly [number, number, number?] | undefined>(doc, '$EXTMIN', undefined)
    const extMax = headerVar<readonly [number, number, number?] | undefined>(doc, '$EXTMAX', undefined)
    if (extMin && extMax && extMin[0] <= extMax[0] && extMin[1] <= extMax[1] &&
        Math.abs(extMin[0]) < 1e15 && Math.abs(extMax[0]) < 1e15) {
      includeBoundsPoint(bounds, extMin)
      includeBoundsPoint(bounds, extMax)
    } else {
      const limMin = headerVar<readonly [number, number] | undefined>(doc, '$LIMMIN', undefined)
      const limMax = headerVar<readonly [number, number] | undefined>(doc, '$LIMMAX', undefined)
      if (limMin && limMax && limMin[0] < limMax[0] && limMin[1] < limMax[1]) {
        includeBoundsPoint(bounds, limMin)
        includeBoundsPoint(bounds, limMax)
      }
    }
  }
  return bounds
}

function accumulateSequenceBounds(
  env: DrawingEnvironment,
  seq: DxfSequence,
  ctx: InheritedContext,
  activeBlocks: Set<string>,
  visitSequences: (seqs: readonly DxfSequence[], ctx: InheritedContext) => void,
  bounds: DxfBounds,
): void {
  const rec = seq.header
  const m = ctx.transform
  switch (rec.type) {
    case 'RAY':
    case 'XLINE':
      // Infinite construction lines do not expand automatic drawing bounds.
      return
    case 'POINT':
    case 'LINE':
    case 'CIRCLE':
    case 'ARC':
    case 'ELLIPSE':
    case '3DFACE':
    case 'SOLID':
    case 'TRACE': {
      if (!hasValidPrimitiveMetrics(rec)) return
      const prim = dxfPrimitive(rec)
      const pb = dxfPrimitiveBounds(prim, m)
      includeBoundsPoint(bounds, pb.min)
      includeBoundsPoint(bounds, pb.max)
      return
    }
    case '3DLINE': {
      const l = dxf3dLine(rec)
      includeBoundsPoint(bounds, applyOcsAndTransform(l.start, l.extrusion, m))
      includeBoundsPoint(bounds, applyOcsAndTransform(l.end, l.extrusion, m))
      return
    }
    case 'LWPOLYLINE': {
      const lw = dxfLightweightPolyline(rec)
      const z = lw.elevation ?? 0
      for (let i = 0; i < lw.vertices.length; i++) {
        const v = lw.vertices[i]!
        const next = lw.vertices[(i + 1) % lw.vertices.length]
        const hw = Math.max(lw.constantWidth ?? 0, v.startWidth ?? 0, v.endWidth ?? 0) * 0.5
        includeBoundsPoint(bounds, applyOcsAndTransform([v.x - hw, v.y - hw, z], lw.extrusion, m))
        includeBoundsPoint(bounds, applyOcsAndTransform([v.x + hw, v.y + hw, z], lw.extrusion, m))
        if (v.bulge && next && (i < lw.vertices.length - 1 || lw.closed)) {
          for (const f of [0.25, 0.5, 0.75]) {
            const mid = dxfBulgePoint([v.x, v.y], [next.x, next.y], v.bulge, f)
            includeBoundsPoint(bounds, applyOcsAndTransform([mid[0], mid[1], z], lw.extrusion, m))
          }
        }
      }
      return
    }
    case 'POLYLINE': {
      const pl = dxfPolyline(seq)
      const is2d = (pl.kind ?? '2d') === '2d'
      for (let i = 0; i < pl.vertices.length; i++) {
        const v = pl.vertices[i]!
        const pt: DxfPoint = is2d ? [v[0], v[1], pl.elevation ?? v[2] ?? 0] : v
        includeBoundsPoint(bounds, is2d ? applyOcsAndTransform(pt, pl.extrusion, m) : dxfTransformPoint(m, pt))
        const bulge = pl.vertexData?.[i]?.bulge
        const next = pl.vertices[(i + 1) % pl.vertices.length]
        if (is2d && bulge && next && (i < pl.vertices.length - 1 || pl.closed)) {
          for (const f of [0.25, 0.5, 0.75]) {
            const mid = dxfBulgePoint([v[0], v[1]], [next[0], next[1]], bulge, f)
            includeBoundsPoint(bounds, applyOcsAndTransform([mid[0], mid[1], pl.elevation ?? 0], pl.extrusion, m))
          }
        }
      }
      return
    }
    case 'SPLINE': {
      const sp = dxfSpline(rec)
      for (const p of dxfEvaluateSpline(sp, 12)) {
        includeBoundsPoint(bounds, dxfTransformPoint(m, p))
      }
      return
    }
    case 'HELIX': {
      const hx = dxfHelix(rec)
      if (hx.spline.controlPoints.length > 0 || (hx.spline.fitPoints?.length ?? 0) >= 2) {
        for (const p of dxfEvaluateSpline(hx.spline, 12)) includeBoundsPoint(bounds, dxfTransformPoint(m, p))
      } else {
        const steps = Math.max(24, Math.ceil(hx.turns * 24))
        for (let i = 0; i <= steps; i++) {
          includeBoundsPoint(bounds, dxfTransformPoint(m, dxfHelixPoint(hx, i / steps)))
        }
      }
      return
    }
    case 'HATCH':
    case 'MPOLYGON': {
      const h = dxfHatch(rec)
      const z = h.elevation ?? 0
      for (const ring of sampleDxfHatchRings(h)) {
        for (const pt of ring.points) {
          includeBoundsPoint(bounds, applyOcsAndTransform([pt[0], pt[1], z], h.extrusion, m))
        }
      }
      return
    }
    case 'TEXT':
    case 'MTEXT':
    case 'ATTDEF':
    case 'ATTRIB': {
      const te = dxfTextEntity(rec)
      if ((te.type === 'ATTDEF' || te.type === 'ATTRIB') && ((te.flags ?? 0) & 1)) return
      const pos = te.type === 'MTEXT' ? te.position : (te.alignment && (te.horizontal || te.vertical) ? te.alignment : te.position)
      const worldPos = te.type === 'MTEXT'
        ? dxfTransformPoint(m, pos)
        : applyOcsAndTransform(pos, te.extrusion, m)
      const plain = dxfPlainText(te.text, te.type === 'MTEXT')
      const lines = plain.split('\n')
      const maxChars = Math.max(1, ...lines.map(l => l.length))
      const h = te.height * transformMatrixScale(m)
      const estW = te.type === 'MTEXT' && te.width && te.width > 0
        ? te.width * transformMatrixScale(m)
        : maxChars * h * 0.62
      const estH = lines.length * h * 1.35
      includeBoundsPoint(bounds, [worldPos[0] - estW * 0.5, worldPos[1] - estH, worldPos[2]])
      includeBoundsPoint(bounds, [worldPos[0] + estW, worldPos[1] + estH, worldPos[2]])
      return
    }
    case 'ARCALIGNEDTEXT': {
      const a = dxfArcAlignedText(rec)
      for (const gl of dxfArcAlignedGlyphs(a)) {
        includeBoundsPoint(bounds, applyOcsAndTransform(gl.position, a.extrusion, m))
      }
      return
    }
    case 'RTEXT': {
      const rt = dxfRText(rec)
      const wp = applyOcsAndTransform(rt.position, rt.extrusion, m)
      const h = rt.height * transformMatrixScale(m)
      includeBoundsPoint(bounds, wp)
      includeBoundsPoint(bounds, [wp[0] + rt.contents.length * h * 0.6, wp[1] + h, wp[2]])
      return
    }
    case 'INSERT': {
      const ins = dxfInsert(rec)
      const b = env.blocks.get(ins.name.toUpperCase())
      if (!b || activeBlocks.has(b.name.toUpperCase())) return
      const rows = ins.rows ?? 1
      const cols = ins.columns ?? 1
      const rawLayer = String(entityCommonField(rec, 8) ?? '0')
      const nextLayer = rawLayer === '0' ? ctx.layerName : rawLayer
      activeBlocks.add(b.name.toUpperCase())
      try {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cellTf = composeDxfTransforms(m, dxfInsertTransform(ins, b.base, r, c))
            visitSequences(b.sequences.filter(s => s.header.type !== 'ATTDEF'), {
              layerName: nextLayer,
              transform: cellTf,
            })
            if (seq.children.length > 0) {
              const shift = dxfInsertTransform({ ...ins, position: [0, 0, 0], scale: [1, 1, 1] }, [0, 0, 0], r, c)
              const attrTf = composeDxfTransforms(m, [1, 0, 0, shift[3], 0, 1, 0, shift[7], 0, 0, 1, shift[11]])
              for (const attr of seq.children) {
                accumulateSequenceBounds(env, { header: attr, children: [] }, { layerName: nextLayer, transform: attrTf }, activeBlocks, visitSequences, bounds)
              }
            }
          }
        }
      } finally {
        activeBlocks.delete(b.name.toUpperCase())
      }
      return
    }
    case 'DIMENSION':
    case 'ARC_DIMENSION':
    case 'LARGE_RADIAL_DIMENSION': {
      const dim = dxfDimension(rec)
      if (!env.regenerateDimensions && dim.block) {
        const b = env.blocks.get(dim.block.toUpperCase())
        if (b && !activeBlocks.has(b.name.toUpperCase())) {
          activeBlocks.add(b.name.toUpperCase())
          try {
            visitSequences(b.sequences, ctx)
          } finally {
            activeBlocks.delete(b.name.toUpperCase())
          }
          return
        }
      }
      const synth = dxfDimensionGeometry(dim, { doc: env.doc, record: rec })
      for (const ent of synth) {
        if (ent.type === 'LINE') {
          includeBoundsPoint(bounds, dxfTransformPoint(m, ent.start))
          includeBoundsPoint(bounds, dxfTransformPoint(m, ent.end))
        } else if (ent.type === 'ARC') {
          includeBoundsPoint(bounds, applyOcsAndTransform([ent.center[0] - ent.radius, ent.center[1] - ent.radius, ent.center[2] ?? 0], ent.extrusion, m))
          includeBoundsPoint(bounds, applyOcsAndTransform([ent.center[0] + ent.radius, ent.center[1] + ent.radius, ent.center[2] ?? 0], ent.extrusion, m))
        } else if (ent.type === 'MTEXT') {
          includeBoundsPoint(bounds, dxfTransformPoint(m, ent.position))
        }
      }
      return
    }
    case 'LEADER': {
      const ld = dxfLeader(rec)
      for (const v of ld.vertices) includeBoundsPoint(bounds, dxfTransformPoint(m, v))
      return
    }
    case 'TOLERANCE': {
      const tol = dxfTolerance(rec)
      includeBoundsPoint(bounds, dxfTransformPoint(m, tol.position))
      return
    }
    case 'MLEADER':
    case 'MULTILEADER': {
      const ml = dxfMultiLeader(rec)
      for (const node of ml.context.leaders) {
        if (node.lastPoint) includeBoundsPoint(bounds, dxfTransformPoint(m, node.lastPoint))
        if (node.dogleg && node.lastPoint && node.doglegLength) {
          includeBoundsPoint(bounds, dxfTransformPoint(m, [
            node.lastPoint[0] + node.dogleg[0] * node.doglegLength,
            node.lastPoint[1] + node.dogleg[1] * node.doglegLength,
            (node.lastPoint[2] ?? 0) + (node.dogleg[2] ?? 0) * node.doglegLength,
          ]))
        }
        for (const line of node.lines) {
          for (const pt of line.vertices) includeBoundsPoint(bounds, dxfTransformPoint(m, pt))
        }
      }
      if (ml.context.text?.location) {
        includeBoundsPoint(bounds, dxfTransformPoint(m, ml.context.text.location))
      } else if (ml.context.block) {
        const blk = ml.context.block
        const bDef = blk.handle && /^[a-f0-9]+$/i.test(blk.handle) ? env.blocksByHandle.get(objectId(blk.handle)) : undefined
        if (bDef && blk.position && !activeBlocks.has(bDef.name.toUpperCase())) {
          const bTf = composeDxfTransforms(m, dxfInsertTransform({
            type: 'INSERT',
            name: bDef.name,
            position: blk.position,
            ...(blk.scale ? { scale: blk.scale } : {}),
            ...(blk.rotation !== undefined ? { rotation: (blk.rotation * 180) / Math.PI } : {}),
            ...(blk.normal ? { extrusion: blk.normal } : {}),
          }, bDef.base))
          activeBlocks.add(bDef.name.toUpperCase())
          try {
            visitSequences(bDef.sequences.filter(s => s.header.type !== 'ATTDEF'), { ...ctx, transform: bTf })
          } finally {
            activeBlocks.delete(bDef.name.toUpperCase())
          }
        } else if (blk.position) {
          includeBoundsPoint(bounds, dxfTransformPoint(m, blk.position))
        }
      }
      return
    }
    case 'MLINE': {
      const ml = dxfMline(rec)
      for (const v of ml.vertices) includeBoundsPoint(bounds, dxfTransformPoint(m, v.position))
      return
    }
    case 'TABLE':
    case 'ACAD_TABLE': {
      const tb = dxfTable(rec)
      if (tb.blockName) {
        const b = env.blocks.get(tb.blockName.toUpperCase())
        if (b && !activeBlocks.has(b.name.toUpperCase())) {
          activeBlocks.add(b.name.toUpperCase())
          try {
            const insTf = composeDxfTransforms(m, [1, 0, 0, tb.position[0], 0, 1, 0, tb.position[1], 0, 0, 1, tb.position[2] ?? 0])
            visitSequences(b.sequences, { ...ctx, transform: insTf })
          } finally {
            activeBlocks.delete(b.name.toUpperCase())
          }
          return
        }
      }
      const totalW = tb.columnWidths.reduce((a, b) => a + b, 0)
      const totalH = tb.rowHeights.reduce((a, b) => a + b, 0)
      includeBoundsPoint(bounds, dxfTransformPoint(m, tb.position))
      includeBoundsPoint(bounds, dxfTransformPoint(m, [tb.position[0] + totalW, tb.position[1] - totalH, tb.position[2] ?? 0]))
      return
    }
    case 'MESH': {
      const mesh = dxfMesh(rec)
      for (const v of mesh.vertices) includeBoundsPoint(bounds, dxfTransformPoint(m, v))
      return
    }
    case 'IMAGE':
    case 'WIPEOUT': {
      const rast = dxfRaster(rec)
      const corners: readonly [number, number][] = [
        [-0.5, -0.5],
        [rast.size[0] - 0.5, -0.5],
        [rast.size[0] - 0.5, rast.size[1] - 0.5],
        [-0.5, rast.size[1] - 0.5],
      ]
      for (const c of corners) includeBoundsPoint(bounds, dxfTransformPoint(m, dxfRasterPoint(rast, c)))
      return
    }
    case '3DSOLID':
    case 'REGION':
    case 'BODY':
    case 'SURFACE':
    case 'PLANESURFACE':
    case 'EXTRUDEDSURFACE':
    case 'LOFTEDSURFACE':
    case 'REVOLVEDSURFACE':
    case 'SWEPTSURFACE': {
      const segs = extractAcisSegments(env.doc, rec)
      if (segs.length > 0) {
        for (const seg of segs) {
          for (const p of seg) includeBoundsPoint(bounds, dxfTransformPoint(m, p))
        }
      } else {
        accumulateProxyGraphicsBounds(rec, m, bounds)
      }
      return
    }
    case 'PDFUNDERLAY':
    case 'DWFUNDERLAY':
    case 'DGNUNDERLAY': {
      const u = dxfUnderlay(rec)
      const uTf = composeDxfTransforms(m, dxfUnderlayTransform(u))
      const boundary = u.boundary && u.boundary.length >= 2
        ? (u.boundary.length === 2
          ? [[u.boundary[0]![0], u.boundary[0]![1]], [u.boundary[1]![0], u.boundary[0]![1]], [u.boundary[1]![0], u.boundary[1]![1]], [u.boundary[0]![0], u.boundary[1]![1]]]
          : u.boundary)
        : [[0, 0], [1, 0], [1, 1], [0, 1]]
      for (const pt of boundary) includeBoundsPoint(bounds, dxfTransformPoint(uTf, [pt[0]!, pt[1]!, 0]))
      return
    }
    case 'SECTIONLINE': {
      const sl = dxfSectionLine(rec)
      for (const v of sl.vertices) includeBoundsPoint(bounds, dxfTransformPoint(m, v.point))
      return
    }
    case 'VIEWPORT': {
      const vp = dxfViewport(rec)
      includeBoundsPoint(bounds, dxfTransformPoint(m, [vp.center[0] - vp.width * 0.5, vp.center[1] - vp.height * 0.5, 0]))
      includeBoundsPoint(bounds, dxfTransformPoint(m, [vp.center[0] + vp.width * 0.5, vp.center[1] + vp.height * 0.5, 0]))
      return
    }
  }

  if (hasValidProxyGraphics(rec)) {
    accumulateProxyGraphicsBounds(rec, m, bounds)
    return
  }

  const x = dxfValue(rec, 10), y = dxfValue(rec, 20)
  if (typeof x === 'number' && typeof y === 'number') {
    const z = typeof dxfValue(rec, 30) === 'number' ? (dxfValue(rec, 30) as number) : 0
    includeBoundsPoint(bounds, dxfTransformPoint(m, [x, y, z]))
  }
}

const SUPPORTED_ACIS_SURFACES = new Set([
  'plane-surface',
  'cone-surface',
  'sphere-surface',
  'torus-surface',
  'spline-surface',
])

function hasOnlyAnalyticOrNurbsAcisRecords(acis: DxfSatDocument | DxfSabDocument): boolean {
  for (const source of acis.records) {
    const type = 'type' in source ? source.type : source.name.join('-')
    if (type.endsWith('-curve') && type !== 'straight-curve' && type !== 'ellipse-curve') return false
    if (type.endsWith('-surface') && !SUPPORTED_ACIS_SURFACES.has(type)) return false
  }
  return true
}

function topologyBodyTransform(topology: DxfSatTopology): DxfTransform | undefined {
  const b = topology.bodies[0]
  if (!b || b.transform < 0) return undefined
  const t = topology.transforms.find(item => item.id === b.transform)
  if (!t) return undefined
  const m = t.basis, s = t.scale, [x, y, z] = t.translation
  return [s * m[0]!, s * m[3]!, s * m[6]!, x, s * m[1]!, s * m[4]!, s * m[7]!, y, s * m[2]!, s * m[5]!, s * m[8]!, z]
}

function extractAcisSegments(doc: DxfDocument, rec: DxfRecord): [number, number, number][][] {
  const segments: [number, number, number][][] = []
  if (!rec.groups.some(g => g.code === 100 && g.value === 'AcDbModelerGeometry')) return segments
  const info = modelerStorage(rec)
  let acisDoc: DxfSatDocument | DxfSabDocument
  if (info.storage === 'inline') {
    if (!rec.groups.some(g => g.code === 1 || g.code === 3)) return segments
    acisDoc = dxfSat(rec)
  } else {
    const payload = dxfModelerPayload(doc, rec)
    if (!payload || payload.bytes.length === 0) return segments
    if (payload.bytes[0] === 0x41 && (payload.bytes[1] === 0x43 || payload.bytes[1] === 0x53)) {
      acisDoc = readSab(payload.bytes)
    } else {
      acisDoc = readSatText(new TextDecoder().decode(payload.bytes))
    }
  }

  if (!hasOnlyAnalyticOrNurbsAcisRecords(acisDoc)) {
    const topology = 'signature' in acisDoc ? dxfSabTopology(acisDoc) : dxfSatTopology(acisDoc)
    const placement = topologyBodyTransform(topology)
    const points = new Map(topology.vertices.map(v => [v.id, v.position]))
    for (const edge of topology.edges) {
      const start = points.get(edge.start), end = points.get(edge.end)
      if (!start || !end || edge.start === edge.end) continue
      const p0 = placement ? dxfTransformPoint(placement, start) : [start[0], start[1], start[2]] as [number, number, number]
      const p1 = placement ? dxfTransformPoint(placement, end) : [end[0], end[1], end[2]] as [number, number, number]
      segments.push([p0, p1])
    }
    return segments
  }

  const geom = dxfModelGeometry(acisDoc)
  const bodyPlacement = geom.placements.values().next().value as DxfTransform | undefined
  const points = new Map(geom.topology.vertices.map(v => [v.id, v.position]))
  const tau = 2 * Math.PI
  for (const edge of geom.topology.edges) {
    const start = points.get(edge.start), end = points.get(edge.end)
    if (!start || !end) continue
    const c = edge.curve !== -1 ? geom.curves.get(edge.curve) : undefined
    if (!c) {
      if (edge.start !== edge.end) {
        const p0 = bodyPlacement ? dxfTransformPoint(bodyPlacement, start) : [start[0], start[1], start[2]] as [number, number, number]
        const p1 = bodyPlacement ? dxfTransformPoint(bodyPlacement, end) : [end[0], end[1], end[2]] as [number, number, number]
        segments.push([p0, p1])
      }
      continue
    }
    const sign = edge.reversed ? -1 : 1
    let first: number
    let last: number
    if (edge.startParameter !== undefined && edge.endParameter !== undefined) {
      first = sign * edge.startParameter
      last = sign * edge.endParameter
    } else if (c.kind === 'line') {
      const dd = c.direction[0] * c.direction[0] + c.direction[1] * c.direction[1] + c.direction[2] * c.direction[2]
      if (dd <= 0) continue
      first = ((start[0] - c.origin[0]) * c.direction[0] + (start[1] - c.origin[1]) * c.direction[1] + (start[2] - c.origin[2]) * c.direction[2]) / dd
      last = ((end[0] - c.origin[0]) * c.direction[0] + (end[1] - c.origin[1]) * c.direction[1] + (end[2] - c.origin[2]) * c.direction[2]) / dd
    } else {
      const nLen = Math.hypot(c.normal[0], c.normal[1], c.normal[2]) || 1
      const nx = c.normal[0] / nLen, ny = c.normal[1] / nLen, nz = c.normal[2] / nLen
      const bx = ny * c.major[2] - nz * c.major[1]
      const by = nz * c.major[0] - nx * c.major[2]
      const bz = nx * c.major[1] - ny * c.major[0]
      const qs: readonly [number, number, number][] = [
        [start[0] - c.center[0], start[1] - c.center[1], start[2] - c.center[2]],
        [end[0] - c.center[0], end[1] - c.center[1], end[2] - c.center[2]],
      ]
      first = Math.atan2((qs[0]![0] * bx + qs[0]![1] * by + qs[0]![2] * bz) / c.ratio, qs[0]![0] * c.major[0] + qs[0]![1] * c.major[1] + qs[0]![2] * c.major[2])
      last = Math.atan2((qs[1]![0] * bx + qs[1]![1] * by + qs[1]![2] * bz) / c.ratio, qs[1]![0] * c.major[0] + qs[1]![1] * c.major[1] + qs[1]![2] * c.major[2])
      if ((last - first) * sign <= 0) last += sign * tau
    }
    const steps = c.kind === 'ellipse' ? 24 : 2
    const pts: [number, number, number][] = []
    for (let i = 0; i <= steps; i++) {
      const s = i / steps
      pts.push(dxfModelCurvePoint(c, (1 - s) * first + s * last, bodyPlacement))
    }
    if (pts.length >= 2) segments.push(pts)
  }
  // Add spline surface boundary/isocurves when a surface has no explicit topological edges.
  if (segments.length === 0) {
    for (const surf of geom.surfaces.values()) {
      if (surf.kind === 'spline') {
        const u0 = surf.net.knotsU[surf.net.degreeU]!
        const u1 = surf.net.knotsU[surf.net.knotsU.length - surf.net.degreeU - 1]!
        const v0 = surf.net.knotsV[surf.net.degreeV]!
        const v1 = surf.net.knotsV[surf.net.knotsV.length - surf.net.degreeV - 1]!
        for (let iu = 0; iu <= 4; iu++) {
          const u = u0 + ((u1 - u0) * iu) / 4
          const line: [number, number, number][] = []
          for (let iv = 0; iv <= 16; iv++) {
            const v = v0 + ((v1 - v0) * iv) / 16
            line.push(dxfModelSurfacePoint(surf, u, v, bodyPlacement))
          }
          segments.push(line)
        }
      }
    }
  }
  return segments
}

function buildPolylinePath(
  mapper: ViewportMapper,
  worldPoints: readonly [number, number, number][],
  closed: boolean,
): { commands: Uint8Array; coords: Float32Array } | null {
  if (worldPoints.length < 2) return null
  const n = worldPoints.length
  const cmds = new Uint8Array(n + (closed ? 1 : 0))
  const coords = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    const [px, py] = mapWorldToPage(mapper, worldPoints[i]!)
    cmds[i] = i === 0 ? 0 : 1
    coords[i * 2] = px
    coords[i * 2 + 1] = py
  }
  if (closed) cmds[n] = 3
  return { commands: cmds, coords }
}

function buildVariableWidthOutlineNodes(
  mapper: ViewportMapper,
  vertices: readonly { x: number; y: number; startWidth?: number; endWidth?: number; bulge?: number }[],
  constantWidth: number,
  closed: boolean,
  z: number,
  extrusion: DxfPoint | undefined,
  outer: DxfTransform,
  style: ResolvedStyle,
): RenderNode[] {
  const nodes: RenderNode[] = []
  const segCount = closed ? vertices.length : vertices.length - 1
  if (segCount <= 0) return nodes

  const cmds: number[] = []
  const coords: number[] = []

  for (let i = 0; i < segCount; i++) {
    const v0 = vertices[i]!
    const v1 = vertices[(i + 1) % vertices.length]!
    const w0 = v0.startWidth ?? constantWidth
    const w1 = v0.endWidth ?? w0
    const bulge = v0.bulge ?? 0
    const steps = bulge ? Math.max(6, Math.min(48, Math.ceil(Math.abs(4 * Math.atan(bulge)) / (Math.PI / 12)))) : 1
    const spine: [number, number][] = [[v0.x, v0.y]]
    for (let s = 1; s <= steps; s++) {
      spine.push(bulge ? dxfBulgePoint([v0.x, v0.y], [v1.x, v1.y], bulge, s / steps) : [v1.x, v1.y])
    }
    for (let s = 0; s < spine.length - 1; s++) {
      const a = spine[s]!, b = spine[s + 1]!
      const dx = b[0] - a[0], dy = b[1] - a[1]
      const len = Math.hypot(dx, dy)
      if (len <= 1e-12) continue
      const nx = -dy / len, ny = dx / len
      const wa = (w0 + ((w1 - w0) * s) / steps) * 0.5
      const wb = (w0 + ((w1 - w0) * (s + 1)) / steps) * 0.5
      const p0 = mapWorldToPage(mapper, applyOcsAndTransform([a[0] + nx * wa, a[1] + ny * wa, z], extrusion, outer))
      const p1 = mapWorldToPage(mapper, applyOcsAndTransform([b[0] + nx * wb, b[1] + ny * wb, z], extrusion, outer))
      const p2 = mapWorldToPage(mapper, applyOcsAndTransform([b[0] - nx * wb, b[1] - ny * wb, z], extrusion, outer))
      const p3 = mapWorldToPage(mapper, applyOcsAndTransform([a[0] - nx * wa, a[1] - ny * wa, z], extrusion, outer))
      cmds.push(0, 1, 1, 1, 3)
      coords.push(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1])
    }
  }

  if (cmds.length > 0) {
    const node: RenderPath = {
      type: 'path',
      commands: new Uint8Array(cmds),
      coords: new Float32Array(coords),
      fill: style.color,
      ...(style.opacity < 1 ? { fillOpacity: style.opacity } : {}),
    }
    nodes.push(node)
  }
  return nodes
}

function clipInfiniteLineToView(
  u0: number,
  v0: number,
  du: number,
  dv: number,
  isRay: boolean,
  minU: number,
  minV: number,
  maxU: number,
  maxV: number,
): [number, number, number, number] | null {
  let tMin = isRay ? 0 : -Infinity
  let tMax = Infinity
  const p = [-du, du, -dv, dv]
  const q = [u0 - minU, maxU - u0, v0 - minV, maxV - v0]
  for (let i = 0; i < 4; i++) {
    const pi = p[i]!, qi = q[i]!
    if (Math.abs(pi) <= 1e-15) {
      if (qi < 0) return null
    } else {
      const r = qi / pi
      if (pi < 0) {
        if (r > tMin) tMin = r
      } else {
        if (r < tMax) tMax = r
      }
    }
  }
  if (tMin > tMax || !Number.isFinite(tMin) || !Number.isFinite(tMax)) return null
  return [u0 + tMin * du, v0 + tMin * dv, u0 + tMax * du, v0 + tMax * dv]
}

function emitStrokedPath(
  out: RenderNode[],
  commands: Uint8Array,
  coords: Float32Array,
  style: ResolvedStyle,
  env?: DrawingEnvironment,
): void {
  const node: RenderPath = {
    type: 'path',
    commands,
    coords,
    stroke: style.color,
    strokeWidth: style.strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    ...(style.opacity < 1 ? { strokeOpacity: style.opacity } : {}),
    ...(style.dash ? { strokeDasharray: style.dash } : {}),
  }
  out.push(node)
  if (style.complexText && env) {
    emitComplexLineTypeText(out, env, commands, coords, style)
  }
}

function emitComplexLineTypeText(
  out: RenderNode[],
  env: DrawingEnvironment,
  commands: Uint8Array,
  coords: Float32Array,
  style: ResolvedStyle,
): void {
  const ct = style.complexText
  if (!ct) return
  const { lt, patternUnitToPt } = ct
  let cycleLenPt = 0
  for (let i = 0; i < lt.elements.length; i++) {
    cycleLenPt += Math.abs(lt.elements[i]!.length) * patternUnitToPt
  }
  if (cycleLenPt < 2) return

  // Extract contiguous 2D subpaths in page coordinates.
  const subpaths: [number, number][][] = []
  let cur: [number, number][] = []
  let ci = 0
  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i]!
    if (cmd === 0) {
      if (cur.length >= 2) subpaths.push(cur)
      cur = [[coords[ci]!, coords[ci + 1]!]]
      ci += 2
    } else if (cmd === 1) {
      cur.push([coords[ci]!, coords[ci + 1]!])
      ci += 2
    } else if (cmd === 2) {
      const p0 = cur[cur.length - 1] ?? [0, 0]
      const c1x = coords[ci]!, c1y = coords[ci + 1]!
      const c2x = coords[ci + 2]!, c2y = coords[ci + 3]!
      const x3 = coords[ci + 4]!, y3 = coords[ci + 5]!
      ci += 6
      for (let s = 1; s <= 6; s++) {
        const t = s / 6, mt = 1 - t
        cur.push([
          mt * mt * mt * p0[0] + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x3,
          mt * mt * mt * p0[1] + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y3,
        ])
      }
    } else if (cmd === 3) {
      if (cur.length >= 2) {
        cur.push([cur[0]![0], cur[0]![1]])
        subpaths.push(cur)
      }
      cur = []
    }
  }
  if (cur.length >= 2) subpaths.push(cur)

  for (let si = 0; si < subpaths.length; si++) {
    const pts = subpaths[si]!
    const cumLen = new Float64Array(pts.length)
    let totalLen = 0
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1])
      cumLen[i] = totalLen
    }
    if (totalLen < cycleLenPt) continue

    const cycles = Math.min(200, Math.floor(totalLen / cycleLenPt))
    const startPad = (totalLen - cycles * cycleLenPt) * 0.5
    let segCursor = 1

    const sampleAt = (dist: number): { x: number; y: number; tx: number; ty: number } => {
      while (segCursor < pts.length - 1 && cumLen[segCursor]! < dist) segCursor++
      const prevLen = cumLen[segCursor - 1]!
      const segLen = Math.max(1e-9, cumLen[segCursor]! - prevLen)
      const t = Math.max(0, Math.min(1, (dist - prevLen) / segLen))
      const a = pts[segCursor - 1]!, b = pts[segCursor]!
      const dx = b[0] - a[0], dy = b[1] - a[1]
      const dl = Math.hypot(dx, dy) || 1
      return { x: a[0] + dx * t, y: a[1] + dy * t, tx: dx / dl, ty: dy / dl }
    }

    for (let c = 0; c < cycles; c++) {
      let elemDist = startPad + c * cycleLenPt
      for (let ei = 0; ei < lt.elements.length; ei++) {
        const el = lt.elements[ei]!
        if (el.text && el.text.length > 0) {
          const stObj = el.styleHandle && /^[a-f0-9]+$/i.test(el.styleHandle)
            ? env.textStylesByHandle.get(objectId(el.styleHandle))
            : (el.style ? env.textStyles.get(el.style.toUpperCase()) : undefined)
          const baseH = stObj?.fixedHeight && stObj.fixedHeight > 0 ? stObj.fixedHeight : 1
          const capPt = baseH * (el.scale && el.scale > 0 ? el.scale : 1) * patternUnitToPt
          if (capPt >= 0.5) {
            const at = sampleAt(Math.max(0, Math.min(totalLen, elemDist)))
            const offX = (el.offsetX ?? 0) * patternUnitToPt
            const offY = (el.offsetY ?? 0) * patternUnitToPt
            // In top-down page coordinates, tangent is (tx, ty) and CCW world normal (+Y_ocs) is (ty, -tx).
            const px = at.x + at.tx * offX + at.ty * offY
            const py = at.y + at.ty * offX - at.tx * offY
            const rawRot = el.rotation ?? 0
            const rotRad = Math.abs(rawRot) > 2 * Math.PI + 1e-3 ? (rawRot * Math.PI) / 180 : rawRot
            const flags = el.flags ?? 0
            let pageAngle = (flags & 1) !== 0 ? -rotRad : Math.atan2(at.ty, at.tx) - rotRad
            if ((flags & 8) !== 0 && Math.cos(pageAngle) < 0) pageAngle += Math.PI
            const rf = resolveDxfFontId(env, stObj?.name, undefined, false, false)
            const fontSize = capPt / 0.75
            const textW = Math.max(1, estimateTextWidthPt(el.text, fontSize, rf.widthFactor, env.fonts?.[rf.fontId]))
            const textH = Math.max(1, fontSize * 1.3)
            const ca = Math.cos(pageAngle), sa = Math.sin(pageAngle)
            out.push({
              type: 'group',
              x: 0,
              y: 0,
              width: textW,
              height: textH,
              affineTransform: [ca, sa, -sa, ca, px + sa * capPt, py - ca * capPt],
              ...(style.opacity < 1 ? { opacity: style.opacity } : {}),
              children: [{
                type: 'text',
                x: 0,
                y: 0,
                text: el.text,
                fontId: rf.fontId,
                fontSize,
                color: style.color,
                horizontalScale: rf.widthFactor,
                baselineOffset: capPt,
              }],
            })
          }
        }
        elemDist += Math.abs(el.length) * patternUnitToPt
      }
    }
  }
}

function emitPointSymbol(
  out: RenderNode[],
  env: DrawingEnvironment,
  mapper: ViewportMapper,
  worldPt: [number, number, number],
  style: ResolvedStyle,
): void {
  const mode = env.pdmode
  if ((mode & 7) === 1) return // PDMODE 1 = invisible point
  const [px, py] = mapWorldToPage(mapper, worldPt)
  const sizePt = env.pdsize > 0
    ? env.pdsize * mapper.scale
    : env.pdsize < 0
      ? Math.max(2, Math.abs(env.pdsize) * 0.5)
      : Math.max(2.5, style.strokeWidth * 2.5)
  const half = sizePt * 0.5
  const shape = mode & 7
  const cmds: number[] = []
  const coords: number[] = []

  if (shape === 0 || (shape !== 2 && shape !== 3 && shape !== 4 && (mode & 96) === 0)) {
    // Dot
    const r = Math.max(0.75, style.strokeWidth * 0.9)
    out.push({
      type: 'rect',
      x: px - r,
      y: py - r,
      width: r * 2,
      height: r * 2,
      fill: style.color,
    })
  }
  if (shape === 2) {
    cmds.push(0, 1, 0, 1)
    coords.push(px - half, py, px + half, py, px, py - half, px, py + half)
  } else if (shape === 3) {
    cmds.push(0, 1, 0, 1)
    coords.push(px - half, py - half, px + half, py + half, px - half, py + half, px + half, py - half)
  } else if (shape === 4) {
    cmds.push(0, 1)
    coords.push(px, py, px, py - half)
  }
  if (mode & 64) {
    cmds.push(0, 1, 1, 1, 3)
    coords.push(px - half, py - half, px + half, py - half, px + half, py + half, px - half, py + half)
  }
  if (mode & 32) {
    const k = half * 0.5522847498
    cmds.push(0, 2, 2, 2, 2, 3)
    coords.push(
      px + half, py,
      px + half, py + k, px + k, py + half, px, py + half,
      px - k, py + half, px - half, py + k, px - half, py,
      px - half, py - k, px - k, py - half, px, py - half,
      px + k, py - half, px + half, py - k, px + half, py,
    )
  }
  if (cmds.length > 0) {
    emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), style)
  }
}

function buildHatchGradientPaint(
  g: DxfGradient,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  lightBackground: boolean,
): PaintValue | undefined {
  if (g.stops.length < 2) return undefined
  const c0 = g.stops[0]!.rgb !== undefined ? dxfRgbHex(g.stops[0]!.rgb) : dxfAciHex(g.stops[0]!.index ?? 7, lightBackground)
  let c1: string
  if (g.singleColor) {
    const base = g.stops[0]!.rgb ?? 0x808080
    const r = (base >> 16) & 0xff, gr = (base >> 8) & 0xff, bl = base & 0xff
    const t = Math.max(0, Math.min(1, g.tint))
    const tr = Math.round(r + (255 - r) * t)
    const tg = Math.round(gr + (255 - gr) * t)
    const tb = Math.round(bl + (255 - bl) * t)
    c1 = dxfRgbHex((tr << 16) | (tg << 8) | tb)
  } else {
    c1 = g.stops[1]!.rgb !== undefined ? dxfRgbHex(g.stops[1]!.rgb) : dxfAciHex(g.stops[1]!.index ?? 7, lightBackground)
  }

  const name = g.name.toUpperCase()
  const cx = (minX + maxX) * 0.5
  const cy = (minY + maxY) * 0.5
  const w = Math.max(1e-3, maxX - minX)
  const h = Math.max(1e-3, maxY - minY)

  if (name.includes('SPHERICAL') || name.includes('HEMISPHERICAL') || name.includes('CURVED') || name.includes('DISC')) {
    const r = Math.hypot(w, h) * 0.5
    const fx = cx + (g.shift - 0.5) * w * 0.35
    const fy = cy - (g.shift - 0.5) * h * 0.35
    return {
      type: 'radial-gradient',
      cx,
      cy,
      r,
      fx,
      fy,
      fr: 0,
      stops: [{ offset: 0, color: c0 }, { offset: 1, color: c1 }],
    }
  }

  // Linear / cylinder gradient in page coordinates (DXF group 460 is in radians; flip sign for top-down Y).
  const rad = -g.angle
  const dx = Math.cos(rad)
  const dy = Math.sin(rad)
  const halfDiag = 0.5 * (Math.abs(dx) * w + Math.abs(dy) * h)
  if (name.includes('CYLINDER')) {
    return {
      type: 'linear-gradient',
      x1: cx - dx * halfDiag,
      y1: cy - dy * halfDiag,
      x2: cx + dx * halfDiag,
      y2: cy + dy * halfDiag,
      stops: [
        { offset: 0, color: name.startsWith('INV') ? c1 : c0 },
        { offset: 0.5, color: name.startsWith('INV') ? c0 : c1 },
        { offset: 1, color: name.startsWith('INV') ? c1 : c0 },
      ],
    }
  }
  return {
    type: 'linear-gradient',
    x1: cx - dx * halfDiag,
    y1: cy - dy * halfDiag,
    x2: cx + dx * halfDiag,
    y2: cy + dy * halfDiag,
    stops: [{ offset: 0, color: c0 }, { offset: 1, color: c1 }],
  }
}

function estimateTextWidthPt(text: string, fontSizePt: number, widthFactor = 1, font?: Font): number {
  if (!text) return 0
  if (font) {
    let units = 0
    for (const ch of text) {
      const cp = ch.codePointAt(0)!
      const gid = font.getGlyphId(cp)
      units += font.getAdvanceWidth(gid)
    }
    return (units / font.metrics.unitsPerEm) * fontSizePt * widthFactor
  }
  let ems = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    // CJK / fullwidth characters occupy ~1.0 em; ASCII proportional average ~0.56 em.
    ems += cp > 0x2e7f ? 1.0 : cp === 32 ? 0.3 : 0.56
  }
  return ems * fontSizePt * widthFactor
}

function emitSingleLineTextNode(
  out: RenderNode[],
  env: DrawingEnvironment,
  mapper: ViewportMapper,
  props: DxfTextProperties,
  style: ResolvedStyle,
  outer: DxfTransform,
): void {
  if (!props.text) return
  const spans = parseDxfSingleText(props.text)
  if (spans.length === 0) return
  const plain = spans.map(s => s.text).join('')
  if (!plain) return

  const resolvedFont = resolveDxfFontId(env, props.style, undefined, false, false)
  const fontObj = env.fonts?.[resolvedFont.fontId]

  const ocs = ocsToWorldTransform(props.extrusion)
  const combined = composeDxfTransforms(outer, ocs)

  // Map basis vectors in local text OCS onto page space to preserve arbitrary rotation/scale/mirroring.
  const horiz = props.horizontal ?? 0
  const vert = props.vertical ?? 0
  const useAlignPt = (horiz !== 0 || vert !== 0) && props.alignment !== undefined
  const anchorLocal: [number, number, number] = useAlignPt
    ? [props.alignment![0], props.alignment![1], props.alignment![2] ?? 0]
    : [props.position[0], props.position[1], props.position[2] ?? 0]

  const rotRad = ((props.rotation ?? 0) * Math.PI) / 180
  const cosR = Math.cos(rotRad), sinR = Math.sin(rotRad)

  // Unit X (baseline direction) and Unit Y (ascender direction) in local OCS at 1 drawing unit.
  const pOrigin = mapWorldToPage(mapper, dxfTransformPoint(combined, anchorLocal))
  const pUnitX = mapWorldToPage(mapper, dxfTransformPoint(combined, [anchorLocal[0] + cosR, anchorLocal[1] + sinR, anchorLocal[2]]))
  const pUnitY = mapWorldToPage(mapper, dxfTransformPoint(combined, [anchorLocal[0] - sinR, anchorLocal[1] + cosR, anchorLocal[2]]))

  const vxX = pUnitX[0] - pOrigin[0], vxY = pUnitX[1] - pOrigin[1]
  const vyX = pUnitY[0] - pOrigin[0], vyY = pUnitY[1] - pOrigin[1]

  const scaleXPerUnit = Math.hypot(vxX, vxY)
  const scaleYPerUnit = Math.hypot(vyX, vyY)
  if (scaleXPerUnit <= 1e-9 || scaleYPerUnit <= 1e-9) return

  let heightPt = props.height * scaleYPerUnit
  let widthFactor = (props.widthFactor ?? resolvedFont.widthFactor) * (scaleXPerUnit / scaleYPerUnit)

  // Handle Aligned (horiz === 3) and Fit (horiz === 5) between position (10) and alignment (11)
  let basePageX = pOrigin[0]
  let basePageY = pOrigin[1]
  let dirUx = vxX / scaleXPerUnit
  let dirUy = vxY / scaleXPerUnit
  // Page downward direction corresponding to -OCS_Y (since RenderText +Y goes downward from top to baseline):
  let downUx = -vyX / scaleYPerUnit
  let downUy = -vyY / scaleYPerUnit

  if ((horiz === 3 || horiz === 5) && props.alignment) {
    const pStart = mapWorldToPage(mapper, dxfTransformPoint(combined, [props.position[0], props.position[1], props.position[2] ?? 0]))
    const pEnd = mapWorldToPage(mapper, dxfTransformPoint(combined, [props.alignment[0], props.alignment[1], props.alignment[2] ?? 0]))
    const spanDx = pEnd[0] - pStart[0]
    const spanDy = pEnd[1] - pStart[1]
    const targetSpanPt = Math.hypot(spanDx, spanDy)
    if (targetSpanPt > 1e-6) {
      basePageX = pStart[0]
      basePageY = pStart[1]
      dirUx = spanDx / targetSpanPt
      dirUy = spanDy / targetSpanPt
      downUx = -dirUy
      downUy = dirUx
      const unscaledW = estimateTextWidthPt(plain, heightPt, 1, fontObj)
      if (unscaledW > 1e-6) {
        if (horiz === 5) {
          widthFactor = targetSpanPt / unscaledW
        } else {
          const factor = targetSpanPt / unscaledW
          heightPt *= factor
          widthFactor = 1
        }
      }
    }
  }

  if (heightPt < 0.2) return

  // In DXF, height (group 40) is cap-height (~0.72 of OpenType em-box); fontSize = heightPt / 0.75 matches CAD cap height accurately.
  const fontSize = heightPt / 0.75
  const capAscent = heightPt
  const descent = heightPt * 0.28
  const estWidth = estimateTextWidthPt(plain, fontSize, widthFactor, fontObj)

  let localOffsetX = 0
  if (horiz === 1 || horiz === 4) localOffsetX = -estWidth * 0.5
  else if (horiz === 2) localOffsetX = -estWidth

  // In local frame where (0, 0) is the anchor point and +y goes downward:
  // RenderText draws with baseline at y + baselineOffset. We set baselineOffset = capAscent so top is at baselineY - capAscent.
  let baselineLocalY = 0
  if (horiz === 4) {
    // Middle (both H & V centered on cap height)
    baselineLocalY = capAscent * 0.5
  } else if (vert === 0) {
    // Baseline
    baselineLocalY = 0
  } else if (vert === 1) {
    // Bottom (descender line)
    baselineLocalY = -descent
  } else if (vert === 2) {
    // Middle
    baselineLocalY = capAscent * 0.5
  } else if (vert === 3) {
    // Top
    baselineLocalY = capAscent
  }

  const obliqueDeg = props.oblique ?? resolvedFont.oblique
  const shear = obliqueDeg ? -Math.tan((obliqueDeg * Math.PI) / 180) : 0
  const gen = props.generation ?? 0
  const sx = (gen & 2) && env.mirrtext ? -1 : 1
  const sy = (gen & 4) && env.mirrtext ? -1 : 1

  // Affine matrix mapping local group (u, v_down) -> page (X, Y):
  // [X] = [dirUx*sx, downUx*sy + dirUx*shear] [u] + [basePageX]
  // [Y]   [dirUy*sx, downUy*sy + dirUy*shear] [v]   [basePageY]
  const ma = dirUx * sx
  const mb = dirUy * sx
  const mc = downUx * sy + dirUx * shear
  const md = downUy * sy + dirUy * shear

  const children: RenderNode[] = []
  let cursorX = localOffsetX
  const topY = baselineLocalY - capAscent

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i]!
    const segW = estimateTextWidthPt(sp.text, fontSize, widthFactor, fontObj)
    const textNode: RenderText = {
      type: 'text',
      x: cursorX,
      y: topY,
      text: sp.text,
      fontId: resolvedFont.fontId,
      fontSize,
      color: style.color,
      horizontalScale: widthFactor,
      baselineOffset: capAscent,
      ...(sp.style.underline ? { underline: true } : {}),
      ...(sp.style.strikethrough ? { strikethrough: true } : {}),
    }
    children.push(textNode)
    if (sp.style.overline) {
      children.push({
        type: 'line',
        x1: cursorX,
        y1: topY - heightPt * 0.08,
        x2: cursorX + segW,
        y2: topY - heightPt * 0.08,
        lineWidth: Math.max(0.35, heightPt * 0.06),
        color: style.color,
      })
    }
    cursorX += segW
  }

  const isIdentity = Math.abs(ma - 1) < 1e-6 && Math.abs(mb) < 1e-6 && Math.abs(mc) < 1e-6 && Math.abs(md - 1) < 1e-6
  if (isIdentity && style.opacity >= 1) {
    for (const c of children) {
      if (c.type === 'text') {
        out.push({ ...c, x: c.x + basePageX, y: c.y + basePageY })
      } else if (c.type === 'line') {
        out.push({ ...c, x1: c.x1 + basePageX, y1: c.y1 + basePageY, x2: c.x2 + basePageX, y2: c.y2 + basePageY })
      }
    }
    return
  }

  // Shift child coordinates into positive [0, groupW] x [0, groupH] bounds so
  // semi-transparent compositing groups and viewport culling cover all glyph ink.
  const pad = Math.max(1, fontSize * 0.25)
  const minLocalX = localOffsetX - pad
  const minLocalY = topY - pad
  const groupW = Math.max(1, cursorX - localOffsetX + pad * 2)
  const groupH = Math.max(1, fontSize * 1.35 + pad * 2)
  const shiftedChildren: RenderNode[] = []
  for (let i = 0; i < children.length; i++) {
    const c = children[i]!
    if (c.type === 'text') {
      shiftedChildren.push({ ...c, x: c.x - minLocalX, y: c.y - minLocalY })
    } else if (c.type === 'line') {
      shiftedChildren.push({
        ...c,
        x1: c.x1 - minLocalX,
        y1: c.y1 - minLocalY,
        x2: c.x2 - minLocalX,
        y2: c.y2 - minLocalY,
      })
    } else {
      shiftedChildren.push(c)
    }
  }

  const group: RenderGroup = {
    type: 'group',
    x: 0,
    y: 0,
    width: groupW,
    height: groupH,
    affineTransform: [
      ma,
      mb,
      mc,
      md,
      basePageX + ma * minLocalX + mc * minLocalY,
      basePageY + mb * minLocalX + md * minLocalY,
    ],
    ...(style.opacity < 1 ? { opacity: style.opacity } : {}),
    children: shiftedChildren,
  }
  out.push(group)
}

interface WrappedMTextRun {
  text: string
  fontId: string
  fontSize: number
  capHeight: number
  width: number
  widthFactor: number
  color: string
  bold?: boolean
  italic?: boolean
  underline: boolean
  overline: boolean
  strikethrough: boolean
}

interface WrappedMTextLine {
  runs: WrappedMTextRun[]
  width: number
  capHeight: number
  align: 'left' | 'center' | 'right'
}

function resolveSpanColor(env: DrawingEnvironment, st: DxfTextRunStyle, defaultColor: string): string {
  if (st.trueColor !== undefined) return dxfRgbHex(st.trueColor)
  if (st.aciColor !== undefined && st.aciColor >= 1 && st.aciColor <= 255) {
    return dxfAciHex(st.aciColor, env.lightBackground)
  }
  return defaultColor
}

function emitMTextNode(
  out: RenderNode[],
  env: DrawingEnvironment,
  mapper: ViewportMapper,
  mt: ReturnType<typeof parseMTextFromRecord>,
  style: ResolvedStyle,
  outer: DxfTransform,
): void {
  if (!mt.text) return
  const paragraphs = parseDxfMText(mt.text)
  if (paragraphs.length === 0) return

  // Compute local X & Y axes of the MTEXT in WCS -> Page space
  const posWorld = dxfTransformPoint(outer, mt.position)
  let xDirLocal: [number, number, number]
  const normal = mt.extrusion ?? [0, 0, 1]
  if (mt.direction) {
    const dl = Math.hypot(mt.direction[0], mt.direction[1], mt.direction[2] ?? 0) || 1
    xDirLocal = [mt.direction[0] / dl, mt.direction[1] / dl, (mt.direction[2] ?? 0) / dl]
  } else {
    // MTEXT rotation is in radians when direction is absent, or degrees in some legacy writers (> 2*PI heuristic? Wait: in DXF MTEXT group 50 is radians in AcDbMText!)
    // Note: AutoCAD DXF Reference states MTEXT group 50 is rotation angle in radians, EXCEPT some CAD tools write degrees if |val| > 2*PI + 0.01.
    const rawRot = mt.rotation ?? 0
    const rad = Math.abs(rawRot) > 2 * Math.PI + 1e-3 ? (rawRot * Math.PI) / 180 : rawRot
    const ocs = ocsToWorldTransform(normal)
    xDirLocal = dxfTransformPoint(ocs, [Math.cos(rad), Math.sin(rad), 0], true)
  }
  // yDirLocal = normalize(normal_world x xDirLocal)
  const nw = dxfTransformPoint(IDENTITY_TRANSFORM, [normal[0], normal[1], normal[2] ?? 1], true)
  const nLen = Math.hypot(nw[0], nw[1], nw[2]) || 1
  const nx = nw[0] / nLen, ny = nw[1] / nLen, nz = nw[2] / nLen
  let yx = ny * xDirLocal[2] - nz * xDirLocal[1]
  let yy = nz * xDirLocal[0] - nx * xDirLocal[2]
  let yz = nx * xDirLocal[1] - ny * xDirLocal[0]
  const yLen = Math.hypot(yx, yy, yz) || 1
  yx /= yLen; yy /= yLen; yz /= yLen

  const pOrigin = mapWorldToPage(mapper, posWorld)
  const pX = mapWorldToPage(mapper, dxfTransformPoint(outer, [
    mt.position[0] + xDirLocal[0],
    mt.position[1] + xDirLocal[1],
    (mt.position[2] ?? 0) + xDirLocal[2],
  ]))
  const pY = mapWorldToPage(mapper, dxfTransformPoint(outer, [
    mt.position[0] + yx,
    mt.position[1] + yy,
    (mt.position[2] ?? 0) + yz,
  ]))

  const vxX = pX[0] - pOrigin[0], vxY = pX[1] - pOrigin[1]
  const vyX = pY[0] - pOrigin[0], vyY = pY[1] - pOrigin[1]
  const scaleX = Math.hypot(vxX, vxY)
  const scaleY = Math.hypot(vyX, vyY)
  if (scaleX <= 1e-9 || scaleY <= 1e-9) return

  const baseCapPt = mt.height * scaleY
  if (baseCapPt < 0.2) return
  const wrapWidthPt = mt.width && mt.width > 0 ? mt.width * scaleX : 0

  const attachment = mt.attachment ?? 1
  const defaultHAlign: 'left' | 'center' | 'right' =
    attachment === 2 || attachment === 5 || attachment === 8 ? 'center'
      : attachment === 3 || attachment === 6 || attachment === 9 ? 'right'
        : 'left'
  const vAlignIdx = Math.floor((attachment - 1) / 3) // 0=top, 1=middle, 2=bottom

  const lines: WrappedMTextLine[] = []
  for (let pi = 0; pi < paragraphs.length; pi++) {
    const para = paragraphs[pi]!
    const lineAlign: 'left' | 'center' | 'right' =
      para.align === 'center' ? 'center' : para.align === 'right' ? 'right' : defaultHAlign

    if (para.spans.length === 0) {
      lines.push({ runs: [], width: 0, capHeight: baseCapPt, align: lineAlign })
      continue
    }

    let curRuns: WrappedMTextRun[] = []
    let curW = 0
    let curCap = baseCapPt

    const pushLine = (): void => {
      lines.push({ runs: curRuns, width: curW, capHeight: curCap, align: lineAlign })
      curRuns = []
      curW = 0
      curCap = baseCapPt
    }

    for (let si = 0; si < para.spans.length; si++) {
      const sp = para.spans[si]!
      const rf = resolveDxfFontId(env, mt.style, sp.style.fontFamily, !!sp.style.bold, !!sp.style.italic)
      const fontObj = env.fonts?.[rf.fontId]
      const capH = (sp.style.absoluteHeight !== undefined ? sp.style.absoluteHeight * scaleY : baseCapPt * sp.style.heightFactor)
      const fontSize = capH / 0.75
      const wf = sp.style.widthFactor * rf.widthFactor * (scaleX / scaleY)
      const runColor = resolveSpanColor(env, sp.style, style.color)

      // Word-wrap when wrapWidthPt > 0
      const tokens = wrapWidthPt > 0 ? sp.text.split(/(\s+)/) : [sp.text]
      for (let ti = 0; ti < tokens.length; ti++) {
        const tok = tokens[ti]!
        if (!tok) continue
        const tokW = estimateTextWidthPt(tok, fontSize, wf, fontObj)
        if (wrapWidthPt > 0 && curRuns.length > 0 && !/^\s+$/.test(tok) && curW + tokW > wrapWidthPt * 1.02) {
          pushLine()
        }
        if (curRuns.length === 0 && wrapWidthPt > 0 && /^\s+$/.test(tok) && lines.length > 0) {
          continue
        }
        curRuns.push({
          text: tok,
          fontId: rf.fontId,
          fontSize,
          capHeight: capH,
          width: tokW,
          widthFactor: wf,
          color: runColor,
          ...(sp.style.bold ? { bold: true } : {}),
          ...(sp.style.italic ? { italic: true } : {}),
          underline: sp.style.underline,
          overline: sp.style.overline,
          strikethrough: sp.style.strikethrough,
        })
        curW += tokW
        if (capH > curCap) curCap = capH
      }
    }
    if (curRuns.length > 0) pushLine()
  }

  if (lines.length === 0) return

  const spacingFactor = mt.spacingFactor ?? 1
  // AutoCAD standard MTEXT line advance is 5/3 * textHeight * spacingFactor.
  const lineAdvances = lines.map((l, idx) => idx === 0 ? l.capHeight : (5 / 3) * l.capHeight * spacingFactor)
  let totalHeightPt = lines[0]!.capHeight
  for (let i = 1; i < lineAdvances.length; i++) totalHeightPt += lineAdvances[i]!
  let maxLineWidthPt = 0
  for (let i = 0; i < lines.length; i++) if (lines[i]!.width > maxLineWidthPt) maxLineWidthPt = lines[i]!.width
  const blockWidthPt = wrapWidthPt > 0 ? Math.max(wrapWidthPt, maxLineWidthPt) : maxLineWidthPt

  const startY = vAlignIdx === 0 ? 0 : vAlignIdx === 1 ? -totalHeightPt * 0.5 : -totalHeightPt
  const anchorShiftX = defaultHAlign === 'left' ? 0 : defaultHAlign === 'center' ? -blockWidthPt * 0.5 : -blockWidthPt

  const children: RenderNode[] = []

  if (mt.background && (mt.background.flags & 3) !== 0) {
    const borderFactor = Math.max(1, mt.background.scale ?? 1.5)
    const pad = (borderFactor - 1) * baseCapPt
    let bgFill = env.background || '#ffffff'
    if ((mt.background.flags & 1) !== 0) {
      const rgbColor = mt.background.colors?.find(c => c.code >= 420 && c.code <= 429)
      if (rgbColor && typeof rgbColor.value === 'number') {
        bgFill = dxfRgbHex(rgbColor.value & 0xffffff)
      } else if (mt.background.index !== undefined && mt.background.index >= 1 && mt.background.index <= 255) {
        bgFill = dxfAciHex(mt.background.index, env.lightBackground)
      }
    }
    children.push({
      type: 'rect',
      x: anchorShiftX - pad,
      y: startY - pad,
      width: blockWidthPt + pad * 2,
      height: totalHeightPt + pad * 2,
      fill: bgFill,
    })
  }

  let baselineY = startY + lines[0]!.capHeight
  for (let li = 0; li < lines.length; li++) {
    const ln = lines[li]!
    if (li > 0) baselineY += lineAdvances[li]!
    let lineX = anchorShiftX
    if (ln.align === 'center') lineX += (blockWidthPt - ln.width) * 0.5
    else if (ln.align === 'right') lineX += blockWidthPt - ln.width

    for (let ri = 0; ri < ln.runs.length; ri++) {
      const run = ln.runs[ri]!
      const topY = baselineY - run.capHeight
      children.push({
        type: 'text',
        x: lineX,
        y: topY,
        text: run.text,
        fontId: run.fontId,
        fontSize: run.fontSize,
        color: run.color,
        horizontalScale: run.widthFactor,
        baselineOffset: run.capHeight,
        ...(run.bold ? { bold: true } : {}),
        ...(run.italic ? { italic: true } : {}),
        ...(run.underline ? { underline: true } : {}),
        ...(run.strikethrough ? { strikethrough: true } : {}),
      })
      if (run.overline) {
        children.push({
          type: 'line',
          x1: lineX,
          y1: topY - run.capHeight * 0.08,
          x2: lineX + run.width,
          y2: topY - run.capHeight * 0.08,
          lineWidth: Math.max(0.35, run.capHeight * 0.06),
          color: run.color,
        })
      }
      lineX += run.width
    }
  }

  const dirUx = vxX / scaleX, dirUy = vxY / scaleX
  const downUx = -vyX / scaleY, downUy = -vyY / scaleY
  const isIdentity = Math.abs(dirUx - 1) < 1e-6 && Math.abs(dirUy) < 1e-6 && Math.abs(downUx) < 1e-6 && Math.abs(downUy - 1) < 1e-6
  if (isIdentity && style.opacity >= 1) {
    for (const c of children) {
      if (c.type === 'text') out.push({ ...c, x: c.x + pOrigin[0], y: c.y + pOrigin[1] })
      else if (c.type === 'rect') out.push({ ...c, x: c.x + pOrigin[0], y: c.y + pOrigin[1] })
      else if (c.type === 'line') out.push({ ...c, x1: c.x1 + pOrigin[0], y1: c.y1 + pOrigin[1], x2: c.x2 + pOrigin[0], y2: c.y2 + pOrigin[1] })
    }
    return
  }

  const borderScale = mt.background ? Math.max(1, mt.background.scale ?? 1.5) : 1
  const pad = Math.max(1, baseCapPt * borderScale * 0.5)
  const minLocalX = anchorShiftX - pad
  const minLocalY = startY - pad
  const groupW = Math.max(1, blockWidthPt + pad * 2)
  const groupH = Math.max(1, totalHeightPt + baseCapPt * 0.4 + pad * 2)
  const shiftedChildren: RenderNode[] = []
  for (let i = 0; i < children.length; i++) {
    const c = children[i]!
    if (c.type === 'text' || c.type === 'rect') {
      shiftedChildren.push({ ...c, x: c.x - minLocalX, y: c.y - minLocalY })
    } else if (c.type === 'line') {
      shiftedChildren.push({
        ...c,
        x1: c.x1 - minLocalX,
        y1: c.y1 - minLocalY,
        x2: c.x2 - minLocalX,
        y2: c.y2 - minLocalY,
      })
    } else {
      shiftedChildren.push(c)
    }
  }

  out.push({
    type: 'group',
    x: 0,
    y: 0,
    width: groupW,
    height: groupH,
    affineTransform: [
      dirUx,
      dirUy,
      downUx,
      downUy,
      pOrigin[0] + dirUx * minLocalX + downUx * minLocalY,
      pOrigin[1] + dirUy * minLocalX + downUy * minLocalY,
    ],
    ...(style.opacity < 1 ? { opacity: style.opacity } : {}),
    children: shiftedChildren,
  })
}

function parseMTextFromRecord(rec: DxfRecord) {
  const te = dxfTextEntity(rec)
  if (te.type === 'MTEXT') return te
  if ((te.type === 'ATTRIB' || te.type === 'ATTDEF') && te.multiline) return te.multiline
  throw new RangeError('Expected MTEXT entity')
}

function emitArrowhead2D(
  out: RenderNode[],
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  sizePt: number,
  color: string,
  opacity: number,
): void {
  const dx = tipX - fromX, dy = tipY - fromY
  const len = Math.hypot(dx, dy)
  if (len <= 1e-6 || sizePt <= 0.2) return
  const ux = dx / len, uy = dy / len
  const px = -uy, py = ux
  const hw = sizePt / 6
  const bx = tipX - ux * sizePt, by = tipY - uy * sizePt
  out.push({
    type: 'path',
    commands: Uint8Array.of(0, 1, 1, 3),
    coords: Float32Array.of(tipX, tipY, bx + px * hw, by + py * hw, bx - px * hw, by - py * hw),
    fill: color,
    ...(opacity < 1 ? { fillOpacity: opacity } : {}),
  })
}

function findMatchingInputImage(
  inputImages: Readonly<Record<string, string | Uint8Array>> | undefined,
  filePath: string,
): { key: string; data: string | Uint8Array } | null {
  if (!inputImages) return null
  if (filePath in inputImages) return { key: filePath, data: inputImages[filePath]! }
  const normalized = filePath.replace(/\\/g, '/')
  const base = normalized.slice(normalized.lastIndexOf('/') + 1)
  const stem = base.replace(/\.[^.]+$/, '')
  for (const k of Object.keys(inputImages)) {
    const kn = k.replace(/\\/g, '/')
    const kb = kn.slice(kn.lastIndexOf('/') + 1)
    if (k.toLowerCase() === filePath.toLowerCase() || kb.toLowerCase() === base.toLowerCase() || k.toLowerCase() === stem.toLowerCase()) {
      return { key: k, data: inputImages[k]! }
    }
  }
  return null
}

function decodeGraphicString(s: DxfGraphicString): string {
  if (typeof s.value === 'string') return s.value
  return new TextDecoder('windows-1252').decode(s.value).replace(/\0+$/, '')
}

function renderSequence(
  out: RenderNode[],
  env: DrawingEnvironment,
  mapper: ViewportMapper,
  seq: DxfSequence,
  ctx: InheritedContext,
  frozenLayers: ReadonlySet<string> | undefined,
  activeBlocks: Set<string>,
): void {
  const rec = seq.header
  const style = resolveEntityStyle(env, rec, ctx, frozenLayers, mapper.ltScalePtPerUnit ?? mapper.scale)
  if (!style.visible) return
  const m = ctx.transform

  switch (rec.type) {
    case 'POINT': {
      const p = dxfPrimitive(rec)
      if (p.type !== 'POINT') return
      emitPointSymbol(out, env, mapper, applyOcsAndTransform(p.point, p.extrusion, m), style)
      return
    }
    case 'LINE': {
      const p = dxfPrimitive(rec)
      if (p.type !== 'LINE') return
      const a = mapWorldToPage(mapper, applyOcsAndTransform(p.start, p.extrusion, m))
      const b = mapWorldToPage(mapper, applyOcsAndTransform(p.end, p.extrusion, m))
      if (style.opacity >= 1 && !style.complexText) {
        const line: RenderLine = {
          type: 'line',
          x1: a[0],
          y1: a[1],
          x2: b[0],
          y2: b[1],
          lineWidth: style.strokeWidth,
          color: style.color,
          ...(style.dash ? { dash: style.dash } : {}),
        }
        out.push(line)
      } else {
        emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(a[0], a[1], b[0], b[1]), style, env)
      }
      return
    }
    case '3DLINE': {
      const l = dxf3dLine(rec)
      const a = mapWorldToPage(mapper, applyOcsAndTransform(l.start, l.extrusion, m))
      const b = mapWorldToPage(mapper, applyOcsAndTransform(l.end, l.extrusion, m))
      emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(a[0], a[1], b[0], b[1]), style, env)
      return
    }
    case 'RAY':
    case 'XLINE': {
      if (!hasValidPrimitiveMetrics(rec)) return
      const p = dxfPrimitive(rec)
      if (p.type !== 'RAY' && p.type !== 'XLINE') return
      const origW = dxfTransformPoint(m, p.origin)
      const dirEndW = dxfTransformPoint(m, [p.origin[0] + p.direction[0], p.origin[1] + p.direction[1], (p.origin[2] ?? 0) + (p.direction[2] ?? 0)])
      const [u0, v0] = projectToCamera(mapper.camera, origW)
      const [u1, v1] = projectToCamera(mapper.camera, dirEndW)
      const clipped = clipInfiniteLineToView(
        u0, v0, u1 - u0, v1 - v0, p.type === 'RAY',
        mapper.viewMinU, mapper.viewMinV, mapper.viewMaxU, mapper.viewMaxV,
      )
      if (!clipped) return
      const ax = mapper.pageCenterX + (clipped[0] - mapper.centerU) * mapper.scale
      const ay = mapper.pageCenterY - (clipped[1] - mapper.centerV) * mapper.scale
      const bx = mapper.pageCenterX + (clipped[2] - mapper.centerU) * mapper.scale
      const by = mapper.pageCenterY - (clipped[3] - mapper.centerV) * mapper.scale
      emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(ax, ay, bx, by), style, env)
      return
    }
    case 'CIRCLE':
    case 'ARC':
    case 'ELLIPSE': {
      if (!hasValidPrimitiveMetrics(rec)) return
      const p = dxfPrimitive(rec)
      if (p.type !== 'CIRCLE' && p.type !== 'ARC' && p.type !== 'ELLIPSE') return
      let pCenter: [number, number]
      let pAxis0: [number, number]
      let pAxis90: [number, number]
      let u0 = 0
      let sweep = 2 * Math.PI
      let closed = true
      if (p.type === 'ELLIPSE') {
        const fullEllipse: DxfPrimitive = {
          type: 'ELLIPSE',
          center: p.center,
          majorAxis: p.majorAxis,
          ratio: p.ratio,
          startParameter: 0,
          endParameter: 2 * Math.PI,
          ...(p.extrusion ? { extrusion: p.extrusion } : {}),
        }
        pCenter = mapWorldToPage(mapper, dxfTransformPoint(m, p.center))
        pAxis0 = mapWorldToPage(mapper, dxfPrimitivePoint(fullEllipse, 0, m))
        pAxis90 = mapWorldToPage(mapper, dxfPrimitivePoint(fullEllipse, 0.25, m))
        const sParam = p.startParameter ?? 0
        const eParam = p.endParameter ?? 2 * Math.PI
        if (Math.abs(eParam - sParam) < 2 * Math.PI - 1e-7) {
          closed = false
          u0 = sParam
          sweep = eParam > sParam ? eParam - sParam : eParam - sParam + 2 * Math.PI
        }
      } else {
        const fullCircle: DxfPrimitive = {
          type: 'CIRCLE',
          center: p.center,
          radius: p.radius,
          ...(p.extrusion ? { extrusion: p.extrusion } : {}),
        }
        pCenter = mapWorldToPage(mapper, applyOcsAndTransform(p.center, p.extrusion, m))
        pAxis0 = mapWorldToPage(mapper, dxfPrimitivePoint(fullCircle, 0, m))
        pAxis90 = mapWorldToPage(mapper, dxfPrimitivePoint(fullCircle, 0.25, m))
        if (p.type === 'ARC') {
          const diffDeg = p.endAngle - p.startAngle
          if (Math.abs(diffDeg) < 360 - 1e-5 || Math.abs(diffDeg) > 360 + 1e-5) {
            closed = false
            u0 = (p.startAngle * Math.PI) / 180
            const uEnd = (p.endAngle * Math.PI) / 180
            const raw = ((uEnd - u0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)
            sweep = raw < 1e-9 ? 2 * Math.PI : raw
          }
        }
      }
      const ux = pAxis0[0] - pCenter[0], uy = pAxis0[1] - pCenter[1]
      const vx = pAxis90[0] - pCenter[0], vy = pAxis90[1] - pCenter[1]
      const segs = closed ? 4 : Math.max(1, Math.ceil(sweep / (Math.PI * 0.5)))
      const du = sweep / segs
      const alpha = (4 / 3) * Math.tan(du * 0.25)
      const cmds = new Uint8Array(1 + segs + (closed ? 1 : 0))
      const coords = new Float32Array(2 + segs * 6)
      const cStart = Math.cos(u0), sStart = Math.sin(u0)
      cmds[0] = 0
      coords[0] = pCenter[0] + ux * cStart + vx * sStart
      coords[1] = pCenter[1] + uy * cStart + vy * sStart
      for (let i = 0; i < segs; i++) {
        const a0 = u0 + du * i
        const a1 = i === segs - 1 && closed ? u0 : u0 + du * (i + 1)
        const c0 = Math.cos(a0), s0 = Math.sin(a0)
        const c1 = Math.cos(a1), s1 = Math.sin(a1)
        const x0 = pCenter[0] + ux * c0 + vx * s0
        const y0 = pCenter[1] + uy * c0 + vy * s0
        const dx0 = -ux * s0 + vx * c0
        const dy0 = -uy * s0 + vy * c0
        const x3 = pCenter[0] + ux * c1 + vx * s1
        const y3 = pCenter[1] + uy * c1 + vy * s1
        const dx1 = -ux * s1 + vx * c1
        const dy1 = -uy * s1 + vy * c1
        cmds[1 + i] = 2
        const base = 2 + i * 6
        coords[base] = x0 + alpha * dx0
        coords[base + 1] = y0 + alpha * dy0
        coords[base + 2] = x3 - alpha * dx1
        coords[base + 3] = y3 - alpha * dy1
        coords[base + 4] = x3
        coords[base + 5] = y3
      }
      if (closed) cmds[1 + segs] = 3
      emitStrokedPath(out, cmds, coords, style)
      return
    }
    case 'SOLID':
    case 'TRACE': {
      const p = dxfPrimitive(rec)
      if (p.type !== 'SOLID' && p.type !== 'TRACE') return
      // AutoCAD SOLID / TRACE vertex order is 10 -> 11 -> 13 -> 12 (bowtie swap of 3rd and 4th vertices).
      const c0 = p.corners[0]!, c1 = p.corners[1]!, c2 = p.corners[2]!, c3 = p.corners[3]
      const ring = c3 ? [c0, c1, c3, c2] : [c0, c1, c2]
      const worldPts = ring.map(pt => applyOcsAndTransform(pt, p.extrusion, m))
      const path = buildPolylinePath(mapper, worldPts, true)
      if (!path) return
      if (env.fillmode) {
        out.push({
          type: 'path',
          commands: path.commands,
          coords: path.coords,
          fill: style.color,
          ...(style.opacity < 1 ? { fillOpacity: style.opacity } : {}),
        })
      } else {
        emitStrokedPath(out, path.commands, path.coords, style)
      }
      return
    }
    case '3DFACE': {
      const p = dxfPrimitive(rec)
      if (p.type !== '3DFACE') return
      const edges = dxfFaceEdges(p, m)
      const cmds: number[] = []
      const coords: number[] = []
      for (const edge of edges) {
        if (!edge.visible) continue
        const a = mapWorldToPage(mapper, edge.start)
        const b = mapWorldToPage(mapper, edge.end)
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) <= 1e-9) continue
        cmds.push(0, 1)
        coords.push(a[0], a[1], b[0], b[1])
      }
      if (cmds.length > 0) emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), style)
      return
    }
    case 'LWPOLYLINE': {
      const lw = dxfLightweightPolyline(rec)
      if (lw.vertices.length < 2) return
      const z = lw.elevation ?? 0
      const cw = lw.constantWidth ?? 0
      const hasVarWidth = env.fillmode && (cw > 0 || lw.vertices.some(v => (v.startWidth ?? 0) > 0 || (v.endWidth ?? 0) > 0))
      if (hasVarWidth) {
        for (const node of buildVariableWidthOutlineNodes(mapper, lw.vertices, cw, !!lw.closed, z, lw.extrusion, m, style)) {
          out.push(node)
        }
        return
      }
      const worldPts: [number, number, number][] = [
        applyOcsAndTransform([lw.vertices[0]!.x, lw.vertices[0]!.y, z], lw.extrusion, m),
      ]
      const segCount = lw.closed ? lw.vertices.length : lw.vertices.length - 1
      for (let i = 0; i < segCount; i++) {
        const a = lw.vertices[i]!, b = lw.vertices[(i + 1) % lw.vertices.length]!
        const bulge = a.bulge ?? 0
        if (!bulge || (a.x === b.x && a.y === b.y)) {
          if (i < lw.vertices.length - 1) {
            worldPts.push(applyOcsAndTransform([b.x, b.y, z], lw.extrusion, m))
          }
        } else {
          const steps = Math.max(4, Math.min(48, Math.ceil(Math.abs(4 * Math.atan(bulge)) / (Math.PI / 12))))
          const limit = lw.closed && i === segCount - 1 ? steps - 1 : steps
          for (let s = 1; s <= limit; s++) {
            const pt = dxfBulgePoint([a.x, a.y], [b.x, b.y], bulge, s / steps)
            worldPts.push(applyOcsAndTransform([pt[0], pt[1], z], lw.extrusion, m))
          }
        }
      }
      const path = buildPolylinePath(mapper, worldPts, !!lw.closed)
      if (path) emitStrokedPath(out, path.commands, path.coords, style, env)
      return
    }
    case 'POLYLINE': {
      const pl = dxfPolyline(seq)
      const kind = pl.kind ?? '2d'
      if (kind === 'polyface') {
        const cmds: number[] = []
        const coords: number[] = []
        for (const face of pl.faces ?? []) {
          const valid = face.filter(idx => idx !== 0)
          for (let i = 0; i < valid.length; i++) {
            const rawIdx = valid[i]!
            if (rawIdx < 0) continue // Negative index hides the edge starting from this vertex.
            const nextIdx = Math.abs(valid[(i + 1) % valid.length]!)
            const vA = pl.vertices[Math.abs(rawIdx) - 1]
            const vB = pl.vertices[nextIdx - 1]
            if (!vA || !vB) continue
            const pA = mapWorldToPage(mapper, dxfTransformPoint(m, vA))
            const pB = mapWorldToPage(mapper, dxfTransformPoint(m, vB))
            cmds.push(0, 1)
            coords.push(pA[0], pA[1], pB[0], pB[1])
          }
        }
        if (cmds.length > 0) emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), style)
        return
      }
      if (kind === 'mesh' && pl.m && pl.n) {
        const rows = pl.m, cols = pl.n
        const cmds: number[] = []
        const coords: number[] = []
        const at = (r: number, c: number) => mapWorldToPage(mapper, dxfTransformPoint(m, pl.vertices[r * cols + c]!))
        for (let r = 0; r < rows; r++) {
          const cLim = pl.closedN ? cols : cols - 1
          for (let c = 0; c < cLim; c++) {
            const a = at(r, c), b = at(r, (c + 1) % cols)
            cmds.push(0, 1)
            coords.push(a[0], a[1], b[0], b[1])
          }
        }
        for (let c = 0; c < cols; c++) {
          const rLim = pl.closed ? rows : rows - 1
          for (let r = 0; r < rLim; r++) {
            const a = at(r, c), b = at((r + 1) % rows, c)
            cmds.push(0, 1)
            coords.push(a[0], a[1], b[0], b[1])
          }
        }
        if (cmds.length > 0) emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), style)
        return
      }
      if (kind === '3d') {
        // Skip spline control frame vertices (flag 16) if spline-fitted vertices (flag 8) exist.
        const hasSplineVerts = pl.vertexData?.some(v => ((v.flags ?? 0) & 8) !== 0)
        const worldPts: [number, number, number][] = []
        for (let i = 0; i < pl.vertices.length; i++) {
          const fl = pl.vertexData?.[i]?.flags ?? 0
          if (hasSplineVerts && (fl & 16) !== 0) continue
          worldPts.push(dxfTransformPoint(m, pl.vertices[i]!))
        }
        const path = buildPolylinePath(mapper, worldPts, !!pl.closed)
        if (path) emitStrokedPath(out, path.commands, path.coords, style)
        return
      }
      // 2D POLYLINE
      const z = pl.elevation ?? 0
      const hasSpline2D = pl.vertexData?.some(v => ((v.flags ?? 0) & 8) !== 0)
      const verts2d: { x: number; y: number; startWidth?: number; endWidth?: number; bulge?: number }[] = []
      for (let i = 0; i < pl.vertices.length; i++) {
        const vd = pl.vertexData?.[i]
        if (hasSpline2D && ((vd?.flags ?? 0) & 16) !== 0) continue
        const p = pl.vertices[i]!
        verts2d.push({
          x: p[0],
          y: p[1],
          startWidth: vd?.startWidth ?? pl.startWidth,
          endWidth: vd?.endWidth ?? pl.endWidth,
          bulge: vd?.bulge,
        })
      }
      if (verts2d.length < 2) return
      const cw = pl.startWidth ?? 0
      const hasWidth = env.fillmode && (cw > 0 || verts2d.some(v => (v.startWidth ?? 0) > 0 || (v.endWidth ?? 0) > 0))
      if (hasWidth) {
        for (const node of buildVariableWidthOutlineNodes(mapper, verts2d, cw, !!pl.closed, z, pl.extrusion, m, style)) {
          out.push(node)
        }
        return
      }
      const worldPts: [number, number, number][] = [applyOcsAndTransform([verts2d[0]!.x, verts2d[0]!.y, z], pl.extrusion, m)]
      const segCount = pl.closed ? verts2d.length : verts2d.length - 1
      for (let i = 0; i < segCount; i++) {
        const a = verts2d[i]!, b = verts2d[(i + 1) % verts2d.length]!
        const bulge = a.bulge ?? 0
        if (!bulge || (a.x === b.x && a.y === b.y)) {
          if (i < verts2d.length - 1) worldPts.push(applyOcsAndTransform([b.x, b.y, z], pl.extrusion, m))
        } else {
          const steps = Math.max(4, Math.min(48, Math.ceil(Math.abs(4 * Math.atan(bulge)) / (Math.PI / 12))))
          const limit = pl.closed && i === segCount - 1 ? steps - 1 : steps
          for (let s = 1; s <= limit; s++) {
            const pt = dxfBulgePoint([a.x, a.y], [b.x, b.y], bulge, s / steps)
            worldPts.push(applyOcsAndTransform([pt[0], pt[1], z], pl.extrusion, m))
          }
        }
      }
      const path = buildPolylinePath(mapper, worldPts, !!pl.closed)
      if (path) emitStrokedPath(out, path.commands, path.coords, style, env)
      return
    }
    case 'SPLINE': {
      const sp = dxfSpline(rec)
      const pts = dxfEvaluateSpline(sp, 16).map(p => dxfTransformPoint(m, p))
      const path = buildPolylinePath(mapper, pts, false)
      if (path) emitStrokedPath(out, path.commands, path.coords, style, env)
      return
    }
    case 'HELIX': {
      const hx = dxfHelix(rec)
      let pts: [number, number, number][]
      if (hx.spline.controlPoints.length > 0 || (hx.spline.fitPoints?.length ?? 0) >= 2) {
        pts = dxfEvaluateSpline(hx.spline, 16).map(p => dxfTransformPoint(m, p))
      } else {
        const steps = Math.max(32, Math.ceil(hx.turns * 32))
        pts = []
        for (let i = 0; i <= steps; i++) pts.push(dxfTransformPoint(m, dxfHelixPoint(hx, i / steps)))
      }
      const path = buildPolylinePath(mapper, pts, false)
      if (path) emitStrokedPath(out, path.commands, path.coords, style)
      return
    }
    case 'HATCH':
    case 'MPOLYGON': {
      const h = dxfHatch(rec)
      const rawRings = sampleDxfHatchRings(h)
      if (rawRings.length === 0) return
      const activeRings = selectActiveDxfHatchRings(rawRings, h.type === 'HATCH' ? (h.style ?? 0) : 0)
      const z = h.elevation ?? 0
      const isSolid = h.solid ?? !h.pattern
      const hasActiveGradient = !!(h.gradient && (h.gradient.active ?? h.gradient.stops.length >= 2))

      if (env.fillmode && (isSolid || hasActiveGradient)) {
        const cmds: number[] = []
        const coords: number[] = []
        let pMinX = Infinity, pMinY = Infinity, pMaxX = -Infinity, pMaxY = -Infinity
        for (const ring of activeRings) {
          for (let i = 0; i < ring.points.length; i++) {
            const pt = ring.points[i]!
            const [px, py] = mapWorldToPage(mapper, applyOcsAndTransform([pt[0], pt[1], z], h.extrusion, m))
            cmds.push(i === 0 ? 0 : 1)
            coords.push(px, py)
            if (px < pMinX) pMinX = px
            if (py < pMinY) pMinY = py
            if (px > pMaxX) pMaxX = px
            if (py > pMaxY) pMaxY = py
          }
          cmds.push(3)
        }
        let fillPaint: PaintValue = h.type === 'MPOLYGON' && h.fillColor && h.fillColor >= 1 && h.fillColor <= 255
          ? dxfAciHex(h.fillColor, env.lightBackground)
          : style.color
        if (hasActiveGradient && h.gradient) {
          fillPaint = buildHatchGradientPaint(h.gradient, pMinX, pMinY, pMaxX, pMaxY, env.lightBackground) ?? fillPaint
        }
        out.push({
          type: 'path',
          commands: new Uint8Array(cmds),
          coords: new Float32Array(coords),
          fill: fillPaint,
          fillRule: 'evenodd',
          ...(style.opacity < 1 ? { fillOpacity: style.opacity } : {}),
          ...(h.type === 'MPOLYGON' ? { stroke: style.color, strokeWidth: style.strokeWidth } : {}),
        })
        return
      }

      // Pattern hatch
      if (env.fillmode && h.pattern) {
        const segs = generateDxfHatchPatternSegments(h, activeRings)
        if (segs.length > 0) {
          const cmds = new Uint8Array(segs.length * 2)
          const coords = new Float32Array(segs.length * 4)
          for (let i = 0; i < segs.length; i++) {
            const s = segs[i]!
            const a = mapWorldToPage(mapper, applyOcsAndTransform([s[0], s[1], z], h.extrusion, m))
            const b = mapWorldToPage(mapper, applyOcsAndTransform([s[2], s[3], z], h.extrusion, m))
            cmds[i * 2] = 0
            cmds[i * 2 + 1] = 1
            coords[i * 4] = a[0]
            coords[i * 4 + 1] = a[1]
            coords[i * 4 + 2] = b[0]
            coords[i * 4 + 3] = b[1]
          }
          emitStrokedPath(out, cmds, coords, { ...style, dash: undefined })
        }
      }
      if (h.type === 'MPOLYGON') {
        for (const ring of rawRings) {
          const pts = ring.points.map(p => applyOcsAndTransform([p[0], p[1], z], h.extrusion, m))
          const path = buildPolylinePath(mapper, pts, true)
          if (path) emitStrokedPath(out, path.commands, path.coords, style)
        }
      }
      return
    }
    case 'TEXT': {
      const te = dxfTextEntity(rec)
      if (te.type !== 'TEXT') return
      emitSingleLineTextNode(out, env, mapper, te, style, m)
      return
    }
    case 'ATTDEF':
    case 'ATTRIB': {
      const te = dxfTextEntity(rec)
      if (te.type !== 'ATTDEF' && te.type !== 'ATTRIB') return
      if ((te.flags ?? 0) & 1) return // Bit 1 = invisible attribute
      if (te.multiline) {
        emitMTextNode(out, env, mapper, te.multiline, style, m)
      } else {
        emitSingleLineTextNode(out, env, mapper, te, style, m)
      }
      return
    }
    case 'MTEXT': {
      const mt = parseMTextFromRecord(rec)
      emitMTextNode(out, env, mapper, mt, style, m)
      return
    }
    case 'ARCALIGNEDTEXT': {
      const a = dxfArcAlignedText(rec)
      const glyphs = dxfArcAlignedGlyphs(a)
      for (const gl of glyphs) {
        emitSingleLineTextNode(
          out,
          env,
          mapper,
          {
            text: gl.char,
            position: gl.position,
            alignment: gl.position,
            horizontal: 1,
            height: gl.height,
            widthFactor: gl.widthFactor,
            rotation: gl.rotation,
            style: a.style,
            extrusion: a.extrusion,
          },
          style,
          m,
        )
      }
      return
    }
    case 'RTEXT': {
      const rt = dxfRText(rec)
      if (rt.flags & 2) {
        emitMTextNode(
          out,
          env,
          mapper,
          {
            type: 'MTEXT',
            text: rt.contents,
            position: applyOcsAndTransform(rt.position, rt.extrusion, IDENTITY_TRANSFORM),
            height: rt.height,
            style: rt.style,
            rotation: ((rt.rotation ?? 0) * Math.PI) / 180,
            extrusion: rt.extrusion,
            attachment: 7,
          },
          style,
          m,
        )
      } else {
        emitSingleLineTextNode(
          out,
          env,
          mapper,
          {
            text: rt.contents,
            position: rt.position,
            height: rt.height,
            rotation: rt.rotation,
            style: rt.style,
            extrusion: rt.extrusion,
          },
          style,
          m,
        )
      }
      return
    }
    case 'INSERT': {
      const ins = dxfInsert(rec)
      const bKey = ins.name.toUpperCase()
      const block = env.blocks.get(bKey)
      if (!block || activeBlocks.has(bKey)) return

      const rawLayer = String(entityCommonField(rec, 8) ?? '0')
      const nextLayer = rawLayer === '0' ? ctx.layerName : rawLayer
      const entLw = entityCommonField(rec, 370)
      const nextLw = typeof entLw === 'number' && entLw !== -2 ? entLw : ctx.blockLineWeight
      const entLt = entityCommonField(rec, 6)
      const nextLt = typeof entLt === 'string' && entLt.toUpperCase() !== 'BYBLOCK' ? entLt : ctx.blockLineType

      const rows = ins.rows ?? 1
      const cols = ins.columns ?? 1
      activeBlocks.add(bKey)
      try {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cellTf = composeDxfTransforms(m, dxfInsertTransform(ins, block.base, r, c))
            const childCtx: InheritedContext = {
              layerName: nextLayer,
              blockColorAci: style.aci,
              ...(style.trueColor !== undefined ? { blockTrueColor: style.trueColor } : {}),
              ...(nextLw !== undefined ? { blockLineWeight: nextLw } : {}),
              ...(nextLt !== undefined ? { blockLineType: nextLt } : {}),
              transform: cellTf,
            }
            for (const bSeq of block.sequences) {
              // ATTDEF records inside an inserted block are template definitions, not rendered instances.
              if (bSeq.header.type === 'ATTDEF') continue
              renderSequence(out, env, mapper, bSeq, childCtx, frozenLayers, activeBlocks)
            }
            if (seq.children.length > 0) {
              const shift = dxfInsertTransform({ ...ins, position: [0, 0, 0], scale: [1, 1, 1] }, [0, 0, 0], r, c)
              const attrTf = composeDxfTransforms(m, [1, 0, 0, shift[3], 0, 1, 0, shift[7], 0, 0, 1, shift[11]])
              const attrCtx: InheritedContext = { ...childCtx, transform: attrTf }
              for (const attr of seq.children) {
                renderSequence(out, env, mapper, { header: attr, children: [] }, attrCtx, frozenLayers, activeBlocks)
              }
            }
          }
        }
      } finally {
        activeBlocks.delete(bKey)
      }
      return
    }
    case 'DIMENSION':
    case 'ARC_DIMENSION':
    case 'LARGE_RADIAL_DIMENSION': {
      const dim = dxfDimension(rec)
      if (!env.regenerateDimensions && dim.block) {
        const bKey = dim.block.toUpperCase()
        const block = env.blocks.get(bKey)
        if (block && !activeBlocks.has(bKey)) {
          // Note: AutoCAD anonymous *D blocks may include an offset group 12 insertion point.
          const insOffset = dim.kind === 'linear' || dim.kind === 'aligned' ? dim.insertion : undefined
          const blockTf = insOffset
            ? composeDxfTransforms(m, [
              1, 0, 0, insOffset[0] - block.base[0],
              0, 1, 0, insOffset[1] - block.base[1],
              0, 0, 1, (insOffset[2] ?? 0) - block.base[2],
            ])
            : m
          const dimCtx: InheritedContext = {
            layerName: style.layerName,
            blockColorAci: style.aci,
            ...(style.trueColor !== undefined ? { blockTrueColor: style.trueColor } : {}),
            transform: blockTf,
          }
          activeBlocks.add(bKey)
          try {
            for (const bSeq of block.sequences) {
              renderSequence(out, env, mapper, bSeq, dimCtx, frozenLayers, activeBlocks)
            }
          } finally {
            activeBlocks.delete(bKey)
          }
          return
        }
      }
      const synth = dxfDimensionGeometry(dim, { doc: env.doc, record: rec, layer: style.layerName })
      renderSyntheticEntities(out, env, mapper, synth, style, m)
      return
    }
    case 'LEADER': {
      const ld = dxfLeader(rec)
      const worldPts = ld.vertices.map(v => dxfTransformPoint(m, v))
      if (ld.spline && worldPts.length >= 3) {
        const sp = dxfEvaluateSpline({
          type: 'SPLINE',
          degree: 3,
          knots: [],
          controlPoints: [],
          fitPoints: worldPts,
        }, 12)
        const path = buildPolylinePath(mapper, sp, false)
        if (path) emitStrokedPath(out, path.commands, path.coords, style)
      } else {
        const path = buildPolylinePath(mapper, worldPts, false)
        if (path) emitStrokedPath(out, path.commands, path.coords, style)
      }
      if (ld.arrow !== false && worldPts.length >= 2) {
        const tip = mapWorldToPage(mapper, worldPts[0]!)
        const second = mapWorldToPage(mapper, worldPts[1]!)
        const arrowPt = Math.max(3, (ld.textHeight ?? 2.5) * mapper.scale)
        emitArrowhead2D(out, tip[0], tip[1], second[0], second[1], arrowPt, style.color, style.opacity)
      }
      return
    }
    case 'TOLERANCE': {
      const tol = dxfTolerance(rec)
      const posW = dxfTransformPoint(m, tol.position)
      const [px, py] = mapWorldToPage(mapper, posW)
      const rows = tol.text.split('%%v').join('\n').split('\n')
      const textH = Math.max(4, 2.5 * mapper.scale * transformMatrixScale(m))
      const fontSize = textH / 0.75
      const rf = resolveDxfFontId(env, tol.style, undefined, false, false)
      const fontObj = env.fonts?.[rf.fontId]
      let curY = py
      for (const row of rows) {
        const cells = row.split('^').map(c => decodeDxfSpecialChars(c.trim())).filter(Boolean)
        let curX = px
        const rowH = textH * 1.6
        for (const cell of cells) {
          const cw = estimateTextWidthPt(cell, fontSize, 1, fontObj) + textH * 0.8
          out.push({
            type: 'rect',
            x: curX,
            y: curY - rowH * 0.5,
            width: cw,
            height: rowH,
            stroke: style.color,
            strokeWidth: style.strokeWidth,
          })
          out.push({
            type: 'text',
            x: curX + textH * 0.4,
            y: curY - textH * 0.5,
            text: cell,
            fontId: rf.fontId,
            fontSize,
            color: style.color,
            baselineOffset: textH,
          })
          curX += cw
        }
        curY += rowH
      }
      return
    }
    case 'MLEADER':
    case 'MULTILEADER': {
      const ml = dxfMultiLeader(rec)
      const arrowPt = Math.max(3, (ml.context.arrowSize || 2.5) * mapper.scale * transformMatrixScale(m))
      for (const node of ml.context.leaders) {
        let landingEnd: [number, number, number] | undefined
        if (node.lastPoint) {
          const pLast = dxfTransformPoint(m, node.lastPoint)
          landingEnd = pLast
          if (node.hasDogleg && node.dogleg && node.doglegLength) {
            const dogEnd = dxfTransformPoint(m, [
              node.lastPoint[0] + node.dogleg[0] * node.doglegLength,
              node.lastPoint[1] + node.dogleg[1] * node.doglegLength,
              (node.lastPoint[2] ?? 0) + (node.dogleg[2] ?? 0) * node.doglegLength,
            ])
            const a = mapWorldToPage(mapper, pLast)
            const b = mapWorldToPage(mapper, dogEnd)
            emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(a[0], a[1], b[0], b[1]), style)
          }
        }
        for (const line of node.lines) {
          const pts = line.vertices.map((p: DxfPoint) => dxfTransformPoint(m, p))
          if (landingEnd) pts.push(landingEnd)
          if (pts.length >= 2) {
            const path = buildPolylinePath(mapper, pts, false)
            if (path) emitStrokedPath(out, path.commands, path.coords, style)
            const tip = mapWorldToPage(mapper, pts[0]!)
            const nxt = mapWorldToPage(mapper, pts[1]!)
            emitArrowhead2D(out, tip[0], tip[1], nxt[0], nxt[1], arrowPt, style.color, style.opacity)
          }
        }
      }
      if (ml.context.text?.text && ml.context.text.location) {
        const c = ml.context.text
        emitMTextNode(
          out,
          env,
          mapper,
          {
            type: 'MTEXT',
            text: c.text!,
            position: c.location!,
            height: c.height || ml.context.textHeight || 2.5,
            ...(c.direction ? { direction: c.direction } : {}),
            ...(c.rotation !== undefined ? { rotation: c.rotation } : {}),
            ...(c.width ? { width: c.width } : {}),
            ...(c.normal ? { extrusion: c.normal } : {}),
            attachment: c.attachment || 1,
            spacingFactor: c.spacingFactor || 1,
          },
          style,
          m,
        )
      } else if (ml.context.block) {
        const blk = ml.context.block
        const bDef = blk.handle && /^[a-f0-9]+$/i.test(blk.handle) ? env.blocksByHandle.get(objectId(blk.handle)) : undefined
        if (bDef && blk.position && !activeBlocks.has(bDef.name.toUpperCase())) {
          const bKey = bDef.name.toUpperCase()
          const bTf = composeDxfTransforms(m, dxfInsertTransform({
            type: 'INSERT',
            name: bDef.name,
            position: blk.position,
            ...(blk.scale ? { scale: blk.scale } : {}),
            ...(blk.rotation !== undefined ? { rotation: (blk.rotation * 180) / Math.PI } : {}),
            ...(blk.normal ? { extrusion: blk.normal } : {}),
          }, bDef.base))
          const childCtx: InheritedContext = {
            layerName: style.layerName,
            blockColorAci: style.aci,
            ...(style.trueColor !== undefined ? { blockTrueColor: style.trueColor } : {}),
            transform: bTf,
          }
          activeBlocks.add(bKey)
          try {
            for (const bSeq of bDef.sequences) {
              if (bSeq.header.type === 'ATTDEF') continue
              renderSequence(out, env, mapper, bSeq, childCtx, frozenLayers, activeBlocks)
            }
          } finally {
            activeBlocks.delete(bKey)
          }
        }
      }
      return
    }
    case 'MLINE': {
      const ml = dxfMline(rec)
      if (ml.vertices.length < 2) return
      const mlStyle = env.mlineStyles.get(ml.style.toUpperCase())
      const offsets = mlStyle ? mlStyle.elements.map(e => e.offset) : [0.5, -0.5]
      const elemColors = mlStyle ? mlStyle.elements.map(e => e.color) : [undefined, undefined]
      // Justification: 0 = Top (shift -maxOffset), 1 = Zero (0), 2 = Bottom (-minOffset)
      const maxOff = Math.max(...offsets)
      const minOff = Math.min(...offsets)
      const shift = ml.justification === 0 ? -maxOff : ml.justification === 2 ? -minOff : 0

      const linesPts: [number, number, number][][] = offsets.map(() => [])
      for (let vi = 0; vi < ml.vertices.length; vi++) {
        const v = ml.vertices[vi]!
        for (let ei = 0; ei < offsets.length; ei++) {
          const off = (offsets[ei]! + shift) * ml.scale
          const pt: [number, number, number] = [
            v.position[0] + v.miter[0] * off,
            v.position[1] + v.miter[1] * off,
            (v.position[2] ?? 0) + (v.miter[2] ?? 0) * off,
          ]
          linesPts[ei]!.push(dxfTransformPoint(m, pt))
        }
      }

      if (mlStyle && ((mlStyle.flags ?? 0) & 1) !== 0 && linesPts.length >= 2) {
        const topLine = linesPts[0]!
        const botLine = linesPts[linesPts.length - 1]!.slice().reverse()
        const poly = topLine.concat(botLine)
        const fillPath = buildPolylinePath(mapper, poly, true)
        if (fillPath) {
          const fillHex = mlStyle.fillColor && mlStyle.fillColor >= 1 && mlStyle.fillColor <= 255
            ? dxfAciHex(mlStyle.fillColor, env.lightBackground)
            : style.color
          out.push({ type: 'path', commands: fillPath.commands, coords: fillPath.coords, fill: fillHex })
        }
      }

      for (let ei = 0; ei < linesPts.length; ei++) {
        const path = buildPolylinePath(mapper, linesPts[ei]!, !!ml.closed)
        if (!path) continue
        const ec = elemColors[ei]
        const elemHex = ec && ec >= 1 && ec <= 255 ? dxfAciHex(ec, env.lightBackground) : style.color
        emitStrokedPath(out, path.commands, path.coords, { ...style, color: elemHex })
      }
      // End caps
      if (!ml.closed && mlStyle && linesPts.length >= 2) {
        const firstPts = linesPts.map(l => l[0]!)
        const lastPts = linesPts.map(l => l[l.length - 1]!)
        if (!ml.suppressStart && ((mlStyle.flags ?? 0) & 16)) {
          const a = mapWorldToPage(mapper, firstPts[0]!)
          const b = mapWorldToPage(mapper, firstPts[firstPts.length - 1]!)
          emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(a[0], a[1], b[0], b[1]), style)
        }
        if (!ml.suppressEnd && ((mlStyle.flags ?? 0) & 256)) {
          const a = mapWorldToPage(mapper, lastPts[0]!)
          const b = mapWorldToPage(mapper, lastPts[lastPts.length - 1]!)
          emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(a[0], a[1], b[0], b[1]), style)
        }
      }
      return
    }
    case 'TABLE':
    case 'ACAD_TABLE': {
      const tb = dxfTable(rec)
      if (tb.blockName) {
        const bKey = tb.blockName.toUpperCase()
        const block = env.blocks.get(bKey)
        if (block && !activeBlocks.has(bKey)) {
          const angle = tb.direction ? Math.atan2(tb.direction[1], tb.direction[0]) : 0
          const c = Math.cos(angle), s = Math.sin(angle)
          const tbTf: DxfTransform = [
            c, -s, 0, tb.position[0] - block.base[0],
            s, c, 0, tb.position[1] - block.base[1],
            0, 0, 1, (tb.position[2] ?? 0) - block.base[2],
          ]
          const childCtx: InheritedContext = {
            layerName: style.layerName,
            blockColorAci: style.aci,
            ...(style.trueColor !== undefined ? { blockTrueColor: style.trueColor } : {}),
            transform: composeDxfTransforms(m, tbTf),
          }
          activeBlocks.add(bKey)
          try {
            for (const bSeq of block.sequences) {
              renderSequence(out, env, mapper, bSeq, childCtx, frozenLayers, activeBlocks)
            }
          } finally {
            activeBlocks.delete(bKey)
          }
          return
        }
      }
      // Synthesize table geometry from TABLESTYLE when *T block is absent.
      const fallbackStyle: DxfTableStyle = (tb.style ? env.tableStyles.get(tb.style.toUpperCase()) : undefined)
        ?? env.tableStyles.get('STANDARD')
        ?? {
          description: '',
          flow: 0,
          flags: 0,
          suppressTitle: false,
          suppressHeader: false,
          horizontalMargin: 1,
          verticalMargin: 1,
          data: { height: 2.5, alignment: 5 },
          header: { height: 2.5, alignment: 5 },
          title: { height: 3, alignment: 5 },
        }
      const sanitizedCells = tb.cells.map(c => c.kind === 'text'
        ? { ...c, fieldHandle: undefined, attributes: undefined }
        : { kind: 'text' as const, text: c.blockName ?? '', alignment: c.alignment, color: c.color, fillColor: c.fillColor, fill: c.fill, borders: c.borders })
      if (tb.columnWidths.every(w => w > 0) && tb.rowHeights.every(h => h > 0)) {
        const synth = dxfTableGeometry({ ...tb, cells: sanitizedCells, layer: style.layerName }, fallbackStyle)
        const angle = tb.direction ? Math.atan2(tb.direction[1], tb.direction[0]) : 0
        const c = Math.cos(angle), s = Math.sin(angle)
        const tbTf = composeDxfTransforms(m, [c, -s, 0, tb.position[0], s, c, 0, tb.position[1], 0, 0, 1, tb.position[2] ?? 0])
        renderSyntheticEntities(out, env, mapper, synth, style, tbTf)
      }
      return
    }
    case 'MESH': {
      const mesh = dxfMesh(rec)
      const cmds: number[] = []
      const coords: number[] = []
      for (const face of mesh.faces) {
        for (let i = 0; i < face.length; i++) {
          const v = mesh.vertices[face[i]!]!
          const [px, py] = mapWorldToPage(mapper, dxfTransformPoint(m, v))
          cmds.push(i === 0 ? 0 : 1)
          coords.push(px, py)
        }
        cmds.push(3)
      }
      if (cmds.length > 0) emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), style)
      return
    }
    case '3DSOLID':
    case 'REGION':
    case 'BODY':
    case 'SURFACE':
    case 'PLANESURFACE':
    case 'EXTRUDEDSURFACE':
    case 'LOFTEDSURFACE':
    case 'REVOLVEDSURFACE':
    case 'SWEPTSURFACE': {
      const segs = extractAcisSegments(env.doc, rec)
      const cmds: number[] = []
      const coords: number[] = []
      for (const seg of segs) {
        for (let i = 0; i < seg.length; i++) {
          const [px, py] = mapWorldToPage(mapper, dxfTransformPoint(m, seg[i]!))
          cmds.push(i === 0 ? 0 : 1)
          coords.push(px, py)
        }
      }
      if (cmds.length > 0) {
        emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), style, env)
      } else if (hasValidProxyGraphics(rec)) {
        renderProxyEntityGraphics(out, env, mapper, rec, style, m)
      }
      return
    }
    case 'WIPEOUT':
    case 'IMAGE': {
      const rast = dxfRaster(rec)
      let polyPixels: [number, number][]
      if (rast.clipping && rast.boundary && rast.boundary.length >= 2) {
        if (rast.boundaryType === 1 && rast.boundary.length === 2) {
          const [x0, y0] = rast.boundary[0]!, [x1, y1] = rast.boundary[1]!
          polyPixels = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
        } else {
          polyPixels = rast.boundary.map(p => [p[0], p[1]])
        }
      } else {
        polyPixels = [
          [-0.5, -0.5],
          [rast.size[0] - 0.5, -0.5],
          [rast.size[0] - 0.5, rast.size[1] - 0.5],
          [-0.5, rast.size[1] - 0.5],
        ]
      }
      const worldClip = polyPixels.map(p => dxfTransformPoint(m, dxfRasterPoint(rast, p)))
      const clipPath = buildPolylinePath(mapper, worldClip, true)
      if (!clipPath) return

      if (rec.type === 'WIPEOUT') {
        out.push({
          type: 'path',
          commands: clipPath.commands,
          coords: clipPath.coords,
          fill: env.background || '#ffffff',
        })
        return
      }

      const def = rast.definitionHandle ? env.imageDefs.get(objectId(rast.definitionHandle)) : undefined
      const matched = def ? findMatchingInputImage(env.inputImages, def.file) : null
      if (!matched) {
        // Draw frame outline if external image bytes were not provided.
        emitStrokedPath(out, clipPath.commands, clipPath.coords, style)
        return
      }
      const imageId = '__dxf_img_' + objectId(rast.definitionHandle ?? '0')
      env.outputImages[imageId] = matched.data

      // DXF IMAGE pixel (0, 0) is bottom-left; top-left of image is position + size[1] * v,
      // top-right is position + size[0] * u + size[1] * v, bottom-left is position.
      const topLeft = mapWorldToPage(mapper, dxfTransformPoint(m, dxfRasterPoint(rast, [-0.5, rast.size[1] - 0.5])))
      const topRight = mapWorldToPage(mapper, dxfTransformPoint(m, dxfRasterPoint(rast, [rast.size[0] - 0.5, rast.size[1] - 0.5])))
      const botLeft = mapWorldToPage(mapper, dxfTransformPoint(m, dxfRasterPoint(rast, [-0.5, -0.5])))

      const imgNode: RenderImage = {
        type: 'image',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        imageId,
        affineTransform: [
          topRight[0] - topLeft[0],
          topRight[1] - topLeft[1],
          botLeft[0] - topLeft[0],
          botLeft[1] - topLeft[1],
          topLeft[0],
          topLeft[1],
        ],
        ...(rast.fade ? { opacity: Math.max(0, 1 - rast.fade / 100) } : {}),
      }
      if (rast.clipping && rast.boundary) {
        out.push({
          type: 'group',
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          clipPath: { commands: clipPath.commands, coords: clipPath.coords },
          children: [imgNode],
        })
      } else {
        out.push(imgNode)
      }
      return
    }
    case 'PDFUNDERLAY':
    case 'DWFUNDERLAY':
    case 'DGNUNDERLAY': {
      if (hasValidProxyGraphics(rec)) {
        renderProxyEntityGraphics(out, env, mapper, rec, style, m)
        return
      }
      const u = dxfUnderlay(rec)
      const uTf = composeDxfTransforms(m, dxfUnderlayTransform(u))
      const boundary = u.boundary && u.boundary.length >= 2
        ? (u.boundary.length === 2
          ? [[u.boundary[0]![0], u.boundary[0]![1]], [u.boundary[1]![0], u.boundary[0]![1]], [u.boundary[1]![0], u.boundary[1]![1]], [u.boundary[0]![0], u.boundary[1]![1]]]
          : u.boundary)
        : [[0, 0], [1, 0], [1, 1], [0, 1]]
      const worldPts = boundary.map(pt => dxfTransformPoint(uTf, [pt[0]!, pt[1]!, 0]))
      const path = buildPolylinePath(mapper, worldPts, true)
      if (path) emitStrokedPath(out, path.commands, path.coords, style, env)
      return
    }
    case 'SECTIONLINE': {
      if (hasValidProxyGraphics(rec)) {
        renderProxyEntityGraphics(out, env, mapper, rec, style, m)
        return
      }
      const sl = dxfSectionLine(rec)
      const worldPts = sl.vertices.map(v => dxfTransformPoint(m, v.point))
      const path = buildPolylinePath(mapper, worldPts, false)
      if (path) emitStrokedPath(out, path.commands, path.coords, style, env)
      return
    }
    case 'ACAD_PROXY_ENTITY': {
      renderProxyEntityGraphics(out, env, mapper, rec, style, m)
      return
    }
    case 'SHAPE': {
      const sh = dxfShape(rec)
      // Render shape marker box when external .shx shape bytecode is not loaded.
      const c = applyOcsAndTransform(sh.position, sh.extrusion, m)
      const [px, py] = mapWorldToPage(mapper, c)
      const r = Math.max(1.5, sh.size * mapper.scale * 0.5)
      out.push({
        type: 'rect',
        x: px - r,
        y: py - r,
        width: r * 2,
        height: r * 2,
        stroke: style.color,
        strokeWidth: style.strokeWidth,
      })
      return
    }
    default: {
      if (hasValidProxyGraphics(rec)) {
        renderProxyEntityGraphics(out, env, mapper, rec, style, m)
      }
      return
    }
  }
}

function renderSyntheticEntities(
  out: RenderNode[],
  env: DrawingEnvironment,
  mapper: ViewportMapper,
  entities: readonly DxfEntity[],
  parentStyle: ResolvedStyle,
  outer: DxfTransform,
): void {
  for (const ent of entities) {
    const color = ent.trueColor !== undefined
      ? dxfRgbHex(ent.trueColor)
      : ent.color && ent.color >= 1 && ent.color <= 255
        ? dxfAciHex(ent.color, env.lightBackground)
        : parentStyle.color
    const st: ResolvedStyle = { ...parentStyle, color }

    if (ent.type === 'LINE') {
      const a = mapWorldToPage(mapper, applyOcsAndTransform(ent.start, ent.extrusion, outer))
      const b = mapWorldToPage(mapper, applyOcsAndTransform(ent.end, ent.extrusion, outer))
      out.push({ type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], lineWidth: st.strokeWidth, color: st.color })
    } else if (ent.type === 'SOLID') {
      const c0 = ent.corners[0]!, c1 = ent.corners[1]!, c2 = ent.corners[2]!, c3 = ent.corners[3]
      const ring = (c3 ? [c0, c1, c3, c2] : [c0, c1, c2]).map(p => applyOcsAndTransform(p, ent.extrusion, outer))
      const path = buildPolylinePath(mapper, ring, true)
      if (path) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: st.color })
    } else if (ent.type === 'ARC') {
      const pts: [number, number, number][] = []
      for (let i = 0; i <= 32; i++) pts.push(dxfPrimitivePoint(ent as DxfPrimitive, i / 32, outer))
      const path = buildPolylinePath(mapper, pts, false)
      if (path) emitStrokedPath(out, path.commands, path.coords, st)
    } else if (ent.type === 'MTEXT') {
      emitMTextNode(out, env, mapper, ent, st, outer)
    }
  }
}

const SUPPORTED_PROXY_COMMANDS = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 19, 20,
  22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 51,
])

function circumcircle3D(
  p1: DxfPoint,
  p2: DxfPoint,
  p3: DxfPoint,
): { center: [number, number, number]; radius: number; normal: [number, number, number]; startAngle: number; endAngle: number } | null {
  const ax = p2[0] - p1[0], ay = p2[1] - p1[1], az = (p2[2] ?? 0) - (p1[2] ?? 0)
  const bx = p3[0] - p1[0], by = p3[1] - p1[1], bz = (p3[2] ?? 0) - (p1[2] ?? 0)
  const nx = ay * bz - az * by
  const ny = az * bx - ax * bz
  const nz = ax * by - ay * bx
  const n2 = nx * nx + ny * ny + nz * nz
  if (n2 <= 1e-18) return null
  const a2 = ax * ax + ay * ay + az * az
  const b2 = bx * bx + by * by + bz * bz
  // vector from p1 to circumcenter: ((a^2 * b - b^2 * a) x n) / (2 * |n|^2)
  const ux = a2 * bx - b2 * ax
  const uy = a2 * by - b2 * ay
  const uz = a2 * bz - b2 * az
  const cx = p1[0] + (uy * nz - uz * ny) / (2 * n2)
  const cy = p1[1] + (uz * nx - ux * nz) / (2 * n2)
  const cz = (p1[2] ?? 0) + (ux * ny - uy * nx) / (2 * n2)
  const radius = Math.hypot(p1[0] - cx, p1[1] - cy, (p1[2] ?? 0) - cz)
  if (!(radius > 1e-9)) return null
  const nLen = Math.sqrt(n2)
  const normal: [number, number, number] = [nx / nLen, ny / nLen, nz / nLen]
  const e1Len = Math.hypot(p1[0] - cx, p1[1] - cy, (p1[2] ?? 0) - cz)
  const e1: [number, number, number] = [(p1[0] - cx) / e1Len, (p1[1] - cy) / e1Len, ((p1[2] ?? 0) - cz) / e1Len]
  const e2: [number, number, number] = [
    normal[1] * e1[2] - normal[2] * e1[1],
    normal[2] * e1[0] - normal[0] * e1[2],
    normal[0] * e1[1] - normal[1] * e1[0],
  ]
  const v3x = p3[0] - cx, v3y = p3[1] - cy, v3z = (p3[2] ?? 0) - cz
  let sweep = Math.atan2(v3x * e2[0] + v3y * e2[1] + v3z * e2[2], v3x * e1[0] + v3y * e1[1] + v3z * e1[2])
  if (sweep <= 0) sweep += 2 * Math.PI
  return { center: [cx, cy, cz], radius, normal, startAngle: 0, endAngle: sweep }
}

function renderProxyEntityGraphics(
  out: RenderNode[],
  env: DrawingEnvironment,
  mapper: ViewportMapper,
  rec: DxfRecord,
  baseStyle: ResolvedStyle,
  outer: DxfTransform,
): void {
  if (!hasValidProxyGraphics(rec)) return
  const gfx = dxfProxyGraphics(rec)
  if (!gfx || gfx.commands.length === 0) return
  let curColor = baseStyle.color
  let fill = false
  const tfStack: DxfTransform[] = [outer]

  for (const chunk of gfx.commands) {
    if (!SUPPORTED_PROXY_COMMANDS.has(chunk.type)) continue
    const cmd = dxfGraphicCommand(chunk)
    if (!cmd) continue
    const curTf = tfStack[tfStack.length - 1]!
    switch (cmd.type) {
      case 14:
        if (cmd.value >= 1 && cmd.value <= 255) curColor = dxfAciHex(cmd.value, env.lightBackground)
        break
      case 24:
        curColor = dxfRgbHex(cmd.value & 0xffffff)
        break
      case 20:
        fill = cmd.fill
        break
      case 29:
      case 30: {
        const mx = cmd.matrix
        if (mx.length >= 12) {
          const sub: DxfTransform = [
            mx[0]!, mx[1]!, mx[2]!, mx[3]!,
            mx[4]!, mx[5]!, mx[6]!, mx[7]!,
            mx[8]!, mx[9]!, mx[10]!, mx[11]!,
          ]
          tfStack.push(composeDxfTransforms(curTf, sub))
        }
        break
      }
      case 31:
        if (tfStack.length > 1) tfStack.pop()
        break
      case 2: {
        if (!(cmd.radius > 0)) break
        const pts: [number, number, number][] = []
        for (let i = 0; i < 48; i++) {
          pts.push(dxfPrimitivePoint({ type: 'CIRCLE', center: cmd.center, radius: cmd.radius, extrusion: cmd.normal }, i / 48, curTf))
        }
        const path = buildPolylinePath(mapper, pts, true)
        if (path) {
          if (fill) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: curColor })
          else emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
        }
        break
      }
      case 3: {
        const cc = circumcircle3D(cmd.first, cmd.second, cmd.third)
        if (!cc) break
        const pts: [number, number, number][] = []
        for (let i = 0; i < 48; i++) {
          pts.push(dxfPrimitivePoint({ type: 'CIRCLE', center: cc.center, radius: cc.radius, extrusion: cc.normal }, i / 48, curTf))
        }
        const path = buildPolylinePath(mapper, pts, true)
        if (path) {
          if (fill) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: curColor })
          else emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
        }
        break
      }
      case 4: {
        if (!(cmd.radius > 0)) break
        const nLen = Math.hypot(cmd.normal[0], cmd.normal[1], cmd.normal[2] ?? 0) || 1
        const nx = cmd.normal[0] / nLen, ny = cmd.normal[1] / nLen, nz = (cmd.normal[2] ?? 0) / nLen
        const sLen = Math.hypot(cmd.startDirection[0], cmd.startDirection[1], cmd.startDirection[2] ?? 0) || 1
        const u0x = cmd.startDirection[0] / sLen, u0y = cmd.startDirection[1] / sLen, u0z = (cmd.startDirection[2] ?? 0) / sLen
        const v0x = ny * u0z - nz * u0y
        const v0y = nz * u0x - nx * u0z
        const v0z = nx * u0y - ny * u0x
        const steps = Math.max(8, Math.ceil(Math.abs(cmd.sweep) / (Math.PI / 16)))
        const pts: [number, number, number][] = []
        for (let i = 0; i <= steps; i++) {
          const a = (cmd.sweep * i) / steps
          const ca = Math.cos(a), sa = Math.sin(a)
          pts.push(dxfTransformPoint(curTf, [
            cmd.center[0] + cmd.radius * (u0x * ca + v0x * sa),
            cmd.center[1] + cmd.radius * (u0y * ca + v0y * sa),
            (cmd.center[2] ?? 0) + cmd.radius * (u0z * ca + v0z * sa),
          ]))
        }
        if (cmd.arcType === 1 && fill) pts.push(dxfTransformPoint(curTf, cmd.center))
        const closed = cmd.arcType !== 0 && fill
        const path = buildPolylinePath(mapper, pts, closed)
        if (path) {
          if (closed) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: curColor })
          else emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
        }
        break
      }
      case 5: {
        const cc = circumcircle3D(cmd.first, cmd.second, cmd.third)
        if (!cc) {
          const pts = [dxfTransformPoint(curTf, cmd.first), dxfTransformPoint(curTf, cmd.second), dxfTransformPoint(curTf, cmd.third)]
          const path = buildPolylinePath(mapper, pts, false)
          if (path) emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
          break
        }
        const e1x = (cmd.first[0] - cc.center[0]) / cc.radius
        const e1y = (cmd.first[1] - cc.center[1]) / cc.radius
        const e1z = ((cmd.first[2] ?? 0) - cc.center[2]) / cc.radius
        const e2x = cc.normal[1] * e1z - cc.normal[2] * e1y
        const e2y = cc.normal[2] * e1x - cc.normal[0] * e1z
        const e2z = cc.normal[0] * e1y - cc.normal[1] * e1x
        const steps = Math.max(8, Math.ceil(cc.endAngle / (Math.PI / 16)))
        const pts: [number, number, number][] = []
        for (let i = 0; i <= steps; i++) {
          const a = (cc.endAngle * i) / steps
          const ca = Math.cos(a), sa = Math.sin(a)
          pts.push(dxfTransformPoint(curTf, [
            cc.center[0] + cc.radius * (e1x * ca + e2x * sa),
            cc.center[1] + cc.radius * (e1y * ca + e2y * sa),
            cc.center[2] + cc.radius * (e1z * ca + e2z * sa),
          ]))
        }
        const closed = cmd.arcType !== 0 && fill
        if (cmd.arcType === 1 && fill) pts.push(dxfTransformPoint(curTf, cc.center))
        const path = buildPolylinePath(mapper, pts, closed)
        if (path) {
          if (closed) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: curColor })
          else emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
        }
        break
      }
      case 6:
      case 7: {
        const pts = cmd.points.map(p => dxfTransformPoint(curTf, p))
        const closed = cmd.type === 7
        const path = buildPolylinePath(mapper, pts, closed)
        if (path) {
          if (closed && fill) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: curColor })
          else emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
        }
        break
      }
      case 8: {
        const rows = cmd.rows, cols = cmd.columns
        if (rows < 2 || cols < 2 || cmd.vertices.length < rows * cols) break
        const cmds: number[] = []
        const coords: number[] = []
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const p0 = mapWorldToPage(mapper, dxfTransformPoint(curTf, cmd.vertices[r * cols + c]!))
            const p1 = mapWorldToPage(mapper, dxfTransformPoint(curTf, cmd.vertices[r * cols + c + 1]!))
            const p2 = mapWorldToPage(mapper, dxfTransformPoint(curTf, cmd.vertices[(r + 1) * cols + c + 1]!))
            const p3 = mapWorldToPage(mapper, dxfTransformPoint(curTf, cmd.vertices[(r + 1) * cols + c]!))
            cmds.push(0, 1, 1, 1, 3)
            coords.push(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1])
          }
        }
        if (cmds.length > 0) {
          if (fill) out.push({ type: 'path', commands: new Uint8Array(cmds), coords: new Float32Array(coords), fill: curColor })
          else emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), { ...baseStyle, color: curColor })
        }
        break
      }
      case 12:
      case 13: {
        const p0W = dxfTransformPoint(curTf, cmd.first)
        const p1W = dxfTransformPoint(curTf, cmd.second)
        const [u0, v0] = projectToCamera(mapper.camera, p0W)
        const [u1, v1] = projectToCamera(mapper.camera, p1W)
        const clipped = clipInfiniteLineToView(
          u0, v0, u1 - u0, v1 - v0, cmd.type === 12,
          mapper.viewMinU, mapper.viewMinV, mapper.viewMaxU, mapper.viewMaxV,
        )
        if (clipped) {
          const ax = mapper.pageCenterX + (clipped[0] - mapper.centerU) * mapper.scale
          const ay = mapper.pageCenterY - (clipped[1] - mapper.centerV) * mapper.scale
          const bx = mapper.pageCenterX + (clipped[2] - mapper.centerU) * mapper.scale
          const by = mapper.pageCenterY - (clipped[3] - mapper.centerV) * mapper.scale
          emitStrokedPath(out, Uint8Array.of(0, 1), Float32Array.of(ax, ay, bx, by), { ...baseStyle, color: curColor })
        }
        break
      }
      case 32: {
        const pts = cmd.points.map(p => applyOcsAndTransform(p, cmd.normal, curTf))
        const path = buildPolylinePath(mapper, pts, fill)
        if (path) {
          if (fill) out.push({ type: 'path', commands: path.commands, coords: path.coords, fill: curColor })
          else emitStrokedPath(out, path.commands, path.coords, { ...baseStyle, color: curColor })
        }
        break
      }
      case 9: {
        const cmds: number[] = []
        const coords: number[] = []
        for (const f of cmd.faces) {
          if (f.negative) continue
          for (let i = 0; i < f.indices.length; i++) {
            const v = cmd.vertices[Math.abs(f.indices[i]!)]
            if (!v) continue
            const [px, py] = mapWorldToPage(mapper, dxfTransformPoint(curTf, v))
            cmds.push(i === 0 ? 0 : 1)
            coords.push(px, py)
          }
          cmds.push(3)
        }
        if (cmds.length > 0) {
          if (fill) out.push({ type: 'path', commands: new Uint8Array(cmds), coords: new Float32Array(coords), fill: curColor })
          else emitStrokedPath(out, new Uint8Array(cmds), new Float32Array(coords), { ...baseStyle, color: curColor })
        }
        break
      }
      case 10:
      case 11:
      case 36:
      case 38: {
        const txt = decodeGraphicString(cmd.text)
        if (txt) {
          const rot = Math.atan2(cmd.direction[1], cmd.direction[0]) * 180 / Math.PI
          emitSingleLineTextNode(
            out,
            env,
            mapper,
            {
              text: txt,
              position: cmd.position,
              height: cmd.height,
              widthFactor: cmd.widthFactor || 1,
              oblique: (cmd.oblique * 180) / Math.PI,
              rotation: rot,
              extrusion: cmd.normal,
            },
            { ...baseStyle, color: curColor },
            curTf,
          )
        }
        break
      }
    }
  }
}

function getModelSequencesOrdered(env: DrawingEnvironment): DxfSequence[] {
  const modelRecords = dxfRecords(env.doc).filter(r => dxfValue(r, 67) !== 1)
  const modelHandle = env.blockHandles.get('*MODEL_SPACE')
  if (modelHandle && env.sortTables.has(modelHandle)) {
    return dxfSequences(sortSequenceRecords(env.sortTables.get(modelHandle)!, modelRecords))
  }
  return dxfSequences(modelRecords)
}

function activeVportCamera(doc: DxfDocument, options: DxfRenderOptions): Camera2D {
  if (options.viewDirection || options.viewTarget || options.viewTwist !== undefined) {
    return buildCamera(options.viewDirection, options.viewTarget, options.viewTwist ?? 0)
  }
  // Check VPORT *ACTIVE for non-trivial 3D viewing direction if explicitly saved.
  for (const r of dxfRecords(doc, 'TABLES')) {
    if (r.type === 'VPORT' && String(dxfValue(r, 2) ?? '').toUpperCase() === '*ACTIVE') {
      const dx = Number(dxfValue(r, 16) ?? 0)
      const dy = Number(dxfValue(r, 26) ?? 0)
      const dz = Number(dxfValue(r, 36) ?? 1)
      const tx = Number(dxfValue(r, 17) ?? 0)
      const ty = Number(dxfValue(r, 27) ?? 0)
      const tz = Number(dxfValue(r, 37) ?? 0)
      const twist = Number(dxfValue(r, 51) ?? 0)
      if (Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dz) && Math.hypot(dx, dy, dz) > 1e-9) {
        return buildCamera([dx, dy, dz], [tx, ty, tz], Number.isFinite(twist) ? twist : 0)
      }
      break
    }
  }
  return buildCamera([0, 0, 1], [0, 0, 0], 0)
}

function computeCameraProjectedBounds(
  env: DrawingEnvironment,
  sequences: readonly DxfSequence[],
  camera: Camera2D,
): { minU: number; minV: number; maxU: number; maxV: number; empty: boolean } {
  if (camera.isStandard2D) {
    const b = dxfBounds(env.doc, { space: 'model', plotMode: env.plotMode })
    if (b.empty) return { minU: 0, minV: 0, maxU: 100, maxV: 100, empty: true }
    return { minU: b.min[0], minV: b.min[1], maxU: b.max[0], maxV: b.max[1], empty: false }
  }
  // Project all 8 corners of the 3D WCS bounding box (plus individual sampled points if needed) into camera space.
  const b = dxfBounds(env.doc, { space: 'model', plotMode: env.plotMode })
  if (b.empty) return { minU: -50, minV: -50, maxU: 50, maxV: 50, empty: true }
  const corners: readonly [number, number, number][] = [
    [b.min[0], b.min[1], b.min[2]],
    [b.max[0], b.min[1], b.min[2]],
    [b.min[0], b.max[1], b.min[2]],
    [b.max[0], b.max[1], b.min[2]],
    [b.min[0], b.min[1], b.max[2]],
    [b.max[0], b.min[1], b.max[2]],
    [b.min[0], b.max[1], b.max[2]],
    [b.max[0], b.max[1], b.max[2]],
  ]
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity
  for (const c of corners) {
    const [u, v] = projectToCamera(camera, c)
    if (u < minU) minU = u
    if (v < minV) minV = v
    if (u > maxU) maxU = u
    if (v > maxV) maxV = v
  }
  return { minU, minV, maxU, maxV, empty: false }
}

/** Compute intrinsic width and height in pt for a DXF drawing (used by getImageDimensions and standalone page sizing). */
export function getDxfIntrinsicSize(input: DxfInput): { width: number; height: number } {
  const doc = ensureDxfDocument(input)
  const tileMode = headerVar<number>(doc, '$TILEMODE', 1)
  if (tileMode === 0) {
    const layouts = dxfLayouts(doc)
    const paper = layouts.find(l => l.block && String(dxfValue(l.block, 2)).toUpperCase() === '*PAPER_SPACE')
      ?? layouts.find(l => l.layout.name.toUpperCase() !== 'MODEL')
    const plot = paper?.layout.plot
    if (plot?.paperSize && plot.paperSize[0] > 0 && plot.paperSize[1] > 0 && plot.units !== undefined) {
      const [pw, ph] = dxfPrintableSize({ ...plot, margins: [0, 0, 0, 0] }, 72)
      // dxfPrintableSize already converts inches/pixels to mm, so pw and ph are in mm.
      const mmToPt = 72 / 25.4
      const w = pw * mmToPt
      const h = ph * mmToPt
      if (w > 1 && h > 1) return { width: w, height: h }
    }
  }
  const b = dxfBounds(doc, { space: 'model' })
  if (b.empty) return { width: 595.28, height: 420.94 }
  const insunits = headerVar<number>(doc, '$INSUNITS', 0)
  const unitPt = insunits > 0 ? dxfUnitToPt(insunits, 1) : (72 / 25.4)
  const spanX = Math.max(1, (b.max[0] - b.min[0]) * unitPt)
  const spanY = Math.max(1, (b.max[1] - b.min[1]) * unitPt)
  // Clamp extreme civil/GIS coordinate spans into reasonable PDF page range (72..14400 pt) while keeping exact aspect ratio.
  const maxDim = Math.max(spanX, spanY)
  if (maxDim > 2880) {
    const f = 841.89 / maxDim
    return { width: Math.max(18, spanX * f), height: Math.max(18, spanY * f) }
  }
  if (maxDim < 36) {
    const f = 288 / maxDim
    return { width: spanX * f, height: spanY * f }
  }
  return { width: spanX, height: spanY }
}

function renderModelSpaceNodes(
  env: DrawingEnvironment,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  options: DxfRenderOptions,
): RenderNode[] {
  const sequences = getModelSequencesOrdered(env)
  const camera = activeVportCamera(env.doc, options)
  const proj = computeCameraProjectedBounds(env, sequences, camera)
  const pad = Math.max(0, Math.min(options.padding ?? 18, Math.min(boxW, boxH) * 0.4))
  const availW = Math.max(1, boxW - pad * 2)
  const availH = Math.max(1, boxH - pad * 2)

  const spanU = Math.max(1e-6, proj.maxU - proj.minU)
  const spanV = Math.max(1e-6, proj.maxV - proj.minV)
  const scale = options.scale && options.scale > 0
    ? options.scale
    : Math.min(availW / spanU, availH / spanV)
  const centerU = (proj.minU + proj.maxU) * 0.5
  const centerV = (proj.minV + proj.maxV) * 0.5
  const pageCenterX = boxX + boxW * 0.5
  const pageCenterY = boxY + boxH * 0.5
  const halfViewU = (boxW * 0.5) / scale
  const halfViewV = (boxH * 0.5) / scale

  const mapper: ViewportMapper = {
    camera,
    scale,
    centerU,
    centerV,
    pageCenterX,
    pageCenterY,
    viewMinU: centerU - halfViewU,
    viewMinV: centerV - halfViewV,
    viewMaxU: centerU + halfViewU,
    viewMaxV: centerV + halfViewV,
  }

  const nodes: RenderNode[] = []
  if (env.background) {
    nodes.push({
      type: 'rect',
      x: boxX,
      y: boxY,
      width: boxW,
      height: boxH,
      fill: env.background,
    })
  }

  const activeBlocks = new Set<string>()
  const baseCtx: InheritedContext = { layerName: '0', transform: IDENTITY_TRANSFORM }

  if (options.emitOptionalContent) {
    const byLayer = new Map<string, RenderNode[]>()
    for (const seq of sequences) {
      const style = resolveEntityStyle(env, seq.header, baseCtx, undefined, scale)
      if (!style.visible) continue
      let list = byLayer.get(style.layerName)
      if (!list) {
        list = []
        byLayer.set(style.layerName, list)
      }
      renderSequence(list, env, mapper, seq, baseCtx, undefined, activeBlocks)
    }
    for (const [layerName, children] of byLayer) {
      if (children.length === 0) continue
      nodes.push({
        type: 'group',
        x: 0,
        y: 0,
        width: boxW,
        height: boxH,
        optionalContent: { name: layerName, visible: true, print: env.layers.get(layerName.toUpperCase())?.plot !== false },
        children,
      })
    }
  } else {
    for (const seq of sequences) {
      renderSequence(nodes, env, mapper, seq, baseCtx, undefined, activeBlocks)
    }
  }

  return nodes
}

function resolvePaperLayoutPage(
  env: DrawingEnvironment,
  entry: DxfLayoutEntry,
  options: DxfRenderOptions,
): RenderPage {
  const plot = entry.plotOverride ? undefined : entry.layout.plot
  // Determine paper dimensions in paper drawing units and convert to pt.
  const plotUnits = plot?.units ?? 1 // 0=inches, 1=mm, 2=pixels
  const mmPerPlotUnit = plotUnits === 0 ? 25.4 : 1
  const ptPerPlotUnit = (mmPerPlotUnit * 72) / 25.4

  let paperWUnits: number
  let paperHUnits: number
  let originU = 0
  let originV = 0

  if (plot?.paperSize && plot.paperSize[0] > 0 && plot.paperSize[1] > 0) {
    const rot = (plot.rotation ?? 0) & 1
    paperWUnits = rot ? plot.paperSize[1] : plot.paperSize[0]
    paperHUnits = rot ? plot.paperSize[0] : plot.paperSize[1]
    // Plot scale converts drawing paper units to plot media units (mm or inches).
    let plotScale = 1
    const hasCustomScale = plot.scale !== undefined && plot.scale[0] > 0 && plot.scale[1] > 0
    const hasScaleFactor = plot.scaleFactor !== undefined && plot.scaleFactor > 0
    const [ml, mb, mr, mt] = plot.margins ?? [0, 0, 0, 0]
    const hasValidPrintable = plot.units !== undefined && plot.paperSize[0] - ml - mr > 0 && plot.paperSize[1] - mb - mt > 0
    if (hasCustomScale || hasScaleFactor || hasValidPrintable) {
      plotScale = dxfPlotScale(plot, hasValidPrintable ? [paperWUnits, paperHUnits] : undefined, 72)
    }
    if (plotScale > 0 && Number.isFinite(plotScale)) {
      paperWUnits /= plotScale
      paperHUnits /= plotScale
    }
    const lim = entry.layout.limits
    if (lim && lim[1][0] > lim[0][0] && lim[1][1] > lim[0][1]) {
      originU = lim[0][0]
      originV = lim[0][1]
    }
  } else if (entry.layout.limits && entry.layout.limits[1][0] > entry.layout.limits[0][0] && entry.layout.limits[1][1] > entry.layout.limits[0][1]) {
    originU = entry.layout.limits[0][0]
    originV = entry.layout.limits[0][1]
    paperWUnits = entry.layout.limits[1][0] - originU
    paperHUnits = entry.layout.limits[1][1] - originV
  } else {
    const pb = dxfBounds(env.doc, { space: entry.layout.name, plotMode: env.plotMode })
    if (!pb.empty) {
      originU = pb.min[0]
      originV = pb.min[1]
      paperWUnits = Math.max(10, pb.max[0] - pb.min[0])
      paperHUnits = Math.max(10, pb.max[1] - pb.min[1])
    } else {
      paperWUnits = 297
      paperHUnits = 210
    }
  }

  let scale = options.scale ?? ptPerPlotUnit
  let pageW = options.width ?? paperWUnits * scale
  let pageH = options.height ?? paperHUnits * scale
  if (options.width !== undefined || options.height !== undefined) {
    scale = Math.min(pageW / Math.max(1e-6, paperWUnits), pageH / Math.max(1e-6, paperHUnits))
  }
  pageW = Math.max(18, pageW)
  pageH = Math.max(18, pageH)

  const centerU = originU + paperWUnits * 0.5
  const centerV = originV + paperHUnits * 0.5
  const paperMapper: ViewportMapper = {
    camera: buildCamera([0, 0, 1], [0, 0, 0], 0),
    scale,
    centerU,
    centerV,
    pageCenterX: pageW * 0.5,
    pageCenterY: pageH * 0.5,
    viewMinU: originU,
    viewMinV: originV,
    viewMaxU: originU + paperWUnits,
    viewMaxV: originV + paperHUnits,
  }

  const children: RenderNode[] = []
  if (env.background) {
    children.push({ type: 'rect', x: 0, y: 0, width: pageW, height: pageH, fill: env.background })
  }

  let orderedPaperRecords = entry.entities
  if (entry.block) {
    const bh = objectId(String(dxfValue(entry.block, 5) ?? '0'))
    if (env.sortTables.has(bh)) {
      orderedPaperRecords = sortSequenceRecords(env.sortTables.get(bh)!, entry.entities)
    }
  }
  const paperSeqs = dxfSequences(orderedPaperRecords)
  const modelSeqs = getModelSequencesOrdered(env)

  // 1. Render active VIEWPORT projections of model space (skipping id === 1 which represents the overall paper sheet itself).
  for (const seq of paperSeqs) {
    if (seq.header.type !== 'VIEWPORT') continue
    const vp = dxfViewport(seq.header)
    if (vp.id === 1 || vp.status <= 0 || vp.width <= 0 || vp.height <= 0) continue
    const modelViewHeight = vp.legacy?.viewHeight ?? vp.viewHeight
    if (modelViewHeight === undefined || !(modelViewHeight > 0)) continue
    const vpStyle = resolveEntityStyle(env, seq.header, { layerName: '0', transform: IDENTITY_TRANSFORM }, undefined, scale)
    const vpScaleInPaper = dxfViewportScale(vp)
    const modelScalePt = vpScaleInPaper * scale
    const viewSrc = vp.legacy ?? vp
    const cam = buildCamera(
      viewSrc.direction ?? [0, 0, 1],
      viewSrc.target ?? [0, 0, 0],
      vp.legacy ? (vp.legacy.twistRadians * 180) / Math.PI : (vp.twist ?? 0),
    )
    const [vcx, vcy] = viewSrc.viewCenter ?? [0, 0]
    const [vpPageCx, vpPageCy] = mapWorldToPage(paperMapper, vp.center)
    const vpWpt = vp.width * scale
    const vpHpt = vp.height * scale
    const halfModelU = (vp.width * 0.5) / vpScaleInPaper
    const halfModelV = (vp.height * 0.5) / vpScaleInPaper

    const vpMapper: ViewportMapper = {
      camera: cam,
      scale: modelScalePt,
      ...(env.psltscale === 1 ? { ltScalePtPerUnit: scale } : {}),
      centerU: vcx,
      centerV: vcy,
      pageCenterX: vpPageCx,
      pageCenterY: vpPageCy,
      viewMinU: vcx - halfModelU,
      viewMinV: vcy - halfModelV,
      viewMaxU: vcx + halfModelU,
      viewMaxV: vcy + halfModelV,
    }

    const frozenSet = new Set<string>()
    const links = dxfViewportLinks(env.doc, vp)
    for (const lr of links.frozenLayers) {
      const lname = dxfValue(lr, 2)
      if (typeof lname === 'string') frozenSet.add(lname.toUpperCase())
    }
    let customClipPath: { commands: Uint8Array; coords: Float32Array } | undefined
    if (links.clip && links.clip.type === 'LWPOLYLINE') {
      const clw = dxfLightweightPolyline(links.clip)
      const pts = clw.vertices.map(v => [v.x, v.y, clw.elevation ?? 0] as [number, number, number])
      customClipPath = buildPolylinePath(paperMapper, pts, true) ?? undefined
    }

    const vpNodes: RenderNode[] = []
    const activeBlocks = new Set<string>()
    for (const mSeq of modelSeqs) {
      renderSequence(vpNodes, env, vpMapper, mSeq, { layerName: '0', transform: IDENTITY_TRANSFORM }, frozenSet, activeBlocks)
    }

    if (vpNodes.length > 0) {
      if (customClipPath) {
        children.push({
          type: 'group',
          x: 0,
          y: 0,
          width: pageW,
          height: pageH,
          clipPath: customClipPath,
          children: vpNodes,
        })
      } else {
        // Shift children relative to group (vpLeft, vpTop) so rectangular clip works on every backend.
        const vpLeft = vpPageCx - vpWpt * 0.5
        const vpTop = vpPageCy - vpHpt * 0.5
        children.push({
          type: 'group',
          x: vpLeft,
          y: vpTop,
          width: vpWpt,
          height: vpHpt,
          clip: true,
          children: [{
            type: 'group',
            x: -vpLeft,
            y: -vpTop,
            width: pageW,
            height: pageH,
            children: vpNodes,
          }],
        })
      }
    }

    if (vpStyle.visible && !customClipPath) {
      children.push({
        type: 'rect',
        x: vpPageCx - vpWpt * 0.5,
        y: vpPageCy - vpHpt * 0.5,
        width: vpWpt,
        height: vpHpt,
        stroke: vpStyle.color,
        strokeWidth: vpStyle.strokeWidth,
      })
    }
  }

  // 2. Render paper-space entities (title blocks, borders, annotations).
  const activeBlocks = new Set<string>()
  for (const seq of paperSeqs) {
    if (seq.header.type === 'VIEWPORT') continue
    renderSequence(children, env, paperMapper, seq, { layerName: '0', transform: IDENTITY_TRANSFORM }, undefined, activeBlocks)
  }

  return { width: pageW, height: pageH, children }
}

/**
 * Render a DXF drawing (or raw DXF bytes/text) into `tsreport-core` `RenderNode[]`
 * within the target rectangle `(x, y, width, height)` in `pt`.
 */
export function renderDxfToNodes(input: DxfInput, options: DxfRenderOptions = {}): RenderNode[] {
  const doc = ensureDxfDocument(input)
  const env = buildEnvironment(doc, options)
  const intrinsic = (options.width === undefined || options.height === undefined) ? getDxfIntrinsicSize(doc) : undefined
  const width = options.width ?? intrinsic!.width
  const height = options.height ?? intrinsic!.height
  const x = options.x ?? 0
  const y = options.y ?? 0

  const space = options.space ?? 'model'
  if (space !== 'model') {
    const layouts = dxfLayouts(doc).filter(l => l.layout.name.toUpperCase() !== 'MODEL')
    let chosen: DxfLayoutEntry | undefined
    if (space === 'active') {
      const tileMode = headerVar<number>(doc, '$TILEMODE', 1)
      if (tileMode === 0) {
        chosen = layouts.find(l => l.block && String(dxfValue(l.block, 2)).toUpperCase() === '*PAPER_SPACE') ?? layouts[0]
      }
    } else if (space === 'layouts') {
      chosen = layouts[0]
    } else {
      chosen = layouts.find(l => l.layout.name.toUpperCase() === space.toUpperCase())
    }
    if (chosen && chosen.entities.length > 0) {
      const page = resolvePaperLayoutPage(env, chosen, { ...options, width, height })
      if (x === 0 && y === 0) return page.children
      return [{
        type: 'group',
        x,
        y,
        width: page.width,
        height: page.height,
        children: page.children,
      }]
    }
  }

  return renderModelSpaceNodes(env, x, y, width, height, options)
}

/**
 * Render a DXF drawing into a standalone `RenderPage` (in `pt`) ready for
 * `PdfBackend`, `CanvasBackend` (Web), or `SvgBackend` (Web).
 */
export function renderDxfToPage(input: DxfInput, options: DxfRenderOptions = {}): RenderPage {
  const doc = ensureDxfDocument(input)
  const intrinsic = (options.width === undefined || options.height === undefined) ? getDxfIntrinsicSize(doc) : undefined
  const width = options.width ?? intrinsic!.width
  const height = options.height ?? intrinsic!.height
  const env = buildEnvironment(doc, options)

  const space = options.space ?? 'model'
  if (space !== 'model') {
    const layouts = dxfLayouts(doc).filter(l => l.layout.name.toUpperCase() !== 'MODEL')
    let chosen: DxfLayoutEntry | undefined
    if (space === 'active') {
      if (headerVar<number>(doc, '$TILEMODE', 1) === 0) {
        chosen = layouts.find(l => l.block && String(dxfValue(l.block, 2)).toUpperCase() === '*PAPER_SPACE') ?? layouts[0]
      }
    } else if (space === 'layouts') {
      chosen = layouts[0]
    } else {
      chosen = layouts.find(l => l.layout.name.toUpperCase() === space.toUpperCase())
    }
    if (chosen && chosen.entities.length > 0) {
      return resolvePaperLayoutPage(env, chosen, options)
    }
  }

  return {
    width,
    height,
    children: renderModelSpaceNodes(env, 0, 0, width, height, options),
  }
}

/**
 * Render a DXF drawing into a full `RenderDocument` (single-page or multi-page across Paper Space `LAYOUT`s).
 */
export function renderDxfToDocument(input: DxfInput, options: DxfRenderOptions = {}): RenderDocument {
  const doc = ensureDxfDocument(input)
  const env = buildEnvironment(doc, options)
  const space = options.space ?? 'model'

  if (space === 'layouts') {
    const paperLayouts = dxfLayouts(doc)
      .filter(l => l.layout.name.toUpperCase() !== 'MODEL' && l.entities.length > 0)
      .sort((a, b) => (a.layout.tabOrder ?? 0) - (b.layout.tabOrder ?? 0))
    if (paperLayouts.length > 0) {
      const pages = paperLayouts.map(entry => resolvePaperLayoutPage(env, entry, options))
      return {
        pages,
        ...(Object.keys(env.outputImages).length > 0 ? { images: env.outputImages } : {}),
      }
    }
  }

  if (space !== 'model' && space !== 'layouts') {
    const paperLayouts = dxfLayouts(doc).filter(l => l.layout.name.toUpperCase() !== 'MODEL')
    let chosen: DxfLayoutEntry | undefined
    if (space === 'active') {
      if (headerVar<number>(doc, '$TILEMODE', 1) === 0) {
        chosen = paperLayouts.find(l => l.block && String(dxfValue(l.block, 2)).toUpperCase() === '*PAPER_SPACE') ?? paperLayouts[0]
      }
    } else {
      chosen = paperLayouts.find(l => l.layout.name.toUpperCase() === space.toUpperCase())
      if (!chosen) throw new RangeError('Unknown DXF layout: ' + space)
    }
    if (chosen && chosen.entities.length > 0) {
      const page = resolvePaperLayoutPage(env, chosen, options)
      return {
        pages: [page],
        ...(Object.keys(env.outputImages).length > 0 ? { images: env.outputImages } : {}),
      }
    }
  }

  const intrinsic = (options.width === undefined || options.height === undefined) ? getDxfIntrinsicSize(doc) : undefined
  const width = options.width ?? intrinsic!.width
  const height = options.height ?? intrinsic!.height
  const children = renderModelSpaceNodes(env, 0, 0, width, height, options)
  return {
    pages: [{ width, height, children }],
    ...(Object.keys(env.outputImages).length > 0 ? { images: env.outputImages } : {}),
  }
}

function toBinaryImageBytes(src: string | Uint8Array): Uint8Array {
  if (src instanceof Uint8Array) return src
  const comma = src.indexOf(',')
  const b64 = (src.startsWith('data:') && comma !== -1 ? src.slice(comma + 1) : src).replace(/\s+/g, '')
  const raw = atob(b64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/**
 * Draw a DXF drawing directly into an open `RenderBackend` page at `(x, y, width, height)` in `pt`.
 * Mirrors `renderSvg` so `PdfBackend`, `CanvasBackend`, and `SvgBackend` render DXF assets identically.
 */
export function renderDxf(
  input: DxfInput,
  backend: RenderBackend,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Omit<DxfRenderOptions, 'x' | 'y' | 'width' | 'height'> = {},
): void {
  if (width <= 0 || height <= 0) return
  const doc = ensureDxfDocument(input)
  const renderDoc = renderDxfToDocument(doc, {
    ...options,
    background: options.background ?? '',
  })
  const page = renderDoc.pages[0]
  if (!page) return

  const scaleX = width / Math.max(1e-6, page.width)
  const scaleY = height / Math.max(1e-6, page.height)
  // Unit-square calls (width === 1 && height === 1 from drawImageAffine) already carry target aspect ratio in the outer CTM.
  const stretchToBox = width === 1 && height === 1
  const sx = stretchToBox ? scaleX : Math.min(scaleX, scaleY)
  const sy = stretchToBox ? scaleY : sx
  const offsetX = stretchToBox ? x : x + (width - page.width * sx) * 0.5
  const offsetY = stretchToBox ? y : y + (height - page.height * sy) * 0.5

  const wrapperPage: RenderPage = {
    width: x + width,
    height: y + height,
    children: [{
      type: 'group',
      x,
      y,
      width,
      height,
      clip: true,
      children: [{
        type: 'group',
        x: 0,
        y: 0,
        width: page.width,
        height: page.height,
        affineTransform: [sx, 0, 0, sy, offsetX, offsetY],
        children: page.children,
      }],
    }],
  }

  // Paint nodes into the already-open backend page without triggering beginPage / endPage
  // or overwriting outer document image registries.
  const proxyBackend: RenderBackend = Object.create(backend)
  proxyBackend.beginPage = () => {}
  proxyBackend.endPage = () => {}
  proxyBackend.beginContentGroup = () => false
  proxyBackend.endContentGroup = () => {}
  const localImages = renderDoc.images
  if (localImages) {
    proxyBackend.drawImage = (ix: number, iy: number, iw: number, ih: number, imageId: string, imgOpts?: ImageDrawOptions): void => {
      const src = localImages[imageId]
      if (src !== undefined && backend.drawImageData) {
        backend.drawImageData(ix, iy, iw, ih, toBinaryImageBytes(src))
        return
      }
      backend.drawImage(ix, iy, iw, ih, imageId, imgOpts)
    }
    if (backend.drawImageAffine) {
      proxyBackend.drawImageAffine = (a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, imgOpts?: ImageDrawOptions): void => {
        const src = localImages[imageId]
        if (src !== undefined && backend.drawImageDataAffine) {
          backend.drawImageDataAffine(a, b, c, d, e, f, toBinaryImageBytes(src))
          return
        }
        backend.drawImageAffine!(a, b, c, d, e, f, imageId, imgOpts)
      }
    }
  }
  if (!options.fonts) {
    proxyBackend.drawText = (tx: number, ty: number, text: string, fontId: string, fontSize: number, color: string, textOpts?: TextDrawOptions): void => {
      // Only PdfBackend enforces WinAnsi on Standard-14 fonts; preserve full Unicode on Canvas/SVG and via ActualText on PDF.
      if ('toUint8Array' in backend) {
        let hasNonWinAnsi = false
        for (const ch of text) {
          if (winAnsiCodeForCodePoint(ch.codePointAt(0)!) === null) {
            hasNonWinAnsi = true
            break
          }
        }
        if (hasNonWinAnsi) {
          let safe = ''
          for (const ch of text) {
            safe += winAnsiCodeForCodePoint(ch.codePointAt(0)!) !== null ? ch : '?'
          }
          backend.drawText(tx, ty, safe, fontId, fontSize, color, { ...textOpts, actualText: textOpts?.actualText ?? text })
          return
        }
      }
      backend.drawText(tx, ty, text, fontId, fontSize, color, textOpts)
    }
  }
  renderPage(wrapperPage, proxyBackend)
}

/**
 * Render an AutoCAD Slide (.sld) into `RenderNode[]` within `(x, y, width, height)` in `pt`.
 */
export function renderDxfSlideToNodes(
  slide: DxfSlide,
  options: { x?: number; y?: number; width?: number; height?: number; background?: string; lightBackground?: boolean; strokeWidth?: number } = {},
): RenderNode[] {
  const boxX = options.x ?? 0
  const boxY = options.y ?? 0
  const boxW = options.width ?? 540
  const boxH = options.height ?? Math.round(boxW / Math.max(0.1, slide.aspectRatio || 1.3333333))
  const bg = options.background ?? '#ffffff'
  const lightBg = options.lightBackground ?? (bg ? !isDarkHex(bg) : true)
  const strokeWidth = options.strokeWidth ?? 0.6

  const sw = Math.max(1, slide.width)
  const sh = Math.max(1, slide.height)
  const scale = Math.min(boxW / sw, boxH / sh)
  const offX = boxX + (boxW - sw * scale) * 0.5
  const offY = boxY + (boxH - sh * scale) * 0.5

  const mapPt = (pt: readonly [number, number]): [number, number] => [
    offX + pt[0] * scale,
    offY + (sh - pt[1]) * scale,
  ]

  const nodes: RenderNode[] = []
  if (bg) {
    nodes.push({ type: 'rect', x: boxX, y: boxY, width: boxW, height: boxH, fill: bg })
  }

  let colorHex = dxfAciHex(7, lightBg)
  let cmds: number[] = []
  let coords: number[] = []

  const flushVectors = (): void => {
    if (cmds.length === 0) return
    nodes.push({
      type: 'path',
      commands: new Uint8Array(cmds),
      coords: new Float32Array(coords),
      stroke: colorHex,
      strokeWidth,
      strokeLinecap: 'round',
    })
    cmds = []
    coords = []
  }

  for (const rec of slide.records) {
    if (rec.kind === 'color') {
      flushVectors()
      colorHex = rec.color >= 1 && rec.color <= 255 ? dxfAciHex(rec.color, lightBg) : dxfAciHex(7, lightBg)
    } else if (rec.kind === 'vector') {
      const a = mapPt(rec.from)
      const b = mapPt(rec.to)
      cmds.push(0, 1)
      coords.push(a[0], a[1], b[0], b[1])
    } else if (rec.kind === 'fill') {
      flushVectors()
      if (rec.vertices.length >= 3) {
        const fCmds = new Uint8Array(rec.vertices.length + 1)
        const fCoords = new Float32Array(rec.vertices.length * 2)
        for (let i = 0; i < rec.vertices.length; i++) {
          const p = mapPt(rec.vertices[i]!)
          fCmds[i] = i === 0 ? 0 : 1
          fCoords[i * 2] = p[0]
          fCoords[i * 2 + 1] = p[1]
        }
        fCmds[rec.vertices.length] = 3
        nodes.push({ type: 'path', commands: fCmds, coords: fCoords, fill: colorHex })
      }
    }
  }
  flushVectors()
  return nodes
}

/** Render an AutoCAD Slide (.sld) into a standalone `RenderPage`. */
export function renderDxfSlideToPage(
  slide: DxfSlide,
  options: { width?: number; height?: number; background?: string; lightBackground?: boolean; strokeWidth?: number } = {},
): RenderPage {
  const width = options.width ?? 540
  const height = options.height ?? Math.round(width / Math.max(0.1, slide.aspectRatio || 1.3333333))
  return {
    width,
    height,
    children: renderDxfSlideToNodes(slide, { ...options, x: 0, y: 0, width, height }),
  }
}
