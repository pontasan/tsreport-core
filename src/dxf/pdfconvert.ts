import { detectImageFormat, getImageDimensions } from '../image/image-utils.js'
import { BackendImageResources } from '../image-resource-map.js'
import type { Pdf3DDecodedScene, Pdf3DVector3 } from '../pdf/pdf-3d.js'
import {
  PdfImporter,
  type ImportedAnnotation,
  type ImportedPage,
  type PdfImportOptions,
} from '../pdf/pdf-page-importer.js'
import { materializePdfSourceVectorPath } from '../pdf/pdf-source-vector.js'
import {
  hasRectCornerRadius,
  resolveRectCornerRadii,
  type BlendMode,
  type ImageDrawOptions,
  type OverprintMode,
  type PaintValue,
  type PathPaintOptions,
  type RectDrawOptions,
  type RenderBackend,
  type RenderOptionalContent,
  type ShapeDrawOptions,
  type TextDrawOptions,
  type TransparencyGroupOptions,
} from '../renderer/backend.js'
import { toDisplayColor } from '../renderer/color.js'
import { resolveImageResource } from '../renderer/image-resource.js'
import { render } from '../renderer/renderer.js'
import { parseSvgPath } from '../svg/svg-path-parser.js'
import { parseSvg } from '../svg/svg-parser.js'
import { renderSvg } from '../svg/svg-renderer.js'
import type {
  RenderDocument,
  RenderNode,
  RenderPageTransparencyGroup,
  RenderPdfSourceVector,
} from '../types/render.js'
import type {
  BorderDef,
  BorderSideDef,
  ElementDef,
  FillDef,
  FrameDef,
  StyleDef,
} from '../types/template.js'
import { writeDxf } from './codec.js'
import { createDxf, type DxfDrawingOptions, type DxfLayer, type DxfVersion } from './drawing.js'
import type { DxfEntity, DxfPoint, DxfVertex } from './entities.js'
import type { DxfDocument, DxfFormat } from './groups.js'
import type { DxfGradient, DxfHatchEdge, DxfHatchPath, DxfXY } from './hatch.js'
import type { DxfLayoutSpec } from './layouts.js'
import type { DxfNamedDefinition } from './references.js'
import { renderDxf } from './render.js'
import {
  dxfNearestAci,
  dxfNearestLineWeight,
  dxfParseHexColor,
} from './styles.js'
import type { DxfLineType } from './symbols.js'
import type { DxfTextStyle } from './textstyle.js'
import { setDxfVariable } from './variables.js'

export type DxfOutputUnits = 'mm' | 'in' | 'pt'
export type DxfMultiPageMode = 'layouts' | 'tile' | 'first'

export interface DxfConvertOptions {
  /** Target DXF version (default 'AC1032'). */
  version?: DxfVersion
  /** Target DXF serialization format when producing bytes (default 'ascii'). */
  format?: DxfFormat
  /** Drawing units: 'mm' ($INSUNITS=4, default), 'in' ($INSUNITS=1), or 'pt' ($INSUNITS=0). */
  units?: DxfOutputUnits
  /** Optional extra scale multiplier applied after pt -> drawing unit conversion (default 1). */
  scale?: number
  /** Multi-page layout strategy: 'layouts' (Model Space + Paper Space LAYOUTs, default), 'tile' (Model Space only), or 'first'. */
  multiPage?: DxfMultiPageMode
  /** Zero-based page index when exporting a single specific page. */
  pageIndex?: number
  /** Horizontal gap in pt between tiled pages in Model Space (default 36). */
  pageGap?: number
  /** Default DXF layer name when no Optional Content Group is active (default '0'). */
  defaultLayer?: string
  /** Optional image dictionary for resolving ImageDef / RenderImage resources. */
  images?: Readonly<Record<string, string | Uint8Array>>
  /** Options forwarded to PdfImporter when converting PDF bytes. */
  pdfImportOptions?: PdfImportOptions
}

export interface PdfToDxfResult {
  document: DxfDocument
  dxfBytes: Uint8Array
  images: Record<string, Uint8Array>
}

type Matrix2D = [number, number, number, number, number, number]

interface GraphicsState {
  ctm: Matrix2D
  opacity: number
  layerStack: string[]
}

interface RecordedPage {
  widthUnits: number
  heightUnits: number
  offsetXUnits: number
  entities: DxfEntity[]
}

interface PathSegmentLine {
  kind: 'line'
  to: [number, number]
}

interface PathSegmentCubic {
  kind: 'cubic'
  c1: [number, number]
  c2: [number, number]
  to: [number, number]
}

type PathSegment = PathSegmentLine | PathSegmentCubic

interface Subpath2D {
  start: [number, number]
  segments: PathSegment[]
  closed: boolean
}

type AnalyticConic =
  | { kind: 'circle'; center: [number, number]; radius: number }
  | { kind: 'ellipse'; center: [number, number]; major: [number, number]; ratio: number }

const KAPPA = (4 * (Math.SQRT2 - 1)) / 3
const ROUND_CORNER_BULGE = Math.SQRT2 - 1

function unitScaleFromPt(units: DxfOutputUnits, extraScale = 1): { scale: number; insunits: number } {
  const s = extraScale > 0 && Number.isFinite(extraScale) ? extraScale : 1
  if (units === 'in') return { scale: s / 72, insunits: 1 }
  if (units === 'pt') return { scale: s, insunits: 0 }
  return { scale: (s * 25.4) / 72, insunits: 4 }
}

function mulMatrix(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ]
}

function applyMatrix(m: Matrix2D, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

function matrixLinearScale(m: Matrix2D): number {
  const sx = Math.hypot(m[0], m[1])
  const sy = Math.hypot(m[2], m[3])
  return (sx + sy) * 0.5
}

function sanitizeDxfSymbol(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[\x00-\x1f<>/\\":;?*|=]+/g, '_').replace(/\s+/g, '_')
  return cleaned.length > 0 ? cleaned.slice(0, 255) : fallback
}

function dist2D(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

function sampleSubpathPolygon2D(sub: Subpath2D): [number, number][] {
  const pts: [number, number][] = [[sub.start[0], sub.start[1]]]
  let cur = sub.start
  for (let i = 0; i < sub.segments.length; i++) {
    const seg = sub.segments[i]!
    if (seg.kind === 'line') {
      if (dist2D(pts[pts.length - 1]!, seg.to) > 1e-8) {
        pts.push([seg.to[0], seg.to[1]])
      }
    } else {
      for (let s = 1; s <= 8; s++) {
        const t = s / 8
        const mt = 1 - t
        const x = mt * mt * mt * cur[0] + 3 * mt * mt * t * seg.c1[0] + 3 * mt * t * t * seg.c2[0] + t * t * t * seg.to[0]
        const y = mt * mt * mt * cur[1] + 3 * mt * mt * t * seg.c1[1] + 3 * mt * t * t * seg.c2[1] + t * t * t * seg.to[1]
        pts.push([x, y])
      }
    }
    cur = seg.to
  }
  if (pts.length > 2 && dist2D(pts[0]!, pts[pts.length - 1]!) <= 1e-7) {
    pts.pop()
  }
  return pts
}

function polygonSignedArea2D(pts: readonly [number, number][]): number {
  let area = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % pts.length]!
    area += a[0] * b[1] - b[0] * a[1]
  }
  return area * 0.5
}

function pointInPolygon2D(pt: readonly [number, number], poly: readonly [number, number][]): boolean {
  const x = pt[0], y = pt[1]
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]![0], yi = poly[i]![1]
    const xj = poly[j]![0], yj = poly[j]![1]
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
      inside = !inside
    }
  }
  return inside
}

function importedElementRotation(
  templateRotation: number,
  elemWidth: number,
  elemHeight: number,
): { angleDeg: number; originX: number; originY: number; swapDims: boolean } {
  switch (templateRotation) {
    case 90:
      return { angleDeg: -90, originX: elemHeight * 0.5, originY: elemHeight * 0.5, swapDims: true }
    case 180:
      return { angleDeg: 180, originX: elemWidth * 0.5, originY: elemHeight * 0.5, swapDims: false }
    case 270:
      return { angleDeg: 90, originX: elemWidth * 0.5, originY: elemWidth * 0.5, swapDims: true }
    default:
      return { angleDeg: -templateRotation, originX: 0, originY: 0, swapDims: false }
  }
}

function parseColorInfo(color: string | undefined): { trueColor: number; aci: number } | null {
  if (!color) return null
  const trimmed = color.trim()
  if (!trimmed || trimmed === 'none' || trimmed === 'transparent') return null
  const display = toDisplayColor(trimmed)
  const parsedHex = dxfParseHexColor(display)
  if (parsedHex !== null) {
    return { trueColor: parsedHex, aci: dxfNearestAci(parsedHex) }
  }
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(display)
  if (m) {
    const r = Math.min(255, Number(m[1]))
    const g = Math.min(255, Number(m[2]))
    const b = Math.min(255, Number(m[3]))
    const rgb = (r << 16) | (g << 8) | b
    return { trueColor: rgb, aci: dxfNearestAci(rgb) }
  }
  return { trueColor: 0x000000, aci: 7 }
}

/** Recover orthogonal principal semi-axes (major vector and minor/major ratio) from conjugate ellipse vectors U and V. */
function principalConicFromConjugateAxes(
  center: [number, number],
  u: [number, number],
  v: [number, number],
): AnalyticConic | null {
  const uu = u[0] * u[0] + u[1] * u[1]
  const vv = v[0] * v[0] + v[1] * v[1]
  const uv = u[0] * v[0] + u[1] * v[1]
  if (uu <= 1e-16 && vv <= 1e-16) return null
  const det = Math.abs(u[0] * v[1] - u[1] * v[0])
  if (det <= 1e-14) return null

  const phi = 0.5 * Math.atan2(2 * uv, uu - vv)
  const cp = Math.cos(phi), sp = Math.sin(phi)
  const a1: [number, number] = [u[0] * cp + v[0] * sp, u[1] * cp + v[1] * sp]
  const a2: [number, number] = [-u[0] * sp + v[0] * cp, -u[1] * sp + v[1] * cp]
  const len1 = Math.hypot(a1[0], a1[1])
  const len2 = Math.hypot(a2[0], a2[1])
  const major = len1 >= len2 ? a1 : a2
  const majorLen = Math.max(len1, len2)
  const minorLen = Math.min(len1, len2)
  if (majorLen <= 1e-9 || minorLen <= 1e-9) return null
  const ratio = minorLen / majorLen
  if (Math.abs(1 - ratio) <= 1e-4) {
    return { kind: 'circle', center, radius: (majorLen + minorLen) * 0.5 }
  }
  return { kind: 'ellipse', center, major, ratio }
}

