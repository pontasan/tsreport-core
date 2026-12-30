import { PathCommand } from '../types/index.js'
import { buildSvgPathD } from '../svg/svg-path-builder.js'

export type PathAnchor = {
  x: number,
  y: number,
  inX: number,
  inY: number,
  outX: number,
  outY: number,
  handleMode: 'symmetric' | 'independent'
}

export type PathSubpath = {
  anchors: PathAnchor[],
  closed: boolean
}

export function createCornerAnchor(x: number, y: number): PathAnchor {
  return { x, y, inX: x, inY: y, outX: x, outY: y, handleMode: 'independent' }
}

export function createRectanglePath(width: number, height: number): PathSubpath[] {
  return [{
    closed: true,
    anchors: [
      createCornerAnchor(0, 0),
      createCornerAnchor(width, 0),
      createCornerAnchor(width, height),
      createCornerAnchor(0, height),
    ],
  }]
}

export function buildRenderPathArrays(subpaths: PathSubpath[]): { commands: Uint8Array, coords: Float32Array } {
  const commands: number[] = []
  const coords: number[] = []
  for (let si = 0; si < subpaths.length; si++) {
    const subpath = subpaths[si]!
    if (subpath.anchors.length === 0) continue
    const first = subpath.anchors[0]!
    commands.push(PathCommand.MoveTo)
    coords.push(first.x, first.y)
    const segmentCount = subpath.closed ? subpath.anchors.length : subpath.anchors.length - 1
    for (let i = 0; i < segmentCount; i++) {
      const a = subpath.anchors[i]!
      const b = subpath.anchors[(i + 1) % subpath.anchors.length]!
      if (a.outX !== a.x || a.outY !== a.y || b.inX !== b.x || b.inY !== b.y) {
        commands.push(PathCommand.CubicTo)
        coords.push(a.outX, a.outY, b.inX, b.inY, b.x, b.y)
      } else {
        commands.push(PathCommand.LineTo)
        coords.push(b.x, b.y)
      }
    }
    if (subpath.closed) commands.push(PathCommand.Close)
  }
  return { commands: new Uint8Array(commands), coords: new Float32Array(coords) }
}

export function buildPathD(subpaths: PathSubpath[]): string {
  const arrays = buildRenderPathArrays(subpaths)
  return buildSvgPathD(arrays.commands, arrays.coords)
}

export function pathArraysToSubpaths(commands: Uint8Array, coords: Float32Array): PathSubpath[] {
  const subpaths: PathSubpath[] = []
  let current: PathSubpath | null = null
  let coordIndex = 0
  function pushCurrent(): void {
    if (current !== null && current.anchors.length > 0) subpaths.push(current)
    current = null
  }
  for (let i = 0; i < commands.length; i++) {
    const command = commands[i]
    if (command === PathCommand.MoveTo) {
      pushCurrent()
      const x = coords[coordIndex++]!
      const y = coords[coordIndex++]!
      current = { closed: false, anchors: [createCornerAnchor(x, y)] }
    } else if (command === PathCommand.LineTo) {
      if (current === null) throw new Error('Path geometry error: LineTo before MoveTo')
      current.anchors.push(createCornerAnchor(coords[coordIndex++]!, coords[coordIndex++]!))
    } else if (command === PathCommand.CubicTo) {
      if (current === null || current.anchors.length === 0) throw new Error('Path geometry error: CubicTo before MoveTo')
      const x1 = coords[coordIndex++]!
      const y1 = coords[coordIndex++]!
      const x2 = coords[coordIndex++]!
      const y2 = coords[coordIndex++]!
      const x = coords[coordIndex++]!
      const y = coords[coordIndex++]!
      const previous = current.anchors[current.anchors.length - 1]!
      previous.outX = x1
      previous.outY = y1
      current.anchors.push({ x, y, inX: x2, inY: y2, outX: x, outY: y, handleMode: 'independent' })
    } else if (command === PathCommand.Close) {
      if (current !== null) current.closed = true
    } else {
      throw new Error(`Unknown path command: ${command}`)
    }
  }
  if (coordIndex !== coords.length) throw new Error('Path coordinate count does not match commands')
  pushCurrent()
  return subpaths
}
