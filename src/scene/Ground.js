import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { clamp, fbm, makeRng, smoothstep, vnoise } from '../utils/rng.js';
import { surface } from '../materials/Materials.js';
import { BED_Y, PLAT_L, PLAT_R, TRACK_END, WALL_X, WATER_Y, Z0, Z1 } from './Layout.js';

// Hand-placed basins matching the reference foreground, then a believable scatter down the hall.
// [x, z, radiusX, radiusZ, depth]
const BASINS = [
  [ - 11.55, 57.1, 1.15, 1.0, 0.05 ], [ - 7.5, 58.0, 1.75, 1.35, 0.055 ], [ - 9.1, 51.7, 2.6, 1.35, 0.045 ], [ - 5.8, 51.9, 1.25, 1.0, 0.04 ],
  [ - 10.4, 46.4, 1.9, 1.5, 0.045 ], [ - 10.2, 38.4, 2.4, 2.1, 0.045 ], [ - 7.2, 30.4, 2.0, 2.2, 0.045 ], [ - 5.4, 60.9, 0.9, 1.1, 0.035 ], [ - 6.3, 42.2, 1.1, 1.6, 0.04 ]
];
{ const r = makeRng( 404 ); for ( let z = 20; z > - 78; z -= r.range( 5, 10 ) ) BASINS.push( [ r.range( - 14, - 5.5 ), z, r.range( 0.9, 2.6 ), r.range( 0.9, 2.4 ), r.range( 0.03, 0.05 ) ] );
  for ( const [ x, z ] of [ [ - 19.6, 48 ], [ - 19.2, 18 ], [ - 8, 70 ], [ - 13, 75 ], [ 9.5, 44 ], [ 12, 20 ], [ 8.6, 2 ], [ 0.4, 76.8 ] ] ) BASINS.push( [ x, z, r.range( 0.9, 1.9 ), r.range( 0.9, 1.9 ), 0.045 ] ); }

export function basinDepth( x, z ) {
  let d = 0;
  for ( const [ cx, cz, rx, rz, dep ] of BASINS ) {
    if ( Math.abs( x - cx ) > rx * 1.7 || Math.abs( z - cz ) > rz * 1.7 ) continue;
    const wx = ( fbm( x * 0.9 + 3, z * 0.9, 3 ) - 0.5 ) * 1.5, wz = ( fbm( x * 0.9, z * 0.9 + 31, 3 ) - 0.5 ) * 1.5;
    const r = Math.hypot( ( x - cx ) / rx + wx, ( z - cz ) / rz + wz );
    const box = Math.max( Math.abs( x - cx ) / rx, Math.abs( z - cz ) / rz );
    d = Math.max( d, ( dep + 0.012 ) * smoothstep( 1.32, 0.5, r ) * smoothstep( 1.68, 1.25, box ) );
  }
  return d;
}
export const floorHeight = ( x, z ) => 0.017 + ( fbm( x * 0.22, z * 0.22, 2 ) - 0.5 ) * 0.022 - basinDepth( x, z );

const wob = ( x, z ) => {
  const a = 0.05, b = 0.024;
  return [ x + ( vnoise( x * 1.3 + 7, z * 1.3 ) - 0.5 ) * a + ( vnoise( x * 9.1, z * 9.1 + 5 ) - 0.5 ) * b, z + ( vnoise( x * 1.3, z * 1.3 + 19 ) - 0.5 ) * a + ( vnoise( x * 9.1 + 11, z * 9.1 ) - 0.5 ) * b ];
};

function splitPoly( poly, px, pz, ang ) {
  const nx = Math.cos( ang ), nz = Math.sin( ang ), A = [], B = [], N = poly.length;
  for ( let i = 0; i < N; i ++ ) {
    const p = poly[ i ], q = poly[ ( i + 1 ) % N ], dp = ( p[ 0 ] - px ) * nx + ( p[ 1 ] - pz ) * nz, dq = ( q[ 0 ] - px ) * nx + ( q[ 1 ] - pz ) * nz;
    ( dp >= 0 ? A : B ).push( p );
    if ( dp * dq < 0 ) { const t = dp / ( dp - dq ), m = [ p[ 0 ] + ( q[ 0 ] - p[ 0 ] ) * t, p[ 1 ] + ( q[ 1 ] - p[ 1 ] ) * t ]; A.push( m ); B.push( m ); }
  }
  return [ A, B ];
}
const area = p => { let a = 0; for ( let i = 0; i < p.length; i ++ ) { const q = p[ ( i + 1 ) % p.length ]; a += p[ i ][ 0 ] * q[ 1 ] - q[ 0 ] * p[ i ][ 1 ]; } return Math.abs( a ) / 2; };