/** Detect whether a 4-cubic-Bezier closed subpath represents an exact analytical circle or ellipse. */
function detectAnalyticConic(sub: Subpath2D): AnalyticConic | null {
  if (sub.segments.length !== 4) return null
  const s0 = sub.segments[0]!, s1 = sub.segments[1]!, s2 = sub.segments[2]!, s3 = sub.segments[3]!
  if (s0.kind !== 'cubic' || s1.kind !== 'cubic' || s2.kind !== 'cubic' || s3.kind !== 'cubic') return null
  const p0 = sub.start
  const p1 = s0.to
  const p2 = s1.to
  const p3 = s2.to
  const pEnd = s3.to
  const scaleEst = Math.max(dist2D(p0, p2), dist2D(p1, p3)) * 0.5
  if (scaleEst <= 1e-7) return null
  if (!sub.closed && dist2D(pEnd, p0) > scaleEst * 1e-3) return null

  const c1: [number, number] = [(p0[0] + p2[0]) * 0.5, (p0[1] + p2[1]) * 0.5]
  const c2: [number, number] = [(p1[0] + p3[0]) * 0.5, (p1[1] + p3[1]) * 0.5]
  if (dist2D(c1, c2) > scaleEst * 2e-3) return null
  const center: [number, number] = [(c1[0] + c2[0]) * 0.5, (c1[1] + c2[1]) * 0.5]
  const u: [number, number] = [p0[0] - center[0], p0[1] - center[1]]
  const v: [number, number] = [p1[0] - center[0], p1[1] - center[1]]

  // Allow slight KAPPA tolerances across PDF producers (0.55228475 vs 0.55228 vs 0.5523).
  const tol = scaleEst * 4e-3
  const checks: readonly [[number, number], [number, number]][] = [
    [s0.c1, [p0[0] + KAPPA * v[0], p0[1] + KAPPA * v[1]]],
    [s0.c2, [p1[0] + KAPPA * u[0], p1[1] + KAPPA * u[1]]],
    [s1.c1, [p1[0] - KAPPA * u[0], p1[1] - KAPPA * u[1]]],
    [s1.c2, [p2[0] + KAPPA * v[0], p2[1] + KAPPA * v[1]]],
    [s2.c1, [p2[0] - KAPPA * v[0], p2[1] - KAPPA * v[1]]],
    [s2.c2, [p3[0] - KAPPA * u[0], p3[1] - KAPPA * u[1]]],
    [s3.c1, [p3[0] + KAPPA * u[0], p3[1] + KAPPA * u[1]]],
    [s3.c2, [p0[0] - KAPPA * v[0], p0[1] - KAPPA * v[1]]],
  ]
  for (let i = 0; i < checks.length; i++) {
    const [actual, expected] = checks[i]!
    if (dist2D(actual, expected) > tol) return null
  }
  return principalConicFromConjugateAxes(center, u, v)
}

/** Convert a multi-segment subpath with at least one cubic Bezier into an exact lossless degree-3 clamped B-spline. */
function subpathToCubicSpline(sub: Subpath2D): { knots: number[]; controls: [number, number][] } | null {
  const segs: PathSegmentCubic[] = []
  let cur = sub.start
  for (let i = 0; i < sub.segments.length; i++) {
    const s = sub.segments[i]!
    if (s.kind === 'cubic') {
      segs.push(s)
    } else if (dist2D(cur, s.to) > 1e-9) {
      // Exact degree-elevation of linear segment [cur, to] to cubic Bezier.
      segs.push({
        kind: 'cubic',
        c1: [(2 * cur[0] + s.to[0]) / 3, (2 * cur[1] + s.to[1]) / 3],
        c2: [(cur[0] + 2 * s.to[0]) / 3, (cur[1] + 2 * s.to[1]) / 3],
        to: s.to,
      })
    }
    cur = s.to
  }
  if (sub.closed && dist2D(cur, sub.start) > 1e-7) {
    segs.push({
      kind: 'cubic',
      c1: [(2 * cur[0] + sub.start[0]) / 3, (2 * cur[1] + sub.start[1]) / 3],
      c2: [(cur[0] + 2 * sub.start[0]) / 3, (cur[1] + 2 * sub.start[1]) / 3],
      to: sub.start,
    })
  }
  if (segs.length === 0) return null
  const m = segs.length
  const controls: [number, number][] = [sub.start]
  const knots: number[] = [0, 0, 0, 0]
  for (let i = 0; i < m; i++) {
    const seg = segs[i]!
    controls.push(seg.c1, seg.c2, seg.to)
    if (i < m - 1) {
      const k = i + 1
      knots.push(k, k, k)
    }
  }
  knots.push(m, m, m, m)
  return { knots, controls }
}

/**
 * `RenderBackend` implementation that captures drawing instructions from any
 * `tsreport-core` `RenderDocument`, `RenderPage`, or `ImportedPage` and emits
 * analytical AutoCAD DXF vector entities (`LINE`, `LWPOLYLINE`, `CIRCLE`,
 * `ELLIPSE`, degree-3 `SPLINE`, solid/gradient `HATCH`, `TEXT`/`MTEXT`, `IMAGE`,
 * `LAYER`, `LTYPE`, `STYLE`, and multi-page Paper Space `LAYOUT`s).
 */
export class DxfBackend implements RenderBackend {
  private readonly version: DxfVersion
  private readonly format: DxfFormat
  private readonly unitScale: number
  private readonly insunits: number
  private readonly multiPageMode: DxfMultiPageMode
  private readonly pageGapPt: number
  private readonly defaultLayer: string
  private readonly imageResources: BackendImageResources

  private pages: RecordedPage[] = []
  private currentPage: RecordedPage | null = null
  private currentPageHeightPt = 0
  private nextPageOffsetXUnits = 0
  private stateStack: GraphicsState[] = []
  private state: GraphicsState

  private layers = new Map<string, DxfLayer>()
  private lineTypes = new Map<string, DxfLineType>()
  private dashNameCache = new Map<string, string>()
  private textStyles = new Map<string, DxfTextStyle>()
  private imageDefs = new Map<string, DxfNamedDefinition>()
  private extractedImages: Record<string, Uint8Array> = {}
  private imageCounter = 1

  constructor(options: DxfConvertOptions = {}) {
    this.version = options.version ?? 'AC1032'
    this.format = options.format ?? 'ascii'
    const u = unitScaleFromPt(options.units ?? 'mm', options.scale ?? 1)
    this.unitScale = u.scale
    this.insunits = u.insunits
    this.multiPageMode = options.multiPage ?? (this.version >= 'AC1015' ? 'layouts' : 'tile')
    this.pageGapPt = options.pageGap ?? 36
    this.defaultLayer = sanitizeDxfSymbol(options.defaultLayer ?? '0', '0')
    this.layers.set(this.defaultLayer.toUpperCase(), { name: this.defaultLayer })
    this.imageResources = new BackendImageResources(options.images ? { ...options.images } : {})
    this.state = {
      ctm: [1, 0, 0, 1, 0, 0],
      opacity: 1,
      layerStack: [this.defaultLayer],
    }
  }

  private get images(): Record<string, string | Uint8Array> {
    return this.imageResources.images
  }

  beginDocument(): void {
    this.imageResources.beginDocument()
    this.pages = []
    this.currentPage = null
    this.nextPageOffsetXUnits = 0
    this.layers.clear()
    this.layers.set(this.defaultLayer.toUpperCase(), { name: this.defaultLayer })
    this.lineTypes.clear()
    this.dashNameCache.clear()
    this.textStyles.clear()
    this.imageDefs.clear()
    this.extractedImages = {}
    this.imageCounter = 1
  }

  endDocument(): void {
    this.currentPage = null
  }

  setImages(images: Record<string, string | Uint8Array>): void {
    this.imageResources.setDocumentImages(images)
  }

  beginPage(width: number, height: number, _options?: { transparencyGroup?: RenderPageTransparencyGroup }): void {
    if (this.multiPageMode === 'first' && this.pages.length >= 1) {
      this.currentPage = null
      return
    }
    const widthUnits = Math.max(1e-3, width * this.unitScale)
    const heightUnits = Math.max(1e-3, height * this.unitScale)
    const offsetXUnits = this.nextPageOffsetXUnits
    this.nextPageOffsetXUnits += widthUnits + this.pageGapPt * this.unitScale
    const rec: RecordedPage = {
      widthUnits,
      heightUnits,
      offsetXUnits,
      entities: [],
    }
    this.pages.push(rec)
    this.currentPage = rec
    this.currentPageHeightPt = height
    this.stateStack = []
    this.state = {
      ctm: [1, 0, 0, 1, 0, 0],
      opacity: 1,
      layerStack: [this.defaultLayer],
    }
  }

  endPage(): void {
    this.currentPage = null
  }

  save(): void {
    this.stateStack.push({
      ctm: [...this.state.ctm] as Matrix2D,
      opacity: this.state.opacity,
      layerStack: [...this.state.layerStack],
    })
  }

  restore(): void {
    const prev = this.stateStack.pop()
    if (prev) this.state = prev
  }

  translate(x: number, y: number): void {
    this.state.ctm = mulMatrix(this.state.ctm, [1, 0, 0, 1, x, y])
  }

