import type { DxfDocument } from './groups.js'
import type { DxfEntity, DxfPoint } from './entities.js'
import { dxfRecords, dxfValue, type DxfRecord } from './document.js'
import { dxfDimension, dxfDimensionMeasurement, dxfDimensionOverrides, dxfDimensionScale, type DxfDimension } from './dimensions.js'
import { dxfOcsTransform, dxfTransformPoint, dxfWorldToOcs } from './coordinates.js'
import { dxfVariable } from './variables.js'

export interface DxfDimensionStyleResolved {
  scale: number
  arrowSize: number
  tickSize: number
  textHeight: number
  extOffset: number
  extExtend: number
  textGap: number
  centerMark: number
  dimLineColor?: number
  extLineColor?: number
  textColor?: number
  decimals: number
  angularDecimals: number
  decimalSeparator: string
  zeroSuppression: number
  postPrefix: string
  linearFactor: number
  suppressExt1: boolean
  suppressExt2: boolean
  suppressDim1: boolean
  suppressDim2: boolean
}

function readNum(map: ReadonlyMap<number, unknown>, code: number, fallback: number): number {
  const v = map.get(code)
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/** Resolve effective DIMSTYLE + HEADER + XDATA DSTYLE overrides for a dimension entity. */
export function resolveDxfDimensionStyle(doc: DxfDocument | undefined, record: DxfRecord | undefined, styleName?: string): DxfDimensionStyleResolved {
  const values = new Map<number, unknown>()

  if (doc) {
    const hdrPairs: readonly [string, number][] = [
      ['$DIMSCALE', 40], ['$DIMASZ', 41], ['$DIMEXO', 42], ['$DIMEXE', 44],
      ['$DIMTXT', 140], ['$DIMCEN', 141], ['$DIMTSZ', 142], ['$DIMLFAC', 144], ['$DIMGAP', 147],
      ['$DIMCLRD', 176], ['$DIMCLRE', 177], ['$DIMCLRT', 178], ['$DIMADEC', 179],
      ['$DIMDEC', 271], ['$DIMDSEP', 278], ['$DIMZIN', 78],
      ['$DIMSE1', 75], ['$DIMSE2', 76], ['$DIMSD1', 281], ['$DIMSD2', 282],
      ['$DIMPOST', 3],
    ]
    for (const [hdr, code] of hdrPairs) {
      const val = dxfVariable(doc, hdr)
      if (val !== undefined) values.set(code, val)
    }

    const wanted = (styleName ?? (record ? String(dxfValue(record, 3) ?? 'STANDARD') : 'STANDARD')).toUpperCase()
    const styleRec = dxfRecords(doc, 'TABLES').find(
      r => r.type === 'DIMSTYLE' && String(dxfValue(r, 2) ?? '').toUpperCase() === wanted,
    )
    if (styleRec) {
      for (const g of styleRec.groups) {
        if (g.code >= 1000) break
        if (g.code !== 0 && g.code !== 2 && g.code !== 5 && g.code !== 105 && g.code !== 100) {
          values.set(g.code, g.value)
        }
      }
    }
  }

  if (record) {
    for (const ov of dxfDimensionOverrides(record)) {
      values.set(ov.variable, ov.field.value)
    }
  }

  const rawScale = readNum(values, 40, 1)
  const scale = rawScale > 0 ? rawScale : 1
  const dsepCode = readNum(values, 278, 46)
  const decimalSeparator = dsepCode > 32 && dsepCode < 65536 ? String.fromCharCode(dsepCode) : '.'
  const dimLineColor = readNum(values, 176, -1)
  const extLineColor = readNum(values, 177, -1)
  const textColor = readNum(values, 178, -1)
  const postRaw = values.get(3)
  const linearFactor = doc && record ? dxfDimensionScale(doc, record) : Math.abs(readNum(values, 144, 1) || 1)

  return {
    scale,
    arrowSize: readNum(values, 41, 2.5) * scale,
    tickSize: readNum(values, 142, 0) * scale,
    textHeight: Math.max(0.1, readNum(values, 140, 2.5) * scale),
    extOffset: readNum(values, 42, 0.625) * scale,
    extExtend: readNum(values, 44, 1.25) * scale,
    textGap: Math.abs(readNum(values, 147, 0.625)) * scale,
    centerMark: readNum(values, 141, 0) * scale,
    ...(dimLineColor > 0 && dimLineColor <= 256 ? { dimLineColor } : {}),
    ...(extLineColor > 0 && extLineColor <= 256 ? { extLineColor } : {}),
    ...(textColor > 0 && textColor <= 256 ? { textColor } : {}),
    decimals: Math.max(0, Math.min(12, Math.trunc(readNum(values, 271, 2)))),
    angularDecimals: Math.max(0, Math.min(12, Math.trunc(readNum(values, 179, 1)))),
    decimalSeparator,
    zeroSuppression: Math.trunc(readNum(values, 78, 8)),
    postPrefix: typeof postRaw === 'string' ? postRaw : '',
    linearFactor,
    suppressExt1: readNum(values, 75, 0) !== 0,
    suppressExt2: readNum(values, 76, 0) !== 0,
    suppressDim1: readNum(values, 281, 0) !== 0,
    suppressDim2: readNum(values, 282, 0) !== 0,
  }
}

function formatMeasurement(value: number, decimals: number, sep: string, zin: number): string {
  let fixed = value.toFixed(decimals)
  // Bit 3 (8) suppresses trailing decimal zeros; bit 2 (4) suppresses leading zero.
  if ((zin & 8) !== 0 && decimals > 0 && fixed.includes('.')) {
    fixed = fixed.replace(/0+$/, '').replace(/\.$/, '')
  }
  if ((zin & 4) !== 0) {
    fixed = fixed.replace(/^(-?)0\./, '$1.')
  }
  if (sep !== '.') fixed = fixed.replace('.', sep)
  return fixed
}

function hasNonZeroOcsArm(a: DxfPoint, b: DxfPoint, extrusion?: DxfPoint): boolean {
  const pa = extrusion ? dxfWorldToOcs(a, extrusion) : a
  const pb = extrusion ? dxfWorldToOcs(b, extrusion) : b
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) > 1e-12
}

