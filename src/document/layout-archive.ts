import type { PageSection } from '../layout/composition.js'
import { parseTemplateJson, stringifyTemplateJson } from './json.js'

export type LayoutArchive<Audit> = { version: number; header: unknown; audit: Audit[]; assets: Blob[]; attachments: Blob[] }

// Older readers only translate the origin and would silently resize the
// grid. Use distinct signatures when either far edge is independently set.
export function hasIndependentEdges(offset: PageSection['offset']) {
  return !!offset && [offset, offset.left, offset.right].some(side =>
    side?.endX !== undefined || side?.endY !== undefined)
}

export function packLayoutArchive(version: number, metadata: object, assets: Blob[]): Blob {
  return packLayoutParts(layoutArchiveParts(version, metadata, assets))
}

export function packLayoutParts(parts: Blob[]): Blob {
  const file = new Blob(parts, { type: 'application/octet-stream' })
  if (file.size !== parts.reduce((sum, part) => sum + part.size, 0)) throw new RangeError('Layout exceeds Blob size limit')
  return file
}

export function layoutArchiveParts(version: number, metadata: object, assets: Blob[], attachments: Blob[] = []): Blob[] {
  const extra = attachments.length ? { attachmentSizes: attachments.map(b => b.size) } : {}
  const header = new Blob([stringifyTemplateJson({ ...metadata, sizes: assets.map(b => b.size), ...extra })])
  const prefix = new DataView(new ArrayBuffer(8))
  prefix.setUint32(0, version)
  prefix.setUint32(4, header.size)
  return [new Blob([prefix.buffer, header]), ...assets, ...attachments]
}

export async function readLayoutArchive<Audit>(file: Blob): Promise<LayoutArchive<Audit>> {
  const prefix = new DataView(await file.slice(0, 8).arrayBuffer())
  const signature = prefix.getUint32(0)
  const version = signature === 0x54535033 || signature === 0x54535035 ? 0x54535031 : signature === 0x54535034 ? 0x54535032 : signature
  if (version !== 0x54535031 && version !== 0x54535032) throw new Error('Invalid page composition')
  let position = 8 + prefix.getUint32(4)
  if (position > file.size) throw new Error('Invalid page composition')
  const header = parseTemplateJson(await file.slice(8, position).text()) as { audit: Audit[]; sizes: number[]; attachmentSizes?: number[] }
  function part(size: number) {
    if (!Number.isSafeInteger(size) || size <= 0) throw new Error('Invalid page resource length')
    const data = file.slice(position, position + size)
    position += size
    return data
  }
  const assets = header.sizes.map(part)
  const attachments = version === 0x54535032 && header.attachmentSizes !== undefined ? header.attachmentSizes.map(part) : []
  if (position !== file.size || assets.length !== header.audit.length) throw new Error('Incomplete page composition')
  return { version, header, audit: header.audit, assets, attachments }
}
