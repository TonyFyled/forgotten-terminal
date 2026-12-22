import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { InstanceLOD, translate } from '../utils/InstanceLOD.js';
import { watchDetail } from '../utils/Detail.js';
import { clamp, makeRng } from '../utils/rng.js';
import { glassMaterial, surface } from '../materials/Materials.js';
import { PART } from '../materials/MetalConfig.js';
import { STRIP, weatherStrip } from '../materials/WeatherMap.js';
import { RAIL_Y, TRACKS } from './Layout.js';

// Car-local frame: y = 0 at rail level, z along the car, +z towards the cab.
const W = 1.48, L = 17.6, SILL = 1.08, BELT = 2.14, WB = 2.30, WT = 3.20, CANT = 3.62, RISE = 0.93, NOSE = 0.95;
export const FRONT_Z = 54.4, PITCH = 18.5, CARS = 7;
export const TRAIN_X = TRACKS[ 1 ];

// Plan outline as an arc-length curve. side: -1 left, +1 right; the cab outline runs left → nose → right.
function makeOutline( cab ) {
  const pts = [];
  const zb = - L / 2, zf = L / 2 - ( cab ? NOSE : 0 );
  if ( cab ) {
    pts.push( [ - W, zb ] ); pts.push( [ - W, zf ] );
    for ( let i = 1; i < 48; i ++ ) { const t = Math.PI * i / 48, c = Math.cos( t ), s = Math.sin( t ), k = 2 / 2.9; pts.push( [ - Math.sign( c ) * Math.abs( c ) ** k * W, zf + Math.abs( s ) ** k * NOSE ] ); }
    pts.push( [ W, zf ], [ W, zb ] );
  } else pts.push( [ - W, zb ], [ - W, zf ] );
  const S = [ 0 ]; for ( let i = 1; i < pts.length; i ++ ) S.push( S[ i - 1 ] + Math.hypot( pts[ i ][ 0 ] - pts[ i - 1 ][ 0 ], pts[ i ][ 1 ] - pts[ i - 1 ][ 1 ] ) );
  const len = S[ S.length - 1 ], raw = u => { u = clamp( u, 0, len ); let i = 1; while ( i < S.length - 1 && S[ i ] < u ) i ++; const t = ( u - S[ i - 1 ] ) / ( S[ i ] - S[ i - 1 ] ); return [ pts[ i - 1 ][ 0 ] + ( pts[ i ][ 0 ] - pts[ i - 1 ][ 0 ] ) * t, pts[ i - 1 ][ 1 ] + ( pts[ i ][ 1 ] - pts[ i - 1 ][ 1 ] ) * t ]; };
  const at = u => { const [ x, z ] = raw( u ), a = raw( u - 0.03 ), b = raw( u + 0.03 ); let tx = b[ 0 ] - a[ 0 ], tz = b[ 1 ] - a[ 1 ]; const l = Math.hypot( tx, tz ); tx /= l; tz /= l; return { x, z, nx: - tz, nz: tx }; };
  return { at, len, straight: zf - zb, zb, noseLen: cab ? len - 2 * ( zf - zb ) : 0 };
}

export class Train {

  constructor( parent, colliders ) {
    this.group = new Group(); this.group.position.set( TRAIN_X, RAIL_Y, 0 ); this.group.name = 'train'; parent.add( this.group );
    const paint = surface( 'train' ), glass = glassMaterial( { name: 'train-glass', glow: 0.012, tint: 0x6d6a62, opacityScale: 0.92 } );
    this.centers = Array.from( { length: CARS }, ( _, i ) => FRONT_Z - L / 2 - PITCH * i );
    this.carriages = [];
    this.centers.forEach( ( z, i ) => {
      const car = this.car( i === 0, 900 + i * 13, i < 2 ? 2 : i < 4 ? 1 : 0, i === 0 ? 'cab' : i % 2 ? 'coachA' : 'coachB', i < 3 );
      const m = new Mesh( car.body.build(), paint ); m.castShadow = m.receiveShadow = true; m.position.z = z; m.name = `carriage ${ i + 1 }`; this.group.add( m ); watchDetail( m ); this.carriages.push( m );
      const gm = new Mesh( car.glass, glass ); gm.position.z = z; gm.renderOrder = 2; gm.name = `carriage ${ i + 1 } glazing`; this.group.add( gm );
      colliders.push( { x0: TRAIN_X - W - 0.25, x1: TRAIN_X + W + 0.25, z0: z - L / 2 - 0.6, z1: z + L / 2 + ( i ? 0.6 : 0.8 ), y0: - 1, y1: 4.6 } );
    } );
    const bogies = this.centers.flatMap( z => [ - 5.9, 5.7 ].map( o => translate( 0, 0, z + o ) ) );
    new InstanceLOD( this.group, [ { geo: bogie( true ), far: 26 }, { geo: bogie( false ), far: 1e9 } ], paint, bogies, { name: 'bogies' } );
  }