function canMeasureDimension(dim: DxfDimension): boolean {
  if (dim.kind === 'angular') {
    return hasNonZeroOcsArm(dim.second, dim.first, dim.extrusion)
      && hasNonZeroOcsArm(dim.definition, dim.other, dim.extrusion)
  }
  if (dim.kind === 'angular3' || dim.kind === 'arc') {
    return hasNonZeroOcsArm(dim.first, dim.center, dim.extrusion)
      && hasNonZeroOcsArm(dim.second, dim.center, dim.extrusion)
      && (dim.kind === 'arc' || hasNonZeroOcsArm(dim.definition, dim.center, dim.extrusion))
  }
  return true
}

/** Format the displayed text of a DXF dimension according to its override string, measurement, and style. */
export function formatDxfDimensionText(dim: DxfDimension, style: DxfDimensionStyleResolved): string {
  if (dim.text === ' ') return ''
  let measured = dim.storedMeasurement
  const isAngular = dim.kind === 'angular' || dim.kind === 'angular3'
  if (measured === undefined || measured <= 0) {
    if (canMeasureDimension(dim)) {
      const raw = dxfDimensionMeasurement(dim, isAngular ? 1 : style.linearFactor)
      measured = isAngular ? (raw * 180) / Math.PI : raw
    } else {
      measured = 0
    }
  } else if (isAngular && measured <= 2 * Math.PI + 1e-6) {
    // Stored measurement on angular dimensions in DXF group 42 is in radians.
    measured = (measured * 180) / Math.PI
  }
  const numStr = formatMeasurement(
    measured,
    isAngular ? style.angularDecimals : style.decimals,
    style.decimalSeparator,
    style.zeroSuppression,
  )
  let formatted = isAngular
    ? `${numStr}°`
    : dim.kind === 'diameter'
      ? `Ø${numStr}`
      : dim.kind === 'radius' || dim.kind === 'jogged'
        ? `R${numStr}`
        : numStr

  if (style.postPrefix) {
    formatted = style.postPrefix.includes('<>')
      ? style.postPrefix.replace(/<>/g, formatted)
      : formatted + style.postPrefix
  }
  if (dim.text !== undefined && dim.text !== '') {
    return dim.text.includes('<>') ? dim.text.replace(/<>/g, formatted) : dim.text
  }
  return formatted
}

