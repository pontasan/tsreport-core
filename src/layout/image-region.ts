import type { ImageDef } from '../types/template.js'
import type { RenderGroup, RenderImage } from '../types/render.js'

/** Source coordinates precede rotation. Alignment is in the displayed frame. */
export function placeImageRegion(
  element: ImageDef,
  source: NonNullable<ImageDef['sourceRect']>,
  size: { width: number; height: number } | null,
  image: Omit<RenderImage, 'type' | 'x' | 'y' | 'width' | 'height'>,
): RenderGroup {
  if (element.affineTransform !== undefined) {
    throw new RangeError('Image sourceRect and affineTransform cannot be combined')
  }
  const { x, y, width, height } = source
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height) ||
      width <= 0 || height <= 0) {
    throw new RangeError('Image sourceRect requires finite coordinates and positive dimensions')
  }

  let left = x
  let top = y
  const rotation = element.rotation
  if (rotation === 90) {
    left = 1 - y - height
    top = x
  } else if (rotation === 180) {
    left = 1 - x - width
    top = 1 - y - height
  } else if (rotation === 270) {
    left = y
    top = 1 - x - width
  }

  const quarterTurn = rotation === 90 || rotation === 270
  const spanX = quarterTurn ? height : width
  const spanY = quarterTurn ? width : height
  const mode = element.scaleMode ?? 'retainShape'
  let w = element.width
  let h = element.height
  if (mode !== 'fillFrame') {
    if (!size || !Number.isFinite(size.width) || !Number.isFinite(size.height) || size.width <= 0 || size.height <= 0) {
      throw new RangeError('Image sourceRect requires positive intrinsic image dimensions: ' + image.imageId)
    }
    w = spanX * (quarterTurn ? size.height : size.width)
    h = spanY * (quarterTurn ? size.width : size.height)
    if (mode === 'cover' || mode === 'retainShape') {
      const scale = mode === 'cover' ? Math.max(element.width / w, element.height / h)
        : Math.min(element.width / w, element.height / h)
      w *= scale
      h *= scale
    }
  }

  const dx = (element.width - w) * (element.hAlign === 'right' ? 1 : element.hAlign === 'center' ? 0.5 : 0)
  const dy = (element.height - h) * (element.vAlign === 'bottom' ? 1 : element.vAlign === 'middle' ? 0.5 : 0)
  const fullWidth = w / spanX
  const fullHeight = h / spanY
  const imageX = Math.min(dx, 0) - left * fullWidth
  const imageY = Math.min(dy, 0) - top * fullHeight
  if (![imageX, imageY, fullWidth, fullHeight].every(Number.isFinite)) {
    throw new RangeError('Image sourceRect produces nonfinite geometry')
  }

  // Clip the intersection of the selected region and the destination.
  // Otherwise the rest of the original image can leak into letterboxing.
  return {
    type: 'group', clip: true,
    x: element.x + Math.max(dx, 0), y: element.y + Math.max(dy, 0),
    width: Math.min(element.width, w), height: Math.min(element.height, h),
    children: [{
      type: 'image', ...image, x: imageX, y: imageY, width: fullWidth, height: fullHeight, rotation,
      opacity: element.opacity, blendMode: element.blendMode,
      overprintFill: element.overprintFill, overprintMode: element.overprintMode,
    }],
  }
}
