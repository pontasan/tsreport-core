import type { RenderDocument, RenderNode } from '../types/render.js'

// Logical sides follow page progression. The physical side already reflects binding.
export function matchesPageSide(page: { number: number; side: 'left' | 'right' },
  before: 'track' | 'frame' | 'page' | 'left' | 'right' | 'recto' | 'verso' | undefined): boolean {
  if (before === 'recto') return page.number % 2 === 1
  if (before === 'verso') return page.number % 2 === 0
  return before !== 'left' && before !== 'right' || page.side === before
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Sheet {
  master: { width: number, height: number }
  items: readonly Box[]
}

/** Both grids and linked frames produce page-local boxes and box-local children. */
export function renderPlacements<P extends Sheet>(pages: readonly P[], renderer: {
  content: (cell: P['items'][number], page: P) => RenderNode[]
  background?: (page: P, count: number) => RenderNode[]
  foreground?: (page: P, count: number) => RenderNode[]
  clip?: boolean
  images?: RenderDocument['images']
}): RenderDocument {
  const doc: RenderDocument = { pages: [] }
  if (renderer.images) doc.images = renderer.images
  for (const page of pages) {
    const { width, height } = page.master
    const children: RenderNode[] = []
    if (renderer.background) for (const node of renderer.background(page, pages.length)) children.push(node)
    for (const cell of page.items) {
      children.push({
        type: 'group', x: cell.x, y: cell.y, width: cell.width, height: cell.height,
        clip: renderer.clip ?? false, children: renderer.content(cell, page),
      })
    }
    if (renderer.foreground) for (const node of renderer.foreground(page, pages.length)) children.push(node)
    doc.pages.push({ width, height, children })
  }
  return doc
}