function toOcs(p: DxfPoint, normal?: DxfPoint): [number, number, number] {
  if (!normal) return [p[0], p[1], p[2] ?? 0]
  return dxfWorldToOcs(p, normal)
}

function fromOcs(p: DxfPoint, normal?: DxfPoint): [number, number, number] {
  if (!normal) return [p[0], p[1], p[2] ?? 0]
  return dxfTransformPoint(dxfOcsTransform(normal), p)
}

function pushArrow(
  out: DxfEntity[],
  tip: [number, number, number],
  dirX: number,
  dirY: number,
  size: number,
  tickSize: number,
  layer: string,
  color: number | undefined,
  normal?: DxfPoint,
): void {
  const len = Math.hypot(dirX, dirY)
  if (len <= 1e-12) return
  const ux = dirX / len
  const uy = dirY / len
  const px = -uy
  const py = ux
  if (tickSize > 0) {
    const h = tickSize * 0.5
    const tx = (ux + px) * Math.SQRT1_2 * h
    const ty = (uy + py) * Math.SQRT1_2 * h
    out.push({
      type: 'LINE',
      layer,
      ...(color !== undefined ? { color } : {}),
      start: fromOcs([tip[0] - tx, tip[1] - ty, tip[2]], normal),
      end: fromOcs([tip[0] + tx, tip[1] + ty, tip[2]], normal),
    })
    return
  }
  if (size <= 1e-9) return
  const halfW = size / 6
  const baseX = tip[0] - ux * size
  const baseY = tip[1] - uy * size
  const c1 = [baseX + px * halfW, baseY + py * halfW, tip[2]] as const
  const c2 = [baseX - px * halfW, baseY - py * halfW, tip[2]] as const
  out.push({
    type: 'SOLID',
    layer,
    ...(color !== undefined ? { color } : {}),
    ...(normal ? { extrusion: normal } : {}),
    corners: [tip, c1, c2, c2],
  })
}

/**
 * Synthesize explicit CAD geometry entities (extension lines, dimension lines/arcs, arrowheads/ticks,
 * and formatted MTEXT) for a DXF dimension when no anonymous *D block is available or on regeneration.
 */