  rotate(angleDeg: number): void {
    if (angleDeg === 0) return
    const rad = (angleDeg * Math.PI) / 180
    const c = Math.cos(rad), s = Math.sin(rad)
    this.state.ctm = mulMatrix(this.state.ctm, [c, s, -s, c, 0, 0])
  }

  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.state.ctm = mulMatrix(this.state.ctm, [a, b, c, d, e, f])
  }

  clip(_x: number, _y: number, _width: number, _height: number): void {
    // CAD vector space preserves unclipped analytical entities within the page frame.
  }

  clipPath(_commands: Uint8Array, _coords: Float32Array, _fillRule?: 'nonzero' | 'evenodd'): void {
    // CAD vector space preserves unclipped analytical entities within the page frame.
  }

  setOpacity(opacity: number): void {
    this.state.opacity = Math.max(0, Math.min(1, opacity))
  }

  setBlendMode(_mode: BlendMode): void {}
  setOverprint(_fill: boolean, _stroke: boolean, _mode: OverprintMode): void {}

  beginTransparencyGroup(_width: number, _height: number, options: TransparencyGroupOptions): void {
    this.save()
    if (options.opacity !== undefined) {
      this.setOpacity(this.state.opacity * options.opacity)
    }
  }

  endTransparencyGroup(): void {
    this.restore()
  }

  beginOptionalContent(group: RenderOptionalContent): void {
    const name = sanitizeDxfSymbol(group.name || this.defaultLayer, this.defaultLayer)
    const key = name.toUpperCase()
    if (!this.layers.has(key)) {
      this.layers.set(key, {
        name,
        ...(group.visible === false ? { color: -7 } : {}),
        ...(group.print === false ? { plot: false } : {}),
      })
    }
    this.state.layerStack.push(name)
  }

  endOptionalContent(): void {
    if (this.state.layerStack.length > 1) {
      this.state.layerStack.pop()
    }
  }

  /** Add a pre-built 3D or 2D DXF entity directly to the active page (used for 3D PDF annotations). */
  addEntity(entity: DxfEntity): void {
    if (!this.currentPage) return
    const layer = entity.layer ?? this.activeLayer()
    const key = layer.toUpperCase()
    if (!this.layers.has(key)) this.layers.set(key, { name: layer })
    this.currentPage.entities.push({ ...entity, layer })
  }

  private activeLayer(): string {
    return this.state.layerStack[this.state.layerStack.length - 1] ?? this.defaultLayer
  }

  private toDxfXY(localX: number, localY: number): [number, number] {
    const [px, py] = applyMatrix(this.state.ctm, localX, localY)
    const off = this.currentPage?.offsetXUnits ?? 0
    return [
      off + px * this.unitScale,
      (this.currentPageHeightPt - py) * this.unitScale,
    ]
  }

  private ensureTextStyle(fontId: string): string {
    const safeName = sanitizeDxfSymbol(fontId || 'STANDARD', 'STANDARD').toUpperCase()
    if (safeName === 'STANDARD') return 'STANDARD'
    if (!this.textStyles.has(safeName)) {
      const fontFile = /\.(?:ttf|otf|ttc|shx)$/i.test(fontId) ? fontId : `${fontId}.ttf`
      this.textStyles.set(safeName, {
        name: safeName,
        flags: 0,
        fixedHeight: 0,
        widthFactor: 1,
        oblique: 0,
        generation: 0,
        lastHeight: 2.5,
        font: fontFile,
      })
    }
    return safeName
  }

  private ensureDashedLineType(dashPt: readonly number[] | undefined): string | undefined {
    if (!dashPt || dashPt.length === 0 || this.version < 'AC1012') return undefined
    const ctmScale = matrixLinearScale(this.state.ctm)
    const scaled = dashPt
      .map(v => Math.max(0, v * ctmScale * this.unitScale))
      .filter(v => v > 1e-6)
    if (scaled.length === 0) return undefined
    const even = scaled.length % 2 === 1 ? scaled.concat(scaled) : scaled
    const key = even.map(v => v.toFixed(4)).join(',')
    const cached = this.dashNameCache.get(key)
    if (cached) return cached

    const name = `PDF_DASH_${this.dashNameCache.size + 1}`
    const elements = even.map((len, idx) => ({ length: idx % 2 === 0 ? len : -len }))
    this.lineTypes.set(name, {
      name,
      description: 'Imported dashed linetype',
      elements,
    })
    this.dashNameCache.set(key, name)
    return name
  }

  private commonEntityAttrs(
    colorStr: string | undefined,
    strokeWidthPt?: number,
    dashPt?: readonly number[],
  ): {
    layer: string
    color: number
    trueColor?: number
    lineWeight?: number
    lineType?: string
  } | null {
    const col = parseColorInfo(colorStr)
    if (!col) return null
    const attrs: {
      layer: string
      color: number
      trueColor?: number
      lineWeight?: number
      lineType?: string
    } = {
      layer: this.activeLayer(),
      color: col.aci,
      ...(this.version >= 'AC1018' ? { trueColor: col.trueColor } : {}),
    }
    if (strokeWidthPt !== undefined && strokeWidthPt > 0 && this.version >= 'AC1015') {
      attrs.lineWeight = dxfNearestLineWeight(strokeWidthPt * matrixLinearScale(this.state.ctm))
    }
    const lt = this.ensureDashedLineType(dashPt)
    if (lt) attrs.lineType = lt
    return attrs
  }

  drawLine(
    x1: number, y1: number, x2: number, y2: number,
    lineWidth: number, color: string,
    dash?: number[],
  ): void {
    if (!this.currentPage) return
    const a = this.toDxfXY(x1, y1)
    const b = this.toDxfXY(x2, y2)
    if (dist2D(a, b) <= 1e-9) return
    const attrs = this.commonEntityAttrs(color, lineWidth, dash)
    if (!attrs) return
    this.currentPage.entities.push({
      type: 'LINE',
      ...attrs,
      start: [a[0], a[1], 0],
      end: [b[0], b[1], 0],
    })
  }

  drawRect(x: number, y: number, width: number, height: number, options?: RectDrawOptions): void {
    if (!this.currentPage || width <= 0 || height <= 0) return
    const hasRadii = hasRectCornerRadius(options)
    let vertices: DxfVertex[]

    if (hasRadii) {
      const r = resolveRectCornerRadii(width, height, options)
      // Build rounded-rectangle vertices in local top-down order; flipping Y reverses arc sign.
      const orientFlip = this.state.ctm[0] * this.state.ctm[3] - this.state.ctm[1] * this.state.ctm[2] >= 0 ? 1 : -1
      // Local clockwise traversal (top-left -> top-right -> bottom-right -> bottom-left) becomes CCW in DXF Y-up!
      const bulge = -ROUND_CORNER_BULGE * orientFlip
      const pts: { lx: number; ly: number; bulge?: number }[] = []
      const pushPt = (lx: number, ly: number, b?: number): void => {
        const prev = pts[pts.length - 1]
        if (prev && Math.hypot(lx - prev.lx, ly - prev.ly) <= 1e-7) {
          if (b !== undefined) prev.bulge = b
          return
        }
        pts.push(b !== undefined ? { lx, ly, bulge: b } : { lx, ly })
      }
      pushPt(x + r.topLeft, y)
      pushPt(x + width - r.topRight, y, r.topRight > 0 ? bulge : undefined)
      if (r.topRight > 0) pushPt(x + width, y + r.topRight)
      pushPt(x + width, y + height - r.bottomRight, r.bottomRight > 0 ? bulge : undefined)
      if (r.bottomRight > 0) pushPt(x + width - r.bottomRight, y + height)
      pushPt(x + r.bottomLeft, y + height, r.bottomLeft > 0 ? bulge : undefined)
      if (r.bottomLeft > 0) pushPt(x, y + height - r.bottomLeft)
      pushPt(x, y + r.topLeft, r.topLeft > 0 ? bulge : undefined)
      vertices = pts.map(p => {
        const [dx, dy] = this.toDxfXY(p.lx, p.ly)
        return p.bulge !== undefined ? { x: dx, y: dy, bulge: p.bulge } : { x: dx, y: dy }
      })
    } else {
      const p0 = this.toDxfXY(x, y)
      const p1 = this.toDxfXY(x + width, y)
      const p2 = this.toDxfXY(x + width, y + height)
      const p3 = this.toDxfXY(x, y + height)
      vertices = [
        { x: p0[0], y: p0[1] },
        { x: p1[0], y: p1[1] },
        { x: p2[0], y: p2[1] },
        { x: p3[0], y: p3[1] },
      ]
    }

    if (options?.fill && this.version >= 'AC1012') {
      const fillAttrs = this.commonEntityAttrs(options.fill)
      if (fillAttrs) {
        this.currentPage.entities.push({
          type: 'HATCH',
          ...fillAttrs,
          solid: true,
          name: 'SOLID',
          paths: [{
            flags: 1,
            closed: true,
            vertices: vertices.map(v => (v.bulge !== undefined ? { x: v.x, y: v.y, bulge: v.bulge } : { x: v.x, y: v.y })),
          }],
        })
      }
    }

    if (options?.stroke) {
      const strokeAttrs = this.commonEntityAttrs(options.stroke, options.strokeWidth ?? 1, options.strokeDasharray)
      if (strokeAttrs) {
        if (this.version >= 'AC1012') {
          this.currentPage.entities.push({
            type: 'LWPOLYLINE',
            ...strokeAttrs,
            closed: true,
            vertices,
          })
        } else {
          this.currentPage.entities.push({
            type: 'POLYLINE',
            ...strokeAttrs,
            closed: true,
            vertices: vertices.map(v => [v.x, v.y, 0] as DxfPoint),
          })
        }
      }
    }
  }

  drawEllipse(cx: number, cy: number, rx: number, ry: number, options?: ShapeDrawOptions): void {
    if (!this.currentPage || rx <= 0 || ry <= 0) return
    const center = this.toDxfXY(cx, cy)
    const px = this.toDxfXY(cx + rx, cy)
    const py = this.toDxfXY(cx, cy + ry)
    const u: [number, number] = [px[0] - center[0], px[1] - center[1]]
    const v: [number, number] = [py[0] - center[0], py[1] - center[1]]
    const conic = principalConicFromConjugateAxes(center, u, v)
    if (!conic) return

    if (options?.fill && this.version >= 'AC1012') {
      const fillAttrs = this.commonEntityAttrs(options.fill)
      if (fillAttrs) {
        const edge: DxfHatchEdge = conic.kind === 'circle'
          ? { kind: 'arc', center: conic.center, radius: conic.radius, startAngle: 0, endAngle: 360, ccw: true }
          : { kind: 'ellipse', center: conic.center, majorAxis: conic.major, ratio: conic.ratio, startAngle: 0, endAngle: 360, ccw: true }
        this.currentPage.entities.push({
          type: 'HATCH',
          ...fillAttrs,
          solid: true,
          name: 'SOLID',
          paths: [{ flags: 1, edges: [edge] }],
        })
      }
    }

    if (options?.stroke) {
      const strokeAttrs = this.commonEntityAttrs(options.stroke, options.strokeWidth ?? 1, options.strokeDasharray)
      if (strokeAttrs) {
        this.emitConicEntity(conic, strokeAttrs)
      }
    }
  }

  private emitConicEntity(
    conic: AnalyticConic,
    attrs: { layer: string; color: number; trueColor?: number; lineWeight?: number; lineType?: string },
  ): void {
    if (!this.currentPage) return
    if (conic.kind === 'circle') {
      this.currentPage.entities.push({
        type: 'CIRCLE',
        ...attrs,
        center: [conic.center[0], conic.center[1], 0],
        radius: conic.radius,
      })
    } else if (this.version >= 'AC1012') {
      this.currentPage.entities.push({
        type: 'ELLIPSE',
        ...attrs,
        center: [conic.center[0], conic.center[1], 0],
        majorAxis: [conic.major[0], conic.major[1], 0],
        ratio: conic.ratio,
        startParameter: 0,
        endParameter: 2 * Math.PI,
      })
    } else {
      // AC1009 fallback: 36-vertex closed POLYLINE
      const nX = -conic.major[1] * conic.ratio
      const nY = conic.major[0] * conic.ratio
      const pts: DxfPoint[] = []
      for (let i = 0; i < 36; i++) {
        const a = (i * 2 * Math.PI) / 36
        pts.push([
          conic.center[0] + conic.major[0] * Math.cos(a) + nX * Math.sin(a),
          conic.center[1] + conic.major[1] * Math.cos(a) + nY * Math.sin(a),
          0,
        ])
      }
      this.currentPage.entities.push({
        type: 'POLYLINE',
        ...attrs,
        closed: true,
        vertices: pts,
      })
    }
  }

  drawPath(commands: Uint8Array, coords: Float32Array, options?: ShapeDrawOptions): void {
    this.drawPathWithPaints(commands, coords, {
      ...(options?.fill !== undefined ? { fill: options.fill } : {}),
      ...(options?.fillRule !== undefined ? { fillRule: options.fillRule } : {}),
      ...(options?.fillOpacity !== undefined ? { fillOpacity: options.fillOpacity } : {}),
      ...(options?.stroke !== undefined ? { stroke: options.stroke } : {}),
      ...(options?.strokeWidth !== undefined ? { strokeWidth: options.strokeWidth } : {}),
      ...(options?.strokeOpacity !== undefined ? { strokeOpacity: options.strokeOpacity } : {}),
      ...(options?.strokeLinecap !== undefined ? { strokeLinecap: options.strokeLinecap } : {}),
      ...(options?.strokeLinejoin !== undefined ? { strokeLinejoin: options.strokeLinejoin } : {}),
      ...(options?.strokeMiterLimit !== undefined ? { strokeMiterLimit: options.strokeMiterLimit } : {}),
      ...(options?.strokeDasharray !== undefined ? { strokeDasharray: options.strokeDasharray } : {}),
      ...(options?.strokeDashoffset !== undefined ? { strokeDashoffset: options.strokeDashoffset } : {}),
    })
  }

  drawPathData(
    d: string,
    transform: [number, number, number, number, number, number],
    options?: ShapeDrawOptions,
  ): boolean {
    const parsed = parseSvgPath(d)
    this.save()
    this.transform(transform[0], transform[1], transform[2], transform[3], transform[4], transform[5])
    this.drawPath(parsed.commands, parsed.coords, options)
    this.restore()
    return true
  }

  drawPdfSourceVector(source: RenderPdfSourceVector, options: PathPaintOptions): void {
    for (let i = 0; i < source.instances.length; i++) {
      const inst = source.instances[i]!
      const def = source.definitions[inst.definitionIndex]
      if (!def) continue
      this.save()
      this.transform(inst.matrix[0], inst.matrix[1], inst.matrix[2], inst.matrix[3], inst.matrix[4], inst.matrix[5])
      this.drawPathWithPaints(def.commands, def.coords, options)
      this.restore()
    }
  }

  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void {
    if (!this.currentPage || commands.length === 0) return
    const subpaths = this.extractSubpaths(commands, coords)
    if (subpaths.length === 0) return

    if (options.fill !== undefined && this.version >= 'AC1012') {
      this.emitFilledSubpaths(subpaths, options.fill, options.fillRule)
    }

    if (options.stroke !== undefined) {
      const strokeColor = this.paintPrimaryColor(options.stroke)
      const strokeAttrs = this.commonEntityAttrs(strokeColor, options.strokeWidth ?? 1, options.strokeDasharray)
      if (strokeAttrs) {
        for (let i = 0; i < subpaths.length; i++) {
          this.emitStrokedSubpath(subpaths[i]!, strokeAttrs)
        }
      }
    }
  }

  private paintPrimaryColor(paint: PaintValue): string | undefined {
    if (typeof paint === 'string') return paint
    if (paint.type === 'pdfSpecialColor') return paint.displayColor
    if (paint.type === 'linear-gradient' || paint.type === 'radial-gradient') {
      return paint.stops[0]?.color ?? '#000000'
    }
    return '#808080'
  }

  private buildDxfGradient(paint: PaintValue): DxfGradient | undefined {
    if (this.version < 'AC1018' || typeof paint === 'string') return undefined
    if (paint.type !== 'linear-gradient' && paint.type !== 'radial-gradient') return undefined
    if (paint.stops.length === 0) return undefined
    const first = paint.stops[0]!
    const last = paint.stops[paint.stops.length - 1]!
    const c0 = parseColorInfo(first.color) ?? { trueColor: 0x000000, aci: 7 }
    const c1 = parseColorInfo(last.color) ?? c0
    if (paint.type === 'radial-gradient') {
      return {
        active: true,
        name: 'SPHERICAL',
        angle: 0,
        shift: 0,
        singleColor: false,
        tint: 0,
        stops: [
          { position: 0, index: c0.aci, rgb: c0.trueColor },
          { position: 1, index: c1.aci, rgb: c1.trueColor },
        ],
      }
    }
    const p1 = this.toDxfXY(paint.x1, paint.y1)
    const p2 = this.toDxfXY(paint.x2, paint.y2)
    let angle = Math.atan2(p2[1] - p1[1], p2[0] - p1[0])
    if (angle < 0) angle += 2 * Math.PI
    // Detect symmetric 3-stop cylinder gradient [c0, c1, c0]
    const isCylinder = paint.stops.length === 3 &&
      Math.abs((paint.stops[1]?.offset ?? 0) - 0.5) < 0.05 &&
      parseColorInfo(paint.stops[0]?.color)?.trueColor === parseColorInfo(paint.stops[2]?.color)?.trueColor
    const mid = isCylinder ? (parseColorInfo(paint.stops[1]?.color) ?? c1) : c1
    return {
      active: true,
      name: isCylinder ? 'CYLINDER' : 'LINEAR',
      angle,
      shift: 0,
      singleColor: false,
      tint: 0,
      stops: [
        { position: 0, index: c0.aci, rgb: c0.trueColor },
        { position: 1, index: mid.aci, rgb: mid.trueColor },
      ],
    }
  }

  private emitFilledSubpaths(
    subpaths: readonly Subpath2D[],
    paint: PaintValue,
    fillRule?: 'nonzero' | 'evenodd',
  ): void {
    if (!this.currentPage) return
    const primary = this.paintPrimaryColor(paint)
    const attrs = this.commonEntityAttrs(primary)
    if (!attrs) return

    if (subpaths.length === 1) {
      const hp = this.subpathToHatchPath(subpaths[0]!, 1)
      if (!hp) return
      const gradient = this.buildDxfGradient(paint)
      this.currentPage.entities.push({
        type: 'HATCH',
        ...attrs,
        solid: true,
        name: 'SOLID',
        style: 0,
        paths: [hp],
        ...(gradient ? { gradient } : {}),
      })
      return
    }

    // Sample 2D rings to classify disjoint outer boundaries vs nested holes/islands
    // and respect 'nonzero' vs 'evenodd' fill winding transitions.
    const candidates: { sub: Subpath2D; poly: [number, number][]; absArea: number; sign: number }[] = []
    for (let i = 0; i < subpaths.length; i++) {
      const sub = subpaths[i]!
      const poly = sampleSubpathPolygon2D(sub)
      if (poly.length < 3) continue
      const sArea = polygonSignedArea2D(poly)
      const absArea = Math.abs(sArea)
      if (absArea <= 1e-12) continue
      candidates.push({ sub, poly, absArea, sign: sArea >= 0 ? 1 : -1 })
    }
    if (candidates.length === 0) return

    const ringContains = (outerIdx: number, innerIdx: number): boolean => {
      const outer = candidates[outerIdx]!
      const inner = candidates[innerIdx]!
      if (outer.absArea <= inner.absArea * (1 + 1e-9)) return false
      // Test first vertex and edge midpoint to avoid shared-vertex ambiguity.
      if (pointInPolygon2D(inner.poly[0]!, outer.poly)) return true
      const mid: [number, number] = [
        (inner.poly[0]![0] + inner.poly[1]![0]) * 0.5,
        (inner.poly[0]![1] + inner.poly[1]![1]) * 0.5,
      ]
      return pointInPolygon2D(mid, outer.poly)
    }

    const activeIndices: number[] = []
    const isEvenOdd = fillRule === 'evenodd'
    for (let i = 0; i < candidates.length; i++) {
      if (isEvenOdd) {
        activeIndices.push(i)
        continue
      }
      let outsideWinding = 0
      for (let j = 0; j < candidates.length; j++) {
        if (i !== j && ringContains(j, i)) {
          outsideWinding += candidates[j]!.sign
        }
      }
      const insideWinding = outsideWinding + candidates[i]!.sign
      if ((outsideWinding === 0) !== (insideWinding === 0)) {
        activeIndices.push(i)
      }
    }

    const paths: DxfHatchPath[] = []
    for (let k = 0; k < activeIndices.length; k++) {
      const idx = activeIndices[k]!
      let activeDepth = 0
      for (let m = 0; m < activeIndices.length; m++) {
        const otherIdx = activeIndices[m]!
        if (otherIdx !== idx && ringContains(otherIdx, idx)) {
          activeDepth++
        }
      }
      // Top-level outer boundaries (activeDepth === 0) get External flag (1);
      // holes and nested islands get Default flag (0) under Normal style (0).
      const hp = this.subpathToHatchPath(candidates[idx]!.sub, activeDepth === 0 ? 1 : 0)
      if (hp) paths.push(hp)
    }
    if (paths.length === 0) return

    const gradient = this.buildDxfGradient(paint)
    this.currentPage.entities.push({
      type: 'HATCH',
      ...attrs,
      solid: true,
      name: 'SOLID',
      style: 0,
      paths,
      ...(gradient ? { gradient } : {}),
    })
  }

  private subpathToHatchPath(sub: Subpath2D, baseFlags: number): DxfHatchPath | null {
    const conic = detectAnalyticConic(sub)
    if (conic) {
      const edge: DxfHatchEdge = conic.kind === 'circle'
        ? { kind: 'arc', center: conic.center, radius: conic.radius, startAngle: 0, endAngle: 360, ccw: true }
        : { kind: 'ellipse', center: conic.center, majorAxis: conic.major, ratio: conic.ratio, startAngle: 0, endAngle: 360, ccw: true }
      return { flags: baseFlags, edges: [edge] }
    }

    const hasCubic = sub.segments.some(s => s.kind === 'cubic')
    if (!hasCubic) {
      const verts: { x: number; y: number }[] = [{ x: sub.start[0], y: sub.start[1] }]
      for (const s of sub.segments) {
        const last = verts[verts.length - 1]!
        if (Math.hypot(s.to[0] - last.x, s.to[1] - last.y) > 1e-8) {
          verts.push({ x: s.to[0], y: s.to[1] })
        }
      }
      if (verts.length > 2) {
        const first = verts[0]!, last = verts[verts.length - 1]!
        if (Math.hypot(first.x - last.x, first.y - last.y) <= 1e-7) verts.pop()
      }
      if (verts.length < 3) return null
      return { flags: baseFlags, closed: true, vertices: verts }
    }

    const closedSub: Subpath2D = { ...sub, closed: true }
    const sp = subpathToCubicSpline(closedSub)
    if (!sp) return null
    return {
      flags: baseFlags,
      edges: [{
        kind: 'spline',
        degree: 3,
        knots: sp.knots,
        controls: sp.controls,
      }],
    }
  }

  private emitStrokedSubpath(
    sub: Subpath2D,
    attrs: { layer: string; color: number; trueColor?: number; lineWeight?: number; lineType?: string },
  ): void {
    if (!this.currentPage || sub.segments.length === 0) return

    const conic = detectAnalyticConic(sub)
    if (conic) {
      this.emitConicEntity(conic, attrs)
      return
    }

    const hasCubic = sub.segments.some(s => s.kind === 'cubic')
    if (!hasCubic) {
      if (!sub.closed && sub.segments.length === 1) {
        const end = sub.segments[0]!.to
        if (dist2D(sub.start, end) <= 1e-9) return
        this.currentPage.entities.push({
          type: 'LINE',
          ...attrs,
          start: [sub.start[0], sub.start[1], 0],
          end: [end[0], end[1], 0],
        })
        return
      }

      const verts: DxfVertex[] = [{ x: sub.start[0], y: sub.start[1] }]
      for (const s of sub.segments) {
        const last = verts[verts.length - 1]!
        if (Math.hypot(s.to[0] - last.x, s.to[1] - last.y) > 1e-8) {
          verts.push({ x: s.to[0], y: s.to[1] })
        }
      }
      let closed = sub.closed
      if (verts.length >= 3) {
        const first = verts[0]!, last = verts[verts.length - 1]!
        if (Math.hypot(first.x - last.x, first.y - last.y) <= 1e-7) {
          verts.pop()
          closed = true
        }
      }
      if (verts.length < 2) return
      if (this.version >= 'AC1012') {
        this.currentPage.entities.push({
          type: 'LWPOLYLINE',
          ...attrs,
          closed,
          vertices: verts,
        })
      } else {
        this.currentPage.entities.push({
          type: 'POLYLINE',
          ...attrs,
          closed,
          vertices: verts.map(v => [v.x, v.y, 0] as DxfPoint),
        })
      }
      return
    }

    if (this.version >= 'AC1012') {
      const sp = subpathToCubicSpline(sub)
      if (!sp) return
      this.currentPage.entities.push({
        type: 'SPLINE',
        ...attrs,
        degree: 3,
        knots: sp.knots,
        controlPoints: sp.controls.map(p => [p[0], p[1], 0] as DxfPoint),
      })
      return
    }

    // AC1009 fallback: sample cubic segments to POLYLINE
    const pts: DxfPoint[] = [[sub.start[0], sub.start[1], 0]]
    let cur = sub.start
    for (const s of sub.segments) {
      if (s.kind === 'line') {
        pts.push([s.to[0], s.to[1], 0])
      } else {
        for (let k = 1; k <= 12; k++) {
          const t = k / 12, mt = 1 - t
          const bx = mt * mt * mt * cur[0] + 3 * mt * mt * t * s.c1[0] + 3 * mt * t * t * s.c2[0] + t * t * t * s.to[0]
          const by = mt * mt * mt * cur[1] + 3 * mt * mt * t * s.c1[1] + 3 * mt * t * t * s.c2[1] + t * t * t * s.to[1]
          pts.push([bx, by, 0])
        }
      }
      cur = s.to
    }
    this.currentPage.entities.push({
      type: 'POLYLINE',
      ...attrs,
      closed: sub.closed,
      vertices: pts,
    })
  }

  private extractSubpaths(commands: Uint8Array, coords: Float32Array): Subpath2D[] {
    const out: Subpath2D[] = []
    let current: Subpath2D | null = null
    let curPt: [number, number] = [0, 0]
    let ci = 0

    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i]!
      if (cmd === 0) {
        if (current && current.segments.length > 0) out.push(current)
        const p = this.toDxfXY(coords[ci]!, coords[ci + 1]!)
        ci += 2
        current = { start: p, segments: [], closed: false }
        curPt = p
      } else if (cmd === 1) {
        const p = this.toDxfXY(coords[ci]!, coords[ci + 1]!)
        ci += 2
        if (!current) current = { start: curPt, segments: [], closed: false }
        if (dist2D(curPt, p) > 1e-9) {
          current.segments.push({ kind: 'line', to: p })
          curPt = p
        }
      } else if (cmd === 2) {
        const c1 = this.toDxfXY(coords[ci]!, coords[ci + 1]!)
        const c2 = this.toDxfXY(coords[ci + 2]!, coords[ci + 3]!)
        const p = this.toDxfXY(coords[ci + 4]!, coords[ci + 5]!)
        ci += 6
        if (!current) current = { start: curPt, segments: [], closed: false }
        current.segments.push({ kind: 'cubic', c1, c2, to: p })
        curPt = p
      } else if (cmd === 3) {
        if (current) {
          current.closed = true
          if (current.segments.length > 0) {
            const last = current.segments[current.segments.length - 1]!
            if (last.kind === 'line' && dist2D(last.to, current.start) <= 1e-8) {
              current.segments.pop()
            }
          }
          if (current.segments.length > 0) out.push(current)
          curPt = current.start
          current = null
        }
      }
    }
    if (current && current.segments.length > 0) out.push(current)
    return out
  }

  drawText(
    x: number, y: number,
    text: string,
    fontId: string, fontSize: number, color: string,
    options?: TextDrawOptions,
  ): void {
    if (!this.currentPage) return
    const rawContent = options?.actualText ?? text
    if (!rawContent) return
    const attrs = this.commonEntityAttrs(color)
    if (!attrs) return
    const styleName = this.ensureTextStyle(fontId)

    const baselineLocalY = y + (options?.baselineOffset ?? fontSize * 0.8)
    const origin = this.toDxfXY(x, baselineLocalY)
    const rightPt = this.toDxfXY(x + 1, baselineLocalY)
    const upPt = this.toDxfXY(x, baselineLocalY - fontSize)
    const uDx = rightPt[0] - origin[0]
    const uDy = rightPt[1] - origin[1]
    const uLen = Math.hypot(uDx, uDy)
    if (uLen <= 1e-12 || fontSize <= 1e-9) return
    const eUx = uDx / uLen
    const eUy = uDy / uLen
    const vDx = upPt[0] - origin[0]
    const vDy = upPt[1] - origin[1]
    const vPara = vDx * eUx + vDy * eUy
    const vPerp = -vDx * eUy + vDy * eUx
    const perpEmUnits = Math.abs(vPerp) > 1e-9 ? Math.abs(vPerp) : Math.hypot(vDx, vDy)
    const heightUnits = Math.max(1e-4, perpEmUnits * 0.75)
    const rotRad = Math.atan2(uDy, uDx)
    const rotDeg = (rotRad * 180) / Math.PI
    const rawObliqueDeg = Math.abs(vPerp) > 1e-9 ? (Math.atan2(vPara, Math.abs(vPerp)) * 180) / Math.PI : 0
    const obliqueDeg = Math.max(-85, Math.min(85, rawObliqueDeg))
    const baseWf = options?.horizontalScale && options.horizontalScale > 0 ? options.horizontalScale : 1
    const ctmAspect = perpEmUnits > 1e-9 ? uLen / (perpEmUnits / fontSize) : 1
    const widthFactor = baseWf * (Number.isFinite(ctmAspect) && ctmAspect > 0 ? ctmAspect : 1)

    if (rawContent.includes('\n') && this.version >= 'AC1012') {
      const topOrigin = this.toDxfXY(x, y)
      const escaped = rawContent.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}').replace(/\n/g, '\\P')
      this.currentPage.entities.push({
        type: 'MTEXT',
        ...attrs,
        style: styleName,
        text: escaped,
        position: [topOrigin[0], topOrigin[1], 0],
        height: heightUnits,
        ...(Math.abs(rotDeg) > 1e-6 ? { rotation: rotDeg } : {}),
        ...(options?.width && options.width > 0 ? { width: options.width * matrixLinearScale(this.state.ctm) * this.unitScale } : {}),
        attachment: options?.hAlign === 'center' ? 2 : options?.hAlign === 'right' ? 3 : 1,
      })
      return
    }

    const singleLine = rawContent.replace(/\r?\n/g, ' ')
    const hAlign = options?.hAlign
    if ((hAlign === 'center' || hAlign === 'right') && options?.width !== undefined) {
      const anchorLocalX = hAlign === 'center' ? x + options.width * 0.5 : x + options.width
      const alignPt = this.toDxfXY(anchorLocalX, baselineLocalY)
      this.currentPage.entities.push({
        type: 'TEXT',
        ...attrs,
        style: styleName,
        text: singleLine,
        position: [origin[0], origin[1], 0],
        alignment: [alignPt[0], alignPt[1], 0],
        horizontal: hAlign === 'center' ? 1 : 2,
        height: heightUnits,
        ...(Math.abs(rotDeg) > 1e-6 ? { rotation: rotDeg } : {}),
        ...(Math.abs(widthFactor - 1) > 1e-4 ? { widthFactor } : {}),
        ...(Math.abs(obliqueDeg) > 1e-2 ? { oblique: obliqueDeg } : {}),
      })
      return
    }

    this.currentPage.entities.push({
      type: 'TEXT',
      ...attrs,
      style: styleName,
      text: singleLine,
      position: [origin[0], origin[1], 0],
      height: heightUnits,
      ...(Math.abs(rotDeg) > 1e-6 ? { rotation: rotDeg } : {}),
      ...(Math.abs(widthFactor - 1) > 1e-4 ? { widthFactor } : {}),
      ...(Math.abs(obliqueDeg) > 1e-2 ? { oblique: obliqueDeg } : {}),
    })
  }

  drawSvg(x: number, y: number, width: number, height: number, svgData: string): void {
    const svgDoc = parseSvg(svgData)
    renderSvg(svgDoc, this, x, y, width, height)
  }

  drawImage(
    x: number, y: number, width: number, height: number,
    imageId: string,
    _options?: ImageDrawOptions,
  ): void {
    if (!this.currentPage || width <= 0 || height <= 0) return
    const resolved = resolveImageResource(this.images, imageId)
    if (resolved.kind === 'svg') {
      const svgDoc = parseSvg(resolved.data)
      renderSvg(svgDoc, this, x, y, width, height)
      return
    }
    if (resolved.kind === 'dxf') {
      renderDxf(resolved.data, this, x, y, width, height)
      return
    }
    if (resolved.kind !== 'raster' && resolved.kind !== 'pdf-passthrough') return
    if (this.version < 'AC1012') return

    const data = resolved.data
    const dims = getImageDimensions(data) ?? { width: 100, height: 100 }
    const pxW = Math.max(1, dims.width)
    const pxH = Math.max(1, dims.height)

    const ext = resolved.format === 'jpeg' ? 'jpg' : resolved.format
    const defKey = sanitizeDxfSymbol(imageId, `IMG_${this.imageCounter}`)
    let fileName = `${defKey}.${ext}`
    if (!this.imageDefs.has(defKey)) {
      fileName = /\.[a-z0-9]{2,5}$/i.test(imageId) ? imageId : `image_${this.imageCounter++}.${ext}`
      this.imageDefs.set(defKey, {
        key: defKey,
        definition: {
          type: 'IMAGEDEF',
          file: fileName,
          size: [pxW, pxH],
          pixelSize: [1, 1],
          loaded: true,
          units: 0,
        },
      })
      this.extractedImages[fileName] = data
    }

    // DXF IMAGE origin is the bottom-left corner of the image in WCS;
    // u points along the bottom edge (1 pixel wide), v points along the left edge (1 pixel high).
    const botLeft = this.toDxfXY(x, y + height)
    const botRight = this.toDxfXY(x + width, y + height)
    const topLeft = this.toDxfXY(x, y)
    const uVec: DxfPoint = [(botRight[0] - botLeft[0]) / pxW, (botRight[1] - botLeft[1]) / pxW, 0]
    const vVec: DxfPoint = [(topLeft[0] - botLeft[0]) / pxH, (topLeft[1] - botLeft[1]) / pxH, 0]
    if (Math.hypot(uVec[0], uVec[1]) <= 1e-12 || Math.hypot(vVec[0], vVec[1]) <= 1e-12) return

    this.currentPage.entities.push({
      type: 'IMAGE',
      layer: this.activeLayer(),
      definitionKey: defKey,
      position: [botLeft[0], botLeft[1], 0],
      u: uVec,
      v: vVec,
      size: [pxW, pxH],
      flags: 7,
      ...(this.state.opacity < 1 ? { fade: Math.round((1 - this.state.opacity) * 100) } : {}),
    })
  }

  drawImageData(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void {
    const fmt = detectImageFormat(data)
    const ext = mimeType && mimeType.includes('/') ? mimeType.split('/')[1]! : fmt
    const id = `inline_img_${this.imageCounter++}.${ext}`
    this.images[id] = data
    this.drawImage(x, y, width, height, id)
  }

  drawImageAffine(
    a: number, b: number, c: number, d: number, e: number, f: number,
    imageId: string,
    options?: ImageDrawOptions,
  ): void {
    // Convert PDF unit-square y-up image matrix [a, b, c, d, e, f] to y-down [a, b, -c, -d, e + c, f + d]
    this.save()
    this.transform(a, b, -c, -d, e + c, f + d)
    this.drawImage(0, 0, 1, 1, imageId, options)
    this.restore()
  }

  drawImageDataAffine(
    a: number, b: number, c: number, d: number, e: number, f: number,
    data: Uint8Array,
    mimeType?: string,
  ): void {
    const fmt = detectImageFormat(data)
    const ext = mimeType && mimeType.includes('/') ? mimeType.split('/')[1]! : fmt
    const id = `inline_img_${this.imageCounter++}.${ext}`
    this.images[id] = data
    this.drawImageAffine(a, b, c, d, e, f, id)
  }

  /** Return all raster image byte payloads referenced by `IMAGEDEF` records during conversion. */
  getExtractedImages(): Record<string, Uint8Array> {
    return { ...this.extractedImages }
  }

  /** Assemble the final `DxfDocument`. */
  toDxfDocument(): DxfDocument {
    const modelEntities: DxfEntity[] = []
    for (const p of this.pages) {
      for (const e of p.entities) modelEntities.push(e)
    }

    let paperLayouts: DxfLayoutSpec[] | undefined
    if (this.version >= 'AC1015' && this.multiPageMode === 'layouts' && this.pages.length > 1) {
      paperLayouts = this.pages.map((p, idx) => {
        const cx = p.widthUnits * 0.5
        const cy = p.heightUnits * 0.5
        const modelCx = p.offsetXUnits + cx
        const plotUnits = this.insunits === 1 ? 0 : 1
        return {
          name: `Page${idx + 1}`,
          active: idx === 0,
          tabOrder: idx + 1,
          limits: [[0, 0], [p.widthUnits, p.heightUnits]] as readonly [DxfXY, DxfXY],
          extents: [[0, 0, 0], [p.widthUnits, p.heightUnits, 0]] as readonly [DxfPoint, DxfPoint],
          plot: {
            units: plotUnits,
            paperSize: [p.widthUnits, p.heightUnits],
            margins: [0, 0, 0, 0],
            scale: [1, 1],
          },
          activeViewportIndex: 1,
          entities: [
            {
              type: 'VIEWPORT',
              layer: this.defaultLayer,
              id: 1,
              status: 1,
              center: [cx, cy, 0],
              width: p.widthUnits,
              height: p.heightUnits,
              viewCenter: [cx, cy],
              viewHeight: p.heightUnits,
            },
            {
              type: 'VIEWPORT',
              layer: this.defaultLayer,
              id: 2,
              status: 1,
              center: [cx, cy, 0],
              width: p.widthUnits,
              height: p.heightUnits,
              viewCenter: [modelCx, cy],
              viewHeight: p.heightUnits,
            },
          ],
        }
      })
    }

    const drawingOpts: DxfDrawingOptions = {
      version: this.version,
      format: this.format,
      ...(this.version >= 'AC1015' ? { units: this.insunits } : {}),
      layers: [...this.layers.values()],
      ...(this.lineTypes.size > 0 ? { lineTypes: [...this.lineTypes.values()] } : {}),
      ...(this.textStyles.size > 0 ? { textStyles: [...this.textStyles.values()] } : {}),
      ...(this.imageDefs.size > 0 ? { definitions: [...this.imageDefs.values()] } : {}),
      entities: modelEntities,
      ...(paperLayouts ? { paperLayouts } : {}),
    }

    const doc = createDxf(drawingOpts)

    if (this.pages.length > 0) {
      const first = this.pages[0]!
      const last = this.pages[this.pages.length - 1]!
      const totalWidth = last.offsetXUnits + last.widthUnits
      let maxHeight = 0
      for (const p of this.pages) {
        if (p.heightUnits > maxHeight) maxHeight = p.heightUnits
      }
      setDxfVariable(doc, '$LIMMIN', [0, 0])
      setDxfVariable(doc, '$LIMMAX', [first.widthUnits, first.heightUnits])
      setDxfVariable(doc, '$EXTMIN', [0, 0, 0])
      setDxfVariable(doc, '$EXTMAX', [totalWidth, maxHeight, 0])
    }

    return doc
  }

  /** Serialize the captured drawing as an ASCII DXF string. */
  toDxfString(): string {
    return new TextDecoder().decode(writeDxf(this.toDxfDocument(), { format: 'ascii' }))
  }

  /** Serialize the captured drawing as DXF bytes (`ascii` or `binary` per constructor options). */
  toUint8Array(): Uint8Array {
    return writeDxf(this.toDxfDocument(), { format: this.format })
  }
}