export class Ground {

  constructor( parent, colliders ) {
    this.joints = [];                                    // places where weeds can take root: [x, z, y]
    const strips = new Map(), strip = ( name, size ) => z => { const k = name + Math.floor( z / size ); if ( ! strips.has( k ) ) strips.set( k, [ new GeoBuilder(), name ] ); return strips.get( k )[ 0 ]; };
    const near = strip( 'paving near', 11 ), far = strip( 'paving far', 27 ), r = makeRng( 5 );
    this.pave( near, far, r, - WALL_X, PLAT_L - 0.66, Z1, Z0, 1 );
    this.pave( near, far, r, PLAT_R + 0.66, WALL_X, Z1, Z0, 0.7 );
    this.pave( near, far, r, PLAT_L - 0.66, PLAT_R + 0.66, TRACK_END + 1.6, Z0, 0.8 );
    this.coping( near, far, r );
    for ( const [ g, n ] of strips.values() ) { const m = new Mesh( g.build(), surface( 'slab' ) ); m.receiveShadow = true; m.castShadow = false; m.name = n; m.userData.noReflect = true; parent.add( m ); }
    this.sub( parent );
    this.water = this.puddles( parent );
  }

  pave( near, far, r, x0, x1, z0, z1, decay ) {
    let x = x0;
    while ( x < x1 - 0.01 ) {
      let w = r.range( 1.7, 2.6 ); if ( x1 - ( x + w ) < 1.0 ) w = x1 - x;
      let z = z0 - r.range( 0, 1.5 );
      while ( z < z1 ) {
        const l = r.range( 1.5, 2.9 ), a = Math.max( z, z0 ), b = Math.min( z + l, z1 ); z += l; if ( b - a < 0.15 ) continue;
        const cx = x + w / 2, cz = ( a + b ) / 2, dist = Math.hypot( cx + 10, cz - 58 );
        const wear = fbm( cx * 0.13, cz * 0.13, 3 ) * 1.25 * decay + ( dist < 16 ? 0.62 - dist * 0.02 : 0 );
        let polys = [ [ [ x, a ], [ x + w, a ], [ x + w, b ], [ x, b ] ] ];
        for ( let k = 0, n = Math.floor( wear * 5.2 * r.range( 0.35, 1.25 ) ); k < n; k ++ ) {
          polys.sort( ( p, q ) => area( q ) - area( p ) ); const P = polys.shift(); if ( area( P ) < 0.12 ) { polys.push( P ); break; }
          let mx = 0, mz = 0; for ( const v of P ) { mx += v[ 0 ]; mz += v[ 1 ]; } mx /= P.length; mz /= P.length;
          polys.push( ...splitPoly( P, mx + r.range( - 0.3, 0.3 ), mz + r.range( - 0.3, 0.3 ), r() * Math.PI ).filter( q => q.length > 2 && area( q ) > 0.02 ) );
        }
        const sink = r.chance( 0.05 ) ? - r.range( 0.008, 0.02 ) : 0, slabSeed = r();
        for ( const P of polys ) {
          if ( r.chance( 0.014 * decay ) && area( P ) < 0.6 ) { this.joints.push( [ P[ 0 ][ 0 ], P[ 0 ][ 1 ], - 0.03 ], [ P[ 1 ][ 0 ], P[ 1 ][ 1 ], - 0.03 ] ); continue; }
          this.slab( ( dist < 24 ? near : far )( cz ), r, P, clamp( slabSeed + r.range( - 0.06, 0.06 ) ), sink, dist < 24 );
        }
      }
      x += w;
    }
  }