  // `strip` is this carriage's row on the joint map; the first carriage to use a row also paints it.
  car( cab, seed, lod, strip, paints ) {
    const g = new GeoBuilder(), r = makeRng( seed ), O = makeOutline( cab ), hue = r.range( 0.88, 1.08 );
    g.tint( hue, hue * r.range( 0.97, 1.02 ), hue * r.range( 0.93, 1.03 ) );
    g.bias = r.range( 0.36, 0.66 );                                  // each carriage has aged at its own pace
    const panes = { p: [], uv: [], a: [], i: [], n: [] }, map = paints ? weatherStrip( strip ) : null;
    const runs = cab ? [ { u0: 0, u1: O.len, flip: false } ] : [ { u0: 0, u1: O.len, flip: false }, { u0: 0, u1: O.len, flip: true } ];
    for ( const run of runs ) {
      // M maps (arc length, height, offset) to the car; the coach's right side is the left side turned about y
      const M = ( u, v, o = 0 ) => { const q = O.at( u ), t = tumble( v ); const x = q.x + q.nx * ( o + t ), z = q.z + q.nz * ( o + t ); return run.flip ? [ - x, v, - z ] : [ x, v, z ]; };
      const N = u => { const q = O.at( u ); return run.flip ? [ - q.nx, 0, - q.nz ] : [ q.nx, 0, q.nz ]; };
      const { windows, doors } = openings( O, cab, run.flip, r );
      if ( map ) weatherSide( map, run.flip ? 18 : 0, O, windows, doors );
      this.shell( g, M, N, O, windows, doors, lod );
      for ( const w of windows ) { frame( g, M, w, lod ); this.pane( panes, M, N, w, r, w.pane ); }
      for ( const d of doors ) this.door( g, M, N, d, panes, r, lod );
      // Beltrails, gutter and sole bar run the length of the body and round the nose
      const line = ( v, sec, zone, edge = 0.45 ) => { const n = cab ? 90 : 18, fr = []; for ( let i = 0; i <= n; i ++ ) { let u = O.len * i / n; if ( cab ) { const a = O.straight, b = O.noseLen, k = i / n; u = k < 0.15 ? a * k / 0.15 : k > 0.85 ? a + b + a * ( k - 0.85 ) / 0.15 : a + b * ( k - 0.15 ) / 0.7; } const nn = N( u ); fr.push( { o: M( u, v ), u: nn, v: [ 0, 1, 0 ] } ); } g.set( r(), edge, zone ).sweep( sec, fr, { closed: false } ); };
      line( BELT, [ [ 0, - 0.035 ], [ 0.018, - 0.028 ], [ 0.026, 0 ], [ 0.018, 0.028 ], [ 0, 0.035 ] ], 1, 0.6 );
      line( BELT - 0.14, [ [ 0, - 0.016 ], [ 0.014, - 0.010 ], [ 0.014, 0.010 ], [ 0, 0.016 ] ], 1, 0.5 );
      line( WT + 0.16, [ [ 0, - 0.02 ], [ 0.016, - 0.012 ], [ 0.016, 0.012 ], [ 0, 0.02 ] ], 0, 0.5 );
      line( CANT, [ [ 0, - 0.05 ], [ 0.03, - 0.045 ], [ 0.085, - 0.02 ], [ 0.09, 0.03 ], [ 0.07, 0.03 ], [ 0.06, 0.0 ], [ 0, 0.01 ] ], 2, 0.75 );
      line( SILL, [ [ 0, - 0.17 ], [ 0.02, - 0.17 ], [ 0.02, - 0.03 ], [ 0.045, - 0.02 ], [ 0.045, 0.03 ], [ 0, 0.05 ] ], 3, 0.8 );
      // Panel seams with rivets
      if ( lod > 0 ) for ( let u = 0.75; u < O.len - 0.4; u += 1.5 ) {
        if ( [ ...windows, ...doors ].some( w => u > w.u0 - 0.06 && u < w.u1 + 0.06 && w.v0 < BELT ) ) continue;
        const n = N( u ), a = M( u, SILL + 0.05, 0.004 ), b = M( u, BELT - 0.17, 0.004 ); g.set( r(), 0.55, 1 ).beam( a, b, 0.05, 0.010, n );
        if ( lod > 1 ) for ( let v = SILL + 0.12; v < BELT - 0.2; v += 0.10 ) { const p = M( u, v, 0.009 ); g.rivet( ...p, ...n, 0.010, true ); }
      }
      if ( lod > 1 ) for ( let u = 0.1; u < O.len; u += 0.12 ) { const p = M( u, SILL + 0.10, 0.002 ); if ( ! doors.some( w => u > w.u0 && u < w.u1 ) ) g.set( 0.4, 0.7, 1 ).rivet( ...p, ...N( u ), 0.009, true ); }
    }
    mapSides( g, O, cab, strip );
    this.roof( g, O, cab, r, lod );
    this.ends( g, cab, r );
    this.interior( g, cab, r, lod );
    this.underframe( g, r, lod );
    if ( cab ) this.cabFront( g, O, r );
    const geo = new BufferGeometry(); geo.setAttribute( 'position', new BufferAttribute( new Float32Array( panes.p ), 3 ) ); geo.setAttribute( 'normal', new BufferAttribute( new Float32Array( panes.n ), 3 ) ); geo.setAttribute( 'uv', new BufferAttribute( new Float32Array( panes.uv ), 2 ) ); geo.setAttribute( 'aPane', new BufferAttribute( new Float32Array( panes.a ), 4 ) ); geo.setIndex( panes.i );
    return { body: g, glass: geo };
  }

  shell( g, M, N, O, windows, doors, lod ) {
    const holes = [ ...windows, ...doors ], us = new Set( [ 0, O.len ] ), vs = new Set( [ SILL, SILL + 0.16, SILL + 0.45, BELT, BELT + 0.02, WT + 0.16, CANT ] );
    const step = lod > 1 ? 0.4 : 0.8; for ( let u = 0; u < O.len; u += step ) us.add( u );
    if ( O.noseLen ) for ( let i = 0; i <= 40; i ++ ) us.add( O.straight + O.noseLen * i / 40 );
    for ( const h of holes ) { for ( const u of [ h.u0 - 0.13, h.u0, h.u1, h.u1 + 0.13 ] ) us.add( clamp( u, 0, O.len ) ); for ( const v of [ h.v0 - 0.12, h.v0, h.v1, h.v1 + 0.1 ] ) vs.add( clamp( v, SILL, CANT ) ); }
    const uniq = s => [ ...s ].sort( ( a, b ) => a - b ).filter( ( x, i, a ) => i === 0 || x - a[ i - 1 ] > 0.004 ), U = uniq( us ), V = uniq( vs );
    const wear = ( u, v ) => {
      let e = 0.55 * Math.max( 0, 1 - ( v - SILL ) / 0.42 ) + 0.35 * Math.max( 0, 1 - ( CANT - v ) / 0.2 );
      for ( const h of holes ) { const du = Math.max( h.u0 - u, u - h.u1, 0 ), dv = Math.max( h.v0 - v, v - h.v1, 0 ), below = v < h.v0 && du < 0.02; e = Math.max( e, 0.9 * Math.max( 0, 1 - Math.hypot( du, dv ) / ( below ? 0.34 : 0.15 ) ) ); }
      return e;
    };
    for ( let i = 0; i < U.length - 1; i ++ ) for ( let j = 0; j < V.length - 1; j ++ ) {
      const uc = ( U[ i ] + U[ i + 1 ] ) / 2, vc = ( V[ j ] + V[ j + 1 ] ) / 2; if ( holes.some( h => uc > h.u0 && uc < h.u1 && vc > h.v0 && vc < h.v1 ) ) continue;
      const n0 = N( U[ i ] ), n1 = N( U[ i + 1 ] ), zone = vc < BELT ? 1 : 0;
      for ( const [ o, s, z ] of [ [ 0, 1, zone ], [ - 0.07, - 1, 4 ] ] ) {
        g.set( 0.37 + zone * 0.2, 0, z ); const q = ( u, v, n ) => g.v( ...M( u, v, o ), n[ 0 ] * s, 0, n[ 2 ] * s, wear( u, v ) );
        const a = q( U[ i ], V[ j ], n0 ), b = q( U[ i + 1 ], V[ j ], n1 ), c = q( U[ i + 1 ], V[ j + 1 ], n1 ), d = q( U[ i ], V[ j + 1 ], n0 ); g.orientTri( a, b, c ); g.orientTri( a, c, d );
      }
    }
  }

