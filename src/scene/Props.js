import { CanvasTexture, CircleGeometry, DoubleSide, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, Euler } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { fbm, makeRng } from '../utils/rng.js';
import { inStretches } from '../utils/Detail.js';
import { surface } from '../materials/Materials.js';
import { PART } from '../materials/MetalConfig.js';
import { BAY, bayZ, COL_X, GIRDER_TOP, PLAT_L, WALL_X, Z0, Z1 } from './Layout.js';
import { floorHeight } from './Ground.js';

const TAU = Math.PI * 2;
// Zones understood by the 'mixed' surface shader
const STONE = 1, WOOD = 2, METAL = 3, BOARD = 4, LEATHER = 5, PLAIN = 6, BRASS = 7, WOODX = 8, BRICK = 9;

// Slatted platform bench on scrolled cast-iron ends. Seat runs along local x, faces +z.
function bench( g, r, L = 2.0, missing = [] ) {
  const seat = [ [ 0.30, 0.445 ], [ 0.215, 0.452 ], [ 0.13, 0.448 ], [ 0.045, 0.438 ], [ - 0.04, 0.425 ], [ - 0.125, 0.415 ] ], back = [ [ - 0.205, 0.50 ], [ - 0.225, 0.585 ], [ - 0.245, 0.67 ], [ - 0.268, 0.755 ], [ - 0.295, 0.84 ], [ - 0.325, 0.92 ] ];
  [ ...seat, ...back ].forEach( ( [ z, y ], i ) => { if ( missing.includes( i ) ) return; g.set( r(), 0.35, WOOD + 6 ).tint( 0.95, 0.80, 0.62 ); const b = i > 5; g.at( r.range( - 0.012, 0.012 ), y, z, r.range( - 0.004, 0.004 ), b ? - 1.30 : 0.05, r.range( - 0.004, 0.004 ) ).cbox( 0, 0, 0, L, 0.026, 0.066, 0.007 ).pop(); } );
  g.tint( 0.045, 0.043, 0.04 );
  for ( const x of [ - L / 2 + 0.17, 0, L / 2 - 0.17 ] ) {
    g.set( r(), 0.55, METAL ); const T = ( pts, w = 0.017 ) => g.tube( pts.map( ( [ z, y ] ) => [ x, y, z ] ), w, 6 );
    T( [ [ 0.33, 0.0 ], [ 0.30, 0.06 ], [ 0.33, 0.2 ], [ 0.36, 0.33 ], [ 0.33, 0.415 ], [ 0.2, 0.43 ], [ 0.05, 0.42 ], [ - 0.14, 0.395 ], [ - 0.21, 0.44 ], [ - 0.235, 0.56 ], [ - 0.29, 0.78 ], [ - 0.345, 0.95 ], [ - 0.375, 0.965 ], [ - 0.385, 0.94 ], [ - 0.365, 0.925 ] ], 0.019 );
    T( [ [ - 0.36, 0.0 ], [ - 0.33, 0.05 ], [ - 0.28, 0.2 ], [ - 0.2, 0.36 ], [ - 0.14, 0.395 ] ], 0.019 );
    T( [ [ 0.32, 0.17 ], [ 0.2, 0.24 ], [ 0.05, 0.25 ], [ - 0.12, 0.23 ], [ - 0.27, 0.19 ] ], 0.012 );
    for ( const [ cz, cy, q, s ] of [ [ 0.14, 0.335, 0.075, 1 ], [ - 0.06, 0.325, 0.07, - 1 ] ] ) { const p = []; for ( let i = 0; i <= 16; i ++ ) { const a = i / 16 * 7.5 * s, k = q * ( 1 - i / 16 * 0.8 ); p.push( [ cz + Math.cos( a ) * k, cy + Math.sin( a ) * k ] ); } T( p, 0.010 ); }
    if ( x ) { T( [ [ 0.33, 0.42 ], [ 0.35, 0.55 ], [ 0.30, 0.655 ], [ 0.18, 0.675 ], [ 0, 0.665 ], [ - 0.24, 0.675 ] ], 0.016 ); const p = []; for ( let i = 0; i <= 12; i ++ ) { const a = i / 12 * 6; p.push( [ 0.27 + Math.cos( a ) * 0.05 * ( 1 - i / 15 ), 0.60 + Math.sin( a ) * 0.05 * ( 1 - i / 15 ) ] ); } T( p, 0.010 ); }
    for ( const z of [ 0.33, - 0.36 ] ) g.cbox( x, 0.01, z, 0.07, 0.022, 0.11, 0.006 );
  }
}

