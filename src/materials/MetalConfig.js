import { Color, Vector3, Vector4 } from 'three';

// Kinds of metal part. The number travels in each vertex (aData.z), so one compiled shader serves them all.
export const PART = { bodyUpper: 0, bodyLower: 1, carRoof: 2, undercarriage: 3, interior: 4, column: 5, truss: 6, rail: 7, casting: 8, lamp: 9, furniture: 10, fastener: 11, handled: 12 };

// paint      linear colour of the original coating; cover 0 means it never had one, 0.5 is average, more keeps more paint
// rust       extra readiness to corrode           streak  how far decay is drawn downhill
// grime      soot and dirt                        gloss   roughness of sound paint
// scratch    scratches and scrapes                dent    knocks and buckling
// damp       how readily it stays wet             brush   directional (anisotropic) sheen on bare metal
// size       size of the corrosion patches        pits    depth and number of pits
// polish     bare metal kept bright by handling   oil     old oil and grease
export const METAL_PARTS = {
  bodyUpper:     { paint: [ 0.500, 0.445, 0.335 ], cover: 0.69, rust: 0.00, streak: 1.00, grime: 0.22, gloss: 0.62, scratch: 0.55, dent: 0.75, damp: 0.02, brush: 0.35, size: 1.20, pits: 1.00, polish: 0.55, oil: 0.00 },
  bodyLower:     { paint: [ 0.185, 0.190, 0.145 ], cover: 0.58, rust: 0.03, streak: 0.90, grime: 0.34, gloss: 0.64, scratch: 0.75, dent: 0.90, damp: 0.10, brush: 0.35, size: 1.15, pits: 1.10, polish: 0.55, oil: 0.00 },
  carRoof:       { paint: [ 0.200, 0.185, 0.160 ], cover: 0.50, rust: 0.04, streak: 0.25, grime: 0.62, gloss: 0.78, scratch: 0.20, dent: 0.80, damp: 0.16, brush: 0.10, size: 1.40, pits: 1.20, polish: 0.10, oil: 0.00 },
  undercarriage: { paint: [ 0.030, 0.027, 0.024 ], cover: 0.32, rust: 0.08, streak: 0.40, grime: 0.95, gloss: 0.62, scratch: 0.45, dent: 0.35, damp: 0.20, brush: 0.45, size: 0.55, pits: 1.25, polish: 0.40, oil: 0.80 },
  interior:      { paint: [ 0.120, 0.100, 0.075 ], cover: 0.72, rust: - 0.05, streak: 0.50, grime: 0.62, gloss: 0.74, scratch: 0.55, dent: 0.25, damp: - 0.06, brush: 0.20, size: 0.70, pits: 0.60, polish: 0.35, oil: 0.00 },
  column:        { paint: [ 0.062, 0.047, 0.038 ], cover: 0.60, rust: 0.02, streak: 0.85, grime: 0.42, gloss: 0.58, scratch: 0.40, dent: 0.15, damp: 0.10, brush: 0.20, size: 0.75, pits: 1.05, polish: 0.40, oil: 0.00 },
  truss:         { paint: [ 0.062, 0.047, 0.038 ], cover: 0.52, rust: 0.05, streak: 0.60, grime: 0.55, gloss: 0.66, scratch: 0.15, dent: 0.05, damp: 0.12, brush: 0.10, size: 0.80, pits: 1.10, polish: 0.05, oil: 0.00 },
  rail:          { paint: [ 0.000, 0.000, 0.000 ], cover: 0.00, rust: 0.05, streak: 0.15, grime: 0.45, gloss: 0.70, scratch: 0.70, dent: 0.05, damp: 0.12, brush: 0.85, size: 0.40, pits: 1.10, polish: 0.55, oil: 0.10 },
  casting:       { paint: [ 0.000, 0.000, 0.000 ], cover: 0.00, rust: 0.12, streak: 0.10, grime: 0.60, gloss: 0.80, scratch: 0.10, dent: 0.05, damp: 0.20, brush: 0.00, size: 0.35, pits: 1.45, polish: 0.10, oil: 0.15 },
  lamp:          { paint: [ 0.045, 0.050, 0.044 ], cover: 0.62, rust: 0.00, streak: 0.50, grime: 0.45, gloss: 0.45, scratch: 0.35, dent: 0.35, damp: 0.05, brush: 0.40, size: 0.35, pits: 0.80, polish: 0.45, oil: 0.00 },
  furniture:     { paint: [ 1.000, 1.000, 1.000 ], cover: 0.52, rust: 0.02, streak: 0.25, grime: 0.40, gloss: 0.52, scratch: 0.70, dent: 0.15, damp: 0.08, brush: 0.30, size: 0.30, pits: 0.90, polish: 0.70, oil: 0.00 },
  fastener:      { paint: [ 0.030, 0.027, 0.024 ], cover: 0.12, rust: 0.18, streak: 0.05, grime: 0.55, gloss: 0.70, scratch: 0.25, dent: 0.00, damp: 0.25, brush: 0.10, size: 0.22, pits: 1.30, polish: 0.35, oil: 0.25 },
  handled:       { paint: [ 0.030, 0.027, 0.024 ], cover: 0.26, rust: - 0.04, streak: 0.15, grime: 0.35, gloss: 0.50, scratch: 1.00, dent: 0.20, damp: 0.02, brush: 0.80, size: 0.30, pits: 0.75, polish: 1.00, oil: 0.05 }
};

const KEYS = Object.keys( PART ), rows = Array.from( { length: KEYS.length * 4 }, () => new Vector4() );
export const PART_ROWS = rows.length;

export const metalUniforms = {
  tRelief: { value: null }, tPits: { value: null }, tCells: { value: null }, tWeather: { value: null }, uPart: { value: rows }, uRustTint: { value: new Vector3( 1, 1, 1 ) },
  uCorrosionA: { value: new Vector4() }, uCorrosionB: { value: new Vector4() }, uPaintK: { value: new Vector4() }, uSurfaceK: { value: new Vector4() }, uExposure: { value: new Vector4() }
};

// Everything here is a uniform write. Nothing recompiles.
export function setMetalPart( name, values = {} ) {
  const c = Object.assign( METAL_PARTS[ name ], values ), i = PART[ name ] * 4;
  rows[ i ].set( ...c.paint, c.cover ); rows[ i + 1 ].set( c.rust, c.streak, c.grime, c.gloss ); rows[ i + 2 ].set( c.scratch, c.dent, c.damp, c.brush ); rows[ i + 3 ].set( c.size, c.pits, c.polish, c.oil );
}
KEYS.forEach( k => setMetalPart( k ) );

const col = new Color();
export function applyMetalSettings( s ) {
  const m = metalUniforms;
  m.uCorrosionA.value.set( s.rustCoverage, s.rustVariation, s.corrosionDepth, s.rustScale ); m.uCorrosionB.value.set( s.oxidation, s.pitting, s.paintCoverage, s.paintFading );
  m.uPaintK.value.set( s.peeling, s.cracks, s.exposedMetal, s.metalRoughness ); m.uSurfaceK.value.set( s.microDetail, s.scratches, s.dents, s.normalStrength ); m.uExposure.value.set( s.metalWetness, s.waterStreaks, s.dirt, s.moisture );
  col.set( s.rustColor ); m.uRustTint.value.set( col.r, col.g, col.b );
  for ( const [ part, key ] of [ [ 'bodyUpper', 'paintUpper' ], [ 'bodyLower', 'paintLower' ] ] ) setMetalPart( part, { paint: col.set( s[ key ] ).toArray() } );
}