  pane( P, M, N, w, r, kind, inset = - 0.035 ) {
    // Kinds: 0 intact and filthy, 1 cracked, 2 holed, 3 only shards left, 4 gone
    const k = kind ?? ( u => u < 0.12 ? 0 : u < 0.24 ? 1 : u < 0.62 ? 2 : u < 0.88 ? 3 : 4 )( r() ); if ( k === 4 ) return;
    const dmg = [ 0, r.range( 0.15, 0.33 ), r.range( 0.55, 0.85 ), r.range( 0.95, 1.18 ) ][ k ], b = P.p.length / 3, n = N( ( w.u0 + w.u1 ) / 2 ), seg = 3;
    const pane = [ r(), r.range( 0.35, 0.95 ), dmg, ( w.v1 - w.v0 ) / ( w.u1 - w.u0 ) ];
    for ( let i = 0; i <= seg; i ++ ) for ( const j of [ 0, 1 ] ) { P.p.push( ...M( w.u0 + ( w.u1 - w.u0 ) * i / seg, j ? w.v1 : w.v0, inset ) ); P.n.push( ...n ); P.uv.push( i / seg, j ); P.a.push( ...pane ); }
    for ( let i = 0; i < seg; i ++ ) { const a = b + i * 2; P.i.push( a, a + 2, a + 1, a + 1, a + 2, a + 3 ); }
  }

  door( g, M, N, d, panes, r, lod ) {
    frame( g, M, d, lod, 0.055, 0.02, 0.025 );
    const n = N( ( d.u0 + d.u1 ) / 2 ), w = d.u1 - d.u0, slide = d.open || 0, u0 = d.u0 + slide, o = slide ? - 0.10 : - 0.045;
    const bar = ( ua, va, ub, vb, zone, t = 0.03, oo = o ) => { const A = M( ua, va, oo ), B = M( ub, va, oo ), C = M( ub, vb, oo ), D = M( ua, vb, oo ); const back = p => [ p[ 0 ] - n[ 0 ] * t, p[ 1 ], p[ 2 ] - n[ 2 ] * t ]; g.set( r(), 0.45, zone ); oriented( g, A, B, C, D, n ); oriented( g, back( A ), back( B ), back( C ), back( D ), n.map( q => - q ) ); oriented( g, A, B, back( B ), back( A ), [ 0, - 1, 0 ] ); oriented( g, D, C, back( C ), back( D ), [ 0, 1, 0 ] ); };
    const wv0 = WB + 0.02, wv1 = d.v1 - 0.16;
    bar( u0, d.v0, u0 + w, BELT - 0.02, 1 ); bar( u0, BELT - 0.02, u0 + w, wv0, 0 ); bar( u0, wv1, u0 + w, d.v1, 0 ); bar( u0, wv0, u0 + 0.12, wv1, 0 ); bar( u0 + w - 0.12, wv0, u0 + w, wv1, 0 );
    bar( u0 + 0.1, d.v0 + 0.14, u0 + w - 0.1, BELT - 0.22, 1, 0.02, o + 0.012 );
    this.pane( panes, M, N, { u0: u0 + 0.11, u1: u0 + w - 0.11, v0: wv0 - 0.01, v1: wv1 + 0.01 }, r, undefined, o - 0.015 );
    // Handrails and folding steps
    g.set( r(), 0.6, PART.handled ); for ( const u of [ d.u0 - 0.10, d.u1 + 0.10 ] ) g.tube( [ M( u, SILL + 0.55, 0.0 ), M( u, SILL + 0.57, 0.06 ), M( u, SILL + 1.55, 0.06 ), M( u, SILL + 1.57, 0.0 ) ], 0.014, 5 );
    if ( lod > 0 ) for ( const [ y, out ] of [ [ 0.74, 0.06 ], [ 0.42, 0.17 ] ] ) {
      const a = M( d.u0 + 0.04, y, out ), b = M( d.u1 - 0.04, y, out ), mid = [ ( a[ 0 ] + b[ 0 ] ) / 2 - n[ 0 ] * 0.12, y, ( a[ 2 ] + b[ 2 ] ) / 2 - n[ 2 ] * 0.12 ];
      g.set( r(), 0.8, PART.handled ).cbox( mid[ 0 ], y, mid[ 2 ], Math.abs( n[ 0 ] ) > 0.5 ? 0.25 : w, 0.028, Math.abs( n[ 0 ] ) > 0.5 ? w : 0.25, 0.008 );
      for ( const e of [ a, b ] ) g.beam( [ e[ 0 ] - n[ 0 ] * 0.2, SILL - 0.1, e[ 2 ] - n[ 2 ] * 0.2 ], [ e[ 0 ] - n[ 0 ] * 0.12, y, e[ 2 ] - n[ 2 ] * 0.12 ], 0.05, 0.012, [ 0, 0, 1 ] );
    }
  }

