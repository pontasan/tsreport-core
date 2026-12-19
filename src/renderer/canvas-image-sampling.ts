import { encodePngRgba } from '../image/png-encoder.js'

/** A half-size draw places pixel centers on exact sample boundaries.
 * Some engines round these ties differently for image elements and bitmaps.
 * Compare both on the canvas used for display before substituting a bitmap. */
export async function bitmapMatchesImage(): Promise<boolean> {
  const size = 9
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    data.data[i * 4] = i
    data.data[i * 4 + 3] = 255
  }
  const png = encodePngRgba(size, size, new Uint8Array(data.data.buffer))
  const image = new Image()
  const url = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }))
  try {
    image.src = url
    await image.decode()
    const bitmap = await createImageBitmap(data)
    try {
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(image, 0, 0, size / 2, size / 2)
      const expected = ctx.getImageData(0, 0, size, size).data
      ctx.clearRect(0, 0, size, size)
      ctx.drawImage(bitmap, 0, 0, size / 2, size / 2)
      const actual = ctx.getImageData(0, 0, size, size).data
      return actual.every((value, i) => value === expected[i])
    } finally {
      bitmap.close()
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
