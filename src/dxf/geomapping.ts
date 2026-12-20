import type { DxfGeoData, DxfGeoMesh } from './geodata.js'
import type { DxfPoint } from './entities.js'
import type { DxfPoint3 } from './primitivegeometry.js'
import type { DxfXY } from './hatch.js'
import { positive } from './fields.js'

export interface DxfLocalGridOptions {
  inverse?: boolean
  /** Meters per horizontal and vertical reference unit. Both default to one. */
  referenceUnits?: DxfXY
  /** Evaluated grid factor for methods 3 and 4. */
  gridFactor?: number
}

/** Transform a local WCS point to a projected east/north grid or invert that step. */
export function dxfLocalGridPoint(data: DxfGeoData, p: DxfPoint, options: DxfLocalGridOptions = {}): DxfPoint3 {
  if (data.version === 1 || data.coordinateType !== 1) throw new RangeError('Expected DXF local grid coordinates')
  if (data.up[0] !== 0 || data.up[1] !== 0 || !((data.up[2] ?? 0) > 0)) throw new RangeError('Expected DXF positive Z up')
  const length = positive(Math.hypot(...data.north)), nx = data.north[0] / length, ny = data.north[1] / length
  const units = options.referenceUnits ?? [1, 1]
  let scale = positive(data.horizontalScale) / positive(units[0])
  const zScale = positive(data.verticalScale) / positive(units[1])
  if (data.method === 2) scale *= positive(data.userScale)
  if (data.method === 3 || data.method === 4) {
    if (options.gridFactor === undefined) throw new RangeError('Missing DXF grid factor')
    scale *= positive(options.gridFactor)
  }
  if (data.seaLevelCorrection) {
    const radius = positive(data.projectionRadius)
    scale *= radius / positive(radius + data.seaLevelElevation)
  }
  positive(scale)
  positive(zScale)
  const from = options.inverse ? data.reference : data.design, to = options.inverse ? data.design : data.reference
  const x = p[0] - from[0], y = p[1] - from[1], z = (p[2] ?? 0) - (from[2] ?? 0)
  const result: DxfPoint3 = options.inverse ?
    [to[0] + (ny * x + nx * y) / scale, to[1] + (ny * y - nx * x) / scale, (to[2] ?? 0) + z / zScale] :
    [to[0] + scale * (ny * x - nx * y), to[1] + scale * (nx * x + ny * y), (to[2] ?? 0) + z * zScale]
  if (!result.every(Number.isFinite)) throw new RangeError('Invalid DXF local coordinate')
  return result
}

function area(a: DxfXY, b: DxfXY, p: DxfXY) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
}

/** Interpolate in an explicitly triangulated mesh. No extrapolation beyond its faces. */
export function dxfGeoMeshPoint(mesh: DxfGeoMesh, p: DxfXY, inverse = false): DxfXY | undefined {
  const from = inverse ? 'target' : 'source', to = inverse ? 'source' : 'target'
  if (!p.every(Number.isFinite)) throw new RangeError('Invalid DXF geographic query point')
  let result: DxfXY | undefined
  for (const [i, j, k] of mesh.faces) {
    const a = mesh.points[i], b = mesh.points[j], c = mesh.points[k]
    if (!a || !b || !c) throw new RangeError('Missing DXF geographic face vertex')
    const x = a[from], y = b[from], z = c[from]
    const det = area(x, y, z)
    if (!det || !Number.isFinite(det)) throw new RangeError('Degenerate DXF geographic face')
    const u = area(y, z, p) / det, v = area(z, x, p) / det, w = area(x, y, p) / det
    if (Math.min(u, v, w) < -8 * Number.EPSILON) continue
    const next: DxfXY = [a[to][0] * u + b[to][0] * v + c[to][0] * w, a[to][1] * u + b[to][1] * v + c[to][1] * w]
    if (!next.every(Number.isFinite)) throw new RangeError('Invalid DXF geographic mapping')
    if (result && next.some((n, axis) => Math.abs(n - result![axis]!) > 64 * Number.EPSILON * Math.max(1, Math.abs(a[to][axis]!), Math.abs(b[to][axis]!), Math.abs(c[to][axis]!)))) {
      throw new RangeError('Ambiguous DXF geographic mapping')
    }
    result = next
  }
  return result
}
