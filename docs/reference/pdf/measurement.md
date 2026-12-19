---
type: reference
title: "Measurement viewports, units and point data"
description: "PdfMeasurementViewport, page coordinates, measurement formatting and point data."
package_version: "1.0.4"
---

# Measurement viewports, units and point data

Select by a point in default user space. Validate the viewport before converting. Keep numeric results separate from formatted labels. Use the Raw conversion pairs for dictionaries.

[`tsreport-core`](../lookup.md) · [Measure PDF pages and inspect media or 3D scenes](../../advanced/spatial.md)

## Runtime exports

### validatePdfMeasurementViewport

```text
// Validate the complete typed viewport before output or coordinate use.
function validatePdfMeasurementViewport(viewport: PdfMeasurementViewport): void;
```

### isPdfMeasurementViewport

```text
// Distinguish the typed viewport model from a raw PDF dictionary.
function isPdfMeasurementViewport(value: PdfMeasurementViewport | Record<string, PdfRawValueDef>): value is PdfMeasurementViewport;
```

### pdfMeasurementViewportToRaw

```text
// Convert the semantic viewport model to a raw PDF dictionary.
function pdfMeasurementViewportToRaw(viewport: PdfMeasurementViewport): Record<string, PdfRawValueDef>;
```

### pdfMeasurementViewportFromRaw

```text
// Parse a resolved raw viewport dictionary into the semantic measurement model.
function pdfMeasurementViewportFromRaw(entries: Record<string, PdfRawValueDef>, dimension?: 2 | 3): PdfMeasurementViewport;
```

### pdfMeasurementToRaw

```text
// Convert one semantic measure dictionary to resolved raw PDF entries.
function pdfMeasurementToRaw(measure: PdfMeasurement): Record<string, PdfRawValueDef>;
```

### pdfMeasurementFromRaw

```text
// Parse one resolved raw measure dictionary.
function pdfMeasurementFromRaw(entries: Record<string, PdfRawValueDef>, dimension?: 2 | 3): PdfMeasurement;
```

### pdfPointDataToRaw

```text
// Convert one or more point-data dictionaries to the PDF PtData value.
function pdfPointDataToRaw(pointData: readonly PdfPointData[]): PdfRawValueDef;
```

### pdfPointDataFromRaw

```text
// Parse one or more resolved raw point-data dictionaries.
function pdfPointDataFromRaw(value: PdfRawValueDef): PdfPointData[];
```

### selectPdfMeasurementViewport

```text
// Select the last viewport in drawing order whose BBox contains the page point.
function selectPdfMeasurementViewport(viewports: readonly PdfMeasurementViewport[], point: readonly [number, number]): PdfMeasurementViewport | null;
```

### convertPdfPagePointToMeasurement

```text
// Convert a default-user-space point through the viewport's RL or GEO measure.
function convertPdfPagePointToMeasurement(viewport: PdfMeasurementViewport, point: readonly [number, number], z?: number): PdfConvertedMeasurementPoint;
```

### convertPdfMeasurementPointToPage

```text
// Convert a GEO coordinate back to default user space through the same control model.
function convertPdfMeasurementPointToPage(viewport: PdfMeasurementViewport, point: PdfMeasurementPoint): PdfMeasurementPoint;
```

### formatPdfMeasurement

```text
// Format a canonical measurement using the ISO 32000 number-format-array algorithm.
function formatPdfMeasurement(value: number, formats: readonly PdfNumberFormat[]): string;
```

### measurePdfPolyline

```text
// Measure a polyline in an RL viewport, including X/Y/CYX and D conversion.
function measurePdfPolyline(viewport: PdfMeasurementViewport, points: readonly (readonly [number, number])[]): PdfFormattedMeasurement;
```

### measurePdfArea

```text
// Measure polygon area in an RL viewport, including X/Y/CYX and A conversion.
function measurePdfArea(viewport: PdfMeasurementViewport, points: readonly (readonly [number, number])[]): PdfFormattedMeasurement;
```

### measurePdfAngle

```text
// Measure a directed line angle in degrees, normalized to [0, 360).
function measurePdfAngle(viewport: PdfMeasurementViewport, start: readonly [number, number], end: readonly [number, number]): PdfFormattedMeasurement;
```

### measurePdfSlope

```text
// Measure line slope using the independently scaled X and Y axes.
function measurePdfSlope(viewport: PdfMeasurementViewport, start: readonly [number, number], end: readonly [number, number]): PdfFormattedMeasurement;
```

### extractPdfPointDataCoordinates

```text
// Extract the standard LAT/LON/ALT point-data columns as coordinates.
function extractPdfPointDataCoordinates(pointData: PdfPointData): PdfPointDataCoordinate[];
```