  roof( g, O, cab, r, lod ) {
    const rows = lod > 0 ? 12 : 8, spineF = L / 2 - 2.1, zone = 2, W2 = W + 0.05;
    const P = ( x, z, a ) => { const sz = cab ? Math.min( z, spineF ) : z, c = Math.cos( a ); return [ x * c, CANT + 0.02 + RISE * Math.pow( Math.sin( a ), 0.92 ), sz + ( z - sz ) * c ]; };
    const cols = [];
    if ( cab ) { for ( let i = 0; i <= 14; i ++ ) cols.push( O.straight * i / 14 ); for ( let i = 1; i <= 36; i ++ ) cols.push( O.straight + O.noseLen * i / 36 ); for ( let i = 1; i <= 14; i ++ ) cols.push( O.straight + O.noseLen + O.straight * i / 14 ); }
    const grid = cab ? cols.map( u => { const q = O.at( u ); return [ q.x * W2 / W, q.z + q.nz * 0.05 ]; } ) : null;
    const patch = ( pts ) => {
      const base = g.vertexCount, A = pts.length; g.set( r(), 0, zone );
      for ( let i = 0; i < A; i ++ ) for ( let j = 0; j <= rows; j ++ ) {
        const a = Math.PI / 2 * Math.min( j / rows, 0.9995 ), p = P( pts[ i ][ 0 ], pts[ i ][ 1 ], a ), e = 0.02, p2 = P( pts[ i ][ 0 ], pts[ i ][ 1 ], Math.min( a + e, 1.5707 ) ), p0 = P( pts[ i ][ 0 ], pts[ i ][ 1 ], Math.max( a - e, 0.0001 ) );
        const i0 = pts[ Math.max( 0, i - 1 ) ], i1 = pts[ Math.min( A - 1, i + 1 ) ], q0 = P( i0[ 0 ], i0[ 1 ], a ), q1 = P( i1[ 0 ], i1[ 1 ], a );
        const t = [ p2[ 0 ] - p0[ 0 ], p2[ 1 ] - p0[ 1 ], p2[ 2 ] - p0[ 2 ] ], s = [ q1[ 0 ] - q0[ 0 ], q1[ 1 ] - q0[ 1 ], q1[ 2 ] - q0[ 2 ] ];
        let n = [ t[ 1 ] * s[ 2 ] - t[ 2 ] * s[ 1 ], t[ 2 ] * s[ 0 ] - t[ 0 ] * s[ 2 ], t[ 0 ] * s[ 1 ] - t[ 1 ] * s[ 0 ] ]; const l = Math.hypot( ...n ); n = l < 1e-9 || j > rows - 1 ? [ 0, 1, 0 ] : n.map( v => v / l ); if ( n[ 1 ] < 0 ) n = n.map( v => - v );
        g.v( ...p, ...n, 0.65 * Math.max( 0, 1 - j / 3 ) );
      }
      for ( let i = 0; i < A - 1; i ++ ) for ( let j = 0; j < rows; j ++ ) { const a = base + i * ( rows + 1 ) + j, b = a + 1, c = a + rows + 1, d = c + 1; g.orientTri( a, c, b ); g.orientTri( b, c, d ); }
    };
    if ( cab ) patch( grid ); else for ( const s of [ - 1, 1 ] ) patch( Array.from( { length: 15 }, ( _, i ) => [ s * W2, - L / 2 + L * i / 14 ] ) );
    // Sheet joints, ventilators, conduit
    for ( let z = - L / 2 + 0.03; z < ( cab ? spineF : L / 2 ); z += 1.25 ) { const fr = Array.from( { length: 17 }, ( _, i ) => { const a = Math.PI * i / 16, s = a < Math.PI / 2 ? 1 : - 1, b = s > 0 ? a : Math.PI - a, p = P( s * W2, z, b ), nx = Math.cos( a ) * 0.8, ny = Math.sin( a ) + 0.2, l = Math.hypot( nx, ny ); return { o: p, u: [ 0, 0, 1 ], v: [ nx / l, ny / l, 0 ] }; } ); g.set( r(), 0.8, zone ).sweep( [ [ - 0.035, 0 ], [ - 0.028, 0.014 ], [ 0.028, 0.014 ], [ 0.035, 0 ] ].reverse(), fr, { closed: false } ); }
    const top = CANT + RISE;
    for ( let z = - L / 2 + 1.6; z < ( cab ? spineF - 0.6 : L / 2 - 1 ); z += 2.5 ) for ( const s of [ - 1, 1 ] ) { if ( r.chance( 0.15 ) ) continue; g.set( r(), 0.6, zone ).cbox( s * 0.52, top - 0.03, z, 0.26, 0.16, 0.42, 0.05 ); g.cbox( s * 0.52, top + 0.07, z, 0.34, 0.035, 0.5, 0.012 ); }
    g.set( r(), 0.6, 3 ).beam( [ 0.95, top - 0.24, - L / 2 ], [ 0.95, top - 0.24, L / 2 - 3 ], 0.06, 0.05 );
    if ( cab ) { g.cbox( 0, top + 0.07, - 1.5, 0.95, 0.2, 2.6, 0.05 ); for ( let i = 0; i < 9; i ++ ) g.box( 0, top + 0.18, - 2.6 + i * 0.27, 0.8, 0.03, 0.1 ); }
  }

  ends( g, cab, r ) {
    const cap = ( z, dir ) => {
      const o = [ [ - W, SILL ], [ W, SILL ], [ W, CANT ] ]; for ( let i = 1; i < 16; i ++ ) { const a = Math.PI * i / 16; o.push( [ Math.cos( a ) * W, CANT + 0.02 + RISE * Math.sin( a ) ** 0.92 ] ); } o.push( [ - W, CANT ] );
      g.set( r(), 0.25, 1 ); g.at( 0, 0, z, dir > 0 ? 0 : Math.PI ).plate( o, [ [ [ - 0.42, SILL + 0.06 ], [ 0.42, SILL + 0.06 ], [ 0.42, 3.15 ], [ - 0.42, 3.15 ] ] ], 0.05 ).pop();
      for ( const s of [ - 1, 1 ] ) g.set( r(), 0.6, 3 ).beam( [ s * 0.95, SILL, z + dir * 0.04 ], [ s * 0.95, CANT, z + dir * 0.04 ], 0.05, 0.03, [ 0, 0, 1 ] );
      if ( dir < 0 ) for ( let i = 0; i < 6; i ++ ) { const zz = z - 0.05 - i * 0.15, k = 0.5 - ( i % 2 ) * 0.05; g.set( r(), 0.6, 3 ); g.box( - k, 2.12, zz, 0.06, 2.1, 0.08 ); g.box( k, 2.12, zz, 0.06, 2.1, 0.08 ); g.box( 0, 3.2, zz, 2 * k, 0.06, 0.08 ); }
    };
    cap( - L / 2 + 0.02, - 1 ); if ( ! cab ) cap( L / 2 - 0.02, 1 );
  }