/**
 * Render any `tsreport-core` `RenderDocument` directly into a `DxfDocument`.
 */
export function renderToDxf(doc: RenderDocument, options: DxfConvertOptions = {}): DxfDocument {
  if (options.pageIndex !== undefined) {
    const page = doc.pages[options.pageIndex]
    if (!page) throw new RangeError(`Page index ${options.pageIndex} out of range (0..${doc.pages.length - 1})`)
    const singleDoc: RenderDocument = {
      ...doc,
      pages: [page],
    }
    const backend = new DxfBackend({ ...options, multiPage: 'first' })
    render(singleDoc, backend)
    return backend.toDxfDocument()
  }
  const backend = new DxfBackend(options)
  render(doc, backend)
  return backend.toDxfDocument()
}

/**
 * Render any `tsreport-core` `RenderDocument` directly into serialized DXF bytes (`ascii` or `binary`).
 */
export function renderToDxfBytes(doc: RenderDocument, options: DxfConvertOptions = {}): Uint8Array {
  const dxfDoc = renderToDxf(doc, options)
  return writeDxf(dxfDoc, { format: options.format ?? 'ascii' })
}

function fillDefToPaint(fill: FillDef | undefined): PaintValue | undefined {
  if (!fill) return undefined
  if (typeof fill === 'string') return fill
  if (fill.type === 'pdfSpecialColor') return fill
  if (fill.type === 'linearGradient') {
    return {
      type: 'linear-gradient',
      x1: fill.x1 ?? 0,
      y1: fill.y1 ?? 0,
      x2: fill.x2 ?? 100,
      y2: fill.y2 ?? 0,
      stops: fill.stops.map(s => ({ offset: s.offset, color: s.color, ...(s.opacity !== undefined ? { opacity: s.opacity } : {}) })),
    }
  }
  if (fill.type === 'radialGradient') {
    return {
      type: 'radial-gradient',
      cx: fill.cx ?? 50,
      cy: fill.cy ?? 50,
      r: fill.r ?? 50,
      ...(fill.fx !== undefined ? { fx: fill.fx } : {}),
      ...(fill.fy !== undefined ? { fy: fill.fy } : {}),
      ...(fill.fr !== undefined ? { fr: fill.fr } : {}),
      stops: fill.stops.map(s => ({ offset: s.offset, color: s.color, ...(s.opacity !== undefined ? { opacity: s.opacity } : {}) })),
    }
  }
  return undefined
}

