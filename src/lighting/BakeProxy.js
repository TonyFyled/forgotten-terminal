import { Mesh } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { surface } from '../materials/Materials.js';
import { PART } from '../materials/MetalConfig.js';
import { BAY, BAYS, BED_Y, COL_X, PLAT_L, PLAT_R, RAIL_Y, vault, WALL_H, WALL_X, Z0, Z1, bayZ } from '../scene/Layout.js';
import { CARS, FRONT_Z, PITCH, TRAIN_X } from '../scene/Train.js';

// Stand-in geometry seen only by the light-probe captures. A probe face is 12 px wide, so large plain
// surfaces with the right materials give the same bounce for a tenth of the triangles.
export function buildBakeProxy( scene ) {
  const add = ( g, kind ) => { const m = new Mesh( g.build(), surface( kind ) ); m.visible = false; m.receiveShadow = true; m.userData.proxy = true; m.name = 'bake proxy ' + kind; scene.add( m ); return m; };
  const sheet = ( g, x0, x1, y, s = 3 ) => { for ( let z = Z1; z < Z0; z += s ) for ( let x = x0; x < x1 - 0.01; x += s ) { const e = Math.min( x1, x + s ); g.set( ( x * 0.37 + z * 0.11 + 40 ) % 1, 0.1 ).quad( [ x, y, z + s ], [ e, y, z + s ], [ e, y, z ], [ x, y, z ] ); } };
  const slab = new GeoBuilder(); sheet( slab, - WALL_X, PLAT_L, 0.02 ); sheet( slab, PLAT_R, WALL_X, 0.02 );
  const bed = new GeoBuilder(); sheet( bed, PLAT_L, PLAT_R, BED_Y + 0.2 ); bed.quad( [ - 60, BED_Y, Z1 ], [ 60, BED_Y, Z1 ], [ 60, BED_Y, - 200 ], [ - 60, BED_Y, - 200 ] );
  const wall = new GeoBuilder(); wall.set( 0.4, 0.1, 0 );
  for ( let k = 0; k < BAYS; k ++ ) for ( const s of [ - 1, 1 ] ) {
    const door = ( k + ( s > 0 ? 1 : 0 ) ) % 2 === 0, w = 1.7, lo = door ? 3.4 : 1.75, hi = door ? 6.6 : 8.2;
    wall.at( s * WALL_X, 0, bayZ( k ) - BAY / 2, - s * Math.PI / 2 ).plate( [ [ - 4.5, 0 ], [ 4.5, 0 ], [ 4.5, WALL_H ], [ - 4.5, WALL_H ] ], [ [ [ - w, lo ], [ w, lo ], [ w, hi - 1.6 ], [ 0, hi ], [ - w, hi - 1.6 ] ] ], 0.7 ).pop();
  }
  wall.box( 0, 5.6, Z0 + 0.4, 46, 11.2, 0.6 ); for ( const s of [ - 1, 1 ] ) wall.box( s * 20.6, 9.5, Z1 - 0.4, 5, 8, 0.6 );
  const iron = new GeoBuilder( PART.column ); iron.set( 0.3, 0.2 );
  for ( let k = 0; k <= BAYS; k ++ ) {
    const z = bayZ( k ); for ( const s of [ - 1, 1 ] ) { iron.box( s * COL_X, 7.6, z, 0.85, 15.2, 0.85 ); iron.box( s * COL_X, 1.1, z, 1.35, 2.2, 1.35 ); }
    for ( let i = 0; i < 16; i ++ ) { const a = vault( Math.PI * i / 16, - 0.7 ), b = vault( Math.PI * ( i + 1 ) / 16, - 0.7 ); iron.beam( [ a.x, a.y, z ], [ b.x, b.y, z ], 0.34, 0.7, [ a.nx, a.ny, 0 ] ); }
  }
  for ( const s of [ - 1, 1 ] ) iron.box( s * COL_X, 14.2, 0, 0.3, 1.2, Z0 - Z1 );
  const train = new GeoBuilder();
  for ( let i = 0; i < CARS; i ++ ) { const z = FRONT_Z - 8.8 - PITCH * i; train.set( 0.4, 0.2, 1 ).box( TRAIN_X, RAIL_Y + 1.6, z, 2.96, 1.1, 17.4 ); train.set( 0.4, 0.4, 0 ).box( TRAIN_X, RAIL_Y + 2.9, z, 2.9, 1.5, 17.4 ); train.set( 0.4, 0.2, 2 ).box( TRAIN_X, RAIL_Y + 4.0, z, 2.3, 0.8, 17.3 ); }
  return [ add( slab, 'slab' ), add( bed, 'ballast' ), add( wall, 'mixed' ), add( iron, 'iron' ), add( train, 'train' ) ];
}
