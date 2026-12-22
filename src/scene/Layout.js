// All dimensions in metres. +x is towards the train side, the hall runs along z, and the
// default camera looks down -z towards the open end of the shed.
export const BAY = 9;
export const BAYS = 18;
export const Z0 = BAY * BAYS / 2;          //  81  concourse (head house)
export const Z1 = - Z0;                    // -81  open end
export const COL_X = 17;                   // nave column lines
export const WALL_X = 22.6;                // inner face of the side walls
export const WALL_H = 11.6;
export const CAP_Y = 10.4;                 // top of column capitals
export const GIRDER_TOP = 15.2;            // top of the longitudinal lattice girder

export const PLAT_L = - 3.9;               // edge of the main (left) platform
export const PLAT_R = 4.1;                 // edge of the far platform
export const TRACKS = [ - 2.2, 2.4 ];      // track centre lines; the train stands on the second
export const GAUGE = 1.435;
export const BED_Y = - 0.68;               // formation level under the ballast
export const RAIL_Y = - 0.22;              // top of rail
export const TRACK_END = 72;               // buffer stops
export const WATER_Y = - 0.012;            // standing water level on the main platform

// Elliptical barrel vault, phi: 0 = left springing … PI = right springing
export const VAULT = { a: 17.5, b: 15.6, y: 11.2 };
export const vault = ( phi, off = 0 ) => {
  const { a, b, y } = VAULT, c = Math.cos( phi ), s = Math.sin( phi );
  let nx = - c / a, ny = s / b; const l = Math.hypot( nx, ny ); nx /= l; ny /= l;
  return { x: - a * c + nx * off, y: y + b * s + ny * off, nx, ny };
};
const D = Math.PI / 180;
export const PHI0 = 14 * D, PHI1 = 166 * D;                       // where the vault clears the girder
export const GLASS_BANDS = [ [ 27, 60 ], [ 77, 103 ], [ 120, 153 ] ].map( b => b.map( v => v * D ) );
export const DECK_BANDS = [ [ 14, 27 ], [ 60, 77 ], [ 103, 120 ], [ 153, 166 ] ].map( b => b.map( v => v * D ) );

export const bayZ = k => Z0 - BAY * k;     // column line k = 0 … BAYS