// Leather travelling case, lying flat: straps, corner caps, clasps, handle on the +z face.
function suitcase( g, r, w, h, d, tint, { straps = 2, ribs = false } = {} ) {
  g.set( r(), 0.15, LEATHER ).tint( ...tint ); const lid = h * 0.62; g.cbox( 0, lid / 2, 0, w, lid - 0.006, d, 0.03 ); g.set( r(), 0.15, LEATHER ).cbox( 0, lid + ( h - lid ) / 2, r.range( - 0.004, 0.004 ), w + 0.012, h - lid, d + 0.012, 0.035 );
  const dark = tint.map( v => v * 0.55 ); g.tint( ...dark ).set( r(), 0.6, LEATHER );
  g.cbox( 0, lid, 0, w + 0.022, 0.022, d + 0.022, 0.006 );
  for ( let i = 0; i < straps; i ++ ) { const x = ( i - ( straps - 1 ) / 2 ) * w * 0.52; g.cbox( x, h / 2, 0, 0.045, h + 0.026, d + 0.034, 0.008 ); }
  for ( const sx of [ - 1, 1 ] ) for ( const sy of [ 0, 1 ] ) for ( const sz of [ - 1, 1 ] ) g.cbox( sx * ( w / 2 - 0.038 ), sy ? h - 0.036 : 0.038, sz * ( d / 2 - 0.036 ), 0.092, 0.092, 0.092, 0.03 );
  if ( ribs ) { g.tint( ...tint.map( v => v * 0.8 ) ).set( r(), 0.5, WOOD ); for ( const y of [ 0.12, 0.5, 0.86 ] ) g.cbox( 0, h * y, 0, w + 0.02, 0.05, d + 0.02, 0.008 ); }
  g.tint( 0.20, 0.145, 0.07 ).set( r(), 0.6, BRASS );
  for ( const x of [ - w * 0.33, w * 0.33 ] ) { g.cbox( x, lid + 0.005, d / 2 + 0.012, 0.055, 0.075, 0.014, 0.004 ); g.cbox( x, lid + 0.022, d / 2 + 0.022, 0.03, 0.022, 0.012, 0.004 ); }
  for ( let i = 0; i < straps; i ++ ) { const x = ( i - ( straps - 1 ) / 2 ) * w * 0.52; g.cbox( x, lid - 0.05, d / 2 + 0.022, 0.064, 0.05, 0.010, 0.003 ); }
  g.tint( ...dark ).set( r(), 0.7, LEATHER ); g.tube( [ [ - 0.10, h * 0.30, d / 2 + 0.012 ], [ - 0.095, h * 0.34, d / 2 + 0.05 ], [ 0, h * 0.35, d / 2 + 0.062 ], [ 0.095, h * 0.34, d / 2 + 0.05 ], [ 0.10, h * 0.30, d / 2 + 0.012 ] ], 0.014, 7 );
  g.tint( 0.2, 0.145, 0.07 ).set( 0.4, 0.6, BRASS ); for ( const x of [ - 0.10, 0.10 ] ) g.cbox( x, h * 0.30, d / 2 + 0.010, 0.035, 0.03, 0.016, 0.004 );
}

function crate( g, r, w, h, d, open = false ) {
  g.tint( 0.85, 0.72, 0.55 ); const n = Math.max( 3, Math.round( h / 0.13 ) );
  for ( let i = 0; i < n; i ++ ) for ( const [ x, z, ry, l ] of [ [ 0, d / 2, 0, w ], [ 0, - d / 2, 0, w ], [ w / 2, 0, Math.PI / 2, d ], [ - w / 2, 0, Math.PI / 2, d ] ] ) { if ( r.chance( 0.06 ) ) continue; g.set( r(), 0.4, ry ? WOOD : WOODX ).at( x, h * ( i + 0.5 ) / n, z, ry, 0, r.range( - 0.008, 0.008 ) ).cbox( 0, 0, 0, l, h / n - 0.012, 0.018, 0.004 ).pop(); }
  for ( const sx of [ - 1, 1 ] ) for ( const sz of [ - 1, 1 ] ) g.set( r(), 0.4, WOODX ).cbox( sx * ( w / 2 - 0.03 ), h / 2, sz * ( d / 2 + 0.018 ), 0.075, h, 0.02, 0.004 );
  if ( ! open ) for ( let i = 0; i < 4; i ++ ) g.set( r(), 0.4, WOODX ).cbox( 0, h + 0.01, d * ( ( i + 0.5 ) / 4 - 0.5 ), w + 0.03, 0.018, d / 4 - 0.012, 0.004 );
}

// Swan-neck lamp projecting along +x from a pier face, shade hanging down.
function lamp( g, r ) {
  g.tint( 1, 1, 1 ).set( r(), 0.6, METAL, PART.lamp ); g.cbox( 0.02, 0, 0, 0.05, 0.5, 0.18, 0.02 );
  const neck = []; for ( let i = 0; i <= 18; i ++ ) { const t = i / 18; neck.push( t < 0.5 ? [ 0.04 + 0.45 * Math.sin( t * Math.PI ) * 0.55, 0.05 + 0.95 * t * 2 * 0.62, 0 ] : ( a => [ 0.70 - Math.cos( a ) * 0.42, 0.62 + Math.sin( a ) * 0.40, 0 ] )( ( t - 0.5 ) * 2 * Math.PI ) ); } g.tube( neck, 0.022, 7 );
  const curl = []; for ( let i = 0; i <= 20; i ++ ) { const a = i / 20 * 8 - 1, k = 0.17 * ( 1 - i / 24 ); curl.push( [ 0.30 + Math.cos( a ) * k, 0.24 + Math.sin( a ) * k, 0 ] ); } g.tube( curl, 0.012, 5 ); g.tube( [ [ 0.03, - 0.16, 0 ], [ 0.2, - 0.04, 0 ], [ 0.36, 0.16, 0 ], [ 0.33, 0.5, 0 ] ], 0.013, 5 );
  g.at( 1.12, 0.62, 0 ); g.tint( 0.30, 0.225, 0.11 ).set( r(), 0.5, BRASS );
  g.lathe( [ [ 0.0, 0.03 ], [ 0.045, 0.02 ], [ 0.05, - 0.07 ], [ 0.085, - 0.09 ], [ 0.09, - 0.16 ], [ 0.15, - 0.20 ], [ 0.27, - 0.27 ], [ 0.40, - 0.37 ], [ 0.415, - 0.40 ], [ 0.40, - 0.40 ], [ 0.26, - 0.295 ], [ 0.12, - 0.22 ], [ 0.0, - 0.20 ] ].reverse(), 28 );
  g.tint( 1.6, 1.3, 0.85 ).set( 0.2, 0, PLAIN ).lathe( [ [ 0, - 0.50 ], [ 0.06, - 0.485 ], [ 0.092, - 0.42 ], [ 0.08, - 0.34 ], [ 0.045, - 0.28 ], [ 0.04, - 0.22 ] ], 16 ); g.pop();
}

