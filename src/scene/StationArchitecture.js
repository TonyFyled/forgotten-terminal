import { InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { watchDetail } from '../utils/Detail.js';
import { InstanceLOD, translate } from '../utils/InstanceLOD.js';
import { makeRng } from '../utils/rng.js';
import { glassDepthMaterial, glassMaterial, surface } from '../materials/Materials.js';
import { PART } from '../materials/MetalConfig.js';
import { STRIP, weatherStrip } from '../materials/WeatherMap.js';
import { BAY, BAYS, CAP_Y, COL_X, GIRDER_TOP, VAULT, vault, WALL_H, WALL_X, Z0, Z1, bayZ } from './Layout.js';

const TAU = Math.PI * 2;

// Moulding swept round a square: profile [[halfWidth, y], …] bottom to top.
function squareMould( g, prof, e = 0.35 ) {
  for ( let k = 0; k < prof.length - 1; k ++ ) {
    const [ a, y0 ] = prof[ k ], [ b, y1 ] = prof[ k + 1 ], c = [ [ - 1, 1 ], [ 1, 1 ], [ 1, - 1 ], [ - 1, - 1 ] ];
    for ( let s = 0; s < 4; s ++ ) { const p = c[ s ], q = c[ ( s + 1 ) % 4 ]; g.quad( [ p[ 0 ] * a, y0, p[ 1 ] * a ], [ q[ 0 ] * a, y0, q[ 1 ] * a ], [ q[ 0 ] * b, y1, q[ 1 ] * b ], [ p[ 0 ] * b, y1, p[ 1 ] * b ], [ e, e, e, e ] ); }
  }
}
const COLUMN_STRIP = STRIP.column * 64 + 1, onFace = x => x + 1.45;      // where a column face sits on the joint map
const sides = ( g, f ) => { for ( let s = 0; s < 4; s ++ ) { g.at( 0, 0, 0, s * Math.PI / 2 ); f( s ); g.pop(); } };

// Built-up cast and wrought iron pier.
function column( lod ) {
  const g = new GeoBuilder( PART.column ), hi = lod === 2, mid = lod >= 1; g.set( 0.2, 0.18, PART.column, COLUMN_STRIP );
  const map = hi ? weatherStrip( 'column' ) : null, rivet = ( x, y, z, r, drip ) => { g.rivet( x, y, z, 0, 0, 1, r, true ); map.rivet( y, onFace( x ), r, drip ); };
  // Plinth and panelled pedestal
  squareMould( g, [ [ 0.86, 0 ], [ 0.86, 0.26 ], [ 0.83, 0.30 ], [ 0.76, 0.32 ], [ 0.76, 0.40 ], [ 0.72, 0.47 ], [ 0.65, 0.50 ], [ 0.60, 0.56 ] ] );
  squareMould( g, [ [ 0.565, 0.56 ], [ 0.565, 1.92 ] ], 0.1 );
  squareMould( g, [ [ 0.60, 1.92 ], [ 0.63, 1.97 ], [ 0.63, 2.02 ], [ 0.70, 2.08 ], [ 0.72, 2.14 ], [ 0.72, 2.20 ], [ 0.64, 2.24 ], [ 0.56, 2.32 ], [ 0.50, 2.42 ], [ 0.46, 2.46 ] ] );
  if ( mid ) sides( g, () => {
    for ( const x of [ - 0.5, 0.5 ] ) g.cbox( x, 1.24, 0.575, 0.15, 1.36, 0.05, 0.012 );
    for ( const y of [ 0.64, 1.84 ] ) g.cbox( 0, y, 0.575, 0.85, 0.15, 0.05, 0.012 );
    if ( hi ) {
      for ( const y of [ 0.76, 1.72 ] ) g.cbox( 0, y, 0.570, 0.80, 0.03, 0.022, 0.008 );
      for ( const x of [ - 0.40, 0.40 ] ) g.cbox( x, 1.24, 0.570, 0.03, 0.95, 0.022, 0.008 );
      g.at( 0, 1.24, 0.565, 0, Math.PI / 2 ).lathe( [ [ 0.19, 0 ], [ 0.19, 0.02 ], [ 0.15, 0.035 ], [ 0.13, 0.015 ], [ 0.07, 0.02 ], [ 0.05, 0.05 ], [ 0, 0.06 ] ], 16 ).pop();
      for ( const x of [ - 0.51, 0.51 ] ) for ( let i = 0; i < 6; i ++ ) rivet( x, 0.68 + i * 0.224, 0.6, 0.026, 0.4 );
      for ( const x of [ - 0.62, 0.62 ] ) g.bolt( x, 0.40, 0.735, 0, 1, 0, 0.022, true );                                   // holding-down bolts
    }
  } );
  // Shaft: recessed web, riveted corner angles, batten plates, vertical ribs
  const y0 = 2.46, y1 = 9.05, H = y1 - y0, W = 0.40;
  squareMould( g, [ [ W - 0.055, y0 ], [ W - 0.055, y1 ] ], 0.05 );
  for ( const x of [ - 1, 1 ] ) for ( const z of [ - 1, 1 ] ) mid ? g.cbox( x * ( W - 0.075 ), ( y0 + y1 ) / 2, z * ( W - 0.075 ), 0.17, H, 0.17, 0.014 ) : g.box( x * ( W - 0.075 ), ( y0 + y1 ) / 2, z * ( W - 0.075 ), 0.17, H, 0.17 );
  sides( g, () => {
    if ( mid ) for ( const x of [ - 0.10, 0, 0.10 ] ) g.beam( [ x, y0, W - 0.047 ], [ x, y1, W - 0.047 ], 0.035, 0.028, [ 0, 0, 1 ] );
    for ( const y of [ y0 + 0.22, 4.55, 6.75, y1 - 0.2 ] ) {
      mid ? g.cbox( 0, y, W + 0.012, 0.80, 0.34, 0.03, 0.01 ) : g.box( 0, y, W + 0.012, 0.80, 0.34, 0.03 );
      if ( hi ) for ( const x of [ - 0.33, - 0.11, 0.11, 0.33 ] ) for ( const d of [ - 0.11, 0.11 ] ) rivet( x, y + d, W + 0.027, 0.024, 0.45 );
    }
    if ( hi ) for ( const x of [ - 0.325, 0.325 ] ) for ( let y = y0 + 0.5; y < y1 - 0.4; y += 0.205 ) rivet( x, y, W + 0.01, 0.021, 0.3 );
  } );
  if ( map ) {                                                                       // plate edges and mouldings hold water, and let it go downwards
    for ( const y of [ 0.56, 1.92, 2.46, y0 + 0.05, y0 + 0.39, 4.38, 4.72, 6.58, 6.92, y1 - 0.37, y1 - 0.03, 9.05, 9.5, 10.28, 11.06, GIRDER_TOP - 0.1 ] ) { map.line( 0, y, onFace( - 0.7 ), y, onFace( 0.7 ), 0.05, 0.5 ); for ( let i = 0; i < 9; i ++ ) if ( map.r.chance( 0.6 ) ) map.run( y, onFace( map.r.range( - 0.44, 0.44 ) ), map.r.range( 0.2, 1.5 ), map.r.range( 0.02, 0.08 ), map.r.range( 0.3, 0.9 ) ); }
    for ( const x of [ - 0.245, 0.245, - 0.40, 0.40 ] ) map.line( 0, y0, onFace( x ), y1, onFace( x ), 0.035, 0.45 );
    for ( const y of [ 1.0, 1.35 ] ) for ( const x of [ - 0.6, 0.6, - 0.41, 0.41 ] ) map.spot( 2, y, onFace( x ), 0.5, 0.05, 0.6 );        // shoulders and luggage
  }
  // Capital: necking, acanthus brackets, dentils, abacus
  squareMould( g, [ [ 0.41, 9.05 ], [ 0.47, 9.08 ], [ 0.47, 9.13 ], [ 0.42, 9.17 ], [ 0.42, 9.50 ], [ 0.46, 9.56 ], [ 0.52, 9.66 ], [ 0.60, 9.73 ], [ 0.62, 9.80 ], [ 0.62, 9.88 ], [ 0.69, 9.95 ], [ 0.78, 10.03 ], [ 0.80, 10.10 ], [ 0.80, 10.24 ], [ 0.74, 10.28 ], [ 0.60, CAP_Y ] ] );
  if ( mid ) sides( g, () => {
    for ( let i = 0; i < 7; i ++ ) g.box( - 0.51 + i * 0.17, 9.84, 0.645, 0.085, 0.09, 0.06 );
    if ( hi ) for ( const x of [ - 0.29, 0, 0.29 ] ) {                              // scrolled leaf brackets
      const pts = Array.from( { length: 9 }, ( _, i ) => { const t = i / 8; return [ x, 9.2 + t * 0.5, 0.42 + 0.17 * Math.pow( t, 2.2 ) + 0.02 * Math.sin( t * 6 ) ]; } );
      for ( let i = 0; i < 8; i ++ ) { const w = 0.13 * ( 0.55 + 0.75 * Math.sin( Math.PI * ( i + 0.6 ) / 9 ) ); g.beam( pts[ i ], pts[ i + 1 ], w, 0.04, [ 0, 0, 1 ] ); }
      g.at( x - 0.06, 9.70, 0.60, 0, 0, - Math.PI / 2 ).lathe( [ [ 0, 0 ], [ 0.05, 0 ], [ 0.05, 0.12 ], [ 0, 0.12 ] ], 8 ).pop();
    }
  } );
  // Impost block carrying the ribs, and the pilaster behind the arcade
  squareMould( g, [ [ 0.46, CAP_Y ], [ 0.46, 11.0 ], [ 0.40, 11.06 ], [ 0.40, GIRDER_TOP - 0.1 ], [ 0.46, GIRDER_TOP ], [ 0.46, GIRDER_TOP + 0.12 ], [ 0.01, GIRDER_TOP + 0.13 ] ], 0.3 );
  if ( hi ) sides( g, () => { for ( const x of [ - 0.3, 0.3 ] ) for ( let y = 11.3; y < GIRDER_TOP - 0.2; y += 0.26 ) rivet( x, y, 0.4, 0.024, 0.4 ); } );
  return g.build();
}

// Longitudinal arcade: elliptical arch, ring-and-lattice spandrels, deep crossed-lattice girder. Local x runs along the hall.
function arcade( hi ) {
  const g = new GeoBuilder( PART.truss ); g.set( 0.7, 0.22 );
  const A = 4.06, B = 2.85, Y = CAP_Y + 0.12, yb = 13.55, yt = GIRDER_TOP, n = hi ? 30 : 18;
  const fr = off => Array.from( { length: n + 1 }, ( _, i ) => { const t = Math.PI * i / n, c = Math.cos( t ), s = Math.sin( t ), l = Math.hypot( c / A, s / B ); return { o: [ c * A + c / A / l * off, Y + s * B + s / B / l * off, 0 ], u: [ 0, 0, 1 ], v: [ c / A / l, s / B / l, 0 ] }; } );
  const rc = ( w, h ) => [ [ - w / 2, - h / 2 ], [ w / 2, - h / 2 ], [ w / 2, h / 2 ], [ - w / 2, h / 2 ] ];
  g.sweep( rc( 0.44, 0.05 ), fr( 0 ) ); g.sweep( rc( 0.05, 0.24 ), fr( 0.13 ) ); g.sweep( rc( 0.30, 0.04 ), fr( 0.27 ) );
  if ( hi ) for ( const s of [ - 1, 1 ] ) g.sweep( rc( 0.03, 0.05 ), fr( 0.05 ).map( f => ( { ...f, o: [ f.o[ 0 ], f.o[ 1 ], s * 0.19 ] } ) ) );
  // Girder
  for ( const [ y, w ] of [ [ yb, 0.40 ], [ yt, 0.46 ] ] ) { g.box( 0, y, 0, BAY, 0.05, w ); g.box( 0, y + ( y === yb ? 0.12 : - 0.12 ), 0, BAY, 0.2, 0.05 ); }
  const N = 9;
  for ( let i = 0; i < N; i ++ ) {
    const x0 = - 4.5 + BAY * i / N, x1 = x0 + BAY / N;
    for ( const s of [ - 1, 1 ] ) { g.beam( [ x0, s > 0 ? yb : yt, s * 0.06 ], [ x1, s > 0 ? yt : yb, s * 0.06 ], 0.11, 0.022, [ 0, 0, 1 ] ); }
    g.beam( [ x0, yb, 0 ], [ x0, yt, 0 ], 0.09, 0.09, [ 0, 0, 1 ] );
    if ( hi ) for ( const s of [ - 1, 1 ] ) { g.rivet( ( x0 + x1 ) / 2, ( yb + yt ) / 2, s * 0.075, 0, 0, s, 0.05 ); for ( const y of [ yb + 0.12, yt - 0.12 ] ) for ( const o of [ 0.1, 0.5, 0.9 ] ) g.rivet( x0 + o * ( x1 - x0 ), y, s * 0.03, 0, 0, s, 0.028 ); }
  }
  // Spandrels
  const archY = x => Y + B * Math.sqrt( Math.max( 0, 1 - ( x / A ) ** 2 ) ) + 0.28;
  for ( const s of [ - 1, 1 ] ) {
    for ( const x of [ 1.5, 2.1, 2.7, 3.3, 3.8 ] ) g.beam( [ s * x, archY( x ), 0 ], [ s * x, yb, 0 ], 0.05, 0.05, [ 0, 0, 1 ] );
    for ( let i = 0; i < 5; i ++ ) { const x = 2.1 + i * 0.42, y = archY( x ); g.beam( [ s * x, y, 0.03 ], [ s * Math.min( 4.1, x + ( yb - y ) * 0.8 ), Math.min( yb, y + ( 4.1 - x ) / 0.8 ), 0.03 ], 0.05, 0.018, [ 0, 0, 1 ] ); g.beam( [ s * x, yb, - 0.03 ], [ s * Math.min( 4.1, x + 1.25 ), yb - ( Math.min( 4.1, x + 1.25 ) - x ) * 1.25, - 0.03 ], 0.05, 0.018, [ 0, 0, 1 ] ); }
    for ( const [ cx, cy, r ] of [ [ 3.42, 12.86, 0.52 ], [ 2.42, 13.24, 0.21 ], [ 3.78, 12.02, 0.20 ] ] ) {
      const m = hi ? 20 : 10, ring = Array.from( { length: m }, ( _, i ) => { const a = TAU * i / m; return { o: [ s * cx + Math.cos( a ) * r, cy + Math.sin( a ) * r, 0 ], u: [ 0, 0, 1 ], v: [ Math.cos( a ), Math.sin( a ), 0 ] }; } );
      g.sweep( rc( 0.12, 0.05 ), ring, { loop: true } );
    }
  }
  return g.build();
}

// ---- Masonry -----------------------------------------------------------------------------------
const arcPts = ( cx, cy, r, a0, a1, n ) => Array.from( { length: n + 1 }, ( _, i ) => { const a = a0 + ( a1 - a0 ) * i / n; return [ cx + Math.cos( a ) * r, cy + Math.sin( a ) * r ]; } );
function opening( w, sill, spring, pointed, grow = 0, n = 14 ) {
  const h = w / 2 + grow, arch = pointed
    ? [ ...arcPts( - w / 2, spring, w + grow, 0, Math.PI / 3 + ( grow ? Math.asin( grow / ( w + grow ) ) * 0.4 : 0 ), n / 2 ), ...arcPts( w / 2, spring, w + grow, Math.PI * 2 / 3 - ( grow ? Math.asin( grow / ( w + grow ) ) * 0.4 : 0 ), Math.PI, n / 2 ) ]
    : arcPts( 0, spring, h, 0, Math.PI, n );
  return [ [ h, sill ], ...arch, [ - h, sill ] ];                         // open path, counter-clockwise
}
// Sweep a moulding section round an opening. Section: [[outward, proud], …]
function archivolt( g, path, section ) {
  const N = path.length, fr = path.map( ( p, i ) => {
    const a = path[ Math.max( 0, i - 1 ) ], b = path[ Math.min( N - 1, i + 1 ) ]; let tx = b[ 0 ] - a[ 0 ], ty = b[ 1 ] - a[ 1 ]; const l = Math.hypot( tx, ty ); tx /= l; ty /= l;
    if ( i <= 1 ) { tx = 0; ty = 1; } if ( i >= N - 2 ) { tx = 0; ty = - 1; }
    return { o: [ p[ 0 ], p[ 1 ], 0 ], u: [ ty, - tx, 0 ], v: [ 0, 0, 1 ] };
  } );
  g.sweep( section, fr, { closed: false } );
}
function moulding( g, x0, x1, section ) { g.sweep( section, [ { o: [ x0, 0, 0 ], u: [ 0, 0, 1 ], v: [ 0, 1, 0 ] }, { o: [ x1, 0, 0 ], u: [ 0, 0, 1 ], v: [ 0, 1, 0 ] } ], { closed: false } ); }

function pilaster( g, x, r ) {
  g.set( r(), 0.2, 1 ).tint( 0.86, 0.80, 0.70 );
  g.cbox( x, 0.32, 0.20, 1.24, 0.64, 0.42, 0.03 ); g.cbox( x, 0.75, 0.17, 1.10, 0.24, 0.36, 0.03 );
  let y = 0.87; while ( y < 8.3 ) { const h = Math.min( 0.62 + r() * 0.2, 8.42 - y ); g.set( r(), 0.2, 1 ).cbox( x + r.range( - 0.004, 0.004 ), y + h / 2, 0.13, 0.92, h - 0.012, 0.28 + r.range( - 0.006, 0.006 ), 0.018 ); y += h; }
  g.set( r(), 0.3, 1 ); g.cbox( x, 8.52, 0.16, 1.06, 0.16, 0.36, 0.03 ); g.cbox( x, 8.80, 0.20, 1.02, 0.40, 0.44, 0.10 ); g.cbox( x, 9.08, 0.26, 1.26, 0.18, 0.58, 0.03 );
  g.cbox( x, 9.42, 0.26, 0.62, 0.52, 0.58, 0.06 );
}

function wallShell( g, r, w, hole, h = WALL_H ) {
  g.set( r(), 0.1, 0 ).tint( 1, 1, 1 );
  if ( hole[ 0 ][ 1 ] < 0.01 ) g.plate( [ [ - w / 2, 0 ], ...hole.slice().reverse(), [ w / 2, 0 ], [ w / 2, h ], [ - w / 2, h ] ], [], 0.75, { sides: false } );
  else g.plate( [ [ - w / 2, 0 ], [ w / 2, 0 ], [ w / 2, h ], [ - w / 2, h ] ], [ hole ], 0.75, { sides: false } );
  g.quad( [ - w / 2, h, 0 ], [ w / 2, h, 0 ], [ w / 2, h, - 0.75 ], [ - w / 2, h, - 0.75 ] );
}
function voussoirs( g, r, w, spring, pointed, depth = 0.10, band = 0.42 ) {
  const n = pointed ? 7 : 13, arcs = pointed ? [ [ - w / 2, w, 0, Math.PI / 3 ], [ w / 2, w, Math.PI * 2 / 3, Math.PI ] ] : [ [ 0, w / 2, 0, Math.PI ] ];
  for ( const [ cx, rad, a0, a1 ] of arcs ) for ( let i = 0; i < n; i ++ ) {
    const p = a0 + ( a1 - a0 ) * ( i + 0.02 ) / n, q = a0 + ( a1 - a0 ) * ( i + 0.98 ) / n, k = ! pointed && i === 6, o = rad + ( k ? band * 1.45 : band * ( i % 2 ? 1 : 1.12 ) ), pr = depth + ( k ? 0.07 : 0 ) + r.range( - 0.006, 0.008 );
    g.set( r(), 0.25, 1 ); const f = 4, ring = [ ...arcPts( cx, spring, rad + 0.14, p, q, f ), ...arcPts( cx, spring, o, q, p, f ) ];
    g.at( 0, 0, pr ).plate( ring, [], pr + 0.1, { back: false } ).pop();
  }
}
function jambs( g, r, w, y0, y1, depth = 0.10, band = 0.42 ) {
  for ( const s of [ - 1, 1 ] ) { let y = y0, i = 0; while ( y < y1 - 0.05 ) { const h = Math.min( 0.55, y1 - y ), b = band * ( i ++ % 2 ? 1 : 1.35 ); g.set( r(), 0.25, 1 ).cbox( s * ( w / 2 + 0.14 + b / 2 ), y + h / 2, depth / 2 - 0.02, b, h - 0.012, depth + 0.04, 0.014 ); y += h; } }
}

const WIN = { w: 3.5, sill: 1.75, spring: 5.7 }, DOOR = { w: 3.4, spring: 5.0 };
const inside = ( x, y, o, pointed ) => { if ( Math.abs( x ) > o.w / 2 ) return false; if ( y < o.spring ) return true; return pointed ? Math.hypot( Math.abs( x ) + o.w / 2, y - o.spring ) < o.w : Math.hypot( x, y - o.spring ) < o.w / 2; };

function wallBay( type, seed, lo ) {
  const g = new GeoBuilder(), r = makeRng( seed ), door = type === 'door', O = door ? { w: DOOR.w, spring: DOOR.spring, sill: 0 } : WIN, P = ! door, n = lo ? 10 : 18;
  wallShell( g, r, BAY, opening( O.w, O.sill, O.spring, P, 0, n ) );
  pilaster( g, - BAY / 2, r );
  // Plinth and string courses
  g.tint( 0.80, 0.75, 0.66 );
  const run = ( y, h, d, gap ) => { let x = - 4.0; while ( x < 3.99 ) { let w = Math.min( r.range( 0.9, 1.5 ), 4.0 - x ); const x1 = x + w; if ( ! ( gap && x1 > - gap && x < gap ) ) g.set( r(), 0.25, 1 ).cbox( x + w / 2, y + h / 2, d / 2 - 0.02, w - 0.012, h, d + r.range( 0, 0.012 ), 0.02 ); else { if ( x < - gap ) g.set( r(), 0.25, 1 ).cbox( ( x - gap ) / 2, y + h / 2, d / 2 - 0.02, - gap - x - 0.01, h, d, 0.02 ); if ( x1 > gap ) g.set( r(), 0.25, 1 ).cbox( ( x1 + gap ) / 2, y + h / 2, d / 2 - 0.02, x1 - gap - 0.01, h, d, 0.02 ); } x = x1; } };
  run( 0, 0.55, 0.16, door ? O.w / 2 + 0.6 : 0 ); run( 0.55, 0.5, 0.11, door ? O.w / 2 + 0.6 : 0 );
  if ( P ) run( 1.42, 0.30, 0.24, 0 );
  g.set( 0.33, 0.3, 1 );
  moulding( g, - BAY / 2, BAY / 2, [ [ 0, 9.62 ], [ 0.08, 9.66 ], [ 0.08, 9.78 ], [ 0.20, 9.92 ], [ 0.20, 10.02 ], [ 0.32, 10.14 ], [ 0.38, 10.26 ], [ 0.38, 10.36 ], [ 0.10, 10.44 ], [ 0.10, WALL_H ], [ 0.16, WALL_H + 0.06 ], [ - 0.5, WALL_H + 0.1 ] ] );
  if ( ! lo ) for ( let i = 0; i < 27; i ++ ) g.box( - 4.35 + i * 0.334, 9.86, 0.16, 0.15, 0.13, 0.14 );
  // Dressed surround: stepped reveal then voussoirs
  const path = opening( O.w, O.sill, O.spring, P, 0, n );
  g.set( 0.6, 0.3, 1 ).tint( 0.92, 0.86, 0.75 );
  archivolt( g, path, [ [ 0.16, 0.0 ], [ 0.16, 0.10 ], [ 0.13, 0.13 ], [ 0.09, 0.13 ], [ 0.07, 0.09 ], [ 0.04, 0.10 ], [ 0.0, 0.07 ], [ 0.0, - 0.14 ], [ - 0.05, - 0.16 ], [ - 0.08, - 0.20 ], [ - 0.08, - 0.34 ], [ - 0.12, - 0.36 ], [ - 0.12, - 0.75 ] ] );
  voussoirs( g, r, O.w, O.spring, P ); jambs( g, r, O.w, O.sill, O.spring );
  if ( P ) g.set( r(), 0.4, 1 ).cbox( 0, O.sill - 0.09, - 0.10, O.w + 0.7, 0.2, 0.62, 0.03 );
  // Ironwork in the opening
  const hw = O.w / 2 - 0.1, zf = - 0.44;
  g.set( r(), 0.35, 3 ).tint( 0.075, 0.07, 0.06 );
  if ( P ) {
    g.beam( [ 0, O.sill, zf ], [ 0, O.spring + 0.7, zf ], 0.13, 0.16, [ 0, 0, 1 ] );
    const lan = O.w / 2;                                                 // two lancets under an oculus
    for ( const c of [ - lan / 2, lan / 2 ] ) for ( const [ cx, a0, a1 ] of [ [ c - lan / 2, 0, Math.PI / 3 ], [ c + lan / 2, Math.PI * 2 / 3, Math.PI ] ] ) { const a = arcPts( cx, O.spring, lan, a0, a1, 6 ); for ( let i = 0; i < 6; i ++ ) g.beam( [ ...a[ i ], zf ], [ ...a[ i + 1 ], zf ], 0.1, 0.12, [ 0, 0, 1 ] ); }
    const oc = arcPts( 0, O.spring + 1.72, 0.52, 0, TAU, lo ? 10 : 18 ); for ( let i = 0; i < oc.length - 1; i ++ ) g.beam( [ ...oc[ i ], zf ], [ ...oc[ i + 1 ], zf ], 0.09, 0.12, [ 0, 0, 1 ] );
    if ( ! lo ) for ( let q = 0; q < 4; q ++ ) { const a = q * Math.PI / 2 + Math.PI / 4, f = arcPts( Math.cos( a ) * 0.24, O.spring + 1.72 + Math.sin( a ) * 0.24, 0.24, a - 2, a + 2, 6 ); for ( let i = 0; i < 6; i ++ ) g.beam( [ ...f[ i ], zf ], [ ...f[ i + 1 ], zf ], 0.04, 0.08, [ 0, 0, 1 ] ); }
  } else {
    g.beam( [ - hw, 3.3, zf ], [ hw, 3.3, zf ], 0.24, 0.2, [ 0, 0, 1 ] );
    for ( const x of [ - 0.55, 0.55 ] ) g.beam( [ x, 3.3, zf ], [ x, O.spring + Math.sqrt( hw * hw - x * x ), zf ], 0.08, 0.1, [ 0, 0, 1 ] );
    g.beam( [ - hw, O.spring, zf ], [ hw, O.spring, zf ], 0.1, 0.11, [ 0, 0, 1 ] );
    // Panelled double doors, sometimes hanging open
    for ( const s of [ - 1, 1 ] ) {
      const ajar = r.chance( 0.3 ) ? r.range( 0.25, 1.1 ) : 0; g.set( r(), 0.3, 8 ).tint( 0.62, 0.55, 0.43 );
      g.at( s * hw, 0.03, zf, s > 0 ? - ajar - 0 : ajar ); const D = ( x, y, w, h, t = 0.06, z = 0 ) => g.cbox( - s * x, y, z, w, h, t, 0.01 ), W = hw - 0.02;
      D( W / 2, 1.58, W, 3.14, 0.045 );
      for ( const x of [ 0.09, W - 0.09 ] ) D( x, 1.58, 0.17, 3.14, 0.09 );
      for ( const y of [ 0.16, 1.05, 1.5, 3.02 ] ) D( W / 2, y, W, y === 0.16 ? 0.3 : 0.16, 0.09 );
      D( W / 2, 2.26, 0.09, 1.4, 0.08 );
      if ( ! lo ) { g.set( r(), 0.5, 3 ).tint( 0.07, 0.06, 0.05 ); g.cbox( - s * ( W - 0.09 ), 1.3, 0.06, 0.06, 0.24, 0.04, 0.01 ); g.tube( [ [ - s * ( W - 0.09 ), 1.22, 0.07 ], [ - s * ( W - 0.09 ), 1.24, 0.13 ], [ - s * ( W - 0.09 ), 1.36, 0.13 ], [ - s * ( W - 0.09 ), 1.38, 0.07 ] ], 0.012, 5 ); }
      g.pop();
    }
  }
  return g.build();
}

// Masonry bay for the ends of the aisles and the head house.
function endWall( w, h, holeW, spring, seed, pointed = false ) {
  const g = new GeoBuilder(), r = makeRng( seed );
  wallShell( g, r, w, opening( holeW, 0, spring, pointed ), h );
  g.set( 0.6, 0.3, 1 ).tint( 0.92, 0.86, 0.75 );
  archivolt( g, opening( holeW, 0, spring, pointed ), [ [ - 0.12, - 0.75 ], [ - 0.12, - 0.3 ], [ - 0.05, - 0.16 ], [ 0, - 0.12 ], [ 0, 0.08 ], [ 0.16, 0.1 ], [ 0.16, 0 ] ].reverse() );
  voussoirs( g, r, holeW, spring, pointed ); jambs( g, r, holeW, 0, spring );
  g.set( 0.33, 0.3, 1 ); moulding( g, - w / 2, w / 2, [ [ 0, h - 1.5 ], [ 0.10, h - 1.42 ], [ 0.12, h - 1.3 ], [ 0.30, h - 1.12 ], [ 0.34, h - 0.95 ], [ 0.08, h - 0.88 ], [ 0.08, h ] ] );
  moulding( g, - w / 2, - holeW / 2 - 0.62, [ [ 0.16, 0 ], [ 0.16, 0.9 ], [ 0.1, 1.0 ], [ 0, 1.02 ] ] ); moulding( g, holeW / 2 + 0.62, w / 2, [ [ 0.16, 0 ], [ 0.16, 0.9 ], [ 0.1, 1.0 ], [ 0, 1.02 ] ] );
  return g;
}

// Great glazed end screen: heavy mullions, transoms, arched rim and the lattice transom girder below it.
function gableScreen( girder ) {
  const g = new GeoBuilder( PART.truss ); g.set( 0.4, 0.25 );
  const a = VAULT.a - 0.1, b = VAULT.b - 0.1, top = x => VAULT.y + b * Math.sqrt( Math.max( 0, 1 - ( x / a ) ** 2 ) );
  const rc = ( w, h ) => [ [ - w / 2, - h / 2 ], [ w / 2, - h / 2 ], [ w / 2, h / 2 ], [ - w / 2, h / 2 ] ];
  const fr = off => Array.from( { length: 61 }, ( _, i ) => { const v = vault( Math.PI * i / 60, off ); return { o: [ v.x, v.y, 0 ], u: [ 0, 0, 1 ], v: [ v.nx, v.ny, 0 ] }; } );
  g.sweep( rc( 0.55, 0.5 ), fr( - 0.3 ) ); g.sweep( rc( 0.7, 0.08 ), fr( - 0.6 ) );
  for ( let i = - 7; i <= 7; i ++ ) { const x = i * 2.24, big = i % 2 === 0; g.beam( [ x, VAULT.y, 0 ], [ x, top( x ), 0 ], big ? 0.20 : 0.10, big ? 0.34 : 0.16, [ 0, 0, 1 ] ); if ( i < 7 ) g.beam( [ x + 1.12, VAULT.y, 0 ], [ x + 1.12, top( x + 1.12 ), 0 ], 0.05, 0.08, [ 0, 0, 1 ] ); }
  for ( let y = VAULT.y + 1.45, k = 0; y < VAULT.y + b; y += 1.45, k ++ ) { const x = a * Math.sqrt( 1 - ( ( y - VAULT.y ) / b ) ** 2 ); g.beam( [ - x, y, 0 ], [ x, y, 0 ], k % 3 === 2 ? 0.2 : 0.07, k % 3 === 2 ? 0.3 : 0.12, [ 0, 0, 1 ] ); }
  if ( girder ) {
    for ( const y of [ 9.5, 11.2 ] ) { g.box( 0, y, 0, 34, 0.08, 0.6 ); g.box( 0, y + ( y < 10 ? 0.16 : - 0.16 ), 0, 34, 0.24, 0.07 ); }
    for ( let i = 0; i < 24; i ++ ) { const x0 = - 17 + i * 34 / 24, x1 = x0 + 34 / 24; g.beam( [ x0, 9.5, 0.08 ], [ x1, 11.2, 0.08 ], 0.14, 0.03, [ 0, 0, 1 ] ); g.beam( [ x0, 11.2, - 0.08 ], [ x1, 9.5, - 0.08 ], 0.14, 0.03, [ 0, 0, 1 ] ); g.beam( [ x0, 9.5, 0 ], [ x0, 11.2, 0 ], 0.1, 0.1, [ 0, 0, 1 ] ); }
  }
  return g;
}

export class StationArchitecture {

  constructor( parent, colliders ) {
    const iron = surface( 'iron' ), mixed = surface( 'mixed' );
    const lines = Array.from( { length: BAYS + 1 }, ( _, k ) => bayZ( k ) );
    const cols = lines.flatMap( z => [ translate( - COL_X, 0, z ), translate( COL_X, 0, z, Math.PI ) ] );
    this.columns = lines.flatMap( z => [ [ - COL_X, z ], [ COL_X, z ] ] );
    new InstanceLOD( parent, [ { geo: column( 2 ), far: 17 }, { geo: column( 1 ), far: 50 }, { geo: column( 0 ), far: 1e9 } ], iron, cols, { name: 'columns' } );
    for ( const [ x, z ] of this.columns ) colliders.push( { x0: x - 0.86, x1: x + 0.86, z0: z - 0.86, z1: z + 0.86, y0: 0, y1: 3 } );

    const arc = lines.slice( 0, - 1 ).flatMap( z => [ translate( - COL_X, 0, z - BAY / 2, Math.PI / 2 ), translate( COL_X, 0, z - BAY / 2, - Math.PI / 2 ) ] );
    new InstanceLOD( parent, [ { geo: arcade( 1 ), far: 30 }, { geo: arcade( 0 ), far: 1e9 } ], iron, arc, { name: 'arcade' } );

    // Side walls alternate doors and traceried windows; two carved variants of each avoid visible repeats
    const kinds = { d0: [], d1: [], w0: [], w1: [] }, panes = [];
    lines.slice( 0, - 1 ).forEach( ( z, k ) => { for ( const s of [ - 1, 1 ] ) {
      const isDoor = ( k + ( s > 0 ? 1 : 0 ) ) % 2 === 0, key = ( isDoor ? 'd' : 'w' ) + ( ( k >> 1 ) % 2 ), m = translate( s * WALL_X, 0, z - BAY / 2, - s * Math.PI / 2 );
      kinds[ key ].push( m ); panes.push( [ isDoor, m, k * 2 + ( s > 0 ? 1 : 0 ) ] );
    } } );
    for ( const [ key, ms ] of Object.entries( kinds ) ) { const t = key[ 0 ] === 'd' ? 'door' : 'window', sd = 100 + key.charCodeAt( 1 ) * 7 + ( t === 'door' ? 1 : 0 ); new InstanceLOD( parent, [ { geo: wallBay( t, sd, false ), far: 42 }, { geo: wallBay( t, sd, true ), far: 1e9 } ], mixed, ms, { name: 'wall ' + key, detail: 1 } ); }
    for ( const s of [ - 1, 1 ] ) colliders.push( { x0: s > 0 ? WALL_X - 0.1 : - WALL_X - 2, x1: s > 0 ? WALL_X + 2 : - WALL_X + 0.1, z0: Z1 - 2, z1: Z0 + 2, y0: 0, y1: 12 } );
    for ( const [ , z ] of this.columns ) for ( const s of [ - 1, 1 ] ) colliders.push( { x0: s * WALL_X - 0.45, x1: s * WALL_X + 0.45, z0: z - 0.62, z1: z + 0.62, y0: 0, y1: 9 } );

    this.ends( parent, iron, mixed, colliders, panes );
  }

  ends( parent, iron, mixed, colliders, panes ) {
    const add = ( g, mat ) => { const m = new Mesh( g.build(), mat ); m.castShadow = m.receiveShadow = true; parent.add( m ); return m; };
    // Open end
    const far = add( gableScreen( true ), iron ); far.position.set( 0, 0, Z1 - 0.25 ); far.name = 'open-end screen';
    const near = add( gableScreen( false ), iron ); near.position.set( 0, 0, Z0 + 0.2 ); near.name = 'head-house screen'; watchDetail( far, 1 ); watchDetail( near, 1 );
    const slim = new GeoBuilder( PART.column ); slim.set( 0.5, 0.2 );
    for ( const x of [ - 9.4, 9.4 ] ) { slim.at( x, 0, Z1 - 0.25 ).lathe( [ [ 0.55, 0 ], [ 0.55, 0.3 ], [ 0.42, 0.4 ], [ 0.38, 1.2 ], [ 0.30, 1.35 ], [ 0.25, 5 ], [ 0.23, 8.4 ], [ 0.34, 8.6 ], [ 0.30, 8.8 ], [ 0.5, 9.3 ], [ 0.5, 9.48 ] ], 16 ).pop(); colliders.push( { x0: x - 0.5, x1: x + 0.5, z0: Z1 - 0.8, z1: Z1 + 0.3, y0: 0, y1: 3 } ); }
    watchDetail( add( slim, iron ) ).name = 'screen columns';
    // Aisle ends
    const W = WALL_X - COL_X + 0.75;
    for ( const s of [ - 1, 1 ] ) for ( const e of [ - 1, 1 ] ) {
      const m = add( endWall( W, 14.6, 3.2, 5.4, 300 + s * 3 + e, false ), mixed );
      m.position.set( s * ( COL_X + W / 2 - 0.2 ), 0, e < 0 ? Z1 - 0.2 : Z0 + 0.05 ); if ( e > 0 ) m.rotation.y = Math.PI; m.name = 'aisle end';
    }
    // Head house: three arches onto the concourse, closed long ago
    for ( let i = - 1; i <= 1; i ++ ) {
      const g = endWall( 11.4, VAULT.y + 0.1, i ? 4.2 : 5.4, i ? 4.9 : 5.0, 340 + i ); g.set( 0.3 + i * 0.1, 0.3, 8 ).tint( 0.55, 0.48, 0.38 );
      const w = i ? 2.0 : 2.6; for ( const s of [ - 1, 1 ] ) { g.cbox( s * w / 2, 2.0, - 0.5, w, 4.0, 0.07, 0.01 ); for ( const y of [ 0.2, 1.3, 2.4, 3.8 ] ) g.cbox( s * w / 2, y, - 0.45, w - 0.02, 0.2, 0.06, 0.01 ); for ( const x of [ 0.1, w / 2, w - 0.1 ] ) g.cbox( s * x, 2.0, - 0.45, 0.16, 4.0, 0.06, 0.01 ); }
      g.set( 0.4, 0.3, 3 ).tint( 0.07, 0.06, 0.055 ).box( 0, 4.1, - 0.45, w * 2 + 0.1, 0.22, 0.2 );
      for ( let k = 1; k < 7; k ++ ) { const a = Math.PI * k / 7, R = ( i ? 4.2 : 5.4 ) / 2, sp = i ? 4.9 : 5.0; g.beam( [ 0, 4.2, - 0.45 ], [ Math.cos( a ) * R, sp + Math.sin( a ) * R, - 0.45 ], 0.06, 0.08, [ 0, 0, 1 ] ); }
      const m = add( g, mixed ); m.position.set( i * 11.4, 0, Z0 + 0.05 ); m.rotation.y = Math.PI; m.name = 'head house';
    }
    colliders.push( { x0: - 30, x1: 30, z0: Z0 - 0.15, z1: Z0 + 3, y0: 0, y1: 12 } );
    for ( const s of [ - 1, 1 ] ) { for ( const [ a, b ] of [ [ COL_X - 0.2, COL_X + 1.4 ], [ WALL_X - 1.4, WALL_X + 1 ] ] ) colliders.push( { x0: s > 0 ? a : - b, x1: s > 0 ? b : - a, z0: Z1 - 1.2, z1: Z1 + 0.1, y0: 0, y1: 12 } ); }

    // Glass for windows, fanlights and both end screens, all in one instanced draw
    const r = makeRng( 57 ), M = [], P = [], q = new Quaternion(), S = new Vector3();
    const put = ( base, x, y, z, w, h, gone = 0.10, broken = 0.22 ) => { const u = r(); if ( u < gone ) return; M.push( base.clone().multiply( new Matrix4().compose( new Vector3( x, y, z ), q, S.set( w, h, 1 ) ) ) ); P.push( r(), r.range( 0.3, 0.9 ), u < gone + broken ? r.range( 0.5, 0.95 ) : u < gone + broken + 0.12 ? r.range( 0.14, 0.34 ) : 0, h / w ); };
    for ( const [ isDoor, m ] of panes ) {
      const o = isDoor ? { ...DOOR, sill: 3.4 } : WIN, nx = 6, w = ( o.w - 0.1 ) / nx, h = 0.62;
      for ( let y = o.sill + h / 2; y < o.spring + o.w; y += h ) for ( let i = 0; i < nx; i ++ ) { const x = - o.w / 2 + 0.05 + ( i + 0.5 ) * w; if ( inside( Math.max( 0, Math.abs( x ) - w / 2 ), y - h / 2, o, ! isDoor ) ) put( m, x, y, - 0.46, w - 0.015, h - 0.015 ); }
    }
    const a = VAULT.a - 0.2, b = VAULT.b - 0.2;
    for ( const [ z, ry ] of [ [ Z1 - 0.25, 0 ], [ Z0 + 0.2, Math.PI ] ] ) { const m = translate( 0, 0, z, ry ); for ( let y = VAULT.y + 0.725; y < VAULT.y + b; y += 1.45 ) for ( let i = - 15; i <= 15; i ++ ) { const x = i * 1.12 + ( i >= 0 ? 0.0 : 0.0 ) + 0.56, ix = Math.max( 0, Math.abs( x ) - 0.5 ), iy = y - 0.7 - VAULT.y; if ( ( ix / a ) ** 2 + ( iy / b ) ** 2 < 1 ) put( m, x, y, 0, 1.10, 1.43, z < 0 ? 0.13 : 0.05, 0.16 ); } }
    const mesh = new InstancedMesh( new PlaneGeometry( 1, 1 ), glassMaterial(), M.length );
    mesh.geometry.setAttribute( 'aPane', new InstancedBufferAttribute( new Float32Array( P ), 4 ) ); M.forEach( ( mm, i ) => mesh.setMatrixAt( i, mm ) );
    mesh.castShadow = true; mesh.customDepthMaterial = glassDepthMaterial(); mesh.renderOrder = 4; mesh.name = 'window glazing'; mesh.frustumCulled = false; parent.add( mesh );

    // Muntins: thin bars behind the panes
        for ( const t of [ 0, 1 ] ) {
      const o = t ? { ...DOOR, sill: 3.4 } : WIN, w = ( o.w - 0.1 ) / 6, b2 = new GeoBuilder( PART.truss ); b2.set( 0.5, 0.3 );
      const topAt = x => { let y = o.spring; while ( inside( x, y, o, ! t ) ) y += 0.05; return y; };
      for ( let i = 1; i < 6; i ++ ) { const x = - o.w / 2 + 0.05 + i * w; b2.beam( [ x, o.sill, - 0.47 ], [ x, topAt( x ), - 0.47 ], 0.028, 0.045, [ 0, 0, 1 ] ); }
      for ( let y = o.sill + 0.62; y < o.spring + o.w; y += 0.62 ) { let x = 0; while ( inside( x, y, o, ! t ) ) x += 0.05; if ( x > 0.1 ) b2.beam( [ - x, y, - 0.47 ], [ x, y, - 0.47 ], 0.028, 0.045, [ 0, 0, 1 ] ); }
      new InstanceLOD( parent, [ { geo: b2.build(), far: 1e9 } ], iron, panes.filter( p => p[ 0 ] === !! t ).map( p => p[ 1 ] ), { name: 'muntins', bake: false, detail: 1 } );
    }
  }
}