function dashForLineStyle(style: 'solid' | 'dashed' | 'dotted' | undefined, widthPt: number): number[] | undefined {
  if (style === 'dashed') return [Math.max(3, widthPt * 4), Math.max(2, widthPt * 2)]
  if (style === 'dotted') return [Math.max(1, widthPt), Math.max(1.5, widthPt * 2)]
  return undefined
}

function emitBorderDef(backend: DxfBackend, x: number, y: number, w: number, h: number, border: BorderDef | undefined): void {
  if (!border) return
  const baseSide: BorderSideDef | undefined = border.width && border.color
    ? { width: border.width, color: border.color, style: border.style ?? 'solid' }
    : undefined
  const top = border.top === null ? undefined : (border.top ?? baseSide)
  const bottom = border.bottom === null ? undefined : (border.bottom ?? baseSide)
  const left = border.left === null ? undefined : (border.left ?? baseSide)
  const right = border.right === null ? undefined : (border.right ?? baseSide)
  if (top && bottom && left && right &&
      top.width === bottom.width && top.width === left.width && top.width === right.width &&
      top.color === bottom.color && top.color === left.color && top.color === right.color &&
      top.style === 'solid' && bottom.style === 'solid' && left.style === 'solid' && right.style === 'solid') {
    backend.drawRect(x, y, w, h, { stroke: top.color, strokeWidth: top.width })
    return
  }
  if (top) backend.drawLine(x, y, x + w, y, top.width, top.color, dashForLineStyle(top.style, top.width))
  if (right) backend.drawLine(x + w, y, x + w, y + h, right.width, right.color, dashForLineStyle(right.style, right.width))
  if (bottom) backend.drawLine(x + w, y + h, x, y + h, bottom.width, bottom.color, dashForLineStyle(bottom.style, bottom.width))
  if (left) backend.drawLine(x, y + h, x, y, left.width, left.color, dashForLineStyle(left.style, left.width))
}