  interior( g, cab, r, lod ) {
    g.tint( 1, 1, 1 ); g.set( 0.4, 0.4, 4 ).box( 0, SILL + 0.02, cab ? - 0.5 : 0, W * 2 - 0.16, 0.06, L - ( cab ? 1.3 : 0.1 ) );
    g.box( 0, CANT + 0.05, cab ? - 0.6 : 0, W * 2 - 0.2, 0.03, L - ( cab ? 2.0 : 0.1 ) );
    if ( lod === 0 ) return;
    for ( let z = - L / 2 + 1.7; z < L / 2 - ( cab ? 3.4 : 1.6 ); z += 1.55 ) for ( const s of [ - 1, 1 ] ) {
      if ( cab && z > - 0.4 && z < 1.4 ) continue; if ( r.chance( 0.12 ) ) continue;
      const x = s * 0.86, t = r.range( - 0.05, 0.05 ); g.tint( 1.5, 0.75, 0.5 ).set( r(), 0.4, 4 );
      g.at( x, SILL + 0.05, z, t ); g.cbox( 0, 0.42, 0.26, 0.95, 0.10, 0.44, 0.03 ); g.cbox( 0, 0.42, - 0.26, 0.95, 0.10, 0.44, 0.03 ); g.cbox( 0, 0.86, 0, 0.95, 0.92, 0.09, 0.03 ); g.tint( 0.8, 0.8, 0.8 ); for ( const q of [ - 0.4, 0.4 ] ) g.box( q, 0.2, 0, 0.04, 0.4, 0.7 ); g.pop();
    }
    g.tint( 0.9, 0.85, 0.75 );
    for ( const s of [ - 1, 1 ] ) for ( const y of [ 0, 0.07 ] ) g.set( r(), 0.5, 4 ).beam( [ s * ( 1.1 + y ), 3.28 + y, - L / 2 + 1.2 ], [ s * ( 1.1 + y ), 3.28 + y, L / 2 - 3 ], 0.03, 0.03 );
    if ( cab ) { g.set( r(), 0.3, 4 ).cbox( 0.0, 1.62, L / 2 - 0.85, 1.9, 0.95, 0.5, 0.04 ); g.at( - 0.62, 2.12, L / 2 - 0.98 ).lathe( [ [ 0.05, 0 ], [ 0.05, 0.12 ], [ 0.17, 0.13 ], [ 0.17, 0.16 ], [ 0, 0.17 ] ], 12 ).pop(); g.box( 0.95, 2.3, L / 2 - 3.0, 0.95, 2.4, 0.04 ); g.box( - 0.95, 2.3, L / 2 - 3.0, 0.95, 2.4, 0.04 ); }
  }

  underframe( g, r, lod ) {
    g.tint( 1, 1, 1 ).set( r(), 0.5, 3 );
    for ( const s of [ - 1, 1 ] ) { g.box( s * 0.55, 0.86, 0, 0.12, 0.26, L - 0.8 ); g.box( s * 1.28, 0.93, 0, 0.09, 0.16, L - 0.9 ); }
    for ( let z = - 7.6; z <= 7.6; z += 1.9 ) g.box( 0, 0.9, z, 2.5, 0.14, 0.1 );
    // Battery boxes, air reservoirs, pipes, truss rods
    for ( const [ x, z, l ] of [ [ - 0.95, - 1.9, 1.5 ], [ 0.95, 1.5, 1.9 ], [ - 0.98, 0.7, 0.9 ] ] ) { g.set( r(), 0.45, 3 ).cbox( x, 0.60, z, 0.62, 0.46, l, 0.03 ); if ( lod ) for ( const q of [ - 0.3, 0.3 ] ) g.cbox( x + Math.sign( x ) * 0.315, 0.60, z + q * l, 0.02, 0.36, l * 0.36, 0.008 ); if ( lod > 1 ) for ( const q of [ - 0.46, 0.46 ] ) for ( const y of [ 0.44, 0.76 ] ) { g.set( 0.5, 0.8, PART.fastener ); g.bolt( x + Math.sign( x ) * 0.31, y, z + q * l, Math.sign( x ), 0, 0, 0.014 ); } }
    g.at( 0.88, 0.58, - 2.0, 0, Math.PI / 2 ).lathe( [ [ 0, - 0.95 ], [ 0.14, - 0.92 ], [ 0.21, - 0.8 ], [ 0.21, 0.8 ], [ 0.14, 0.92 ], [ 0, 0.95 ] ], lod ? 14 : 8 ).pop();
    for ( const s of [ - 1, 1 ] ) g.tube( [ [ s * 1.18, 0.84, - 5 ], [ s * 1.18, 0.34, - 2.6 ], [ s * 1.18, 0.34, 2.6 ], [ s * 1.18, 0.84, 5 ] ], 0.022, 5 );
    for ( const x of [ - 0.3, 0.2, 0.32 ] ) g.tube( [ [ x, 0.74, - L / 2 + 0.3 ], [ x + 0.05, 0.72, 0 ], [ x, 0.74, L / 2 - 0.4 ] ], 0.025, 5 );
    for ( const e of [ - 1, 1 ] ) { const z = e * ( L / 2 - 0.02 ); g.set( r(), 0.7, 3 ).cbox( 0, 0.92, z - e * 0.1, 2.7, 0.34, 0.12, 0.02 ); buffers( g, r, z, e, lod ); if ( lod > 1 ) for ( const s of [ - 1, 1 ] ) for ( const a of [ 0.785, 2.356, 3.927, 5.498 ] ) { g.set( 0.5, 0.8, PART.fastener ); g.bolt( s * 0.89 + Math.cos( a ) * 0.165, 0.92 + Math.sin( a ) * 0.165, z + e * 0.032, 0, 0, e, 0.018, true ); } }
  }

  cabFront( g, O, r ) {
    const z = L / 2, at = ( u, v, o ) => { const q = O.at( u ); return [ q.x + q.nx * o, v, q.z + q.nz * o ]; }, mid = O.len / 2;
    // Roof headlamp in its housing
    g.at( 0, CANT + 0.72, z - 1.28, 0, Math.PI / 2 );
    g.set( r(), 0.6, 2 ).lathe( [ [ 0.24, - 0.75 ], [ 0.31, - 0.35 ], [ 0.31, 0.24 ], [ 0.35, 0.26 ], [ 0.35, 0.34 ], [ 0.29, 0.345 ], [ 0.27, 0.27 ], [ 0.25, 0.22 ] ], 28 );
    g.set( r(), 0.2, 3 ).lathe( [ [ 0.26, 0.28 ], [ 0.17, 0.33 ], [ 0.0, 0.345 ] ], 24 ); g.pop();
    // Marker lamps
    for ( const s of [ - 1, 1 ] ) { g.at( s * 0.92, 1.62, z - 0.23, s * 0.30 ).at( 0, 0, 0, 0, Math.PI / 2 ); g.set( r(), 0.6, 1 ).lathe( [ [ 0.18, - 0.25 ], [ 0.18, 0.13 ], [ 0.21, 0.14 ], [ 0.21, 0.19 ], [ 0.16, 0.195 ], [ 0.15, 0.15 ] ], 20 ); g.set( r(), 0.1, 3 ).lathe( [ [ 0.16, 0.15 ], [ 0.09, 0.19 ], [ 0, 0.2 ] ], 16 ); g.pop().pop(); }
    // Cab-front door outline, number board, handrails, grab irons, wipers
    g.set( r(), 0.5, 1 ).cbox( 0, 1.63, z + 0.012, 0.62, 0.92, 0.03, 0.012 ); g.set( r(), 0.35, 3 ).cbox( 0, 1.63, z + 0.03, 0.46, 0.44, 0.025, 0.01 );
    g.set( r(), 0.55, PART.handled ); for ( const s of [ - 1, 1 ] ) { g.tube( [ at( mid + s * 0.44, 1.35, 0 ), at( mid + s * 0.44, 1.37, 0.07 ), at( mid + s * 0.44, 2.75, 0.07 ), at( mid + s * 0.44, 2.77, 0 ) ], 0.014, 6 ); g.tube( [ at( mid + s * 1.62, 1.3, 0 ), at( mid + s * 1.62, 1.32, 0.07 ), at( mid + s * 1.62, 2.1, 0.07 ), at( mid + s * 1.62, 2.12, 0 ) ], 0.013, 5 ); }
    g.tube( [ at( mid - 0.98, WT + 0.05, 0.03 ), at( mid - 0.86, WB + 0.35, 0.045 ) ], 0.008, 4 ); g.tube( [ at( mid + 0.98, WT + 0.05, 0.03 ), at( mid + 0.76, WB + 0.4, 0.045 ) ], 0.008, 4 );
    // Obstacle deflector and end steps
    g.set( r(), 0.7, 3 ); for ( const s of [ - 1, 1 ] ) { g.cbox( s * 1.05, 0.5, z - 0.25, 0.4, 0.03, 0.3, 0.008 ); g.beam( [ s * 1.22, 0.5, z - 0.25 ], [ s * 1.22, 0.9, z - 0.25 ], 0.05, 0.012 ); g.beam( [ s * 0.88, 0.5, z - 0.25 ], [ s * 0.88, 0.9, z - 0.25 ], 0.05, 0.012 ); }
    g.beam( [ - 1.1, 0.26, z - 0.42 ], [ 1.1, 0.26, z - 0.42 ], 0.03, 0.22, [ 0, 1, 0 ], true );
  }
}

