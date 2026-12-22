import { IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, Euler } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { fbm, makeRng, vnoise } from '../utils/rng.js';
import { surface } from '../materials/Materials.js';
import { PART } from '../materials/MetalConfig.js';
import { InstanceLOD } from '../utils/InstanceLOD.js';
import { inStretches, watchDetail } from '../utils/Detail.js';
import { BED_Y, GAUGE, PLAT_L, PLAT_R, RAIL_Y, TRACK_END, TRACKS, Z1 } from './Layout.js';

const END = - 215;                                         // rails carry on out into the haze
const SLEEPER = 0.66, STOP = TRACK_END - 1.2;
export const bedHeight = ( x, z ) => {
  let h = BED_Y + ( fbm( x * 0.7, z * 0.7, 3 ) - 0.5 ) * 0.10;
  for ( const t of TRACKS ) { const d = Math.abs( x - t ); h = Math.max( h, BED_Y + 0.20 - Math.max( 0, d - 1.15 ) * 0.42 + ( vnoise( x * 3.1, z * 3.1 ) - 0.5 ) * 0.045 ); }
  return h;
};

export class RailwayTracks {

  constructor( parent ) {
    const r = makeRng( 88 ), cast = m => { m.castShadow = m.receiveShadow = true; parent.add( m ); return m; };

    // Bullhead rail section extruded along a path with slight settlement, laid in 18 m lengths with fishplates
    const rail = new GeoBuilder( PART.rail );
    const sec = [ [ - 0.034, - 0.145 ], [ 0.034, - 0.145 ], [ 0.036, - 0.115 ], [ 0.010, - 0.100 ], [ 0.010, - 0.052 ], [ 0.036, - 0.036 ], [ 0.036, - 0.008 ], [ 0.026, 0 ], [ - 0.026, 0 ], [ - 0.036, - 0.008 ], [ - 0.036, - 0.036 ], [ - 0.010, - 0.052 ], [ - 0.010, - 0.100 ], [ - 0.036, - 0.115 ] ];
    for ( const t of TRACKS ) for ( const s of [ - 1, 1 ] ) for ( let z = STOP; z > END; z -= 18 ) {
      const x = t + s * ( GAUGE / 2 + 0.036 ), fr = [], jog = r.range( - 0.004, 0.004 );
      for ( let i = 0; i <= 12; i ++ ) { const zz = z - 0.006 - ( 17.988 ) * i / 12; fr.push( { o: [ x + jog + ( vnoise( zz * 0.14, t + s ) - 0.5 ) * 0.03, RAIL_Y + ( vnoise( zz * 0.11, t * 3 + s ) - 0.5 ) * 0.03, zz ], u: [ 1, 0, 0 ], v: [ 0, 1, 0 ] } ); }
      rail.set( r(), 0.62 ).sweep( sec, fr, { caps: true } );
      if ( z > - 60 ) for ( const q of [ - 1, 1 ] ) { rail.box( x + q * 0.018, RAIL_Y - 0.076, z, 0.016, 0.05, 0.46 ); for ( const b of [ - 0.17, - 0.06, 0.06, 0.17 ] ) rail.rivet( x + q * 0.026, RAIL_Y - 0.076, z + b, q, 0, 0, 0.018 ); }
    }
    inStretches( rail.build(), 18, surface( 'iron' ), m => { cast( m ).name = 'rails'; } );

    // Timber sleepers
    const sg = new GeoBuilder(); sg.set( 0.4, 0.3, 8 ).tint( 0.40, 0.35, 0.29 ).cbox( 0, 0, 0, 2.55, 0.15, 0.255, 0.012 );
    const S = [], C = [], q = new Quaternion(), e = new Euler();
    for ( const t of TRACKS ) for ( let z = STOP - 0.4; z > END; z -= SLEEPER ) {
      if ( r.chance( 0.012 ) ) continue;
      e.set( r.range( - 0.02, 0.02 ), r.range( - 0.02, 0.02 ), r.range( - 0.008, 0.008 ) ); q.setFromEuler( e );
      const p = new Vector3( t + r.range( - 0.03, 0.03 ), RAIL_Y - 0.255 + r.range( - 0.015, 0.006 ), z + r.range( - 0.025, 0.025 ) );
      S.push( new Matrix4().compose( p, q, new Vector3( r.range( 0.98, 1.02 ), 1, r.range( 0.92, 1.05 ) ) ) );
      if ( z > - 4 ) for ( const s of [ - 1, 1 ] ) C.push( new Matrix4().makeTranslation( t + s * ( GAUGE / 2 + 0.036 ), RAIL_Y - 0.165, z ) );
    }
    const inst = ( geo, kind, list, name ) => { const m = new InstancedMesh( geo, surface( kind ), list.length ); list.forEach( ( a, i ) => m.setMatrixAt( i, a ) ); m.name = name; m.frustumCulled = false; return cast( m ); };
    inst( sg.build(), 'mixed', S, 'sleepers' );

    // Cast rail chairs with oak keys and coach screws
    const cg = new GeoBuilder( PART.casting ); cg.set( 0.5, 0.6 ); cg.box( 0, 0.0, 0, 0.36, 0.035, 0.18 );
    for ( const s of [ - 1, 1 ] ) { cg.quad( [ s * 0.04, 0.10, 0.06 ], [ s * 0.04, 0.10, - 0.06 ], [ s * 0.12, 0.018, - 0.075 ], [ s * 0.12, 0.018, 0.075 ] ); cg.box( s * 0.058, 0.06, 0, 0.035, 0.09, 0.12 ); cg.at( s * 0.145, 0.018, s * 0.045 ).lathe( [ [ 0.026, 0 ], [ 0.024, 0.02 ], [ 0.013, 0.024 ], [ 0.012, 0.045 ], [ 0, 0.046 ] ], 6 ).pop(); }
    new InstanceLOD( parent, [ { geo: cg.build(), far: 1e9 } ], surface( 'iron' ), C, { name: 'chairs', reflect: false, bake: false } );

    // Ballast: a textured bed with loose stones on top where you can walk up to it
    const bed = new GeoBuilder(); bed.set( 0.5, 0 );
    const grid = ( x0, x1, z0, z1, s, wear ) => { const nx = Math.round( ( x1 - x0 ) / s ), nz = Math.round( ( z1 - z0 ) / s ), b = bed.vertexCount; for ( let j = 0; j <= nz; j ++ ) for ( let i = 0; i <= nx; i ++ ) { const x = x0 + ( x1 - x0 ) * i / nx, z = z0 + ( z1 - z0 ) * j / nz, d = 0.05, h = bedHeight( x, z ), a = bedHeight( x + d, z ) - bedHeight( x - d, z ), c = bedHeight( x, z + d ) - bedHeight( x, z - d ), l = Math.hypot( a, 2 * d, c ); bed.v( x, h, z, - a / l, 2 * d / l, - c / l, wear ); } for ( let j = 0; j < nz; j ++ ) for ( let i = 0; i < nx; i ++ ) { const a = b + j * ( nx + 1 ) + i, c = a + nx + 1; bed.tri( a, c, a + 1 ); bed.tri( a + 1, c, c + 1 ); } };
    grid( PLAT_L - 0.1, PLAT_R + 0.1, 24, TRACK_END + 2, 0.22, 0 ); grid( PLAT_L - 0.1, PLAT_R + 0.1, Z1, 24, 0.55, 0.1 ); grid( - 14, 14, END, Z1, 1.0, 0.45 );
    for ( const [ a, b, c, d ] of [ [ - 150, - 23.2, - 215, 120 ], [ 23.2, 150, - 215, 120 ], [ - 23.2, - 14, - 215, Z1 - 0.4 ], [ 14, 23.2, - 215, Z1 - 0.4 ], [ - 23.2, 23.2, 82, 120 ] ] ) for ( let x = a; x < b; x += 12 ) for ( let z = c; z < d; z += 12 ) bed.set( 0.5, 0.9 ).quad( [ x, - 0.3, Math.min( d, z + 12 ) ], [ Math.min( b, x + 12 ), - 0.3, Math.min( d, z + 12 ) ], [ Math.min( b, x + 12 ), - 0.3, z ], [ x, - 0.3, z ] );
    const bm = new Mesh( bed.build(), surface( 'ballast' ) ); bm.receiveShadow = true; bm.name = 'ballast bed'; parent.add( bm );
    for ( let v = 0; v < 3; v ++ ) {
      const ico = new IcosahedronGeometry( 1, v === 0 ? 1 : 0 ), p = ico.attributes.position, key = new Map();
      for ( let i = 0; i < p.count; i ++ ) { const k = [ p.getX( i ), p.getY( i ), p.getZ( i ) ].map( a => a.toFixed( 2 ) ).join(); if ( ! key.has( k ) ) key.set( k, r.range( 0.68, 1.15 ) ); const f = key.get( k ); p.setXYZ( i, p.getX( i ) * f, p.getY( i ) * f * 0.72, p.getZ( i ) * f ); }
      ico.computeVertexNormals(); const sgx = new GeoBuilder(); sgx.set( 0.5, 0 ).tint( 1.25, 1.2, 1.1 ).append( ico );
      const list = [];
      for ( let i = 0, n = v === 0 ? 1300 : 3600; i < n; i ++ ) {
        const near = v === 0 || i % 3, x = r.range( PLAT_L + 0.05, PLAT_R - 0.05 ), z = near ? r.range( 38, TRACK_END ) : r.range( 0, 60 ), s = r.range( 0.02, 0.048 ) * ( near ? 1 : 1.2 );
        e.set( r() * 6, r() * 6, r() * 6 ); q.setFromEuler( e ); list.push( new Matrix4().compose( new Vector3( x, bedHeight( x, z ) + s * 0.25, z ), q, new Vector3( s, s, s ) ) );
      }
      inst( sgx.build(), 'ballast', list, 'ballast stones' ).castShadow = false;
    }

    // Buffer stops
    const b = new GeoBuilder();
    for ( const t of TRACKS ) {
      b.set( 0.3, 0.3, 8 ).tint( 0.6, 0.35, 0.28 ).cbox( t, 0.62, STOP + 0.1, 2.5, 0.34, 0.24, 0.02 );
      b.set( 0.6, 0.5, 3 ).tint( 0.07, 0.06, 0.05 );
      for ( const s of [ - 1, 1 ] ) { b.beam( [ t + s * 0.75, BED_Y, STOP + 0.28 ], [ t + s * 0.75, 0.85, STOP + 0.28 ], 0.14, 0.14, [ 0, 0, 1 ], true ); b.beam( [ t + s * 0.75, 0.6, STOP + 0.3 ], [ t + s * 0.75, BED_Y + 0.1, STOP + 1.7 ], 0.12, 0.12, [ 0, 1, 0 ] ); b.at( t + s * 0.875, 0.62, STOP - 0.02, 0, - Math.PI / 2 ).lathe( [ [ 0.09, 0 ], [ 0.09, 0.22 ], [ 0.2, 0.24 ], [ 0.2, 0.28 ], [ 0, 0.3 ] ], 14 ).pop(); }
    }
    watchDetail( cast( new Mesh( b.build(), surface( 'mixed' ) ) ) ).name = 'buffer stops';
  }
}
