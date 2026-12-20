import type { DxfHatch, DxfHatchEdge, DxfHatchPath, DxfPatternLine, DxfXY } from './hatch.js'
import { dxfBulgePoint } from './polylines.js'
import { dxfEvaluateSpline, type DxfSpline } from './splines.js'

export interface DxfRing2D {
  points: [number, number][]
  flags: number
  area: number
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function sampleBulge(p0: DxfXY, p1: DxfXY, bulge: number, out: [number, number][]): void {
  if (!bulge || (p0[0] === p1[0] && p0[1] === p1[1])) {
    out.push([p1[0], p1[1]])
    return
  }
  const sweep = Math.abs(4 * Math.atan(bulge))
  const steps = Math.max(4, Math.min(64, Math.ceil((sweep / (Math.PI / 12)))))
  for (let i = 1; i <= steps; i++) {
    out.push(dxfBulgePoint(p0, p1, bulge, i / steps))
  }
}

function sampleArcEdge(edge: Extract<DxfHatchEdge, { kind: 'arc' }>, out: [number, number][]): void {
  let start = (edge.startAngle * Math.PI) / 180
  let end = (edge.endAngle * Math.PI) / 180
  let span: number
  if (edge.ccw) {
    span = end - start
    if (span <= 1e-9) span += 2 * Math.PI
  } else {
    // When ccw is false, DXF hatch arc angles are measured counter-clockwise from 360 - angle or clockwise sweep.
    // Standard DXF hatch arc edge: angles are in degrees; when ccw=0, angles run clockwise (negated or decreasing).
    start = (-edge.startAngle * Math.PI) / 180
    end = (-edge.endAngle * Math.PI) / 180
    span = end - start
    if (span >= -1e-9) span -= 2 * Math.PI
  }
  const steps = Math.max(6, Math.min(96, Math.ceil(Math.abs(span) / (Math.PI / 16))))
  for (let i = 0; i <= steps; i++) {
    const a = start + (span * i) / steps
    const pt: [number, number] = [
      edge.center[0] + edge.radius * Math.cos(a),
      edge.center[1] + edge.radius * Math.sin(a),
    ]
    if (i === 0 && out.length > 0) {
      const prev = out[out.length - 1]!
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) <= 1e-6) continue
    }
    out.push(pt)
  }
}

function sampleEllipseEdge(edge: Extract<DxfHatchEdge, { kind: 'ellipse' }>, out: [number, number][]): void {
  const mx = edge.majorAxis[0], my = edge.majorAxis[1]
  const nx = -my * edge.ratio, ny = mx * edge.ratio
  // DXF hatch ellipse angles are eccentric parameters in degrees.
  let start = (edge.startAngle * Math.PI) / 180
  let end = (edge.endAngle * Math.PI) / 180
  let span: number
  if (edge.ccw) {
    span = end - start
    if (span <= 1e-9) span += 2 * Math.PI
  } else {
    start = -start
    end = -end
    span = end - start
    if (span >= -1e-9) span -= 2 * Math.PI
  }
  const steps = Math.max(8, Math.min(96, Math.ceil(Math.abs(span) / (Math.PI / 16))))
  for (let i = 0; i <= steps; i++) {
    const t = start + (span * i) / steps
    const c = Math.cos(t), s = Math.sin(t)
    const pt: [number, number] = [
      edge.center[0] + mx * c + nx * s,
      edge.center[1] + my * c + ny * s,
    ]
    if (i === 0 && out.length > 0) {
      const prev = out[out.length - 1]!
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) <= 1e-6) continue
    }
    out.push(pt)
  }
}

function sampleSplineEdge(edge: Extract<DxfHatchEdge, { kind: 'spline' }>, out: [number, number][]): void {
  const spline: DxfSpline = {
    type: 'SPLINE',
    degree: edge.degree,
    knots: edge.controls.length > 0 ? edge.knots : [],
    controlPoints: edge.controls.map(p => [p[0], p[1], 0] as const),
    ...(edge.weights ? { weights: edge.weights } : {}),
    ...(edge.fit ? { fitPoints: edge.fit.map(p => [p[0], p[1], 0] as const) } : {}),
    ...(edge.startTangent ? { startTangent: [edge.startTangent[0], edge.startTangent[1], 0] } : {}),
    ...(edge.endTangent ? { endTangent: [edge.endTangent[0], edge.endTangent[1], 0] } : {}),
    ...(edge.periodic !== undefined ? { periodic: edge.periodic } : {}),
    ...(edge.rational !== undefined ? { rational: edge.rational } : {}),
  }
  const pts = dxfEvaluateSpline(spline, 12)
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!
    if (i === 0 && out.length > 0) {
      const prev = out[out.length - 1]!
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) <= 1e-6) continue
    }
    out.push([p[0], p[1]])
  }
}

