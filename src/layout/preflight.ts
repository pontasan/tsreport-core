import type { RenderDocument, RenderNode, RenderText } from '../types/render.js'
import type { FontMap } from './engine.js'

export type LayoutIssueCode =
  | 'missing-value'
  | 'missing-image'
  | 'outside-page'
  | 'clipped'
  | 'overlap'
  | 'missing-glyph'
  | 'small-text'
  | 'text-overflow'
  | 'empty-page'
  | 'unmeasured'
  | 'content-mismatch'

export interface LayoutIssue {
  code: LayoutIssueCode
  page: number
  path: string
  item?: number
  listing?: string
  otherPath?: string
  text?: string
}

export interface PreflightPlacement {
  x: number
  y: number
  width: number
  height: number
  item: number
  listing?: string
}

export interface PreflightOptions {
  placements?: readonly (readonly PreflightPlacement[])[]
  fontMap?: FontMap
  minFontSize?: number
  /** Expected concatenated text per page, in render order. */
  expectedText?: readonly string[]
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
interface Located extends Box {
  path: string
  text?: string
}
type Matrix = [number, number, number, number, number, number]

function bounds(m: Matrix, x: number, y: number, w: number, h: number): Box {
  const [a, b, c, d, e, f] = m
  const u = a * x + c * y + e,
    v = b * x + d * y + f
  return {
    left: u + Math.min(0, a * w) + Math.min(0, c * h),
    top: v + Math.min(0, b * w) + Math.min(0, d * h),
    right: u + Math.max(0, a * w) + Math.max(0, c * h),
    bottom: v + Math.max(0, b * w) + Math.max(0, d * h),
  }
}

function multiply(m: Matrix, n: Matrix): Matrix {
  const [a, b, c, d, e, f] = m,
    [p, q, r, s, t, u] = n
  return [a * p + c * q, b * p + d * q, a * r + c * s, b * r + d * s, a * t + c * u + e, b * t + d * u + f]
}

const epsilon = 1e-6
function escapes(box: Box, area: Box): boolean {
  return (
    box.left < area.left - epsilon ||
    box.right > area.right + epsilon ||
    box.top < area.top - epsilon ||
    box.bottom > area.bottom + epsilon
  )
}

function byTop(a: Located, b: Located): number {
  return a.top - b.top || a.left - b.left
}

class PageCheck {
  painted = false
  boxes: Located[] = []
  truncated: Located[] = []
  content: string[] = []
  constructor(
    private page: number,
    private area: Box,
    private options: PreflightOptions,
    private issues: LayoutIssue[],
    private images: RenderDocument['images'],
  ) {}

  text(node: RenderText, path: string, matrix: Matrix): Box {
    const vertical = node.writingMode === 'vertical-rl' || node.writingMode === 'vertical-lr'
    const measurer = this.options.fontMap?.get(node.fontId)
    const run = node.glyphRun
    let length = 0
    if (run) {
      if (run.glyphIds.includes(0))
        this.issues.push({ code: 'missing-glyph', page: this.page, path, text: node.text })
      for (const a of run.advances) length += a
    } else if (measurer) {
      const result = measurer.measureShaped(node.text, node.fontSize, vertical)
      for (const a of result.advances) length += (a + (node.letterSpacing ?? 0)) * (node.horizontalScale ?? 1)
      if (result.shaped.some((g) => g.glyphId === 0))
        this.issues.push({ code: 'missing-glyph', page: this.page, path, text: node.text })
    } else {
      this.issues.push({ code: 'unmeasured', page: this.page, path, text: node.text })
      length = node.width ?? 0
    }
    const slack = (node.width ?? length) - length
    if (vertical ? node.inlineHeight !== undefined && length > node.inlineHeight + epsilon : slack < -epsilon)
      this.issues.push({ code: 'text-overflow', page: this.page, path, text: node.text })
    const offset = node.hAlign === 'center' ? slack / 2 : node.hAlign === 'right' ? slack : 0
    if (node.fontSize < (this.options.minFontSize ?? 0))
      this.issues.push({ code: 'small-text', page: this.page, path, text: node.text })
    this.content.push(node.actualText ?? node.text)
    // Punctuation can intentionally share advance space. Compare the placed
    // glyph ink, using the same baseline and vertical origins as the backends.
    if (run && measurer && !run.rotations?.includes(90) && !run.outlineOverrides) {
      const font = measurer.font
      const scale = node.fontSize / font.metrics.unitsPerEm
      const baseline = node.y + (node.baselineOffset ?? measurer.getAscent(node.fontSize))
      let x = node.x + offset
      let y = baseline
      let left = Infinity,
        right = -Infinity,
        top = Infinity,
        bottom = -Infinity
      for (let g = 0; g < run.glyphIds.length; g++) {
        const id = run.glyphIds[g]!
        const ink = font.getGlyphBoundingBox(id)
        const sx = scale * (run.xScales?.[g] ?? 1) * (node.horizontalScale ?? 1)
        const sy = scale * (run.yScales?.[g] ?? 1)
        const u = x + run.xOffsets[g]! + (vertical ? (node.fontSize - font.getAdvanceWidth(id) * scale) / 2 : 0)
        const v =
          y -
          run.yOffsets[g]! +
          (vertical ? font.getVerticalOrigin(id) * scale - measurer.getAscent(node.fontSize) : 0)
        if (ink.xMax > ink.xMin && ink.yMax > ink.yMin) {
          left = Math.min(left, u + ink.xMin * sx)
          right = Math.max(right, u + ink.xMax * sx)
          top = Math.min(top, v - ink.yMax * sy)
          bottom = Math.max(bottom, v - ink.yMin * sy)
        }
        if (vertical) y += run.advances[g]!
        else x += run.advances[g]!
      }
      if (right > left) return bounds(matrix, left, top, right - left, bottom - top)
    }
    return vertical
      ? bounds(matrix, node.x, node.y, node.fontSize, length)
      : bounds(matrix, node.x + offset, node.y, length, node.fontSize)
  }

