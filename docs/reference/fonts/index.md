# Font engine

* [Font methods and properties](face.md) - Open with Font.load.
* [Metrics, glyphs, shaping and measurement](metrics.md) - Font metrics and glyph advances use font units.
* [Font collections, subsets, WOFF and signatures](containers.md) - Prefer the corresponding Font methods when starting with bytes.
* [Hinting, bitmaps and rasterization](raster.md) - Use the target pixels per em for hinted metrics and rasterization.
* [Color glyph paint trees](color.md) - Inspect the glyph paint tree and clip box.
* [OpenType features, positioning and axes](opentype.md) - Inspect advertised features and axis ranges on the selected face.
* [Math variants and assemblies](math.md) - Use the MATH constants, variants and assembly parts of the selected math face.
* [AAT properties, feature metadata and baselines](aat.md) - Query the face before choosing layout features.
* [AAT state and justification structures](state.md) - Select AAT features through ShapeOptions and let shapeText apply the font programs.
* [Graphite features, glyphs and compression](graphite.md) - Select IDs from the face feature table and pass graphiteFeatures during shaping.
* [Font tables, names, character maps and permissions](metadata.md) - Check font.cmap and glyph IDs against the actual text.