function signedArea(pts: readonly [number, number][]): number {
  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return sum * 0.5
}

/** Sample every boundary path of a HATCH or MPOLYGON into closed 2D rings in the entity's OCS XY plane. */
export function sampleDxfHatchRings(hatch: DxfHatch): DxfRing2D[] {
  const rings: DxfRing2D[] = []
  const ox = hatch.type === 'MPOLYGON' && hatch.offset ? hatch.offset[0] : 0
  const oy = hatch.type === 'MPOLYGON' && hatch.offset ? hatch.offset[1] : 0

  for (const path of hatch.paths) {
    const pts: [number, number][] = []
    if ('vertices' in path) {
      const verts = path.vertices
      if (verts.length < 2) continue
      pts.push([verts[0]!.x + ox, verts[0]!.y + oy])
      for (let i = 0; i < verts.length - 1; i++) {
        const a = verts[i]!, b = verts[i + 1]!
        sampleBulge([a.x + ox, a.y + oy], [b.x + ox, b.y + oy], a.bulge ?? 0, pts)
      }
      if (path.closed !== false) {
        const last = verts[verts.length - 1]!, first = verts[0]!
        sampleBulge([last.x + ox, last.y + oy], [first.x + ox, first.y + oy], last.bulge ?? 0, pts)
      }
    } else {
      for (const edge of path.edges) {
        if (edge.kind === 'line') {
          const s: [number, number] = [edge.start[0] + ox, edge.start[1] + oy]
          const e: [number, number] = [edge.end[0] + ox, edge.end[1] + oy]
          if (pts.length === 0 || Math.hypot(s[0] - pts[pts.length - 1]![0], s[1] - pts[pts.length - 1]![1]) > 1e-6) {
            pts.push(s)
          }
          pts.push(e)
        } else if (edge.kind === 'arc') {
          sampleArcEdge(
            ox || oy ? { ...edge, center: [edge.center[0] + ox, edge.center[1] + oy] } : edge,
            pts,
          )
        } else if (edge.kind === 'ellipse') {
          sampleEllipseEdge(
            ox || oy ? { ...edge, center: [edge.center[0] + ox, edge.center[1] + oy] } : edge,
            pts,
          )
        } else {
          const before = pts.length
          sampleSplineEdge(edge, pts)
          if (ox || oy) {
            for (let i = before; i < pts.length; i++) {
              pts[i]![0] += ox
              pts[i]![1] += oy
            }
          }
        }
      }
    }

    if (pts.length > 2) {
      const first = pts[0]!, last = pts[pts.length - 1]!
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-7) pts.pop()
    }
    if (pts.length < 3) continue
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!
      if (p[0] < minX) minX = p[0]
      if (p[1] < minY) minY = p[1]
      if (p[0] > maxX) maxX = p[0]
      if (p[1] > maxY) maxY = p[1]
    }
    rings.push({
      points: pts,
      flags: path.flags ?? 0,
      area: Math.abs(signedArea(pts)),
      minX,
      minY,
      maxX,
      maxY,
    })
  }
  return rings
}

function pointInRing(x: number, y: number, pts: readonly [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i]![0], yi = pts[i]![1]
    const xj = pts[j]![0], yj = pts[j]![1]
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
      inside = !inside
    }
  }
  return inside
}

/**
 * Filter rings according to DXF hatch island detection style (group 75):
 * 0 = Normal (odd/even parity across all loops),
 * 1 = Outer (outer boundaries and their immediate first inner hole level only),
 * 2 = Ignore (outermost boundaries only; inner islands are ignored).
 */