// Rust starts where the bodywork is joined, bent, cut or touched. These marks follow the same openings, seams and
// rivets the geometry is built from; `s` is where this side begins on the strip.
const vm = v => v - 0.9;
function weatherSide( map, s, O, windows, doors ) {
  const r = map.r, clear = u => ! [ ...windows, ...doors ].some( w => u > w.u0 - 0.06 && u < w.u1 + 0.06 && w.v0 < BELT );
  map.line( 0, s, vm( SILL + 0.06 ), s + O.len, vm( SILL + 0.06 ), 0.10, 0.75 ); map.line( 0, s, vm( BELT - 0.03 ), s + O.len, vm( BELT - 0.03 ), 0.045, 0.5 ); map.line( 0, s, vm( CANT - 0.05 ), s + O.len, vm( CANT - 0.05 ), 0.07, 0.7 ); map.line( 0, s, vm( WT + 0.14 ), s + O.len, vm( WT + 0.14 ), 0.03, 0.4 );
  for ( let u = 0.75; u < O.len - 0.4; u += 1.5 ) if ( clear( u ) ) { map.line( 0, s + u, vm( SILL ), s + u, vm( BELT - 0.17 ), 0.04, 0.55 ); for ( let v = SILL + 0.12; v < BELT - 0.2; v += 0.10 ) map.rivet( s + u, vm( v ), 0.011, 0.4 ); }
  for ( let u = 0.1; u < O.len; u += 0.12 ) if ( ! doors.some( w => u > w.u0 && u < w.u1 ) ) map.rivet( s + u, vm( SILL + 0.10 ), 0.010, 0.2 );
  for ( const w of windows ) {
    const c = ( w.u0 + w.u1 ) / 2, hw = ( w.u1 - w.u0 ) / 2;
    map.line( 0, s + w.u0, vm( w.v0 - 0.05 ), s + w.u1, vm( w.v0 - 0.05 ), 0.06, 0.85 ); for ( const e of [ - 1, 1 ] ) { map.line( 0, s + c + e * hw, vm( w.v0 ), s + c + e * hw, vm( w.v1 ), 0.035, 0.45 ); map.spot( 0, s + c + e * hw, vm( w.v0 - 0.03 ), 0.12, 0.13, 0.9 ); map.run( s + c + e * hw * 0.96, vm( w.v0 - 0.05 ), r.range( 0.5, 1.15 ), 0.10, r.range( 0.6, 1 ) ); }   // lower corners go first
    for ( let i = 0, n = r.int( 1, 4 ); i < n; i ++ ) map.run( s + r.range( w.u0, w.u1 ), vm( w.v0 - 0.06 ), r.range( 0.15, 0.9 ), r.range( 0.02, 0.07 ), r.range( 0.3, 0.85 ) );
  }
  for ( const d of doors ) {
    for ( const u of [ d.u0, d.u1 ] ) map.line( 0, s + u, vm( d.v0 ), s + u, vm( d.v1 ), 0.045, 0.6 ); map.line( 0, s + d.u0, vm( d.v0 + 0.03 ), s + d.u1, vm( d.v0 + 0.03 ), 0.09, 0.9 );
    for ( const u of [ d.u0 - 0.10, d.u1 + 0.10 ] ) { map.spot( 2, s + u, vm( SILL + 1.05 ), 0.16, 0.55, 0.85 ); for ( const v of [ SILL + 0.56, SILL + 1.56 ] ) map.rivet( s + u, vm( v ), 0.016, 0.9 ); }    // handrails
    map.spot( 2, s + ( d.u0 + d.u1 ) / 2, vm( d.v0 + 0.10 ), 0.42, 0.20, 1 ); map.spot( 2, s + d.u1 - 0.1, vm( SILL + 1.0 ), 0.16, 0.18, 0.9 );                                  // boots on the sill, hands on the lock
  }
  for ( let u = 0.4; u < O.len; u += r.range( 0.35, 1.3 ) ) map.run( s + u, vm( CANT - 0.06 ), r.range( 0.15, 0.95 ), r.range( 0.02, 0.09 ), r.range( 0.25, 0.8 ) );                    // the gutter overflows
}
// Gives every body-side vertex its place on the joint map.
function mapSides( g, O, cab, strip ) {
  const nose = cab ? Array.from( { length: 241 }, ( _, i ) => { const u = O.straight + O.noseLen * i / 240, q = O.at( u ); return [ q.x, q.z, u ]; } ) : null, zf = O.zb + O.straight, base = STRIP[ strip ] * 64 + 1;
  for ( let k = 0, n = g.vertexCount; k < n; k ++ ) {
    const part = g.d[ k * 4 + 2 ]; if ( part > 1 ) continue; const x = g.p[ k * 3 ], z = g.p[ k * 3 + 2 ]; let u;
    if ( ! cab ) u = x < 0 ? z - O.zb : 18 - z - O.zb; else if ( z <= zf ) u = x < 0 ? z - O.zb : O.len - ( z - O.zb ); else { let best = 1e9; for ( const q of nose ) { const d = ( q[ 0 ] - x ) ** 2 + ( q[ 1 ] - z ) ** 2; if ( d < best ) { best = d; u = q[ 2 ]; } } }
    g.d[ k * 4 + 3 ] = base + clamp( u, 0, 39 );
  }
}