function emitImportedElement(
  backend: DxfBackend,
  elem: ElementDef,
  stylesByName: ReadonlyMap<string, StyleDef>,
): void {
  const hasOc = elem.optionalContent !== undefined
  if (hasOc) backend.beginOptionalContent(elem.optionalContent!)
  const hasOpacity = elem.opacity !== undefined && elem.opacity < 1
  if (hasOpacity) {
    backend.save()
    backend.setOpacity(elem.opacity!)
  }

  if (elem.mode === 'opaque' && elem.backcolor) {
    backend.drawRect(elem.x, elem.y, elem.width, elem.height, { fill: elem.backcolor })
  }

  switch (elem.type) {
    case 'frame': {
      emitFrameElement(backend, elem, stylesByName)
      break
    }
    case 'line': {
      const lw = elem.lineWidth ?? 1
      const col = elem.lineColor ?? elem.forecolor ?? '#000000'
      backend.drawLine(elem.x, elem.y, elem.x + elem.width, elem.y + elem.height, lw, col, dashForLineStyle(elem.lineStyle, lw))
      break
    }
    case 'rectangle': {
      const fillPaint = fillDefToPaint(elem.fill)
      if (fillPaint && typeof fillPaint !== 'string') {
        // Gradient rectangle via path
        const cmds = Uint8Array.of(0, 1, 1, 1, 3)
        const coords = Float32Array.of(
          elem.x, elem.y,
          elem.x + elem.width, elem.y,
          elem.x + elem.width, elem.y + elem.height,
          elem.x, elem.y + elem.height,
        )
        backend.drawPathWithPaints(cmds, coords, {
          fill: fillPaint,
          ...(elem.stroke ? { stroke: elem.stroke, strokeWidth: elem.strokeWidth ?? 1 } : {}),
        })
      } else {
        backend.drawRect(elem.x, elem.y, elem.width, elem.height, {
          ...(typeof fillPaint === 'string' ? { fill: fillPaint } : {}),
          ...(elem.stroke ? { stroke: elem.stroke } : {}),
          ...(elem.strokeWidth !== undefined ? { strokeWidth: elem.strokeWidth } : {}),
          ...(elem.radius !== undefined ? { radius: elem.radius } : {}),
          ...(elem.cornerRadii !== undefined ? { cornerRadii: elem.cornerRadii } : {}),
        })
      }
      break
    }
    case 'ellipse': {
      const fillPaint = fillDefToPaint(elem.fill)
      backend.drawEllipse(
        elem.x + elem.width * 0.5,
        elem.y + elem.height * 0.5,
        elem.width * 0.5,
        elem.height * 0.5,
        {
          ...(typeof fillPaint === 'string' ? { fill: fillPaint } : {}),
          ...(elem.stroke ? { stroke: elem.stroke } : {}),
          ...(elem.strokeWidth !== undefined ? { strokeWidth: elem.strokeWidth } : {}),
        },
      )
      break
    }
    case 'path': {
      const materialized = elem.pdfSourceVector ? materializePdfSourceVectorPath(elem) : elem
      const parsed = parseSvgPath(materialized.d)
      backend.save()
      backend.translate(materialized.x, materialized.y)
      if (materialized.viewBox && materialized.viewBox[2] > 0 && materialized.viewBox[3] > 0 && materialized.width > 0 && materialized.height > 0) {
        const sx = materialized.width / materialized.viewBox[2]
        const sy = materialized.height / materialized.viewBox[3]
        backend.transform(sx, 0, 0, sy, -materialized.viewBox[0] * sx, -materialized.viewBox[1] * sy)
      }
      if (materialized.affineTransform) {
        const [a, b, c, d, e, f] = materialized.affineTransform
        backend.transform(a, b, c, d, e, f)
      }
      const fillPaint = fillDefToPaint(materialized.fill)
      const strokePaint = fillDefToPaint(materialized.stroke)
      backend.drawPathWithPaints(parsed.commands, parsed.coords, {
        ...(fillPaint !== undefined ? { fill: fillPaint } : {}),
        ...(materialized.fillRule !== undefined ? { fillRule: materialized.fillRule } : {}),
        ...(materialized.fillOpacity !== undefined ? { fillOpacity: materialized.fillOpacity } : {}),
        ...(strokePaint !== undefined ? { stroke: strokePaint } : {}),
        ...(materialized.strokeWidth !== undefined ? { strokeWidth: materialized.strokeWidth } : {}),
        ...(materialized.strokeOpacity !== undefined ? { strokeOpacity: materialized.strokeOpacity } : {}),
        ...(materialized.strokeDasharray !== undefined ? { strokeDasharray: materialized.strokeDasharray } : {}),
      })
      backend.restore()
      break
    }
    case 'staticText': {
      const st = elem.style ? stylesByName.get(elem.style) : undefined
      const fontSize = st?.fontSize ?? 10
      const fontFamily = st?.fontFamily ?? 'Helvetica'
      const forecolor = elem.forecolor ?? st?.forecolor ?? '#000000'
      const hAlign = elem.hAlign ?? st?.hAlign
      const rotation = elem.rotation ?? st?.rotation ?? 0
      backend.save()
      if (rotation !== 0) {
        const rot = importedElementRotation(rotation, elem.width, elem.height)
        const textBoxW = rot.swapDims ? elem.height : elem.width
        backend.translate(elem.x, elem.y)
        if (rot.originX !== 0 || rot.originY !== 0) backend.translate(rot.originX, rot.originY)
        backend.rotate(rot.angleDeg)
        if (rot.originX !== 0 || rot.originY !== 0) backend.translate(-rot.originX, -rot.originY)
        backend.drawText(0, 0, elem.text, fontFamily, fontSize, forecolor, {
          ...(elem.actualText !== undefined ? { actualText: elem.actualText } : {}),
          ...(elem.baselineOffset !== undefined ? { baselineOffset: elem.baselineOffset } : {}),
          ...(elem.horizontalScale !== undefined ? { horizontalScale: elem.horizontalScale } : {}),
          ...(hAlign && hAlign !== 'justify' ? { hAlign, width: textBoxW } : {}),
        })
      } else {
        backend.drawText(elem.x, elem.y, elem.text, fontFamily, fontSize, forecolor, {
          ...(elem.actualText !== undefined ? { actualText: elem.actualText } : {}),
          ...(elem.baselineOffset !== undefined ? { baselineOffset: elem.baselineOffset } : {}),
          ...(elem.horizontalScale !== undefined ? { horizontalScale: elem.horizontalScale } : {}),
          ...(hAlign && hAlign !== 'justify' ? { hAlign, width: elem.width } : {}),
        })
      }
      backend.restore()
      break
    }
    case 'image': {
      if (elem.source) {
        if (elem.affineTransform) {
          const [a, b, c, d, e, f] = elem.affineTransform
          // ImageDef.affineTransform maps unit-square [0,1]x[0,1] top-down image coords to element/page top-down coords.
          backend.save()
          backend.translate(elem.x, elem.y)
          backend.transform(a, b, c, d, e, f)
          backend.drawImage(0, 0, 1, 1, elem.source)
          backend.restore()
        } else if (elem.rotation) {
          const rot = importedElementRotation(elem.rotation, elem.width, elem.height)
          const imgW = rot.swapDims ? elem.height : elem.width
          const imgH = rot.swapDims ? elem.width : elem.height
          backend.save()
          backend.translate(elem.x, elem.y)
          if (rot.originX !== 0 || rot.originY !== 0) backend.translate(rot.originX, rot.originY)
          backend.rotate(rot.angleDeg)
          if (rot.originX !== 0 || rot.originY !== 0) backend.translate(-rot.originX, -rot.originY)
          backend.drawImage(0, 0, imgW, imgH, elem.source)
          backend.restore()
        } else {
          backend.drawImage(elem.x, elem.y, elem.width, elem.height, elem.source)
        }
      }
      break
    }
    case 'svg': {
      if (typeof elem.svgContent === 'string' && elem.svgContent) {
        backend.drawSvg(elem.x, elem.y, elem.width, elem.height, elem.svgContent)
      }
      break
    }
  }

  emitBorderDef(backend, elem.x, elem.y, elem.width, elem.height, elem.border)

  if (hasOpacity) backend.restore()
  if (hasOc) backend.endOptionalContent()
}