function bin( g, r ) { g.tint( 0.10, 0.10, 0.092 ).set( r(), 0.5, METAL ); g.lathe( [ [ 0.27, 0 ], [ 0.27, 0.03 ], [ 0.25, 0.04 ], [ 0.29, 0.80 ], [ 0.33, 0.82 ], [ 0.33, 0.87 ], [ 0.29, 0.885 ], [ 0.275, 0.80 ], [ 0.24, 0.12 ], [ 0, 0.12 ] ], 26 ); for ( let i = 0; i < 18; i ++ ) { const a = TAU * i / 18; g.beam( [ Math.cos( a ) * 0.268, 0.05, Math.sin( a ) * 0.268 ], [ Math.cos( a ) * 0.30, 0.80, Math.sin( a ) * 0.30 ], 0.022, 0.012, [ Math.cos( a ), 0, Math.sin( a ) ] ); } }

function cart( g, r ) {                                                   // porter's barrow with a broken wheel
  g.tint( 0.72, 0.58, 0.42 ); for ( let i = 0; i < 9; i ++ ) if ( i !== 5 ) g.set( r(), 0.4, WOOD ).cbox( - 0.8 + i * 0.2, 0.52, 0, 0.17, 0.035, 0.86, 0.006 );
  g.tint( 0.06, 0.055, 0.05 ); for ( const z of [ - 0.4, 0.4 ] ) { g.set( r(), 0.5, METAL ).beam( [ - 0.95, 0.48, z ], [ 1.0, 0.48, z ], 0.05, 0.07 ); g.tube( [ [ 0.95, 0.5, z ], [ 1.05, 0.7, z ], [ 1.12, 1.1, z ] ], 0.018, 6 ); } g.tube( [ [ 1.12, 1.1, - 0.4 ], [ 1.12, 1.1, 0.4 ] ], 0.018, 6 );
  const wheel = ( x, y, z, tilt ) => { g.at( x, y, z, 0, Math.PI / 2 + tilt ); g.lathe( [ [ 0.24, - 0.03 ], [ 0.27, - 0.03 ], [ 0.27, 0.03 ], [ 0.24, 0.03 ], [ 0.24, - 0.03 ] ], 24 ); g.lathe( [ [ 0, - 0.05 ], [ 0.05, - 0.05 ], [ 0.05, 0.05 ], [ 0, 0.05 ] ], 10 ); for ( let i = 0; i < 8; i ++ ) { const a = TAU * i / 8; g.beam( [ 0, 0, 0 ], [ Math.cos( a ) * 0.25, 0, Math.sin( a ) * 0.25 ], 0.03, 0.02 ); } g.pop(); };
  wheel( - 0.6, 0.27, 0.48, 0 ); wheel( - 0.6, 0.27, - 0.48, 0 ); wheel( 0.62, 0.27, 0.48, 0 ); wheel( 0.9, 0.05, - 0.95, Math.PI / 2 - 0.12 );
}

// Curled sheet of paper or card
function sheet( g, r, w, d, curl, n = 6 ) {
  const base = g.vertexCount, k = r.range( 0.4, 1 ) * curl, ph = r() * 3; const H = ( u, v ) => 0.006 + k * ( Math.max( 0, u - 0.6 ) ** 2 * 1.5 + 0.18 * ( 1 + Math.sin( u * 5 + ph ) * Math.cos( v * 4 + ph ) ) );
  for ( const s of [ 1, - 1 ] ) for ( let i = 0; i <= n; i ++ ) for ( let j = 0; j <= n; j ++ ) { const u = i / n, v = j / n, e = 0.05, dx = ( H( u + e, v ) - H( u - e, v ) ) / ( 2 * e * w ), dz = ( H( u, v + e ) - H( u, v - e ) ) / ( 2 * e * d ), l = Math.hypot( dx, 1, dz ); g.v( ( u - 0.5 ) * w, H( u, v ) - ( s < 0 ? 0.002 : 0 ), ( v - 0.5 ) * d, - s * dx / l, s / l, - s * dz / l ); }
  for ( const o of [ 0, ( n + 1 ) ** 2 ] ) for ( let i = 0; i < n; i ++ ) for ( let j = 0; j < n; j ++ ) { const a = base + o + i * ( n + 1 ) + j, b = a + 1, c = a + n + 1; g.orientTri( a, b, c ); g.orientTri( b, c + 1, c ); }
}

// A broken lump: a sphere trimmed by random fracture planes, with rounded arrises
function rock( r, detail = 1 ) {
  const ico = new IcosahedronGeometry( 1, detail ), p = ico.attributes.position, v = new Vector3();
  const cuts = Array.from( { length: 9 }, () => ( { n: new Vector3( r.range( - 1, 1 ), r.range( - 1, 1 ), r.range( - 1, 1 ) ).normalize(), d: r.range( 0.48, 0.86 ) } ) );
  for ( let i = 0; i < p.count; i ++ ) { v.fromBufferAttribute( p, i ); for ( const c of cuts ) { const o = v.dot( c.n ) - c.d; if ( o > 0 ) v.addScaledVector( c.n, - o * 0.94 ); } const k = 1 + ( fbm( v.x * 2.3 + 9, v.z * 2.3 + v.y * 1.7, 2 ) - 0.5 ) * 0.16; p.setXYZ( i, v.x * k, v.y * k * 0.74, v.z * k * 0.9 ); }
  const flat = ico; flat.computeVertexNormals(); const n = flat.attributes.normal; for ( let i = 0; i < p.count; i ++ ) { v.fromBufferAttribute( p, i ).normalize().multiplyScalar( 0.35 ).add( new Vector3().fromBufferAttribute( n, i ) ).normalize(); n.setXYZ( i, v.x, v.y, v.z ); }
  return ico;
}