const tumble = v => v < BELT ? - 0.035 * ( ( BELT - v ) / ( BELT - SILL ) ) ** 2 : 0;
function oriented( g, a, b, c, d, n ) {
  const ux = b[ 0 ] - a[ 0 ], uy = b[ 1 ] - a[ 1 ], uz = b[ 2 ] - a[ 2 ], vx = d[ 0 ] - a[ 0 ], vy = d[ 1 ] - a[ 1 ], vz = d[ 2 ] - a[ 2 ];
  ( uy * vz - uz * vy ) * n[ 0 ] + ( uz * vx - ux * vz ) * n[ 1 ] + ( ux * vy - uy * vx ) * n[ 2 ] >= 0 ? g.quad( a, b, c, d ) : g.quad( a, d, c, b );
}

function openings( O, cab, flip, r ) {
  const windows = [], doors = [], uz = z => z - O.zb;
  const win = ( z, w, pane ) => windows.push( { u0: uz( z ) - w / 2, u1: uz( z ) + w / 2, v0: WB, v1: WT, rad: 0.10, pane } );
  if ( cab ) {
    for ( const side of [ 0, 1 ] ) {
      const list = [], dl = []; for ( const [ z, w, k ] of [ [ 5.55, 1.08, 2 ], [ 4.05, 1.08, 3 ], [ 2.55, 1.02, 2 ], [ - 0.75, 0.78, 3 ], [ - 1.95, 0.78, 2 ], [ - 3.15, 0.78 ], [ - 4.35, 0.78 ], [ - 5.55, 0.78 ], [ - 6.6, 0.7 ] ] ) list.push( [ uz( z ) - w / 2, uz( z ) + w / 2, k ] );
      for ( const [ a, b, open ] of [ [ 6.72, 7.5, 0 ], [ 0.42, 1.36, side ? 0.2 : - 0.72 ], [ - 8.25, - 7.45, 0 ] ] ) dl.push( [ uz( a ), uz( b ), open ] );
      const f = u => side ? O.len - u : u;
      for ( const [ a, b, k ] of list ) windows.push( { u0: Math.min( f( a ), f( b ) ), u1: Math.max( f( a ), f( b ) ), v0: WB, v1: WT, rad: 0.12, pane: k } );
      for ( const [ a, b, o ] of dl ) doors.push( { u0: Math.min( f( a ), f( b ) ), u1: Math.max( f( a ), f( b ) ), v0: SILL + 0.02, v1: 3.36, rad: 0.1, open: side ? - o : o } );
    }
    const m = O.len / 2; for ( const [ c, w, k ] of [ [ - 0.98, 0.98, 2 ], [ 0, 0.62, 3 ], [ 0.98, 0.98, 2 ] ] ) windows.push( { u0: m + c - w / 2, u1: m + c + w / 2, v0: WB + 0.05, v1: WT + 0.06, rad: 0.14, pane: k } );
  } else {
    for ( let i = 0; i < 9; i ++ ) win( - 6.0 + i * 1.5, 0.98 );
    for ( const z of [ - 7.75, 7.75 ] ) doors.push( { u0: uz( z ) - 0.38, u1: uz( z ) + 0.38, v0: SILL + 0.02, v1: 3.36, rad: 0.1, open: r.chance( 0.35 ) ? r.range( 0.2, 0.6 ) * ( z > 0 ? - 1 : 1 ) : 0 } );
  }
  return { windows, doors };
}

// Pressed-steel surround with rounded corners, mapped on to the (possibly curved) body side.
function frame( g, M, w, lod, width = 0.062, proud = 0.024, inner = 0.05 ) {
  const n = lod > 1 ? 5 : 2, R = w.rad, path = ( grow, rad ) => { const o = []; for ( const [ cx, cy, a0 ] of [ [ w.u1 + grow - rad, w.v1 + grow - rad, 0 ], [ w.u0 - grow + rad, w.v1 + grow - rad, 1 ], [ w.u0 - grow + rad, w.v0 - grow + rad, 2 ], [ w.u1 + grow - rad, w.v0 - grow + rad, 3 ] ] ) for ( let i = 0; i <= n; i ++ ) { const a = ( a0 + i / n ) * Math.PI / 2; o.push( [ cx + Math.cos( a ) * rad, cy + Math.sin( a ) * rad ] ); } return o; };
  const rings = [ [ path( width, R + width * 0.8 ), 0.0 ], [ path( width * 0.75, R + width * 0.6 ), proud ], [ path( 0.004, R ), proud ], [ path( - 0.012, R * 0.95 ), proud * 0.4 ], [ path( - 0.012, R * 0.95 ), - inner ] ];
  g.set( ( w.u0 * 7.3 ) % 1, 0.8, 0 );
  for ( let k = 0; k < rings.length - 1; k ++ ) { const [ A, oa ] = rings[ k ], [ B, ob ] = rings[ k + 1 ], N = A.length; for ( let i = 0; i < N; i ++ ) { const j = ( i + 1 ) % N; g.quad( M( ...A[ j ], oa ), M( ...A[ i ], oa ), M( ...B[ i ], ob ), M( ...B[ j ], ob ) ); } }
}

