---
type: reference
title: "Lines, shapes, frames and SVG"
description: "Draw local vector geometry, clip a group or insert SVG markup."
package_version: "1.4.0"
---

# Lines, shapes, frames and SVG

Place this `FrameDef` in `bands.details[0].elements[]` with band height 48, usable width at least 210 pt and `rows: [{}]`. The ellipse starts 16 pt from the band origin (frame x=10 plus local x=6). See [placement](../layout/placement.md).

```json
{
  "type": "frame", "x": 10, "y": 0, "width": 200, "height": 48, "clip": true,
  "elements": [
    { "type": "rectangle", "x": 0, "y": 0, "width": 200, "height": 48, "radius": 4, "fill": "#EEEEEE", "stroke": null },
    { "type": "ellipse", "x": 6, "y": 6, "width": 12, "height": 12, "fill": "#335577" },
    { "type": "path", "x": 24, "y": 6, "width": 12, "height": 12,
      "viewBox": [0, 0, 12, 12], "d": "M0 12 L6 0 L12 12 Z", "fill": "#335577" },
    { "type": "line", "x": 6, "y": 24, "width": 188, "height": 0,
      "lineWidth": 0.5, "lineColor": "#222222", "lineStyle": "dashed" }
  ]
}
```

* A line spans its box diagonal. Use zero height for horizontal or zero width for vertical. `lineStyle` accepts solid, dashed or dotted.
* Rectangle, ellipse and path use `fill`, `stroke`, `strokeWidth`. On rectangles, omitted paints inherit `backcolor` and `forecolor` respectively, so omitting `stroke` can draw a black border. On ellipses and paths omitted paints are unset. Use `null` to disable either paint explicitly. For complex fills use `FillDef` such as `{ type: 'linearGradient', stops: [{ offset: 0, color: '#FFFFFF' }, { offset: 1, color: '#AAAAAA' }] }`. A path takes SVG path data `d`, optional `viewBox` and `fillRule` (nonzero or evenodd).
* A frame clips by default. Use `border: { width: 1, color: '#000000', style: 'solid' }` for a box, `clipPath` for a mask contour, and `rotationOriginX`, `rotationOriginY` with `rotation` for local rotation. Keep [break elements](../layout/pagination.md) directly in a band.
* Use `{ type: 'svg', x: 0, y: 0, width: 100, height: 50, svgContent: 'field.icon' }` with `field.icon` containing SVG markup. For standalone drawing call `renderSvg(parseSvg(markup), backend, x, y, width, height)` within an open page. For SVG output of a report use [SvgBackend](../output/preview.md).

## API reference

* [Shapes, frames, images and imported vectors](../reference/template/graphics.md)
* [SVG parsing, paths and source vectors](../reference/assets/svg.md)