function emitFrameElement(
  backend: DxfBackend,
  frame: FrameDef,
  stylesByName: ReadonlyMap<string, StyleDef>,
): void {
  backend.save()
  if (frame.affineTransform) {
    // When affineTransform is set on an imported PDF Form XObject FrameDef, check if x/y offset applies first.
    if (frame.x !== 0 || frame.y !== 0) backend.translate(frame.x, frame.y)
    const [a, b, c, d, e, f] = frame.affineTransform
    backend.transform(a, b, c, d, e, f)
  } else {
    backend.translate(frame.x, frame.y)
    if (frame.rotation) {
      const ox = frame.rotationOriginX ?? 0
      const oy = frame.rotationOriginY ?? 0
      if (ox !== 0 || oy !== 0) backend.translate(ox, oy)
      backend.rotate(-frame.rotation)
      if (ox !== 0 || oy !== 0) backend.translate(-ox, -oy)
    }
  }
  if (frame.elements) {
    for (let i = 0; i < frame.elements.length; i++) {
      emitImportedElement(backend, frame.elements[i]!, stylesByName)
    }
  }
  backend.restore()
}

function emit3DSceneEntities(
  backend: DxfBackend,
  annot: ImportedAnnotation,
  pageHeightPt: number,
  unitScale: number,
  version: DxfVersion,
): void {
  const art = annot.threeDimensional
  if (!art) return
  const scene: Pdf3DDecodedScene = art.scene
  const boxCx = (annot.x + annot.width * 0.5) * unitScale
  const boxCy = (pageHeightPt - (annot.y + annot.height * 0.5)) * unitScale
  const targetBoxSpan = Math.max(1, Math.min(annot.width, annot.height) * unitScale)

  let sceneScale = 1
  let sCx = 0, sCy = 0, sCz = 0
  if (scene.bounds) {
    const [minX, minY, minZ] = scene.bounds.minimum
    const [maxX, maxY, maxZ] = scene.bounds.maximum
    sCx = (minX + maxX) * 0.5
    sCy = (minY + maxY) * 0.5
    sCz = (minZ + maxZ) * 0.5
    const maxSpan = Math.max(1e-6, maxX - minX, maxY - minY, maxZ - minZ)
    sceneScale = (targetBoxSpan * 0.85) / maxSpan
  }

  const map3D = (p: Pdf3DVector3): [number, number, number] => [
    boxCx + (p[0] - sCx) * sceneScale,
    boxCy + (p[1] - sCy) * sceneScale,
    (p[2] - sCz) * sceneScale,
  ]

  const layerName = sanitizeDxfSymbol(annot.name || `PDF_3D_${annot.sourceIndex + 1}`, 'PDF_3D')
  for (const prim of scene.primitives) {
    if (prim.kind === 'triangles' && prim.positions.length >= 3 && prim.indices.length >= 3) {
      const vertices = prim.positions.map(map3D)
      const faces: number[][] = []
      for (let i = 0; i + 2 < prim.indices.length; i += 3) {
        faces.push([prim.indices[i]!, prim.indices[i + 1]!, prim.indices[i + 2]!])
      }
      let rgb = 0x808080
      if (prim.surfaces && prim.surfaces[0]) {
        const [dr, dg, db] = prim.surfaces[0].diffuse
        rgb = (Math.round(Math.min(1, Math.max(0, dr)) * 255) << 16) |
              (Math.round(Math.min(1, Math.max(0, dg)) * 255) << 8) |
              Math.round(Math.min(1, Math.max(0, db)) * 255)
      } else if (prim.colors && prim.colors[0]) {
        const [cr, cg, cb] = prim.colors[0]
        rgb = (Math.round(Math.min(1, Math.max(0, cr)) * 255) << 16) |
              (Math.round(Math.min(1, Math.max(0, cg)) * 255) << 8) |
              Math.round(Math.min(1, Math.max(0, cb)) * 255)
      }
      const aci = dxfNearestAci(rgb)
      if (version >= 'AC1015') {
        backend.addEntity({
          type: 'MESH',
          layer: layerName,
          color: aci,
          ...(version >= 'AC1018' ? { trueColor: rgb } : {}),
          vertices,
          faces,
        })
      } else {
        for (const f of faces) {
          backend.addEntity({
            type: '3DFACE',
            layer: layerName,
            color: aci,
            corners: [vertices[f[0]!]!, vertices[f[1]!]!, vertices[f[2]!]!],
          })
        }
      }
    } else if (prim.kind === 'lines' && prim.positions.length >= 2) {
      for (let i = 0; i + 1 < prim.indices.length; i += 2) {
        const a = prim.positions[prim.indices[i]!]
        const b = prim.positions[prim.indices[i + 1]!]
        if (a && b) {
          backend.addEntity({
            type: 'LINE',
            layer: layerName,
            start: map3D(a),
            end: map3D(b),
          })
        }
      }
    } else if (prim.kind === 'points') {
      for (const pos of prim.positions) {
        backend.addEntity({
          type: 'POINT',
          layer: layerName,
          point: map3D(pos),
        })
      }
    }
  }
}