function buffers( g, r, z, e, lod ) {
  const seg = lod ? 20 : 10;
  for ( const s of [ - 1, 1 ] ) { g.at( s * 0.89, 0.92, z, e > 0 ? 0 : Math.PI, Math.PI / 2 ); g.set( r(), 0.6, 3 ).lathe( [ [ 0.20, - 0.04 ], [ 0.20, 0.03 ], [ 0.135, 0.05 ], [ 0.12, 0.26 ], [ 0.13, 0.27 ], [ 0.13, 0.30 ], [ 0.075, 0.31 ], [ 0.075, 0.44 ], [ 0.13, 0.46 ], [ 0.245, 0.475 ], [ 0.25, 0.50 ], [ 0.18, 0.525 ], [ 0, 0.54 ] ], seg ); g.pop(); }
  g.set( r(), 0.8, 3 ); g.tube( [ [ 0, 0.92, z ], [ 0, 0.94, z + e * 0.24 ], [ 0, 0.90, z + e * 0.34 ], [ 0, 0.82, z + e * 0.33 ], [ 0, 0.80, z + e * 0.25 ] ], 0.035, 6 );
  if ( ! lod ) return;
  for ( let i = 0; i < 3; i ++ ) { const y = 0.76 - i * 0.15, zz = z + e * ( 0.27 - i * 0.02 ), c = []; for ( let k = 0; k <= 10; k ++ ) { const a = Math.PI * 2 * k / 10; c.push( i % 2 ? [ 0, y + Math.sin( a ) * 0.10, zz + Math.cos( a ) * 0.045 ] : [ Math.cos( a ) * 0.05, y + Math.sin( a ) * 0.10, zz ] ); } g.tube( c, 0.016, 5 ); }
  for ( const [ x, d ] of [ [ - 0.42, 0.42 ], [ - 0.30, 0.36 ], [ 0.36, 0.46 ], [ 0.52, 0.34 ] ] ) { const c = []; for ( let k = 0; k <= 9; k ++ ) { const t = k / 9; c.push( [ x + 0.12 * Math.sin( t * 3 ), 0.86 - d * Math.sin( Math.PI * t * 0.72 ), z + e * ( 0.05 + 0.24 * Math.sin( Math.PI * t * 0.85 ) ) ] ); } g.tube( c, 0.026, 6 ); }
}

function bogie( hi ) {
  const g = new GeoBuilder(), r = makeRng( 3 ), WB2 = 1.25; g.set( 0.5, 0.45, 3 );
  for ( const z of [ - WB2, WB2 ] ) {
    for ( const s of [ - 1, 1 ] ) { g.at( s * 0.7175, 0.46, z, 0, 0, - s * Math.PI / 2 ); g.set( r(), 0.55, 3 ).lathe( [ [ 0.0, - 0.10 ], [ 0.10, - 0.10 ], [ 0.12, - 0.04 ], [ 0.30, 0.0 ], [ 0.37, - 0.04 ], [ 0.485, - 0.03 ], [ 0.49, - 0.005 ], [ 0.46, 0.01 ], [ 0.452, 0.11 ], [ 0.37, 0.115 ], [ 0.33, 0.05 ], [ 0.13, 0.04 ], [ 0.11, 0.13 ], [ 0, 0.13 ] ], hi ? 32 : 14 ); g.pop(); }
    g.at( 0, 0.46, z, 0, 0, Math.PI / 2 ).lathe( [ [ 0.075, - 0.72 ], [ 0.075, 0.72 ] ], 8 ).pop();
  }
  for ( const s of [ - 1, 1 ] ) {
    const x = s * 1.03;
    // Pressed side frame with a dropped centre
    const top = [ [ - 1.75, 0.74 ], [ - 1.5, 0.80 ], [ - 0.75, 0.74 ], [ - 0.45, 0.60 ], [ 0.45, 0.60 ], [ 0.75, 0.74 ], [ 1.5, 0.80 ], [ 1.75, 0.74 ] ], bot = [ [ 1.75, 0.60 ], [ 1.45, 0.62 ], [ 0.85, 0.54 ], [ 0.5, 0.34 ], [ - 0.5, 0.34 ], [ - 0.85, 0.54 ], [ - 1.45, 0.62 ], [ - 1.75, 0.60 ] ];
    g.set( r(), 0.5, 3 ); g.at( x + 0.04, 0, 0, - Math.PI / 2 ).at( 0, 0, 0 ).plate( [ ...top, ...bot ], [], 0.08 ).pop().pop(); g.beam( [ x, 0.79, - 1.6 ], [ x, 0.79, 1.6 ], 0.16, 0.03 );
    for ( const z of [ - WB2, WB2 ] ) {
      g.set( r(), 0.6, 3 ).cbox( x + s * 0.05, 0.46, z, 0.24, 0.27, 0.27, 0.03 ); g.at( x + s * 0.17, 0.46, z, 0, 0, - s * Math.PI / 2 ).lathe( [ [ 0.10, 0 ], [ 0.10, 0.03 ], [ 0.05, 0.05 ], [ 0, 0.05 ] ], hi ? 12 : 6 ).pop();
      for ( const q of [ - 0.24, 0.24 ] ) {
        if ( hi ) { const c = []; for ( let i = 0; i <= 40; i ++ ) { const a = i / 8 * Math.PI * 2; c.push( [ x + s * 0.05 + Math.cos( a ) * 0.062, 0.40 + i / 40 * 0.30, z + q + Math.sin( a ) * 0.062 ] ); } g.tube( c, 0.015, 5 ); g.at( x + s * 0.05, 0.36, z + q ).lathe( [ [ 0.09, 0 ], [ 0.09, 0.03 ], [ 0.03, 0.04 ], [ 0.03, 0.4 ] ], 8 ).pop(); }
        else g.box( x + s * 0.05, 0.55, z + q, 0.13, 0.32, 0.13 );
      }
      g.box( s * 0.72, 0.5, z + ( z > 0 ? - 0.53 : 0.53 ), 0.10, 0.34, 0.07 ); g.beam( [ s * 0.72, 0.62, z + ( z > 0 ? - 0.55 : 0.55 ) ], [ s * 0.72, 0.95, z + ( z > 0 ? - 0.45 : 0.45 ) ], 0.04, 0.04, [ 1, 0, 0 ] );
    }
    // Elliptic leaf spring under the bolster
    for ( let i = 0; i < ( hi ? 6 : 2 ); i ++ ) { const l = 0.52 - i * 0.065, y = 0.44 - i * 0.021; for ( const q of [ - 1, 1 ] ) g.beam( [ x + s * 0.10, y, 0 ], [ x + s * 0.10, y + 0.10 * ( l / 0.52 ) ** 2, q * l ], 0.09, 0.016 ); }
    g.box( x + s * 0.10, 0.38, 0, 0.12, 0.16, 0.10 );
  }
  g.cbox( 0, 0.62, 0, 2.2, 0.2, 0.42, 0.03 ); g.box( 0, 0.7, - 1.65, 2.0, 0.12, 0.09 ); g.box( 0, 0.7, 1.65, 2.0, 0.12, 0.09 ); g.at( 0, 0.72, 0 ).lathe( [ [ 0.3, 0 ], [ 0.3, 0.12 ], [ 0.2, 0.16 ], [ 0, 0.16 ] ], 12 ).pop();
  g.tube( [ [ 0.35, 0.36, - 1.5 ], [ 0.35, 0.36, 1.5 ] ], 0.02, 4 );
  return g.build();
}