function enamelSign( lines, { w = 1024, h = 256, bg = '#1d3340', fg = '#d9d0b8', seed = 1 } = {} ) {
  const c = document.createElement( 'canvas' ); c.width = w; c.height = h; const x = c.getContext( '2d' ), r = makeRng( seed ); x.fillStyle = bg; x.fillRect( 0, 0, w, h ); x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect( 22, 22, w - 44, h - 44 );
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach( ( t, i ) => { x.font = `600 ${ Math.round( h * ( lines.length > 1 ? 0.28 : 0.42 ) ) }px "Gill Sans", "Optima", Georgia, serif`; x.fillText( t, w / 2, h * ( i + 0.5 + ( lines.length > 1 ? 0.0 : 0 ) ) / lines.length + 4, w * 0.84 ); } );
  for ( let i = 0; i < 260; i ++ ) { const e = r() < 0.7, px = e ? ( r() < 0.5 ? r() ** 2 * w * 0.2 : w - r() ** 2 * w * 0.2 ) : r() * w, py = e ? r() * h : ( r() < 0.6 ? r() ** 2 * h * 0.3 : r() * h ), s = r() ** 3 * 46 + 3; x.fillStyle = r.pick( [ '#3a2317', '#4e2d1b', '#23160f', '#5d3a22' ] ); x.beginPath(); for ( let k = 0; k < 9; k ++ ) { const a = k / 9 * TAU, q = s * r.range( 0.5, 1.2 ); x.lineTo( px + Math.cos( a ) * q, py + Math.sin( a ) * q ); } x.fill(); if ( r() < 0.3 ) { const gr = x.createLinearGradient( 0, py, 0, py + s * 6 ); gr.addColorStop( 0, 'rgba(70,40,22,.55)' ); gr.addColorStop( 1, 'rgba(70,40,22,0)' ); x.fillStyle = gr; x.fillRect( px - s * 0.3, py, s * 0.6, s * 6 ); } }
  x.fillStyle = 'rgba(60,48,34,.28)'; x.fillRect( 0, 0, w, h ); const t = new CanvasTexture( c ); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
function clockFace() {
  const S = 1024, c = document.createElement( 'canvas' ); c.width = c.height = S; const x = c.getContext( '2d' ), r = makeRng( 6 ); x.translate( S / 2, S / 2 ); const gr = x.createRadialGradient( - 80, - 90, 60, 0, 0, S / 2 ); gr.addColorStop( 0, '#cfc3a6' ); gr.addColorStop( 0.7, '#b3a482' ); gr.addColorStop( 1, '#75654a' ); x.fillStyle = gr; x.beginPath(); x.arc( 0, 0, S / 2, 0, TAU ); x.fill();
  x.strokeStyle = x.fillStyle = '#1b1611'; x.lineWidth = 7; for ( const q of [ 0.455, 0.418 ] ) { x.beginPath(); x.arc( 0, 0, S * q, 0, TAU ); x.stroke(); }
  for ( let i = 0; i < 60; i ++ ) { x.save(); x.rotate( i * TAU / 60 ); x.fillRect( - ( i % 5 ? 2 : 6 ), - S * 0.455, i % 5 ? 4 : 12, S * 0.037 ); x.restore(); }
  x.font = '600 104px "Iowan Old Style", "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; [ 'XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI' ].forEach( ( t, i ) => { x.save(); x.rotate( i * TAU / 12 ); x.translate( 0, - S * 0.338 ); x.scale( 0.82, 1.15 ); x.fillText( t, 0, 0 ); x.restore(); } );
  for ( let i = 0; i < 130; i ++ ) { const a = r() * TAU, d = Math.sqrt( r() ) * S / 2; x.fillStyle = `rgba(${ r.pick( [ '58,40,26', '88,66,42', '36,28,20' ] ) },${ r() * 0.35 })`; x.beginPath(); x.ellipse( Math.cos( a ) * d, Math.sin( a ) * d, r() ** 2 * 60 + 3, r() ** 2 * 44 + 3, r() * 3, 0, TAU ); x.fill(); }
  x.strokeStyle = 'rgba(30,24,18,.75)'; x.lineWidth = 3; x.beginPath(); x.moveTo( - 330, - 260 ); x.lineTo( - 120, - 100 ); x.lineTo( - 60, 130 ); x.lineTo( 90, 420 ); x.moveTo( - 120, - 100 ); x.lineTo( 210, - 180 ); x.stroke();
  const t = new CanvasTexture( c ); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Props {

  constructor( parent, colliders ) {
    const g = new GeoBuilder(), r = makeRng( 2024 ), F = floorHeight;
    this.block = ( x, z, w, d, h = 1.1 ) => colliders.push( { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: 0, y1: h } );
    const at = ( x, z, ry, fn, y = 0, rx = 0, rz = 0 ) => { g.at( x, F( x, z ) + y, z, ry, rx, rz ); fn(); g.pop(); };

    // Foreground group, placed from the reference photograph
    at( - 14.95, 52.15, 0.16, () => suitcase( g, r, 1.28, 0.78, 0.46, [ 0.62, 0.52, 0.42 ], { straps: 2 } ) ); this.block( - 14.95, 52.15, 1.45, 0.75, 0.9 );
    at( - 12.72, 53.05, 0.13, () => suitcase( g, r, 1.38, 0.44, 0.72, [ 0.98, 0.84, 0.66 ], { straps: 2 } ) ); this.block( - 12.72, 53.05, 1.5, 0.95, 0.6 );
    at( - 14.75, 46.6, 1.16, () => bench( g, r, 2.15, [ 9 ] ) ); this.block( - 14.75, 46.6, 1.3, 2.1, 1.0 );
    at( - 12.9, 41.3, - 0.10, () => suitcase( g, r, 1.02, 0.68, 0.36, [ 0.80, 0.50, 0.38 ], { straps: 2 } ) ); this.block( - 12.9, 41.3, 1.1, 0.5, 0.8 );
    at( - 15.55, 37.6, 0, () => bin( g, r ) ); this.block( - 15.55, 37.6, 0.75, 0.75, 1 );
    at( - 14.9, 30.6, 1.25, () => bench( g, r, 2.0, [ 2 ] ) ); this.block( - 14.9, 30.6, 1.2, 2.0, 1 );
    at( - 21.5, 33.2, Math.PI / 2, () => bench( g, r, 2.0 ) ); this.block( - 21.5, 33.2, 0.9, 2.1, 1 );
    at( - 21.5, 47.7, Math.PI / 2, () => bench( g, r, 2.0, [ 7, 8 ] ) ); this.block( - 21.5, 47.7, 0.9, 2.1, 1 );
    // Far platform
    at( 14.6, 40.6, - Math.PI / 2 - 0.1, () => bench( g, r, 2.1, [ 4 ] ) ); this.block( 14.6, 40.6, 0.9, 2.2, 1 );
    at( 14.4, 46.9, - 0.5, () => suitcase( g, r, 0.92, 0.62, 0.34, [ 0.70, 0.62, 0.50 ] ) ); this.block( 14.4, 46.9, 1.0, 0.6, 0.7 );
    at( 14.9, 22.5, - Math.PI / 2, () => bench( g, r, 2.0 ) ); this.block( 14.9, 22.5, 0.9, 2.1, 1 );
    at( 9.6, 36.4, 0.7, () => cart( g, r ) ); this.block( 9.6, 36.4, 2.2, 1.9, 1.1 );
    // Mid-hall: an abandoned pile where the last porters stopped
    at( - 12.2, 11.2, 0.3, () => crate( g, r, 0.9, 0.62, 0.7 ) ); at( - 12.25, 11.15, 0.55, () => crate( g, r, 0.62, 0.45, 0.5, true ), 0.65 ); at( - 11.2, 11.9, - 0.2, () => crate( g, r, 0.7, 0.5, 0.55 ) ); this.block( - 11.9, 11.4, 2.2, 1.5, 1.2 );
    at( - 12.9, 13.0, 0.8, () => suitcase( g, r, 0.9, 0.30, 0.55, [ 0.55, 0.42, 0.34 ] ) ); at( - 12.95, 13.0, 1.1, () => suitcase( g, r, 0.72, 0.24, 0.46, [ 0.8, 0.52, 0.34 ] ), 0.31 ); this.block( - 12.9, 13, 1.1, 1.0, 0.6 );
    at( - 14.8, 4.4, 1.3, () => cart( g, r ) ); this.block( - 14.8, 4.4, 1.9, 2.2, 1.1 );
    for ( const [ x, z, a ] of [ [ - 14.9, 15.5, 1.5 ], [ - 14.9, - 5.5, 1.62 ], [ - 14.9, - 23, 1.5 ], [ 14.9, - 3, - 1.57 ], [ - 21.5, 11, 1.57 ] ] ) { at( x, z, a, () => bench( g, r, 2.0, [ r.int( 0, 11 ) ] ) ); this.block( x, z, 0.9, 2.1, 1 ); }
    at( - 19.6, 60.9, 0.5, () => crate( g, r, 1.0, 0.8, 0.8 ) ); at( - 18.9, 62.2, - 0.3, () => crate( g, r, 0.8, 0.55, 0.65, true ) ); at( - 19.7, 60.8, 0.2, () => suitcase( g, r, 0.8, 0.26, 0.5, [ 0.6, 0.45, 0.34 ] ), 0.83 ); this.block( - 19.4, 61.4, 2.0, 2.4, 1.2 );
    // Smashed crate and card between the bench and the third case
    for ( let i = 0; i < 16; i ++ ) at( - 13.75 + r.range( - 0.9, 0.9 ), 42.7 + r.range( - 0.8, 0.8 ), r() * 6, () => { g.set( r(), 0.5, WOODX ).tint( 0.95, 0.76, 0.52 ).cbox( 0, 0.012 + i * 0.004, 0, r.range( 0.3, 0.8 ), 0.018, r.range( 0.07, 0.13 ), 0.004 ); }, 0, r.range( - 0.05, 0.05 ), r.range( - 0.12, 0.05 ) );
    at( - 14.3, 43.0, 0.4, () => crate( g, r, 0.6, 0.30, 0.45, true ) );
    this.kiosk( g, r ); this.block( - 12, - 21, 3.2, 3.2, 3 );

    // Lamps on the piers, station clock, hanging lanterns, slack cables
    for ( const [ x, z, ry, y ] of [ [ - COL_X + 0.42, 45, 0, 7.7 ], [ - COL_X, 36.42, - Math.PI / 2, 6.6 ], [ - COL_X + 0.42, 27, 0, 7.4 ], [ - COL_X + 0.42, 54, 0, 7.4 ], [ - COL_X + 0.42, 9, 0, 7.4 ], [ - COL_X + 0.42, - 9, 0, 7.4 ], [ COL_X - 0.42, 36, Math.PI, 7.0 ], [ COL_X, 45.42, - Math.PI / 2, 6.6 ], [ COL_X - 0.42, 18, Math.PI, 7.0 ], [ COL_X - 0.42, - 9, Math.PI, 7.0 ] ] ) { g.at( x, y, z, ry ); lamp( g, r ); g.pop(); }
    this.clock( parent, g, r, - COL_X + 0.42, 6.85, 36 ); this.clock( parent, g, r, COL_X - 0.42, 6.85, 0, Math.PI );
    g.tint( 0.03, 0.028, 0.026 );
    for ( let i = 0; i < 30; i ++ ) { const k = r.int( 1, 15 ), s = r.sign(), z0 = bayZ( k ), z1 = z0 - BAY * r.pick( [ 1, 1, 2 ] ), y = GIRDER_TOP - r.range( 0.4, 2 ), sag = r.range( 0.4, 1.7 ), x = s * ( COL_X - r.range( 0.2, 0.5 ) ), pts = []; for ( let j = 0; j <= 14; j ++ ) { const t = j / 14; pts.push( [ x, y - sag * 4 * t * ( 1 - t ), z0 + ( z1 - z0 ) * t ] ); } g.set( r(), 0.2, PLAIN ).tube( pts, r.range( 0.007, 0.014 ), 4 ); }
    for ( let i = 0; i < 9; i ++ ) { const s = r.sign(), x = s * ( COL_X - 0.4 ), z = r.range( - 40, 52 ), l = r.range( 2, 6 ), pts = []; for ( let j = 0; j <= 10; j ++ ) pts.push( [ x + Math.sin( j * 0.5 ) * 0.05, GIRDER_TOP - 1.7 - l * j / 10, z + 0.04 * j ] ); g.set( r(), 0.2, PLAIN ).tube( pts, 0.010, 4 ); }

    this.debris( parent, g, r );
    inStretches( g.build(), 9, surface( 'mixed' ), m => { m.castShadow = m.receiveShadow = true; m.name = 'furniture and luggage'; parent.add( m ); } );
    this.signs( parent ); this.webs( parent, r );
  }

  kiosk( g, r ) {
    const x = - 12, z = - 21; g.at( x, 0, z ); g.tint( 0.42, 0.40, 0.30 );
    for ( const sx of [ - 1, 1 ] ) for ( const sz of [ - 1, 1 ] ) g.set( r(), 0.5, WOOD ).cbox( sx * 1.4, 1.35, sz * 1.4, 0.14, 2.7, 0.14, 0.01 );
    for ( const ry of [ 0, 1, 2, 3 ] ) { g.at( 0, 0, 0, ry * Math.PI / 2 ); for ( let i = 0; i < 14; i ++ ) g.set( r(), 0.4, WOOD ).cbox( - 1.3 + i * 0.2, 0.55, 1.4, 0.185, 1.1, 0.03, 0.006 ); g.set( r(), 0.5, WOODX ).cbox( 0, 1.13, 1.42, 2.8, 0.09, 0.16, 0.01 ); g.cbox( 0, 2.6, 1.42, 2.9, 0.22, 0.12, 0.01 ); for ( const q of [ - 0.47, 0.47 ] ) g.cbox( q, 1.85, 1.4, 0.06, 1.4, 0.05, 0.008 ); g.pop(); }
    g.tint( 0.2, 0.17, 0.14 ).set( 0.4, 0.4, METAL ); for ( const ry of [ 0, 1, 2, 3 ] ) { g.at( 0, 0, 0, ry * Math.PI / 2 ); g.quad( [ - 1.8, 2.72, 1.8 ], [ 1.8, 2.72, 1.8 ], [ 0, 3.65, 0 ], [ 0, 3.65, 0 ] ); g.pop(); } g.box( 0, 2.70, 0, 3.6, 0.05, 3.6 ); g.pop();
  }

  clock( parent, g, r, x, y, z, ry = 0 ) {
    g.at( x, y, z, ry ); g.tint( 1, 1, 1 ).set( r(), 0.6, METAL, PART.lamp );
    g.cbox( 0.03, 0.15, 0, 0.06, 1.5, 0.24, 0.02 ); g.tube( [ [ 0.03, 0.78, 0 ], [ 0.5, 0.95, 0 ], [ 1.05, 0.98, 0 ], [ 1.15, 0.86, 0 ], [ 1.1, 0.72, 0 ] ], 0.03, 7 ); g.tube( [ [ 0.03, - 0.45, 0 ], [ 0.16, - 0.3, 0 ], [ 0.27, 0.0, 0 ], [ 0.35, 0.1, 0 ] ], 0.026, 7 );
    for ( const [ cx, cy, k, s ] of [ [ 0.24, 0.55, 0.20, 1 ], [ 0.20, 0.1, 0.13, - 1 ], [ 0.52, 0.82, 0.10, 1 ] ] ) { const p = []; for ( let i = 0; i <= 22; i ++ ) { const a = i / 22 * 8.5 * s, q = k * ( 1 - i / 26 ); p.push( [ cx + Math.cos( a ) * q, cy + Math.sin( a ) * q, 0 ] ); } g.tube( p, 0.013, 5 ); }
    const R = 0.70; g.at( 1.08, 0, 0, 0, Math.PI / 2 ); g.lathe( [ [ R - 0.05, - 0.17 ], [ R - 0.03, - 0.20 ], [ R + 0.03, - 0.20 ], [ R + 0.06, - 0.15 ], [ R + 0.03, - 0.09 ], [ R + 0.03, 0.09 ], [ R + 0.06, 0.15 ], [ R + 0.03, 0.20 ], [ R - 0.03, 0.20 ], [ R - 0.05, 0.17 ] ], 48 ); g.pop();
    const hand = ( a, l, w, zz, s ) => { const q = a * s; g.beam( [ 1.08 - Math.sin( q ) * 0.12 * l, - Math.cos( a ) * 0.12 * l, zz ], [ 1.08 + Math.sin( q ) * l, Math.cos( a ) * l, zz ], w, 0.012, [ 0, 0, 1 ] ); };
    for ( const s of [ 1, - 1 ] ) { hand( TAU * ( 9 + 57 / 60 ) / 12, 0.34, 0.05, s * 0.178, s ); hand( TAU * 57 / 60, 0.52, 0.032, s * 0.188, s ); } g.pop();
    const mat = this.faceMat ??= new MeshStandardMaterial( { map: clockFace(), roughness: 0.45, envMapIntensity: 0.4 } );
    for ( const s of [ 1, - 1 ] ) { const f = new Mesh( new CircleGeometry( 0.67, 48 ), mat ); f.position.set( x + Math.cos( ry ) * 1.08, y, z + s * 0.168 ); f.rotation.y = s > 0 ? 0 : Math.PI; f.receiveShadow = true; f.name = 'clock face'; parent.add( f ); }
  }

  signs( parent ) {
    const board = ( tex, w, h, x, y, z, ry, rz = 0 ) => { const m = new Mesh( new PlaneGeometry( w, h ), new MeshStandardMaterial( { map: tex, roughness: 0.5, metalness: 0.1, side: DoubleSide, envMapIntensity: 0.4 } ) ); m.position.set( x, y, z ); m.rotation.set( 0, ry, rz ); m.castShadow = m.receiveShadow = true; m.name = 'sign'; parent.add( m ); };
    board( enamelSign( [ 'PLATFORM 1' ], { seed: 3 } ), 2.6, 0.65, - WALL_X + 0.16, 7.75, 40.5, Math.PI / 2, 0.02 ); board( enamelSign( [ 'WAITING ROOM' ], { seed: 4, bg: '#40211a' } ), 2.4, 0.6, - WALL_X + 0.16, 7.75, 58.5, Math.PI / 2, - 0.05 );
    board( enamelSign( [ 'WAY OUT' ], { seed: 5, w: 768 } ), 1.5, 0.5, - COL_X, 4.0, 54 - 0.47, Math.PI ); board( enamelSign( [ 'PLATFORM 2' ], { seed: 8 } ), 2.6, 0.65, WALL_X - 0.16, 7.75, 49.5, - Math.PI / 2, - 0.03 ); board( enamelSign( [ 'PASSENGERS MUST NOT', 'CROSS THE LINE' ], { seed: 9, h: 340, bg: '#d0c6ab', fg: '#2b1d16' } ), 1.7, 0.57, - COL_X + 0.44, 3.1, 27, Math.PI / 2, 0.015 );
    board( enamelSign( [ 'BOOKING OFFICE' ], { seed: 10, bg: '#1f2c22' } ), 3.0, 0.75, - 11.4, 8.7, Z0 - 0.25, Math.PI );
  }

  debris( parent, g, r ) {
    const inst = ( geo, list, name, cast = true ) => { const m = new InstancedMesh( geo, surface( 'mixed' ), list.length ); list.forEach( ( a, i ) => m.setMatrixAt( i, a ) ); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.name = name; m.userData.noReflect = true; parent.add( m ); };
    const q = new Quaternion(), e = new Euler(), place = ( x, z, s, y = 0, flat = false ) => { e.set( flat ? r.range( - 0.06, 0.06 ) : r() * 6, r() * 6, flat ? r.range( - 0.06, 0.06 ) : r() * 6 ); q.setFromEuler( e ); return new Matrix4().compose( new Vector3( x, floorHeight( x, z ) + y, z ), q, new Vector3( s, s, s ) ); };
    // Plaster, brick and stone fallen from particular bays
    const falls = [ [ - 20.6, 42.5, 1.5, 90 ], [ 20.5, 39.5, 1.7, 90 ], [ - 19.8, 20, 1.6, 60 ], [ 12, 28, 1.5, 40 ], [ - 6.4, 24, 1.3, 40 ], [ - 20.8, 56, 1.2, 40 ], [ - 9, - 4, 2, 60 ], [ 19, 2, 2, 60 ], [ - 15.8, 48.6, 0.9, 26 ], [ - 10.2, 60.2, 1.2, 16 ], [ - 5.6, 48.4, 0.8, 14 ] ], P = [], B = [];
    for ( const [ x, z, s, n ] of falls ) for ( let i = 0; i < n; i ++ ) { const a = r() * TAU, d = Math.sqrt( - 2 * Math.log( 1 - r() * 0.95 ) ) * s * 0.6, k = r.range( 0.015, 0.05 ) + ( r() < 0.12 ? r.range( 0.04, 0.11 ) : 0 ), X = x + Math.cos( a ) * d, Z = z + Math.sin( a ) * d; if ( X > PLAT_L - 0.2 && X < 4.3 ) continue; ( r() < 0.7 ? P : B ).push( place( X, Z, k, k * 0.35 ) ); }
    for ( let i = 0; i < 900; i ++ ) { const x = r.range( - 22, PLAT_L - 0.2 ), z = r.range( - 30, 72 ); if ( fbm( x * 0.6 + 8, z * 0.6, 3 ) > 0.52 ) P.push( place( x, z, r.range( 0.004, 0.018 ), 0.003 ) ); }
    const size = m => Math.hypot( m.elements[ 0 ], m.elements[ 1 ], m.elements[ 2 ] ), chunk = ( list, zone, tint, name ) => { for ( const [ big, d ] of [ [ true, 2 ], [ false, 1 ] ] ) { const sel = list.filter( m => size( m ) > 0.032 === big ), b = new GeoBuilder(); if ( ! sel.length ) continue; b.set( 0.4, 0.2, zone ).tint( ...tint ).append( rock( r, d ) ); inst( b.build(), sel, name ); } };
    chunk( P, STONE, [ 1.05, 0.98, 0.86 ], 'plaster rubble' ); chunk( B, BRICK, [ 1.0, 0.82, 0.70 ], 'brick rubble' );
    // Autumn leaves drifted against anything that stops the wind
    const L = []; for ( let i = 0; i < 5200; i ++ ) { let x = r.range( - 22.4, PLAT_L - 0.05 ), z = r.range( - 20, 74 ); const c = Math.min( Math.abs( x + COL_X ) * 0.8 + Math.abs( ( ( z + 4.5 ) % 9 + 9 ) % 9 - 4.5 ) * 0.7, Math.abs( x + WALL_X ), Math.hypot( x + 14.3, z - 52.8 ) * 0.7 ); if ( r() > 0.16 + 1.1 * Math.exp( - c * 0.9 ) + ( fbm( x * 0.7, z * 0.7, 3 ) > 0.56 ? 0.45 : 0 ) ) continue; L.push( place( x, z, r.range( 0.035, 0.085 ), r.range( 0.004, 0.02 ), true ) ); }
    const lf = new GeoBuilder(); lf.set( 0.4, 0, PLAIN ).tint( 0.34, 0.205, 0.10 ); const pts = [ [ 0, - 1, 0.1 ], [ 0.45, - 0.3, 0.28 ], [ 0.35, 0.4, 0.15 ], [ 0, 1, 0.35 ], [ - 0.35, 0.4, 0.2 ], [ - 0.45, - 0.3, 0.1 ] ]; for ( const s of [ 1, - 1 ] ) { const c = lf.v( 0, 0, 0, 0, s, 0 ), v = pts.map( ( [ x, z, y ] ) => lf.v( x, y, z, - x * 0.5, s, - z * 0.3 ) ); for ( let i = 0; i < 6; i ++ ) lf.orientTri( c, v[ i ], v[ ( i + 1 ) % 6 ] ); }
    inst( lf.build(), L, 'fallen leaves', false );
    // Broken roof glass glinting on the floor
    const G = []; for ( const [ x, z, s, n ] of [ [ - 8.6, 47.5, 1.2, 60 ], [ - 5.5, 56.2, 1.1, 46 ], [ - 11, 34, 1.4, 60 ], [ - 7, 18, 1.6, 60 ], [ 9, 40, 1.6, 50 ] ] ) for ( let i = 0; i < n; i ++ ) { const A = r() * TAU, d = Math.sqrt( r() ) * s; G.push( place( x + Math.cos( A ) * d, z + Math.sin( A ) * d, r.range( 0.015, 0.07 ), 0.006, true ) ); }
    const sh = new GeoBuilder(); sh.set( 0.7, 0.2, BRASS ).tint( 0.42, 0.45, 0.43 ).at( 0, 0, 0, 0, - Math.PI / 2 ).plate( [ [ - 1, - 0.6 ], [ 0.7, - 0.9 ], [ 1, 0.2 ], [ - 0.2, 1 ] ], [], 0.05 ).pop(); inst( sh.build(), G, 'glass shards', false );
    // Papers, posters and card
    for ( let i = 0; i < 74; i ++ ) { const near = i < 30, x = near ? - 14.6 + r.range( - 2.4, 3.2 ) : r.range( - 21, - 5 ), z = near ? 53.9 + r.range( - 1.8, 2.6 ) : r.range( 5, 70 ); if ( Math.hypot( x + 7.5, z - 58 ) < 2.2 ) continue; const card = r.chance( 0.3 ); const age = r.range( 0.5, 1 ); g.at( x, floorHeight( x, z ) + 0.004, z, r() * 6 ); g.set( r(), 0.2, PLAIN ).tint( ...( card ? [ 0.42, 0.29, 0.17 ] : [ 0.60, 0.50, 0.35 ] ).map( ( v, i ) => v * age * ( 1 - ( 1 - age ) * 0.25 * i ) ) ); sheet( g, r, card ? r.range( 0.25, 0.6 ) : r.range( 0.18, 0.36 ), card ? r.range( 0.2, 0.4 ) : r.range( 0.22, 0.45 ), card ? 0.05 : 0.09, 5 ); g.pop(); }
    // Boards dropped from the roof
    for ( const [ x, z, a ] of [ [ - 6.8, 45.4, 0.9 ], [ - 19.2, 44.6, 0.3 ], [ 11.6, 44.5, 1.9 ], [ - 8, 14, 2.2 ], [ 8.2, 27, 0.5 ], [ - 20.4, 53.8, 1.1 ] ] ) { g.at( x, floorHeight( x, z ) + 0.03, z, a, 0, r.range( - 0.02, 0.05 ) ); g.set( r(), 0.4, WOODX ).tint( 0.75, 0.62, 0.48 ).cbox( 0, 0, 0, r.range( 1.4, 3 ), 0.032, 0.28, 0.006 ); g.pop(); }
  }

  webs( parent, r ) {
    const S = 512, c = document.createElement( 'canvas' ); c.width = c.height = S; const x = c.getContext( '2d' ); x.strokeStyle = 'rgba(225,220,205,.55)'; x.lineWidth = 1.1; const A = Array.from( { length: 9 }, ( _, i ) => i / 8 * Math.PI / 2 + r.range( - 0.03, 0.03 ) );
    for ( const a of A ) { x.beginPath(); x.moveTo( 0, 0 ); x.lineTo( Math.cos( a ) * S, Math.sin( a ) * S ); x.stroke(); } for ( let k = 1; k < 26; k ++ ) { const R = k * 18 + r.range( - 4, 4 ); for ( let i = 0; i < 8; i ++ ) { if ( r.chance( 0.16 ) ) continue; const m = ( A[ i ] + A[ i + 1 ] ) / 2; x.beginPath(); x.moveTo( Math.cos( A[ i ] ) * R, Math.sin( A[ i ] ) * R ); x.quadraticCurveTo( Math.cos( m ) * R * 0.90, Math.sin( m ) * R * 0.90, Math.cos( A[ i + 1 ] ) * R, Math.sin( A[ i + 1 ] ) * R ); x.stroke(); } }
    const t = new CanvasTexture( c ); t.colorSpace = SRGBColorSpace; const m = new MeshStandardMaterial( { map: t, transparent: true, side: DoubleSide, depthWrite: false, opacity: 0.55, roughness: 0.8 } );
    const add = ( X, Yy, Z, s, ry, rz ) => { const w = new Mesh( new PlaneGeometry( s, s ), m ); w.position.set( X, Yy, Z ); w.rotation.set( 0, ry, rz ); w.name = 'cobweb'; w.userData.noReflect = true; parent.add( w ); };
    add( - 14.5, 0.75, 46.9, 0.42, 0.5, 0 ); for ( let i = 0; i < 16; i ++ ) { const k = r.int( 1, 12 ), s = r.sign(); add( s * ( COL_X - 0.42 - 0.35 ), r.range( 8.6, 9 ), bayZ( k ) + r.range( - 0.2, 0.2 ), 0.8, s > 0 ? Math.PI : 0, 0 ); } add( - 16.25, 1.95, 45.6, 0.5, 0.2, 0 );
  }
}