function recordImportedPageIntoBackend(
  backend: DxfBackend,
  page: ImportedPage,
  annotations: readonly ImportedAnnotation[] | undefined,
  options: DxfConvertOptions,
): void {
  const version = options.version ?? 'AC1032'
  const { scale: unitScale } = unitScaleFromPt(options.units ?? 'mm', options.scale ?? 1)
  const stylesByName = new Map<string, StyleDef>()
  for (const s of page.styles) stylesByName.set(s.name, s)

  backend.beginPage(page.width, page.height)
  for (let i = 0; i < page.elements.length; i++) {
    emitImportedElement(backend, page.elements[i]!, stylesByName)
  }
  if (annotations) {
    for (const annot of annotations) {
      if (annot.threeDimensional) {
        emit3DSceneEntities(backend, annot, page.height, unitScale, version)
      }
    }
  }
  backend.endPage()
}

/**
 * Convert an `ImportedPage` (from `PdfImporter.importPage` or `importPdfPage`) into a `DxfDocument`.
 */
export function dxfFromImportedPage(
  page: ImportedPage,
  options: DxfConvertOptions & { annotations?: readonly ImportedAnnotation[] } = {},
): DxfDocument {
  const mergedImages: Record<string, string | Uint8Array> = {
    ...page.images,
    ...(options.images ?? {}),
  }
  const backend = new DxfBackend({ ...options, images: mergedImages, multiPage: 'first' })
  backend.beginDocument()
  recordImportedPageIntoBackend(backend, page, options.annotations, options)
  backend.endDocument()
  return backend.toDxfDocument()
}

/**
 * Convert a PDF document (`Uint8Array`) into an AutoCAD `DxfDocument`, preserving
 * analytical vector geometry (`LINE`, `LWPOLYLINE`, `CIRCLE`, `ELLIPSE`, cubic `SPLINE`),
 * solid/gradient `HATCH` fills, searchable `TEXT`/`MTEXT` + `STYLE`, Optional Content
 * `LAYER`s, dashed `LTYPE`s, `lineWeight`, `trueColor` + ACI, embedded `IMAGE` + `IMAGEDEF`,
 * multi-page `LAYOUT`s, and 3D `U3D`/`PRC` annotations (`MESH`).
 */
export function pdfToDxfWithAssets(pdfBytes: Uint8Array, options: DxfConvertOptions = {}): PdfToDxfResult {
  const importer = PdfImporter.open(pdfBytes, options.pdfImportOptions)
  const count = importer.pageCount
  if (count === 0) {
    const emptyBackend = new DxfBackend(options)
    emptyBackend.beginDocument()
    emptyBackend.endDocument()
    const document = emptyBackend.toDxfDocument()
    return {
      document,
      dxfBytes: writeDxf(document, { format: options.format ?? 'ascii' }),
      images: {},
    }
  }

  let pageIndices: number[]
  if (options.pageIndex !== undefined) {
    if (options.pageIndex < 0 || options.pageIndex >= count) {
      throw new RangeError(`PDF page index ${options.pageIndex} out of range (0..${count - 1})`)
    }
    pageIndices = [options.pageIndex]
  } else if (options.multiPage === 'first') {
    pageIndices = [0]
  } else {
    pageIndices = Array.from({ length: count }, (_, i) => i)
  }

  const importedPages: { page: ImportedPage; annotations: ImportedAnnotation[] }[] = []
  const allImages: Record<string, string | Uint8Array> = { ...(options.images ?? {}) }

  for (const idx of pageIndices) {
    const importOpts: PdfImportOptions = {
      ...options.pdfImportOptions,
      imageIdPrefix: `p${idx + 1}_img`,
    }
    const page = importer.importPage(idx, importOpts)
    const annotations = importer.importAnnotations(idx, importOpts)
    for (const [k, v] of Object.entries(page.images)) {
      allImages[k] = v
    }
    importedPages.push({ page, annotations })
  }

  const backend = new DxfBackend({
    ...options,
    images: allImages,
    ...(pageIndices.length === 1 ? { multiPage: 'first' } : {}),
  })
  backend.beginDocument()
  for (const item of importedPages) {
    recordImportedPageIntoBackend(backend, item.page, item.annotations, options)
  }
  backend.endDocument()

  const document = backend.toDxfDocument()
  return {
    document,
    dxfBytes: writeDxf(document, { format: options.format ?? 'ascii' }),
    images: backend.getExtractedImages(),
  }
}

/**
 * Convert a PDF document (`Uint8Array`) directly into a `DxfDocument`.
 */
export function pdfToDxf(pdfBytes: Uint8Array, options: DxfConvertOptions = {}): DxfDocument {
  return pdfToDxfWithAssets(pdfBytes, options).document
}

/**
 * Convert a PDF document (`Uint8Array`) directly into serialized DXF bytes (`ascii` or `binary`).
 */
export function pdfToDxfBytes(pdfBytes: Uint8Array, options: DxfConvertOptions = {}): Uint8Array {
  return pdfToDxfWithAssets(pdfBytes, options).dxfBytes
}