export function selectActiveDxfHatchRings(rings: readonly DxfRing2D[], style = 0): DxfRing2D[] {
  if (style === 0 || rings.length <= 1) return rings.slice()
  const depths = new Int32Array(rings.length)
  for (let i = 0; i < rings.length; i++) {
    const ri = rings[i]!
    const probe = ri.points[0]!
    let depth = 0
    for (let j = 0; j < rings.length; j++) {
      if (i === j) continue
      const rj = rings[j]!
      if (rj.area <= ri.area) continue
      if (probe[0] < rj.minX || probe[0] > rj.maxX || probe[1] < rj.minY || probe[1] > rj.maxY) continue
      if (pointInRing(probe[0], probe[1], rj.points)) depth++
    }
    depths[i] = depth
  }
  if (style === 2) {
    return rings.filter((_, i) => depths[i] === 0)
  }
  // style === 1: outer (depth 0) + first hole (depth 1)
  return rings.filter((_, i) => depths[i]! <= 1)
}

function emitLinePatternFamily(
  rings: readonly DxfRing2D[],
  line: DxfPatternLine,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  maxLinesPerFamily: number,
  out: [number, number, number, number][],
): void {
  // Note: In stored DXF HATCH records, AutoCAD already bakes pattern.angle and pattern.scale
  // into each pattern line's angle (53), base (43,44), offset (45,46), and dashes (49).
  // For programmatic patterns where offset/dashes are already in drawing units, we use them directly.
  const theta = (line.angle * Math.PI) / 180
  const dx = Math.cos(theta)
  const dy = Math.sin(theta)
  // Unit normal perpendicular to line direction: (-dy, dx)
  const nx = -dy
  const ny = dx

  // Perpendicular spacing between adjacent parallel lines is |offset . n|
  const perpStepRaw = line.offset[0] * nx + line.offset[1] * ny
  const alongShiftRaw = line.offset[0] * dx + line.offset[1] * dy
  const sign = perpStepRaw < 0 ? -1 : 1
  const perpStep = Math.abs(perpStepRaw)
  if (!(perpStep > 1e-9 && Number.isFinite(perpStep))) return

  const basePerp = line.base[0] * nx + line.base[1] * ny
  const baseAlong = line.base[0] * dx + line.base[1] * dy

  // Project bounding box corners onto normal n to determine scanline index range [kMin, kMax].
  const corners: readonly [number, number][] = [
    [minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY],
  ]
  let pMin = Infinity, pMax = -Infinity
  for (let i = 0; i < 4; i++) {
    const c = corners[i]!
    const p = c[0] * nx + c[1] * ny
    if (p < pMin) pMin = p
    if (p > pMax) pMax = p
  }

  let effectiveStep = perpStep
  let alongShift = alongShiftRaw * sign
  const rawCount = Math.ceil((pMax - pMin) / effectiveStep)
  if (rawCount > maxLinesPerFamily) {
    const decimate = Math.ceil(rawCount / maxLinesPerFamily)
    effectiveStep *= decimate
    alongShift *= decimate
  }

  const kMin = Math.floor((pMin - basePerp) / effectiveStep)
  const kMax = Math.ceil((pMax - basePerp) / effectiveStep)

  let period = 0
  for (let i = 0; i < line.dashes.length; i++) period += Math.abs(line.dashes[i]!)
  const hasDashes = line.dashes.length > 0 && period > 1e-9

  const intersections: number[] = []

  for (let k = kMin; k <= kMax; k++) {
    const cPerp = basePerp + k * effectiveStep
    // Origin on scanline k: base shifted by k increments
    const lineAlongOrigin = baseAlong + k * alongShift
    intersections.length = 0

    for (let r = 0; r < rings.length; r++) {
      const pts = rings[r]!.points
      const n = pts.length
      for (let i = 0; i < n; i++) {
        const a = pts[i]!, b = pts[(i + 1) % n]!
        const pa = a[0] * nx + a[1] * ny - cPerp
        const pb = b[0] * nx + b[1] * ny - cPerp
        // Strict half-open crossing test avoids double-counting shared vertices.
        if ((pa <= 0 && pb > 0) || (pb <= 0 && pa > 0)) {
          const frac = pa / (pa - pb)
          const ix = a[0] + frac * (b[0] - a[0])
          const iy = a[1] + frac * (b[1] - a[1])
          intersections.push(ix * dx + iy * dy)
        }
      }
    }

    if (intersections.length < 2) continue
    intersections.sort((a, b) => a - b)

    for (let idx = 0; idx + 1 < intersections.length; idx += 2) {
      const t0 = intersections[idx]!
      const t1 = intersections[idx + 1]!
      if (t1 - t0 <= 1e-9) continue

      if (!hasDashes) {
        out.push([
          cPerp * nx + t0 * dx,
          cPerp * ny + t0 * dy,
          cPerp * nx + t1 * dx,
          cPerp * ny + t1 * dy,
        ])
        continue
      }

      // Slice [t0, t1] into dashes anchored at lineAlongOrigin with period `period`.
      const cycleStart = lineAlongOrigin + Math.floor((t0 - lineAlongOrigin) / period) * period
      let cursor = cycleStart
      let guard = 0
      while (cursor < t1 && guard++ < 4096) {
        for (let di = 0; di < line.dashes.length && cursor < t1; di++) {
          const d = line.dashes[di]!
          const len = Math.abs(d)
          const segStart = cursor
          const segEnd = cursor + len
          cursor = segEnd
          if (d > 0) {
            const a = Math.max(t0, segStart)
            const b = Math.min(t1, segEnd)
            if (b > a + 1e-9) {
              out.push([
                cPerp * nx + a * dx,
                cPerp * ny + a * dy,
                cPerp * nx + b * dx,
                cPerp * ny + b * dy,
              ])
            }
          } else if (d === 0) {
            if (segStart >= t0 && segStart <= t1) {
              const dotHalf = Math.min(period * 0.01, 0.05)
              out.push([
                cPerp * nx + (segStart - dotHalf) * dx,
                cPerp * ny + (segStart - dotHalf) * dy,
                cPerp * nx + (segStart + dotHalf) * dx,
                cPerp * ny + (segStart + dotHalf) * dy,
              ])
            }
          }
        }
        if (period <= 1e-9) break
      }
    }
  }
}

