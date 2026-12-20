import { describe, it, expect } from 'vitest'
import { createReport } from '../../src/layout/engine.js'
import type { ReportTemplate, ImageDef } from '../../src/types/template.js'
import type { RenderNode, RenderGroup, RenderImage } from '../../src/types/render.js'

// ─── Helpers ───

function collectImages(nodes: RenderNode[]): RenderImage[] {
  const images: RenderImage[] = []
  for (const node of nodes) {
    if (node.type === 'image') images.push(node)
    if (node.type === 'group') images.push(...collectImages(node.children))
  }
  return images
}

function collectGroups(nodes: RenderNode[]): RenderGroup[] {
  const groups: RenderGroup[] = []
  for (const node of nodes) {
    if (node.type === 'group') {
      groups.push(node)
      groups.push(...collectGroups(node.children))
    }
  }
  return groups
}

function makeTemplate(imageElem: Partial<ImageDef>): ReportTemplate {
  return {
    page: { size: 'A4', margins: { top: 0, bottom: 0, left: 0, right: 0 } },
    bands: {
      details: [{
        height: 200,
        elements: [{
          type: 'image',
          x: 10, y: 10,
          width: 100, height: 80,
          source: 'test-img',
          ...imageElem,
        } as ImageDef],
      }],
    },
  }
}

// ─── Tests ───