## Type-only exports

### PdfMeasurementPoint

```text
type PdfMeasurementPoint = [number, number] | [number, number, number];
```

### PdfNumberFormatMode

```text
type PdfNumberFormatMode = 'D' | 'F' | 'R' | 'T';
```

### PdfNumberFormatLabelPosition

```text
type PdfNumberFormatLabelPosition = 'S' | 'P';
```

### PdfNumberFormat

```text
interface PdfNumberFormat {
  unit: string;
  conversionFactor: number;
  mode?: PdfNumberFormatMode;
  precision?: number;
  fixedDenominator?: boolean;
  thousandsSeparator?: string;
  decimalSeparator?: string;
  labelPrefix?: string;
  labelSuffix?: string;
  labelPosition?: PdfNumberFormatLabelPosition;
}
```

### PdfRectilinearMeasure

```text
interface PdfRectilinearMeasure {
  kind: 'rectilinear';
  scaleRatio: string;
  x: PdfNumberFormat[];
  y?: PdfNumberFormat[];
  distance: PdfNumberFormat[];
  area: PdfNumberFormat[];
  angle?: PdfNumberFormat[];
  slope?: PdfNumberFormat[];
  origin?: [number, number];
  yToX?: number;
}
```

### PdfGeographicCoordinateSystem

```text
interface PdfGeographicCoordinateSystem {
  kind: 'geographic';
  epsg?: number;
  wkt?: string;
}
```

### PdfProjectedCoordinateSystem

```text
interface PdfProjectedCoordinateSystem {
  kind: 'projected';
  epsg?: number;
  wkt?: string;
}
```

### PdfGeospatialCoordinateSystem

```text
type PdfGeospatialCoordinateSystem = PdfGeographicCoordinateSystem | PdfProjectedCoordinateSystem;
```

### PdfLinearDisplayUnit

```text
type PdfLinearDisplayUnit = 'M' | 'KM' | 'FT' | 'USFT' | 'MI' | 'NM';
```

### PdfAreaDisplayUnit

```text
type PdfAreaDisplayUnit = 'SQM' | 'HA' | 'SQKM' | 'SQFT' | 'A' | 'SQMI';
```

### PdfAngularDisplayUnit

```text
type PdfAngularDisplayUnit = 'DEG' | 'GRD';
```

### PdfPreferredDisplayUnits

```text
interface PdfPreferredDisplayUnits {
  linear: PdfLinearDisplayUnit;
  area: PdfAreaDisplayUnit;
  angular: PdfAngularDisplayUnit;
}
```

### PdfGeospatialMeasure

```text
interface PdfGeospatialMeasure {
  kind: 'geospatial';
  dimension?: 2 | 3;
  bounds?: [number, number][];
  coordinateSystem: PdfGeospatialCoordinateSystem;
  displayCoordinateSystem?: PdfGeospatialCoordinateSystem;
  preferredDisplayUnits?: PdfPreferredDisplayUnits;
  geographicPoints: PdfMeasurementPoint[];
  localPoints: PdfMeasurementPoint[];
  projectedCoordinateSystemMatrix?: [number, number, number, number, number, number, number, number, number, number, number, number]; // Row-order 4x4 affine matrix with the constant fourth column omitted.
}
```

### PdfMeasurement

```text
type PdfMeasurement = PdfRectilinearMeasure | PdfGeospatialMeasure;
```

### PdfPointData

```text
interface PdfPointData {
  names: string[];
  rows: PdfRawValueDef[][];
}
```

### PdfMeasurementViewport

```text
interface PdfMeasurementViewport {
  bbox: [number, number, number, number];
  name?: string;
  measure?: PdfMeasurement;
  pointData?: PdfPointData[];
}
```

### PdfRectilinearCoordinate

```text
interface PdfRectilinearCoordinate {
  kind: 'rectilinear';
  x: number;
  y: number;
  formattedX: string;
  formattedY: string;
}
```

### PdfGeospatialCoordinate

```text
interface PdfGeospatialCoordinate {
  kind: 'geospatial';
  coordinateSystem: PdfGeospatialCoordinateSystem;
  point: PdfMeasurementPoint;
}
```

### PdfConvertedMeasurementPoint

```text
type PdfConvertedMeasurementPoint = PdfRectilinearCoordinate | PdfGeospatialCoordinate;
```

### PdfFormattedMeasurement

```text
interface PdfFormattedMeasurement {
  value: number;
  formatted: string;
}
```

### PdfPointDataCoordinate

```text
interface PdfPointDataCoordinate {
  latitude: number;
  longitude: number;
  altitude?: number;
}
```

## Referenced contracts

* [PdfRawValueDef](../template/actions.md)