/**
 * Generate clipped 2D hatch pattern segments [x1, y1, x2, y2] in OCS coordinates
 * for non-solid DXF HATCH / MPOLYGON entities.
 */
export function generateDxfHatchPatternSegments(
  hatch: DxfHatch,
  activeRings: readonly DxfRing2D[],
  maxLinesPerFamily = 600,
): [number, number, number, number][] {
  if (!hatch.pattern || activeRings.length === 0) return []
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < activeRings.length; i++) {
    const r = activeRings[i]!
    if (r.minX < minX) minX = r.minX
    if (r.minY < minY) minY = r.minY
    if (r.maxX > maxX) maxX = r.maxX
    if (r.maxY > maxY) maxY = r.maxY
  }
  if (!Number.isFinite(minX) || maxX < minX || maxY < minY) return []

  const segments: [number, number, number, number][] = []
  const lines = hatch.pattern.lines
  if (lines.length > 0) {
    for (let i = 0; i < lines.length; i++) {
      emitLinePatternFamily(activeRings, lines[i]!, minX, minY, maxX, maxY, maxLinesPerFamily, segments)
    }
  } else if (hatch.name && hatch.name.toUpperCase() !== 'SOLID') {
    // Synthesize standard 45-degree hatch (e.g. ANSI31) when a named pattern omits inline lines.
    const step = Math.max(1e-3, 3.175 * (hatch.pattern.scale || 1))
    const angle = 45 + (hatch.pattern.angle || 0)
    const rad = (angle * Math.PI) / 180
    const synthetic: DxfPatternLine = {
      angle,
      base: [0, 0],
      offset: [-Math.sin(rad) * step, Math.cos(rad) * step],
      dashes: [],
    }
    emitLinePatternFamily(activeRings, synthetic, minX, minY, maxX, maxY, maxLinesPerFamily, segments)
    if (hatch.pattern.double) {
      const rad2 = ((angle + 90) * Math.PI) / 180
      emitLinePatternFamily(
        activeRings,
        { angle: angle + 90, base: [0, 0], offset: [-Math.sin(rad2) * step, Math.cos(rad2) * step], dashes: [] },
        minX, minY, maxX, maxY, maxLinesPerFamily, segments,
      )
    }
  }
  return segments
}