  slab( g, r, poly, seed, sink, fine ) {
    let cx = 0, cz = 0; for ( const v of poly ) { cx += v[ 0 ]; cz += v[ 1 ]; } cx /= poly.length; cz /= poly.length;
    const tx = r.range( - 0.0045, 0.0045 ), tz = r.range( - 0.0045, 0.0045 ), lift = sink + r.range( - 0.0045, 0.0045 ), step = fine ? 0.15 : 0.7;
    const H = ( x, z ) => floorHeight( x, z ) + lift + ( x - cx ) * tx + ( z - cz ) * tz;
    const ring = [];
    for ( let i = 0; i < poly.length; i ++ ) {
      const p = poly[ i ], q = poly[ ( i + 1 ) % poly.length ], dx = q[ 0 ] - p[ 0 ], dz = q[ 1 ] - p[ 1 ], L = Math.hypot( dx, dz ); if ( L < 0.03 ) continue;
      const n = Math.max( 1, Math.round( L / step ) ), cut = Math.min( 0.35, 0.03 / L );
      let nx = - dz / L, nz = dx / L; if ( ( cx - p[ 0 ] ) * nx + ( cz - p[ 1 ] ) * nz < 0 ) { nx = - nx; nz = - nz; }
      for ( let k = 0; k <= n; k ++ ) { const t = cut + ( 1 - 2 * cut ) * k / n, x = p[ 0 ] + dx * t, z = p[ 1 ] + dz * t, gap = 0.0035 + 0.011 * vnoise( x * 2.3 + 40, z * 2.3 ) ** 2; const [ wx, wz ] = wob( x, z ); ring.push( [ wx + nx * gap, wz + nz * gap, nx, nz ] ); }
    }
    const N = ring.length; if ( N < 3 ) return;
    const e = 0.18, nrm = ( x, z ) => { const a = H( x + e, z ) - H( x - e, z ), b = H( x, z + e ) - H( x, z - e ), l = Math.hypot( a, 2 * e, b ); return [ - a / l, 2 * e / l, - b / l ]; };
    const add = ( inset, drop, tilt, edge, chip = 0 ) => ring.map( ( [ x, z, nx, nz ] ) => {
      const ins = inset + chip * vnoise( x * 6, z * 6 + 50 ), dx = cx - x, dz = cz - z, k = Math.min( 0.45, ins * 1.25 / ( Math.hypot( dx, dz ) + 1e-4 ) ), X = x + dx * k, Z = z + dz * k, n = nrm( X, Z );
      return g.v( X, H( X, Z ) - drop, Z, n[ 0 ] - nx * tilt, n[ 1 ] * ( 1 - tilt * 0.4 ), n[ 2 ] - nz * tilt, edge );
    } );
    g.set( seed );
    const rings = fine ? [ add( 0, 0.075, 1.6, 1 ), add( 0, 0.011, 1.1, 1 ), add( 0.008, 0.0, 0.18, 0.75, 0.016 ), add( 0.075, 0, 0, 0.18, 0.03 ) ] : [ add( 0, 0.04, 1.2, 1 ), add( 0.012, 0, 0.1, 0.55 ) ];
    const nc = nrm( cx, cz ), c = g.v( cx, H( cx, cz ), cz, ...nc, 0 );
    const cw = poly.length > 2 && ( ( poly[ 1 ][ 0 ] - poly[ 0 ][ 0 ] ) * ( cz - poly[ 0 ][ 1 ] ) - ( poly[ 1 ][ 1 ] - poly[ 0 ][ 1 ] ) * ( cx - poly[ 0 ][ 0 ] ) ) > 0;
    const T = ( a, b, d ) => cw ? g.tri( a, d, b ) : g.tri( a, b, d );
    for ( let k = 0; k < rings.length; k ++ ) for ( let i = 0; i < N; i ++ ) { const j = ( i + 1 ) % N, A = rings[ k ]; if ( k < rings.length - 1 ) { const B = rings[ k + 1 ]; T( A[ i ], A[ j ], B[ j ] ); T( A[ i ], B[ j ], B[ i ] ); } else T( A[ i ], A[ j ], c ); }
    if ( fine || r.chance( 0.5 ) ) { const q = ring[ Math.floor( r() * N ) ]; if ( basinDepth( q[ 0 ], q[ 1 ] ) < 0.012 ) this.joints.push( [ q[ 0 ] - q[ 2 ] * 0.006, q[ 1 ] - q[ 3 ] * 0.006, H( q[ 0 ], q[ 1 ] ) - 0.02 ] ); }
  }

  coping( near, far, r ) {
    const edge = ( x, dir, z0, z1 ) => { let z = z0; while ( z < z1 ) { const l = Math.min( r.range( 1.1, 1.9 ), z1 - z ), g = ( Math.abs( z - 50 ) < 28 ? near : far )( z ), y = r.range( - 0.008, 0.012 ); g.set( r(), 0.3 ); g.at( x + dir * 0.33 + r.range( - 0.012, 0.012 ), - 0.13 + 0.02 + y, z + l / 2, r.range( - 0.004, 0.004 ), 0, r.range( - 0.006, 0.006 ) ).cbox( 0, 0, 0, 0.70, 0.26, l - 0.018, 0.022 ).pop(); z += l; } };
    edge( PLAT_L, - 1, Z1, TRACK_END + 1.6 ); edge( PLAT_R, 1, Z1, TRACK_END + 1.6 );
    let x = PLAT_L; while ( x < PLAT_R - 0.05 ) { const l = Math.min( r.range( 1.1, 1.7 ), PLAT_R - x ); near( TRACK_END ).set( r(), 0.3 ).cbox( x + l / 2, - 0.11, TRACK_END + 1.6 + 0.3, l - 0.015, 0.26, 0.66, 0.022 ); x += l; }
  }