// Image scaling (Phase 7): scaleMode variants, alignment, and onError handling.
describe('Phase 7: 画像スケーリング', () => {
  // Fallback behavior when no intrinsic image size (imageSizes) is provided.
  describe('imageSizes なし（フォールバック）', () => {
    // Verifies the element box is used as-is when the intrinsic image size is unknown.
    it('画像サイズ不明の場合、要素サイズをそのまま使用', () => {
      const doc = createReport(makeTemplate({}), { rows: [{}] })
      const images = collectImages(doc.pages[0]!.children)
      expect(images).toHaveLength(1)
      expect(images[0]!.x).toBe(10)
      expect(images[0]!.y).toBe(10)
      expect(images[0]!.width).toBe(100)
      expect(images[0]!.height).toBe(80)
    })
  })

  describe('fillFrame', () => {
    // Verifies fillFrame stretches the image to the element size, ignoring aspect ratio.
    it('要素サイズに引き伸ばし（アスペクト比無視）', () => {
      const doc = createReport(
        makeTemplate({ scaleMode: 'fillFrame' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 300 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images).toHaveLength(1)
      expect(images[0]!.width).toBe(100)
      expect(images[0]!.height).toBe(80)
    })
  })

  describe('sourceRect', () => {
    const sourceRect = { x: 0.125, y: 0.25, width: 0.5, height: 0.25 }
    function crop(options: Partial<ImageDef>, width = 200, height = 100) {
      const doc = createReport(makeTemplate({ sourceRect, ...options }), { rows: [{}] },
        { resources: { imageSizes: { 'test-img': { width, height } } } })
      const clips = collectGroups(doc.pages[0]!.children).filter(g => g.clip)
      expect(clips).toHaveLength(1)
      return { box: clips[0]!, image: collectImages(clips)[0]! }
    }

    it('rotates a selected source region into the frame including lazy images', () => {
      for (const [rotation, x, y, width, height] of [
        [0, -25, -80, 200, 320], [90, -200, -20, 400, 160],
        [180, -75, -160, 200, 320], [270, -100, -60, 400, 160],
      ] as const) {
        for (const lazy of [false, true]) {
          const { image } = crop({ scaleMode: 'fillFrame', rotation, lazy, interpolate: true, opacity: 0.6 })
          expect(image).toMatchObject({ imageId: 'test-img', rotation, x, y, width, height,
            interpolate: true, opacity: 0.6 })
        }
      }
    })

    it('clips the fitted area even when the frame has free space', () => {
      const { box, image } = crop({ vAlign: 'middle' })
      expect(box).toMatchObject({ x: 10, y: 37.5, width: 100, height: 25 })
      expect(image).toMatchObject({ x: -25, y: -25, width: 200, height: 100 })
      expect(crop({ rotation: 90, hAlign: 'right' }).box)
        .toMatchObject({ x: 90, y: 10, width: 20, height: 80 })
    })

    it('covers using the selected aspect ratio and displayed alignment', () => {
      const { box, image } = crop({ scaleMode: 'cover', hAlign: 'right' })
      expect(box).toMatchObject({ width: 100, height: 80 })
      expect(image).toMatchObject({ x: -300, y: -80, width: 640, height: 320 })
      const rotated = crop({ scaleMode: 'cover', rotation: 90, vAlign: 'bottom' })
      expect(rotated.image).toMatchObject({ x: -200, y: -420, width: 400, height: 800 })
    })

    it('preserves actual size and clips overflow independently on each axis', () => {
      for (const scaleMode of ['clip', 'realSize'] as const) {
        const { box, image } = crop({ scaleMode, vAlign: 'bottom', hAlign: 'center' }, 300, 160)
        expect(box).toMatchObject({ x: 10, y: 50, width: 100, height: 40 })
        expect(image).toMatchObject({ x: -62.5, y: -40, width: 300, height: 160 })
      }
    })

    it('allows out-of-image margins without rescaling the visible portion', () => {
      const doc = createReport(makeTemplate({ scaleMode: 'fillFrame',
        sourceRect: { x: -0.5, y: 0, width: 2, height: 1 } }), { rows: [{}] })
      expect(collectImages(doc.pages[0]!.children)[0]).toMatchObject({ x: 25, y: 0, width: 50, height: 80 })
    })

    it('rejects ambiguous, degenerate and nonfinite geometry', () => {
      expect(() => crop({ affineTransform: [1, 0, 0, 1, 0, 0] })).toThrow(/affineTransform/)
      for (const patch of [{ x: NaN }, { y: Infinity }, { width: 0 }, { height: -1 },
        { width: Number.MIN_VALUE }, { height: Infinity }]) {
        expect(() => crop({ scaleMode: 'fillFrame', sourceRect: { ...sourceRect, ...patch } })).toThrow(/sourceRect/)
      }
      for (const scaleMode of ['cover', 'retainShape', 'realSize', 'clip'] as const) {
        expect(() => crop({ scaleMode }, Infinity)).toThrow(/intrinsic/)
        expect(() => crop({ scaleMode }, 0)).toThrow(/intrinsic/)
        expect(() => createReport(makeTemplate({ scaleMode, sourceRect }), { rows: [{}] })).toThrow(/intrinsic/)
      }
    })
  })


  describe('cover', () => {
    function compose(size: { width: number; height: number }, options: Partial<ImageDef>) {
      const doc = createReport(makeTemplate({ scaleMode: 'cover', ...options }), { rows: [{}] },
        { resources: { imageSizes: { 'test-img': size } } })
      const nodes = doc.pages[0]!.children
      expect(collectGroups(nodes).filter(g => g.clip)).toContainEqual(
        expect.objectContaining({ width: 100, height: 80, children: [expect.objectContaining({ type: 'image' })] }),
      )
      return collectImages(nodes)[0]!
    }

    it('crops a wide photo in frame-local coordinates', () => {
      const size = { width: 200, height: 100 }
      for (const [hAlign, x] of [[undefined, 0], ['center', -30], ['right', -60]] as const) {
        expect(compose(size, { hAlign })).toMatchObject({ x, y: 0, width: 160, height: 80 })
      }
    })

    it('enlarges a tall photo and preserves image attributes on the clipped child', () => {
      for (const [vAlign, y] of [['top', 0], ['middle', -60], ['bottom', -120]] as const) {
        expect(compose({ width: 20, height: 40 }, { vAlign, opacity: 0.6, interpolate: true }))
          .toMatchObject({ x: 0, y, width: 100, height: 200, opacity: 0.6, interpolate: true })
      }
    })

    it('uses displayed dimensions for quarter turns with lazy images', () => {
      for (const rotation of [0, 90, 180, 270] as const) {
        const image = compose({ width: 200, height: 100 }, {
          rotation, hAlign: 'right', vAlign: 'bottom', lazy: true,
        })
        expect(image).toMatchObject(rotation === 90 || rotation === 270
          ? { rotation, width: 100, height: 200, x: 0, y: -120 }
          : { rotation, width: 160, height: 80, x: -60, y: 0 })
      }
    })

    it('requires real dimensions for proportional cropping', () => {
      expect(() => createReport(makeTemplate({ scaleMode: 'cover' }), { rows: [{}] }))
        .toThrow(/positive intrinsic image dimensions/)
      for (const width of [0, -1, NaN, Infinity]) {
        expect(() => compose({ width, height: 20 }, {})).toThrow(/positive intrinsic image dimensions/)
      }
    })
  })

  describe('retainShape', () => {
    // Verifies a landscape image keeps its aspect ratio and fits inside the element.
    it('横長画像がアスペクト比を維持して要素内に収まる', () => {
      // Image 200x100 → element 100x80
      // scaleX = 100/200 = 0.5, scaleY = 80/100 = 0.8
      // min(0.5, 0.8) = 0.5 → drawW=100, drawH=50
      const doc = createReport(
        makeTemplate({ scaleMode: 'retainShape' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 100 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images).toHaveLength(1)
      expect(images[0]!.width).toBe(100)
      expect(images[0]!.height).toBe(50)
      // Default hAlign=left, vAlign=top → x=10, y=10
      expect(images[0]!.x).toBe(10)
      expect(images[0]!.y).toBe(10)
    })

    // Verifies a portrait image keeps its aspect ratio and fits inside the element.
    it('縦長画像がアスペクト比を維持して要素内に収まる', () => {
      // Image 100x200 → element 100x80
      // scaleX = 100/100 = 1.0, scaleY = 80/200 = 0.4
      // min(1.0, 0.4) = 0.4 → drawW=40, drawH=80
      const doc = createReport(
        makeTemplate({ scaleMode: 'retainShape' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 100, height: 200 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images[0]!.width).toBe(40)
      expect(images[0]!.height).toBe(80)
    })

    // Verifies horizontal centering of the scaled image inside the element.
    it('hAlign=center で水平方向に中央配置', () => {
      // Image 200x100 → drawW=100, drawH=50
      // center: x = 10 + (100-100)/2 = 10
      const doc = createReport(
        makeTemplate({ scaleMode: 'retainShape', hAlign: 'center' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 100 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images[0]!.x).toBe(10) // (100-100)/2 = 0 offset
    })

    // Verifies right alignment of the scaled image inside the element.
    it('hAlign=right で右寄せ', () => {
      // Image 100x200 → drawW=40, drawH=80
      // right: x = 10 + (100 - 40) = 70
      const doc = createReport(
        makeTemplate({ scaleMode: 'retainShape', hAlign: 'right' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 100, height: 200 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images[0]!.x).toBe(70)
    })

    // Verifies vertical centering of the scaled image inside the element.
    it('vAlign=middle で垂直方向に中央配置', () => {
      // Image 200x100 → drawW=100, drawH=50
      // middle: y = 10 + (80 - 50) / 2 = 25
      const doc = createReport(
        makeTemplate({ scaleMode: 'retainShape', vAlign: 'middle' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 100 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images[0]!.y).toBe(25)
    })

    // Verifies bottom alignment of the scaled image inside the element.
    it('vAlign=bottom で下寄せ', () => {
      // Image 200x100 → drawW=100, drawH=50
      // bottom: y = 10 + (80 - 50) = 40
      const doc = createReport(
        makeTemplate({ scaleMode: 'retainShape', vAlign: 'bottom' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 100 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images[0]!.y).toBe(40)
    })
  })

  describe('clip', () => {
    // Verifies clip mode keeps the original image size wrapped in a clipping group of element size.
    it('画像をそのまま配置しクリッピンググループで包む', () => {
      const doc = createReport(
        makeTemplate({ scaleMode: 'clip' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 150 } } },
      )
      const page = doc.pages[0]!
      // In clip mode the image is wrapped in a group
      const groups = collectGroups(page.children)
      const clipGroup = groups.find(g => g.clip && g.children.some(c => c.type === 'image'))
      expect(clipGroup).toBeDefined()
      expect(clipGroup!.width).toBe(100) // element width
      expect(clipGroup!.height).toBe(80) // element height

      // The inner image keeps its original size
      const images = collectImages(page.children)
      expect(images[0]!.width).toBe(200)
      expect(images[0]!.height).toBe(150)
    })

    // Verifies clip mode centers an oversized image horizontally (negative offset).
    it('clip + hAlign=center', () => {
      const doc = createReport(
        makeTemplate({ scaleMode: 'clip', hAlign: 'center' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 150 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      // center: imgX = (100 - 200) / 2 = -50
      expect(images[0]!.x).toBe(-50)
    })

    // Verifies clip mode aligns an oversized image to the bottom (negative offset).
    it('clip + vAlign=bottom', () => {
      const doc = createReport(
        makeTemplate({ scaleMode: 'clip', vAlign: 'bottom' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 150 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      // bottom: imgY = (80 - 150) = -70
      expect(images[0]!.y).toBe(-70)
    })
  })

  describe('realSize', () => {
    // Verifies realSize behaves like clip: clipping group plus original image size.
    it('clip と同じ動作（クリッピンググループ + 元サイズ）', () => {
      const doc = createReport(
        makeTemplate({ scaleMode: 'realSize' }),
        { rows: [{}], imageSizes: { 'test-img': { width: 50, height: 40 } } },
      )
      const page = doc.pages[0]!
      const groups = collectGroups(page.children)
      const clipGroup = groups.find(g => g.clip && g.children.some(c => c.type === 'image'))
      expect(clipGroup).toBeDefined()

      const images = collectImages(page.children)
      expect(images[0]!.width).toBe(50)
      expect(images[0]!.height).toBe(40)
    })
  })

  describe('onError', () => {
    // Verifies onError=blank renders nothing when the image is missing.
    it('onError=blank で画像がない場合は何も描画しない', () => {
      const doc = createReport(
        makeTemplate({ onError: 'blank' }),
        { rows: [{}], images: {} }, // images map provided but empty
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images).toHaveLength(0)
    })

    // Verifies onError=error throws when the image is missing.
    it('onError=error で画像がない場合はエラー', () => {
      expect(() => {
        createReport(
          makeTemplate({ onError: 'error' }),
          { rows: [{}], images: {} },
        )
      }).toThrow('Image not found: test-img')
    })

    // Verifies onError=icon renders a placeholder (rect + lines) when the image is missing.
    it('onError=icon で画像がない場合はプレースホルダ', () => {
      const doc = createReport(
        makeTemplate({ onError: 'icon' }),
        { rows: [{}], images: {} },
      )
      const page = doc.pages[0]!
      // A placeholder (X mark) is rendered
      const images = collectImages(page.children)
      expect(images).toHaveLength(0) // no RenderImage

      // Instead there is a group composed of rect and line nodes
      const groups = collectGroups(page.children)
      const iconGroup = groups.find(g =>
        g.children.some(c => c.type === 'rect') &&
        g.children.some(c => c.type === 'line')
      )
      expect(iconGroup).toBeDefined()
    })

    // Verifies onError is not applied when no images map is provided at all.
    it('images マップが未指定の場合は onError を適用しない', () => {
      // No error check when the images map itself is undefined
      const doc = createReport(
        makeTemplate({ onError: 'error' }),
        { rows: [{}] }, // images not provided
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images).toHaveLength(1) // image node is generated as usual
    })
  })

  describe('デフォルト scaleMode', () => {
    // Verifies the default scaleMode is retainShape when unspecified.
    it('scaleMode 未指定は retainShape', () => {
      // Image 200x100 → element 100x80
      // retainShape: scale = 0.5, drawW=100, drawH=50
      const doc = createReport(
        makeTemplate({}),
        { rows: [{}], imageSizes: { 'test-img': { width: 200, height: 100 } } },
      )
      const images = collectImages(doc.pages[0]!.children)
      expect(images[0]!.width).toBe(100)
      expect(images[0]!.height).toBe(50)
    })
  })
})