export function dxfDimensionGeometry(
  dim: DxfDimension,
  options: {
    doc?: DxfDocument
    record?: DxfRecord
    layer?: string
    style?: DxfDimensionStyleResolved
  } = {},
): DxfEntity[] {
  const layer = options.layer ?? (options.record ? String(dxfValue(options.record, 8) ?? '0') : '0')
  const style = options.style ?? resolveDxfDimensionStyle(options.doc, options.record, dim.style)
  const normal = dim.extrusion
  const out: DxfEntity[] = []

  const lineEntity = (a: [number, number, number], b: [number, number, number], color?: number): void => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) <= 1e-12) return
    out.push({
      type: 'LINE',
      layer,
      ...(color !== undefined ? { color } : {}),
      start: fromOcs(a, normal),
      end: fromOcs(b, normal),
    })
  }

  const labelText = formatDxfDimensionText(dim, style)
  // textPosition (group 11) is already stored in OCS.
  const textOcs: [number, number, number] = [dim.textPosition[0], dim.textPosition[1], dim.textPosition[2] ?? 0]
  let defaultTextAngleDeg = dim.textRotation ?? 0

  switch (dim.kind) {
    case 'linear':
    case 'aligned': {
      const p1 = toOcs(dim.first, normal)
      const p2 = toOcs(dim.second, normal)
      const def = toOcs(dim.definition, normal)
      let angleRad: number
      if (dim.kind === 'aligned') {
        angleRad = Math.atan2(p2[1] - p1[1], p2[0] - p1[0])
      } else {
        angleRad = ((dim.rotation ?? 0) * Math.PI) / 180
      }
      const dx = Math.cos(angleRad)
      const dy = Math.sin(angleRad)
      const nx = -dy
      const ny = dx

      // Project p1 and p2 onto the dimension line passing through `def` along (dx, dy).
      const d1Along = (p1[0] - def[0]) * dx + (p1[1] - def[1]) * dy
      const d2Along = (p2[0] - def[0]) * dx + (p2[1] - def[1]) * dy
      const q1: [number, number, number] = [def[0] + d1Along * dx, def[1] + d1Along * dy, def[2]]
      const q2: [number, number, number] = [def[0] + d2Along * dx, def[1] + d2Along * dy, def[2]]

      const emitExt = (src: [number, number, number], dst: [number, number, number]): void => {
        const vx = dst[0] - src[0]
        const vy = dst[1] - src[1]
        const dist = Math.hypot(vx, vy)
        const ex = dist > 1e-9 ? vx / dist : nx
        const ey = dist > 1e-9 ? vy / dist : ny
        const off = Math.min(style.extOffset, dist * 0.5)
        lineEntity(
          [src[0] + ex * off, src[1] + ey * off, dst[2]],
          [dst[0] + ex * style.extExtend, dst[1] + ey * style.extExtend, dst[2]],
          style.extLineColor,
        )
      }
      if (!style.suppressExt1) emitExt(p1, q1)
      if (!style.suppressExt2) emitExt(p2, q2)

      if (!style.suppressDim1 || !style.suppressDim2) {
        lineEntity(q1, q2, style.dimLineColor)
      }
      const spanX = q2[0] - q1[0]
      const spanY = q2[1] - q1[1]
      const spanLen = Math.hypot(spanX, spanY)
      if (spanLen > 1e-9) {
        const inside = spanLen >= 2.2 * style.arrowSize
        const sign = inside ? 1 : -1
        if (!style.suppressDim1) {
          pushArrow(out, q1, -spanX * sign, -spanY * sign, style.arrowSize, style.tickSize, layer, style.dimLineColor, normal)
        }
        if (!style.suppressDim2) {
          pushArrow(out, q2, spanX * sign, spanY * sign, style.arrowSize, style.tickSize, layer, style.dimLineColor, normal)
        }
      }
      let deg = (angleRad * 180) / Math.PI
      if (deg > 90) deg -= 180
      else if (deg <= -90) deg += 180
      defaultTextAngleDeg = dim.textRotation ?? deg
      break
    }

    case 'radius':
    case 'diameter':
    case 'jogged': {
      const center = toOcs(dim.kind === 'jogged' ? dim.overrideCenter : dim.definition, normal)
      const chord = toOcs(dim.chord, normal)
      const far = dim.kind === 'diameter' ? toOcs(dim.definition, normal) : center
      lineEntity(far, chord, style.dimLineColor)
      pushArrow(
        out,
        chord,
        chord[0] - far[0],
        chord[1] - far[1],
        style.arrowSize,
        style.tickSize,
        layer,
        style.dimLineColor,
        normal,
      )
      if (dim.kind === 'diameter') {
        pushArrow(
          out,
          far,
          far[0] - chord[0],
          far[1] - chord[1],
          style.arrowSize,
          style.tickSize,
          layer,
          style.dimLineColor,
          normal,
        )
      } else if (style.centerMark !== 0) {
        const cm = Math.abs(style.centerMark)
        lineEntity([center[0] - cm, center[1], center[2]], [center[0] + cm, center[1], center[2]], style.extLineColor)
        lineEntity([center[0], center[1] - cm, center[2]], [center[0], center[1] + cm, center[2]], style.extLineColor)
      }
      break
    }

    case 'ordinate': {
      const feat = toOcs(dim.feature, normal)
      const end = toOcs(dim.leaderEnd, normal)
      const knee: [number, number, number] = dim.axis === 'x'
        ? [feat[0], end[1], feat[2]]
        : [end[0], feat[1], feat[2]]
      lineEntity(feat, knee, style.extLineColor)
      lineEntity(knee, end, style.extLineColor)
      break
    }

    case 'angular':
    case 'angular3':
    case 'arc': {
      let cx: number, cy: number, cz: number
      let a1x: number, a1y: number, a2x: number, a2y: number
      let arcRef: [number, number, number]
      if (dim.kind === 'angular') {
        const l1a = toOcs(dim.first, normal), l1b = toOcs(dim.second, normal)
        const l2a = toOcs(dim.other, normal), l2b = toOcs(dim.definition, normal)
        const d1x = l1b[0] - l1a[0], d1y = l1b[1] - l1a[1]
        const d2x = l2b[0] - l2a[0], d2y = l2b[1] - l2a[1]
        const denom = d1x * d2y - d1y * d2x
        if (Math.abs(denom) <= 1e-12) break
        const t = ((l2a[0] - l1a[0]) * d2y - (l2a[1] - l1a[1]) * d2x) / denom
        cx = l1a[0] + t * d1x
        cy = l1a[1] + t * d1y
        cz = l1a[2]
        a1x = l1b[0]; a1y = l1b[1]
        a2x = l2b[0]; a2y = l2b[1]
        arcRef = toOcs(dim.arcPoint, normal)
      } else {
        const c = toOcs(dim.center, normal)
        const p1 = toOcs(dim.first, normal)
        const p2 = toOcs(dim.second, normal)
        cx = c[0]; cy = c[1]; cz = c[2]
        a1x = p1[0]; a1y = p1[1]
        a2x = p2[0]; a2y = p2[1]
        arcRef = toOcs(dim.kind === 'angular3' && dim.arcPoint ? dim.arcPoint : dim.definition, normal)
      }
      const radius = Math.hypot(arcRef[0] - cx, arcRef[1] - cy)
      if (radius > 1e-9) {
        let th1 = (Math.atan2(a1y - cy, a1x - cx) * 180) / Math.PI
        let th2 = (Math.atan2(a2y - cy, a2x - cx) * 180) / Math.PI
        let thRef = (Math.atan2(arcRef[1] - cy, arcRef[0] - cx) * 180) / Math.PI
        if (th1 < 0) th1 += 360
        if (th2 < 0) th2 += 360
        if (thRef < 0) thRef += 360
        const ccwSpan = (th2 - th1 + 360) % 360
        const refSpan = (thRef - th1 + 360) % 360
        const startAngle = refSpan <= ccwSpan ? th1 : th2
        const endAngle = refSpan <= ccwSpan ? th2 : th1
        out.push({
          type: 'ARC',
          layer,
          ...(style.dimLineColor !== undefined ? { color: style.dimLineColor } : {}),
          ...(normal ? { extrusion: normal } : {}),
          center: [cx, cy, cz],
          radius,
          startAngle,
          endAngle,
        })
        const sRad = (startAngle * Math.PI) / 180
        const eRad = (endAngle * Math.PI) / 180
        const tip1: [number, number, number] = [cx + radius * Math.cos(sRad), cy + radius * Math.sin(sRad), cz]
        const tip2: [number, number, number] = [cx + radius * Math.cos(eRad), cy + radius * Math.sin(eRad), cz]
        pushArrow(out, tip1, Math.sin(sRad), -Math.cos(sRad), style.arrowSize, style.tickSize, layer, style.dimLineColor, normal)
        pushArrow(out, tip2, -Math.sin(eRad), Math.cos(eRad), style.arrowSize, style.tickSize, layer, style.dimLineColor, normal)
        if (!style.suppressExt1) lineEntity([a1x, a1y, cz], tip1, style.extLineColor)
        if (!style.suppressExt2) lineEntity([a2x, a2y, cz], tip2, style.extLineColor)
      }
      break
    }
  }

  if (labelText) {
    out.push({
      type: 'MTEXT',
      layer,
      ...(style.textColor !== undefined ? { color: style.textColor } : {}),
      ...(normal ? { extrusion: normal } : {}),
      text: labelText,
      position: fromOcs(textOcs, normal),
      height: style.textHeight,
      attachment: dim.attachment ?? 5,
      rotation: (defaultTextAngleDeg * Math.PI) / 180,
    })
  }
  return out
}