  sub( parent ) {
    // Earth showing through joints and missing stones, plus the platform retaining walls
    const g = new GeoBuilder(); g.set( 0.5, 1 ).tint( 0.62, 0.58, 0.5 );
    const sheet = ( x0, x1, z0, z1, s ) => { const nx = Math.ceil( ( x1 - x0 ) / s ), nz = Math.ceil( ( z1 - z0 ) / s ), b = g.vertexCount; for ( let j = 0; j <= nz; j ++ ) for ( let i = 0; i <= nx; i ++ ) { const x = x0 + ( x1 - x0 ) * i / nx, z = z0 + ( z1 - z0 ) * j / nz; g.v( x, floorHeight( x, z ) - 0.036, z, 0, 1, 0 ); } for ( let j = 0; j < nz; j ++ ) for ( let i = 0; i < nx; i ++ ) { const a = b + j * ( nx + 1 ) + i, c = a + nx + 1; g.tri( a, c, a + 1 ); g.tri( a + 1, c, c + 1 ); } };
    sheet( - WALL_X, PLAT_L - 0.3, 20, Z0, 0.5 ); sheet( - WALL_X, PLAT_L - 0.3, Z1, 20, 1.5 ); sheet( PLAT_R + 0.3, WALL_X, Z1, Z0, 1.2 ); sheet( PLAT_L - 0.4, PLAT_R + 0.4, TRACK_END + 1.8, Z0, 0.6 );
    const m = new Mesh( g.build(), surface( 'ballast' ) ); m.receiveShadow = true; m.name = 'subgrade'; m.userData.noReflect = true; parent.add( m );
    const w = new GeoBuilder(); w.set( 0.4, 0.2, 9 ).tint( 0.42, 0.36, 0.30 );
    const h = - 0.2 - BED_Y + 0.1, L = TRACK_END + 1.6 - Z1;
    w.box( PLAT_L - 0.3, - 0.2 - h / 2, Z1 + L / 2, 0.5, h, L ); w.box( PLAT_R + 0.3, - 0.2 - h / 2, Z1 + L / 2, 0.5, h, L ); w.box( 0.1, - 0.2 - h / 2, TRACK_END + 1.9, 8.2, h, 0.5 );
    for ( const x of [ PLAT_L - 0.37, PLAT_R + 0.37 ] ) w.box( x, - 0.17, Z1 + L / 2, 0.52, 0.28, L );
    w.box( 0.1, - 0.17, TRACK_END + 1.96, 8.2, 0.28, 0.5 );
    for ( const e of [ - 1, 1 ] ) w.box( e * 13.4, - 0.4, Z1 - 0.1, 18.6, 0.8, 0.4 );
    const wm = new Mesh( w.build(), surface( 'mixed' ) ); wm.receiveShadow = true; wm.name = 'platform walls'; parent.add( wm );
  }

  // Water exists only where the paving dips below the water level; depth is stored per vertex.
  puddles( parent ) {
    const S = 0.16, P = [], D = [], I = [], map = new Map();
    const vert = ( i, j ) => { const k = i + ',' + j; if ( map.has( k ) ) return map.get( k ); const x = i * S, z = j * S; P.push( x, WATER_Y, z ); D.push( WATER_Y - floorHeight( x, z ) ); map.set( k, D.length - 1 ); return D.length - 1; };
    const seen = new Set();
    for ( const [ cx, cz, rx, rz ] of BASINS ) for ( let i = Math.floor( ( cx - rx * 1.7 ) / S ); i < ( cx + rx * 1.7 ) / S; i ++ ) for ( let j = Math.floor( ( cz - rz * 1.7 ) / S ); j < ( cz + rz * 1.7 ) / S; j ++ ) {
      const k = i + ',' + j, x = ( i + 0.5 ) * S; if ( seen.has( k ) ) continue; seen.add( k );
      if ( ( x > PLAT_L - 0.6 && x < PLAT_R + 0.6 && j * S < TRACK_END + 1.9 ) || floorHeight( x, ( j + 0.5 ) * S ) > WATER_Y + 0.012 ) continue;
      const a = vert( i, j ), b = vert( i + 1, j ), c = vert( i, j + 1 ), d = vert( i + 1, j + 1 ); I.push( a, c, b, b, c, d );
    }
    const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( P ), 3 ) ); g.setAttribute( 'aDepth', new BufferAttribute( new Float32Array( D ), 1 ) ); g.setIndex( I ); g.computeBoundingSphere();
    const m = new Mesh( g ); m.name = 'puddles'; m.renderOrder = 3; m.userData.noReflect = true; parent.add( m );
    return m;
  }
}
