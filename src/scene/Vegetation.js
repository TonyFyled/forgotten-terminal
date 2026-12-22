import { DoubleSide, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { fbm, makeRng, vnoise } from '../utils/rng.js';
import { surface } from '../materials/Materials.js';
import { bayZ, CAP_Y, COL_X, GIRDER_TOP, PLAT_L, PLAT_R, RAIL_Y, TRACKS, TRACK_END, vault, WALL_X, WATER_Y, Z0, Z1 } from './Layout.js';
import { floorHeight } from './Ground.js';
import { bedHeight } from './RailwayTracks.js';
import { FRONT_Z, TRAIN_X } from './Train.js';

const Y = new Vector3( 0, 1, 0 );

// ---- Leaf and plant geometry. aData = ( seed, vein highlight, -, flexibility ) -------------------
function leafGeo( outline, fold, detail ) {
  const g = new GeoBuilder(), L = outline.length; g.tint( 1, 1, 1 );
  const h = ( x, y ) => - Math.abs( x ) * fold + 0.16 * Math.sin( y * 2.6 ) * 0.5;
  const v = ( x, y, e ) => { const s = Math.sign( x ) * fold; const l = Math.hypot( s, 1 ); return g.set( 0.5, e, 1, 0.35 + 0.65 * y ).v( x, y, h( x, y ), s / l, 0.18, 1 / l ); };
  // Two halves share the midrib so the fold catches light on one side only
  for ( const s of [ - 1, 1 ] ) {
    const rib = ( detail ? [ 0, 0.5, 1 ] : [ 0, 1 ] ).map( y => v( 1e-4 * s, y, 1 ) ), rim = outline.filter( ( _, i ) => detail || i % 2 === 1 || i === L - 1 ).map( ( [ x, y ] ) => v( x * s, y, 0 ) );
    const P = g.p, yOf = i => P[ i * 3 + 1 ];
    let a = 0; for ( let i = 0; i < rim.length - 1; i ++ ) { while ( a < rib.length - 1 && Math.abs( yOf( rib[ a + 1 ] ) - yOf( rim[ i ] ) ) < Math.abs( yOf( rib[ a ] ) - yOf( rim[ i ] ) ) ) { g.orientTri( rib[ a ], rib[ a + 1 ], rim[ i ] ); a ++; } g.orientTri( rib[ a ], rim[ i ], rim[ i + 1 ] ); }
    while ( a < rib.length - 1 ) { g.orientTri( rib[ a ], rib[ a + 1 ], rim[ rim.length - 1 ] ); a ++; }
  }
  return g.build();
}
const IVY = [ [ 0.03, - 0.02 ], [ 0.50, 0.04 ], [ 0.36, 0.30 ], [ 0.58, 0.53 ], [ 0.24, 0.62 ], [ 0.01, 1.0 ] ];
const OVAL = [ [ 0.03, 0 ], [ 0.17, 0.18 ], [ 0.25, 0.42 ], [ 0.20, 0.70 ], [ 0.09, 0.90 ], [ 0.01, 1.0 ] ];

function grassGeo( seed, blades, seg, dry ) {
  const g = new GeoBuilder(), r = makeRng( seed );
  for ( let b = 0; b < blades; b ++ ) {
    const a = r() * 6.283, rad = r() * 0.07, h = r.range( 0.35, 1.0 ), lean = r.range( 0.12, 0.75 ) * h, w = r.range( 0.009, 0.019 ), dx = Math.cos( a ), dz = Math.sin( a ), ba = a + r.range( - 0.6, 0.6 ), bx = Math.cos( ba ), bz = Math.sin( ba ), sx = - bz, sz = bx;
    const d = r() < dry, t = d ? [ 1.9 * r.range( 0.8, 1 ), 1.25, 0.95 ] : [ r.range( 0.85, 1.2 ), r.range( 0.9, 1.15 ), 0.8 ]; g.tint( ...t );
    let prev = null; for ( let i = 0; i <= seg; i ++ ) {
      const k = i / seg, y = h * k * ( 1 - 0.28 * k * lean / h ), o = lean * k * k, x = dx * rad + bx * o, z = dz * rad + bz * o, ww = w * ( 1 - k ** 1.6 ) + 0.0008; g.set( r(), 0.2 + 0.4 * k, 0, k );
      const ny = 0.55, nx = - bx * 0.5 * k + bx * 0.2, nz = - bz * 0.5 * k + bz * 0.2, l = g.v( x - sx * ww, y, z - sz * ww, nx - sx * 0.4, ny, nz - sz * 0.4 ), q = g.v( x + sx * ww, y, z + sz * ww, nx + sx * 0.4, ny, nz + sz * 0.4 );
      if ( prev ) { g.tri( prev[ 0 ], prev[ 1 ], q ); g.tri( prev[ 0 ], q, l ); } prev = [ l, q ];
    }
  }
  return g.build();
}
function sprig( g, r, n, spread, height, size, tint, upright = 0.5 ) {
  for ( let i = 0; i < n; i ++ ) {
    const a = r() * 6.283, t = Math.sqrt( r() ), y = height * r() ** 0.8, x = Math.cos( a ) * spread * t, z = Math.sin( a ) * spread * t, s = size * r.range( 0.6, 1.25 ), up = r.range( upright - 0.4, upright + 0.4 );
    const dir = new Vector3( Math.cos( a ) * ( 1 - up ), up, Math.sin( a ) * ( 1 - up ) ).normalize(), side = new Vector3().crossVectors( dir, Y ).normalize(), n2 = new Vector3().crossVectors( side, dir );
    g.tint( tint[ 0 ] * r.range( 0.75, 1.2 ), tint[ 1 ] * r.range( 0.8, 1.15 ), tint[ 2 ] ).set( r(), 0.2, 0, Math.min( 1, 0.2 + y / height * 0.8 ) );
    const P = ( u, v, w ) => [ x + side.x * u * s + dir.x * v * s + n2.x * w * s, y + side.y * u * s + dir.y * v * s + n2.y * w * s, z + side.z * u * s + dir.z * v * s + n2.z * w * s ], N = k => [ n2.x + side.x * k, n2.y + side.y * k, n2.z + side.z * k ];
    const b = g.v( ...P( 0, 0, 0 ), ...N( 0 ), 0.9 ), tip = g.v( ...P( 0, 1, - 0.18 ), ...N( 0 ), 0.5 ), l = g.v( ...P( - 0.26, 0.45, 0.07 ), ...N( 0.5 ), 0 ), q = g.v( ...P( 0.26, 0.45, 0.07 ), ...N( - 0.5 ), 0 ); g.tri( b, q, tip ); g.tri( b, tip, l );
  }
}
function weedGeo( seed, broad ) { const g = new GeoBuilder(), r = makeRng( seed ); sprig( g, r, broad ? 16 : 34, broad ? 0.10 : 0.16, broad ? 0.12 : 0.42, broad ? 0.24 : 0.11, [ 1.05, 1.1, 0.8 ], broad ? 0.45 : 0.4 ); return g.build(); }
function shrubGeo( seed ) { const g = new GeoBuilder(), r = makeRng( seed ); for ( let b = 0; b < 11; b ++ ) { const a = r() * 6.28, l = r.range( 0.5, 1.15 ); g.at( Math.cos( a ) * 0.3 * l, r.range( 0.05, 0.5 ), Math.sin( a ) * 0.3 * l ); sprig( g, r, 34, 0.34, 0.62 * l, 0.115, [ 0.9, 1.0, 0.75 ] ); g.pop(); } return g.build(); }
function treeGeo( seed ) {
  const g = new GeoBuilder(), wood = new GeoBuilder(), r = makeRng( seed ); wood.set( 0.4, 0.2, 6 ).tint( 0.13, 0.11, 0.085 );
  const grow = ( p, d, len, rad, lvl ) => {
    const pts = [ p.toArray() ], q = p.clone(), dir = d.clone(); for ( let i = 0; i < 5; i ++ ) { dir.add( new Vector3( r.range( - 0.16, 0.16 ), 0.06, r.range( - 0.16, 0.16 ) ) ).normalize(); q.addScaledVector( dir, len / 5 ); pts.push( q.toArray() ); if ( lvl && i > 1 && r.chance( 0.8 ) ) grow( q.clone(), dir.clone().add( new Vector3( r.range( - 1, 1 ), r.range( 0, 0.5 ), r.range( - 1, 1 ) ) ).normalize(), len * r.range( 0.45, 0.7 ), rad * 0.5, lvl - 1 ); }
    wood.tube( pts, rad, lvl > 1 ? 7 : 4, 0.45 ); if ( lvl < 2 ) { g.at( q.x, q.y - 0.5, q.z ); sprig( g, r, lvl ? 40 : 95, 1.15, 1.7, 0.36, [ 1.0, 1.0, 0.7 ], 0.2 ); g.pop(); }
  };
  grow( new Vector3( 0, - 0.3, 0 ), new Vector3( 0, 1, 0 ), 6.2, 0.24, 2 );
  return [ g.build(), wood.build() ];
}

// ---- Ivy ------------------------------------------------------------------------------------------
class IvyBed {
  constructor() { this.leaves = []; this.stems = new GeoBuilder(); this.stems.set( 0.4, 0.1, 6 ).tint( 0.16, 0.12, 0.085 ); }

  // Branches wander over any parametric surface S(u,v) -> { p, n }, climbing towards the light.
  grow( r, S, { u, v, vMax, count = 5, density = 1, size = 0.085, spreadU = 1, up = 1, step = 0.07, maxLen = 90, thick = 0.009 } ) {
    const q = []; for ( let i = 0; i < count; i ++ ) q.push( { u: u + r.range( - 1, 1 ) * spreadU, v, a: up * Math.PI / 2 + r.range( - 0.5, 0.5 ), n: Math.round( maxLen * r.range( 0.4, 1 ) ), l: 0 } );
    let guard = 0;
    while ( q.length && guard ++ < 260 ) {
      const b = q.pop(), pts = []; let { u: x, v: y, a } = b;
      for ( let i = 0; i < b.n; i ++ ) {
        a += r.range( - 0.34, 0.34 ); a += ( up * Math.PI / 2 - a ) * 0.07; x += Math.cos( a ) * step; y += Math.sin( a ) * step; if ( y > vMax || y < - 0.02 ) break;
        const s = S( x, y ); if ( ! s ) break; const lift = 0.012; pts.push( [ s.p[ 0 ] + s.n[ 0 ] * lift, s.p[ 1 ] + s.n[ 1 ] * lift, s.p[ 2 ] + s.n[ 2 ] * lift ] );
        const lush = density * ( 0.55 + 1.1 * fbm( x * 1.6 + 9, y * 0.9, 2 ) ); let k = lush * 0.62; while ( r() < k ) { k -= 1; this.leaf( r, s, size * 1.22 * r.range( 0.55, 1.35 ) * ( 1 - 0.35 * i / b.n ) ); }
        if ( b.l < 3 && r.chance( 0.075 ) ) q.push( { u: x, v: y, a: a + r.sign() * r.range( 0.5, 1.2 ), n: Math.round( b.n * r.range( 0.25, 0.55 ) ), l: b.l + 1 } );
      }
      if ( pts.length > 3 ) this.stems.tube( pts.filter( ( _, i ) => i % 4 === 0 || i === pts.length - 1 ), thick * ( 1 - b.l * 0.2 ), 3, 0.35 );
    }
  }
  leaf( r, s, size ) {
    const n = new Vector3( ...s.n ), t = new Vector3( r.range( - 1, 1 ), r.range( - 1.5, 0.35 ), r.range( - 1, 1 ) ); t.addScaledVector( n, - t.dot( n ) ).normalize();
    const nn = n.clone().add( new Vector3( r.range( - 0.65, 0.65 ), r.range( - 0.1, 0.75 ), r.range( - 0.65, 0.65 ) ) ).normalize(), dir = t.addScaledVector( nn, - t.dot( nn ) ).normalize(), x = new Vector3().crossVectors( dir, nn ), off = r.range( 0.015, 0.10 );
    const m = new Matrix4().makeBasis( x, dir, nn ); m.scale( new Vector3( size, size, size ) ); m.setPosition( s.p[ 0 ] + s.n[ 0 ] * off + r.range( - 0.05, 0.05 ), s.p[ 1 ] + r.range( - 0.05, 0.05 ), s.p[ 2 ] + s.n[ 2 ] * off + r.range( - 0.05, 0.05 ) ); this.leaves.push( m );
  }
  hang( r, x, y, z, len, density = 1, size = 0.08 ) {
    const pts = []; let px = x, pz = z; const n = Math.round( len / 0.08 );
    for ( let i = 0; i <= n; i ++ ) { px += r.range( - 0.012, 0.012 ); pz += r.range( - 0.012, 0.012 ); pts.push( [ px, y - i * 0.08, pz ] ); let k = density * 0.62 * ( 0.5 + vnoise( i * 0.3, x * 7 ) ); while ( r() < k ) { k -= 1; const a = r() * 6.283; this.leaf( r, { p: [ px, y - i * 0.08, pz ], n: [ Math.cos( a ), 0.2, Math.sin( a ) ] }, size * r.range( 0.6, 1.3 ) * ( 1 - 0.4 * i / n ) ); } }
    this.stems.tube( pts.filter( ( _, i ) => i % 3 === 0 ), 0.008, 4, 0.4 );
  }
}

// Half-width of the pier at a given height, so stems follow plinth, pedestal, shaft and capital.
const pier = y => y < 0.3 ? 0.86 : y < 0.5 ? 0.86 - ( y - 0.3 ) * 1.2 : y < 1.9 ? 0.61 : y < 2.22 ? 0.72 : y < 2.46 ? 0.72 - ( y - 2.22 ) * 1.2 : y < 9.05 ? 0.42 : y < CAP_Y ? 0.42 + ( y - 9.05 ) * 0.30 : 0.42;
const onPier = ( cx, cz, u0 ) => ( u, v ) => { const w = pier( v ), side = ( ( ( u + u0 ) % 4 ) + 4 ) % 4, s = Math.floor( side ), f = ( side - s ) * 2 - 1, n = [ [ 1, 0 ], [ 0, - 1 ], [ - 1, 0 ], [ 0, 1 ] ][ s ], t = [ - n[ 1 ], n[ 0 ] ]; return { p: [ cx + n[ 0 ] * w + t[ 0 ] * f * w, v, cz + n[ 1 ] * w + t[ 1 ] * f * w ], n: [ n[ 0 ], 0, n[ 1 ] ] }; };

export class Vegetation {

  constructor( parent, ground ) {
    this.parent = parent; this.leafMat = surface( 'leaf', { side: DoubleSide } ); this.ivy = new IvyBed(); this.counts = {}; this.strips = [];
    this.climbers(); this.flushIvy(); this.grass( ground ); this.trees();
  }

  climbers() {
    const r = makeRng( 303 ), ivy = this.ivy;
    // Column faces are numbered +x, -z, -x, +z. The camera sees +x and +z of the left row.
    const col = ( x, z, h, count, density, u0, spread, size = 0.095 ) => ivy.grow( r, onPier( x, z, u0 ), { u: 0, v: 0.02, vMax: h, count, density, spreadU: spread, size, maxLen: h / 0.055 } );
    col( - COL_X, 45, 5.6, 9, 1.25, 3.55, 0.95, 0.125 ); col( - COL_X, 45, 3.4, 5, 1.2, 0.4, 0.5, 0.115 );
    col( - COL_X, 36, 2.6, 6, 1.0, 3.7, 0.7, 0.11 ); col( - COL_X, 27, 5.2, 8, 1.25, 3.7, 0.9, 0.12 ); col( - COL_X, 18, 3.6, 6, 1.1, 3.8, 0.9, 0.12 ); col( - COL_X, 54, 4.2, 6, 1.1, 3.6, 0.9, 0.11 );
    col( COL_X, 45, 5.4, 8, 1.2, 2.5, 1.0, 0.12 ); col( COL_X, 36, 3.6, 6, 1.0, 2.6, 0.8, 0.12 ); col( COL_X, 54, 3.0, 4, 1, 2.5, 0.8, 0.11 );
    for ( let k = 8; k < 18; k ++ ) for ( const s of [ - 1, 1 ] ) if ( r.chance( 0.62 ) ) col( s * COL_X, bayZ( k ), r.range( 1.5, 6.5 ), 4, 0.8, s < 0 ? 3.6 : 2.5, 1.0, 0.16 );
    // Walls: broad fans rooted at the plinth
    const wall = s => ( u, v ) => ( { p: [ s * ( WALL_X - ( v < 1.05 ? 0.18 : 0.06 ) ), v, u ], n: [ - s, 0, 0 ] } );
    for ( const [ s, z, h, c, w ] of [ [ 1, 41.6, 9.2, 11, 1.6 ], [ 1, 50.2, 6.2, 8, 1.1 ], [ 1, 30.3, 8.0, 8, 1.4 ], [ - 1, 39.8, 7.8, 9, 1.4 ], [ - 1, 50.0, 8.6, 9, 1.4 ], [ - 1, 29.2, 7.0, 7, 1.3 ], [ - 1, 59.4, 6, 7, 1.2 ], [ 1, 12.0, 9, 7, 1.8 ], [ - 1, 7.0, 9, 7, 1.8 ], [ 1, - 14, 9, 6, 2 ], [ - 1, - 24, 9, 6, 2 ], [ 1, - 41, 9, 6, 2 ], [ - 1, - 50, 9, 6, 2 ], [ 1, - 68, 9, 6, 2 ] ] )
      ivy.grow( r, wall( s ), { u: z, v: 0.02, vMax: h, count: c, density: z < 15 ? 0.7 : 1.05, spreadU: w, size: z < 15 ? 0.17 : 0.115, maxLen: 150 } );
    // Train: rooted in the ballast, over the steps and up the cab corner; another spills from the open doorway
    const side = ( u, v ) => { const y = v - RAIL_Y, out = y < 0.9 ? 1.30 + 0.12 * Math.sin( u * 5 ) : 1.50; return { p: [ TRAIN_X - out, v, u ], n: [ - 1, 0, 0 ] }; };
    ivy.grow( r, side, { u: FRONT_Z - 1.55, v: - 0.42, vMax: 3.1, count: 9, density: 1.35, spreadU: 0.75, size: 0.105, maxLen: 62 } );
    ivy.grow( r, side, { u: FRONT_Z - 2.6, v: 0.7, vMax: 2.35, count: 4, density: 1.2, spreadU: 0.5, size: 0.095, maxLen: 30 } );
    ivy.grow( r, side, { u: FRONT_Z - 7.9, v: - 0.45, vMax: 1.35, count: 7, density: 1.2, spreadU: 0.65, size: 0.10, maxLen: 34 } );
    ivy.grow( r, side, { u: FRONT_Z - 18.2, v: - 0.45, vMax: 2.6, count: 8, density: 1.2, spreadU: 0.9, size: 0.115, maxLen: 60 } );
    for ( const z of [ 27, 14, - 3, - 21 ] ) ivy.grow( r, side, { u: z, v: - 0.45, vMax: 2.7, count: 6, density: 0.9, spreadU: 1.1, size: 0.15, maxLen: 46 } );
    const nose = ( u, v ) => ( { p: [ TRAIN_X - 0.95 + u * 0.4, v, FRONT_Z + 0.03 - 0.12 * u * u ], n: [ 0, 0, 1 ] } ); ivy.grow( r, nose, { u: - 0.5, v: - 0.45, vMax: 1.6, count: 6, density: 1.1, spreadU: 0.6, size: 0.10, maxLen: 34 } );
    // Vines hanging from the girders and broken glazing
    for ( let i = 0; i < 44; i ++ ) { const z = i < 18 ? r.range( 20, 56 ) : r.range( - 70, 20 ), s = r.sign(), x = s * COL_X + r.range( - 0.2, 0.2 ); ivy.hang( r, x, GIRDER_TOP - r.range( 0, 1.4 ), z, r.range( 0.8, 3.4 ), 0.9, z < 15 ? 0.16 : 0.11 ); }
    for ( let i = 0; i < 16; i ++ ) { const phi = r.pick( [ 0.5, 1.05, 1.34, 2.1, 2.6, 2.75 ] ), p = vault( phi, - 0.6 ); ivy.hang( r, p.x, p.y, r.range( - 60, 50 ), r.range( 1.5, 5.5 ), 0.8, 0.17 ); }
  }

  chunk( name, list, hi, lo, { cast = true, material = this.leafMat } = {} ) {
    // Split along the hall so each strip can be culled, with simpler plants beyond the walking area
    const size = 24, bins = new Map(); for ( const m of list ) { const k = Math.floor( m.elements[ 14 ] / size ); if ( ! bins.has( k ) ) bins.set( k, [] ); bins.get( k ).push( m ); }
    for ( const [ k, ms ] of bins ) { const mesh = new InstancedMesh( k >= 0 ? hi : lo, material, ms.length ); ms.forEach( ( m, i ) => mesh.setMatrixAt( i, m ) ); mesh.castShadow = cast && k >= 0; mesh.receiveShadow = true; mesh.name = name; if ( hi !== lo ) this.strips.push( { mesh, hi, lo, z0: k * size, z1: ( k + 1 ) * size } ); mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 1; mesh.userData.noReflect = true; this.parent.add( mesh ); }
    this.counts[ name ] = list.length;
  }

  // Close-up geometry only for the strips around the viewer
  update( z ) { for ( const s of this.strips ) { const d = Math.max( s.z0 - z, z - s.z1, 0 ), g = d < ( s.mesh.geometry === s.hi ? 13 : 10 ) ? s.hi : s.lo; if ( s.mesh.geometry !== g ) s.mesh.geometry = g; } }

  flushIvy() {
    this.chunk( 'ivy leaves', this.ivy.leaves, leafGeo( IVY, 0.32, true ), leafGeo( IVY, 0.32, false ) );
    const m = new Mesh( this.ivy.stems.build(), surface( 'mixed' ) ); m.castShadow = m.receiveShadow = true; m.name = 'ivy stems'; this.parent.add( m );
  }

  grass( ground ) {
    const r = makeRng( 71 ), G = [], W1 = [], W2 = [], S = [], q = new Quaternion();
    const put = ( arr, x, y, z, s, sy = 1 ) => { q.setFromAxisAngle( Y, r() * 6.283 ); arr.push( new Matrix4().compose( new Vector3( x, y, z ), q, new Vector3( s, s * sy, s ) ) ); };
    // Track bed: thickest beside the rails and against the platform wall
    for ( let i = 0; i < 5200; i ++ ) {
      const z = TRACK_END - 1 - ( TRACK_END - Z1 + 20 ) * r() ** 1.25, lane = r(), x = lane < 0.34 ? r.range( PLAT_L + 0.05, PLAT_L + 0.65 ) : lane < 0.70 ? r.range( TRACKS[ 0 ] + 0.95, TRACKS[ 1 ] - 1.0 ) : lane < 0.88 ? r.range( TRACKS[ 0 ] - 0.65, TRACKS[ 0 ] + 0.65 ) : r.range( TRACKS[ 1 ] + 0.9, PLAT_R - 0.05 );
      const d = fbm( x * 0.5 + 3, z * 0.22, 3 ); if ( d < 0.43 ) continue; const far = z < 0 ? 1.35 : 1;
      put( r.chance( 0.86 ) ? G : r.chance( 0.5 ) ? W1 : W2, x, bedHeight( x, z ) - 0.02, z, r.range( 0.25, 0.62 ) * ( 0.5 + d ) * far, r.range( 0.8, 1.3 ) );
    }
    for ( let i = 0; i < 26; i ++ ) put( G, r.range( 3.35, 4.0 ) , bedHeight( 3.9, 57 ), r.range( 55, 60 ), r.range( 0.7, 1.15 ), 1.3 );
    // Paving joints: weeds cluster in damp, shaded or undisturbed strips
    for ( const [ x, z, y ] of ground.joints ) {
      const c = Math.min( Math.abs( Math.abs( x ) - COL_X ), Math.abs( Math.abs( x ) - WALL_X ) + 0.2, Math.min( Math.abs( x - PLAT_L ), Math.abs( x - PLAT_R ) ) * 0.9 ), d = fbm( x * 0.4 + 50, z * 0.4, 3 ), p = Math.max( 0, d * 1.5 - 0.42 - Math.min( c, 6 ) * 0.075 );
      if ( r() > p * 1.5 ) continue; const s = r.range( 0.12, 0.30 ) * ( c < 1.4 ? 1.35 : 1 ); put( r.chance( 0.68 ) ? G : r.chance( 0.6 ) ? W1 : W2, x, y - 0.01, z, s );
    }
    // Rings round the pier bases, tufts by the foreground luggage
    for ( let k = 0; k <= 18; k ++ ) for ( const s of [ - 1, 1 ] ) for ( let i = 0, n = k > 1 && k < 9 ? 46 : 14; i < n; i ++ ) { const a = r() * 6.283, d = r.range( 0.90, 1.32 ) / Math.max( Math.abs( Math.cos( a ) ), Math.abs( Math.sin( a ) ) ), x = s * COL_X + Math.cos( a ) * d, z = bayZ( k ) + Math.sin( a ) * d; if ( fbm( x * 1.2, z * 1.2, 2 ) < 0.42 ) continue; put( r.chance( 0.75 ) ? G : r.chance( 0.6 ) ? W1 : W2, x, floorHeight( x, z ) - 0.02, z, r.range( 0.18, 0.62 ) * ( 1.35 - d * 0.3 ) ); }
    for ( const [ cx, cz, rad, n ] of [ [ - 15.6, 52.4, 1.0, 60 ], [ - 13.6, 53.9, 0.7, 26 ], [ - 15.4, 50.6, 0.9, 34 ], [ - 15.2, 47.6, 0.8, 34 ], [ - 12.3, 41.0, 0.7, 18 ], [ 15.0, 47.6, 1.2, 40 ], [ - 21.6, 47, 0.8, 40 ] ] ) for ( let i = 0; i < n; i ++ ) { const a = r() * 6.283, d = Math.sqrt( r() ) * rad, x = cx + Math.cos( a ) * d, z = cz + Math.sin( a ) * d; if ( floorHeight( x, z ) < WATER_Y ) continue; put( r.chance( 0.8 ) ? G : W2, x, floorHeight( x, z ) - 0.03, z, r.range( 0.22, 0.6 ) ); }
    for ( const s of [ - 1, 1 ] ) for ( let i = 0; i < 520; i ++ ) { const z = r.range( Z1, Z0 ), x = s * ( WALL_X - r.range( 0.15, 0.7 ) ); if ( fbm( z * 0.35 + s * 9, 3, 3 ) < 0.47 ) continue; put( r.chance( 0.7 ) ? G : W2, x, 0, z, r.range( 0.2, 0.65 ) ); }
    // Shrubs by the walls and out in the cutting
    for ( const [ x, z, s ] of [ [ - 21.8, 46.4, 1.0 ], [ - 21.7, 35.7, 1.2 ], [ 21.7, 47.0, 1.1 ], [ 21.5, 33, 1.3 ], [ 18.6, 45.9, 0.8 ], [ - 18.8, 36.4, 0.7 ], [ - 21.6, 20, 1.3 ], [ 21.7, 9, 1.4 ], [ - 21.6, - 6, 1.5 ], [ 21.6, - 25, 1.5 ], [ - 13.6, - 20.6, 1.0 ] ] ) put( S, x, 0, z, s );
    for ( let i = 0; i < 150; i ++ ) { const z = r.range( - 170, - 82 ), x = r.sign() * r.range( 5.2, 40 ); put( S, x, - 0.4, z, r.range( 1.2, 3.4 ) ); }
    for ( let i = 0; i < 700; i ++ ) { const z = r.range( - 130, - 80 ), x = r.range( - 18, 18 ); if ( TRACKS.some( t => Math.abs( x - t ) < 0.8 ) && r() < 0.7 ) continue; put( G, x, bedHeight( x, z ) - 0.05, z, r.range( 0.7, 1.6 ) ); }
    this.chunk( 'grass', G, grassGeo( 1, 17, 3, 0.32 ), grassGeo( 2, 9, 2, 0.32 ), { cast: false } );
    this.chunk( 'weeds', W1, weedGeo( 3, false ), weedGeo( 3, false ), { cast: false } ); this.chunk( 'dock leaves', W2, weedGeo( 4, true ), weedGeo( 4, true ), { cast: false } );
    this.chunk( 'shrubs', S, shrubGeo( 5 ), shrubGeo( 5 ) );
  }

  trees() {
    const r = makeRng( 9 ), q = new Quaternion();
    for ( let v = 0; v < 3; v ++ ) {
      const [ leaves, wood ] = treeGeo( 40 + v ), list = [];
      for ( let i = 0; i < 15; i ++ ) { const s = r.sign(), z = r.range( - 185, - 92 ), x = s * r.range( 7.5 + Math.abs( z + 92 ) * 0.02, 42 ) + ( s < 0 ? - 1 : 2 ); q.setFromAxisAngle( Y, r() * 6.28 ); const k = r.range( 0.8, 1.55 ); list.push( new Matrix4().compose( new Vector3( x, - 0.4, z ), q, new Vector3( k, k * r.range( 0.9, 1.25 ), k ) ) ); }
      for ( const [ g, m, n ] of [ [ leaves, this.leafMat, 'tree leaves' ], [ wood, surface( 'mixed' ), 'tree trunks' ] ] ) { const mesh = new InstancedMesh( g, m, list.length ); list.forEach( ( a, i ) => mesh.setMatrixAt( i, a ) ); mesh.name = n; mesh.computeBoundingSphere(); this.parent.add( mesh ); }
    }
  }
}