  visit(nodes: RenderNode[], parent: string, matrix: Matrix, clip?: Box): void {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]!
      const path = parent + '/' + i
      if (n.type === 'group') {
        let local = multiply(matrix, [1, 0, 0, 1, n.x, n.y])
        if (n.affineTransform) local = multiply(local, n.affineTransform)
        if (n.rotation) {
          const a = (n.rotation * Math.PI) / 180,
            c = Math.cos(a),
            s = Math.sin(a)
          const x = n.rotationOriginX ?? 0,
            y = n.rotationOriginY ?? 0
          local = multiply(local, [c, s, -s, c, x - c * x + s * y, y - s * x - c * y])
        }
        if (n.textTruncated) {
          const first = n.children.find(child => child.type === 'text')
          this.issues.push({ code: 'text-overflow', page: this.page, path, text: first?.text })
          this.truncated.push({ ...bounds(local, 0, 0, n.width, n.height), path })
        }
        let limit = clip
        if (n.clip) {
          const box = bounds(local, 0, 0, n.width, n.height)
          limit = clip
            ? {
                left: Math.max(clip.left, box.left),
                right: Math.min(clip.right, box.right),
                top: Math.max(clip.top, box.top),
                bottom: Math.min(clip.bottom, box.bottom),
              }
            : box
        }
        this.visit(n.children, path, local, limit)
        continue
      }
      this.painted = true
      if (n.type !== 'text' && n.type !== 'image' && n.type !== 'svg' && n.type !== 'formField') continue
      const box = n.type === 'text' ? this.text(n, path, matrix) : bounds(matrix, n.x, n.y, n.width, n.height)
      if (n.type === 'image' && !n.pdfSourceImage && !n.pdfCmykJpeg &&
          (!this.images || !Object.prototype.hasOwnProperty.call(this.images, n.imageId) || !this.images[n.imageId]?.length))
        this.issues.push({ code: 'missing-image', page: this.page, path, text: n.imageId })
      const text = n.type === 'text' ? n.text : undefined
      if (escapes(box, this.area)) this.issues.push({ code: 'outside-page', page: this.page, path, text })
      if (clip && escapes(box, clip)) this.issues.push({ code: 'clipped', page: this.page, path, text })
      this.boxes.push({ ...box, path, text })
    }
  }

  finish(): void {
    if (!this.painted) this.issues.push({ code: 'empty-page', page: this.page, path: '' })
    this.boxes.sort(byTop)
    const active: Located[] = []
    for (const box of this.boxes) {
      let count = 0
      for (const other of active) {
        if (other.bottom <= box.top + epsilon) continue
        active[count++] = other
        if (other.right > box.left + epsilon && box.right > other.left + epsilon) {
          this.issues.push({
            code: 'overlap',
            page: this.page,
            path: box.path,
            otherPath: other.path,
            text: box.text,
          })
        }
      }
      active.length = count
      active.push(box)
    }
  }
}

/** Inspect the final placement without changing the render tree. Page numbers are one-based. */
export function preflight(document: RenderDocument, options: PreflightOptions = {}): LayoutIssue[] {
  const issues: LayoutIssue[] = []
  const expected = options.expectedText
  for (let i = 0; i < document.pages.length; i++) {
    const page = document.pages[i]!
    const check = new PageCheck(i + 1, { left: 0, top: 0, right: page.width, bottom: page.height }, options, issues, document.images)
    const first = issues.length
    check.visit(page.children, '', [1, 0, 0, 1, 0, 0])
    check.finish()
    const placements = options.placements?.[i]
    if (placements?.length) {
      const boxes = new Map(check.boxes.map(box => [box.path, box]))
      for (const box of check.truncated) boxes.set(box.path, box)
      for (let j = first; j < issues.length; j++) {
        const issue = issues[j]!
        const box = boxes.get(issue.path)
        if (!box) continue
        let best = 0
        let match: typeof placements[number] | undefined
        for (const p of placements) {
          const area = Math.max(0, Math.min(box.right, p.x + p.width) - Math.max(box.left, p.x)) *
            Math.max(0, Math.min(box.bottom, p.y + p.height) - Math.max(box.top, p.y))
          if (area > best) { best = area; match = p }
          else if (area === best) match = undefined
        }
        if (match) {
          issue.item = match.item
          if (match.listing !== undefined) issue.listing = match.listing
        }
      }
    }
    if (expected && expected[i] !== check.content.join(''))
      issues.push({ code: 'content-mismatch', page: i + 1, path: '' })
  }
  if (expected)
    for (let i = document.pages.length; i < expected.length; i++)
      issues.push({ code: 'content-mismatch', page: i + 1, path: '' })
  return issues
}
