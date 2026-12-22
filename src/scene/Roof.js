import { InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { InstanceLOD, translate } from '../utils/InstanceLOD.js';
import { makeRng } from '../utils/rng.js';
import { surface, glassMaterial, glassDepthMaterial } from '../materials/Materials.js';
import { PART } from '../materials/MetalConfig.js';
import { BAY, BAYS, COL_X, DECK_BANDS, GLASS_BANDS, PHI0, PHI1, vault, WALL_H, WALL_X, Z0, Z1, bayZ } from './Layout.js';

const frameAt = ( phi, off ) => { const v = vault( phi, off ); return { o: [ v.x, v.y, 0 ], u: [ 0, 0, 1 ], v: [ v.nx, v.ny, 0 ] }; };
const rect = ( w, h ) => [ [ - w / 2, - h / 2 ], [ w / 2, - h / 2 ], [ w / 2, h / 2 ], [ - w / 2, h / 2 ] ];
const arcFrames = ( p0, p1, n, off ) => Array.from( { length: n + 1 }, ( _, i ) => frameAt( p0 + ( p1 - p0 ) * i / n, off ) );

const RIB = { inner: - 1.32, outer: - 0.12 };          // chord offsets below the glazing line
const PANE_Z = BAY / 12;

// Principal truss: two flanged chords, posts, crossed bracing, gusset plates and rivets.
function mainRib( detail ) {
  const g = new GeoBuilder( PART.truss ), hi = detail > 0, N = 40, a0 = 0.0, a1 = Math.PI, seg = hi ? 80 : 40;
  g.set( 0.31, 0.25 );
  for ( const [ off, w ] of [ [ RIB.inner, 0.42 ], [ RIB.outer, 0.36 ] ] ) {
    g.sweep( rect( w, 0.045 ), arcFrames( a0, a1, seg, off ), { edge: () => 0.35 } );                          // flange
    const web = off === RIB.inner ? 0.12 : - 0.12;
    g.sweep( rect( 0.035, 0.2 ), arcFrames( a0, a1, seg, off + web ) );                                          // web
    if ( hi ) for ( const s of [ - 1, 1 ] ) g.sweep( rect( 0.09, 0.02 ), arcFrames( a0, a1, seg, off + web * 1.8 ).map( f => ( { ...f, o: [ f.o[ 0 ], f.o[ 1 ], s * 0.055 ] } ) ) );
  }
  const P = ( phi, off, z = 0 ) => { const v = vault( phi, off ); return [ v.x, v.y, z ]; };
  for ( let i = 0; i <= N; i ++ ) {
    const p = a0 + ( a1 - a0 ) * i / N, q = a0 + ( a1 - a0 ) * ( i + 1 ) / N;
    g.beam( P( p, RIB.inner + 0.02 ), P( p, RIB.outer - 0.02 ), 0.11, 0.09, [ 0, 0, 1 ] );
    if ( i < N ) {
      g.beam( P( p, RIB.inner + 0.08, 0.035 ), P( q, RIB.outer - 0.08, 0.035 ), 0.075, 0.018, [ 0, 0, 1 ] );
      g.beam( P( p, RIB.outer - 0.08, - 0.035 ), P( q, RIB.inner + 0.08, - 0.035 ), 0.075, 0.018, [ 0, 0, 1 ] );
      if ( hi ) {
        const m = ( p + q ) / 2, c = vault( m, ( RIB.inner + RIB.outer ) / 2 );
        for ( const s of [ - 1, 1 ] ) { g.rivet( c.x, c.y, s * 0.05, 0, 0, s, 0.035 ); for ( const o of [ RIB.inner + 0.13, RIB.outer - 0.13 ] ) { const r = vault( p, o ); g.rivet( r.x, r.y, s * 0.062, 0, 0, s, 0.026 ); } }
        for ( const off of [ RIB.inner - 0.023 ] ) for ( const z of [ - 0.15, 0.15 ] ) for ( const t of [ 0.25, 0.75 ] ) { const r = vault( p + ( q - p ) * t, off ); g.rivet( r.x, r.y, z, - r.nx, - r.ny, 0, 0.024 ); }
      }
    }
  }
  return g.build();
}

// One bay of secondary steel: mid-bay ribs, purlins, glazing bars and band-edge curbs.
function baySteel( hi ) {
  const g = new GeoBuilder( PART.truss ), L = BAY; g.set( 0.62, 0.2 );
  const shift = ( fr, z ) => fr.map( f => ( { ...f, o: [ f.o[ 0 ], f.o[ 1 ], z ] } ) );
  for ( const z of [ - 2.25, 0, 2.25 ] ) {                              // common rafters
    const w = z === 0 ? 0.17 : 0.11, d = z === 0 ? 0.26 : 0.19;
    g.sweep( rect( w, 0.03 ), shift( arcFrames( PHI0, PHI1, hi ? 48 : 26, - 0.10 - d ), z ) );
    g.sweep( rect( 0.03, d ), shift( arcFrames( PHI0, PHI1, hi ? 48 : 26, - 0.09 - d / 2 ), z ) );
  }
  const edges = [ ...GLASS_BANDS.flat() ];
  const purl = ( phi, depth, w ) => {
    const a = vault( phi, - 0.12 ), b = vault( phi, - 0.12 - depth );
    const up = [ a.nx, a.ny, 0 ];
    g.beam( [ a.x, a.y, - L / 2 ], [ a.x, a.y, L / 2 ], w, 0.04, up ); g.beam( [ b.x, b.y, - L / 2 ], [ b.x, b.y, L / 2 ], w, 0.04, up );
    const n = hi ? 10 : 6;                                             // laced purlin
    for ( let i = 0; i < n; i ++ ) { const z0 = - L / 2 + L * i / n, z1 = z0 + L / n, f = i % 2; g.beam( [ ( f ? a : b ).x, ( f ? a : b ).y, z0 ], [ ( f ? b : a ).x, ( f ? b : a ).y, z1 ], 0.045, 0.03, up ); }
  };
  for ( const phi of edges ) purl( phi, 0.52, 0.16 );
  for ( const [ p, q ] of DECK_BANDS ) purl( ( p + q ) / 2, 0.34, 0.12 );
  for ( const [ p, q ] of GLASS_BANDS ) purl( ( p + q ) / 2, 0.30, 0.10 );
  for ( const phi of edges ) { const a = vault( phi, 0.05 ); g.beam( [ a.x, a.y, - L / 2 ], [ a.x, a.y, L / 2 ], 0.2, 0.17, [ a.nx, a.ny, 0 ] ); }   // curb
  for ( const [ p, q ] of GLASS_BANDS ) {
    const rows = Math.round( ( q - p ) * 16.6 / 1.06 );
    for ( let i = 1; i < rows; i ++ ) { const a = vault( p + ( q - p ) * i / rows, - 0.01 ); g.beam( [ a.x, a.y, - L / 2 ], [ a.x, a.y, L / 2 ], 0.035, 0.05, [ a.nx, a.ny, 0 ] ); }
    for ( let k = 0; k < 12; k ++ ) g.sweep( rect( 0.035, 0.075 ), shift( arcFrames( p, q, hi ? 10 : 6, - 0.01 ), - L / 2 + k * PANE_Z ) );
  }
  // Diagonal wind bracing in rods across the glass bands
  for ( const [ p, q ] of [ GLASS_BANDS[ 0 ], GLASS_BANDS[ 2 ] ] ) for ( const s of [ - 1, 1 ] ) {
    const pts = Array.from( { length: 9 }, ( _, i ) => { const a = vault( p + ( q - p ) * i / 8, - 0.42 ); return [ a.x, a.y, s * ( - L / 2 + L * i / 8 ) ]; } );
    g.tube( pts, 0.016, hi ? 5 : 3 );
  }
  return g.build();
}

// Aisle roof section: from the girder (x=0,y=0) out to the wall head. Built for the left side (-x).
const AIS = { x0: COL_X - 0.05, y0: 14.55, x1: WALL_X + 0.25, y1: WALL_H + 0.35 };
const aislePoint = ( t, off = 0 ) => { const dx = - ( AIS.x1 - AIS.x0 ), dy = AIS.y1 - AIS.y0, l = Math.hypot( dx, dy ); return [ - AIS.x0 + dx * t + off * dy / l * 1, AIS.y0 + dy * t - off * dx / l * 1 ]; };

function aisleTruss( hi ) {
  const g = new GeoBuilder( PART.truss ); g.set( 0.47, 0.25 );
  const up = ( () => { const a = aislePoint( 0.5, 0 ), b = aislePoint( 0.5, 1 ); return [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], 0 ]; } )();
  const T = ( t, o, z = 0 ) => [ ...aislePoint( t, o ), z ];
  g.beam( T( 0, - 0.12 ), T( 1, - 0.12 ), 0.3, 0.045, up ); g.beam( T( 0, - 0.24 ), T( 1, - 0.24 ), 0.03, 0.22, up );
  // Curved lattice bracket from the column capital to the wall corbel
  const w = AIS.x1 - AIS.x0 - 0.25, n = hi ? 14 : 10, arc = ( i, d ) => { const a = Math.PI * i / n, r = w / 2 + d; return [ - COL_X - w / 2 + Math.cos( a ) * r, 9.7 + Math.sin( a ) * ( r * 1.02 ), 0 ]; };
  const strip = ( d, ww, h ) => { for ( let i = 0; i < n; i ++ ) { const a = arc( i, d ), b = arc( i + 1, d ); g.beam( a, b, ww, h, [ ( a[ 0 ] + COL_X + w / 2 ), a[ 1 ] - 9.7, 0.001 ] ); } };
  strip( - 0.06, 0.26, 0.05 ); strip( 0.3, 0.2, 0.04 );
  for ( let i = 0; i < n; i ++ ) { g.beam( arc( i, - 0.04 ), arc( i + 1, 0.3 ), 0.05, 0.02, [ 0, 0, 1 ] ); g.beam( arc( i, 0.3 ), arc( i + 1, - 0.04 ), 0.05, 0.02, [ 0, 0, 1 ] ); }
  for ( const t of [ 0.12, 0.3, 0.5, 0.7, 0.88 ] ) { const top = T( t, - 0.3 ), dx = top[ 0 ] + COL_X + w / 2, r = w / 2 + 0.3; if ( Math.abs( dx ) < r ) g.beam( [ top[ 0 ], 9.7 + Math.sqrt( r * r - dx * dx ) * 1.02, 0 ], top, 0.08, 0.05, [ 0, 0, 1 ] ); }
  return g.build();
}
function aisleBay( hi ) {
  const g = new GeoBuilder( PART.truss ), L = BAY; g.set( 0.52, 0.2 );
  const a = aislePoint( 0 ), b = aislePoint( 0, 1 ), up = [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], 0 ];
  for ( const z of [ - 2.25, 0, 2.25 ] ) g.beam( [ ...aislePoint( 0, - 0.14 ), z ], [ ...aislePoint( 1, - 0.14 ), z ], 0.09, 0.2, up );
  for ( const t of [ 0.02, 0.18, 0.46, 0.76, 0.94 ] ) { const p = aislePoint( t, - 0.1 ); g.beam( [ ...p, - L / 2 ], [ ...p, L / 2 ], 0.1, 0.14, up ); }
  for ( let i = 1; i < 4; i ++ ) { const p = aislePoint( 0.18 + 0.58 * i / 4, 0 ); g.beam( [ ...p, - L / 2 ], [ ...p, L / 2 ], 0.03, 0.05, up ); }
  for ( let k = 0; k < 12; k ++ ) g.beam( [ ...aislePoint( 0.18 ), - L / 2 + k * PANE_Z ], [ ...aislePoint( 0.76 ), - L / 2 + k * PANE_Z ], 0.035, 0.07, up );
  return g.build();
}

export class Roof {

  constructor( parent ) {
    const iron = surface( 'iron' );
    const lines = Array.from( { length: BAYS + 1 }, ( _, k ) => bayZ( k ) ), mids = lines.slice( 0, - 1 ).map( z => z - BAY / 2 );
    const levels = f => [ { geo: f( 1 ), far: 34 }, { geo: f( 0 ), far: 1e9 } ];
    new InstanceLOD( parent, levels( mainRib ), iron, lines.map( z => translate( 0, 0, z ) ), { name: 'principal ribs' } );
    new InstanceLOD( parent, levels( baySteel ), iron, mids.map( z => translate( 0, 0, z ) ), { name: 'roof steel' } );
    const both = zs => zs.flatMap( z => [ translate( 0, 0, z ), translate( 0, 0, z, Math.PI ) ] );
    new InstanceLOD( parent, levels( aisleTruss ), iron, both( lines ), { name: 'aisle trusses' } );
    new InstanceLOD( parent, levels( aisleBay ), iron, both( mids ), { name: 'aisle steel' } );
    this.deck( parent );
    this.glazing( parent );
  }

  // Individual roof boards. A few have slipped or fallen, letting in blades of light.
  deck( parent ) {
    const r = makeRng( 11 ), items = [], q = new Quaternion(), qz = new Quaternion(), m = new Matrix4(), Z = new Vector3( 0, 0, 1 );
    const W = 0.30, LEN = BAY / 2;
    const put = ( x, y, ang, z, twist, drop, nx, ny ) => { q.setFromAxisAngle( Z, ang ); qz.setFromAxisAngle( new Vector3( 1, 0, 0 ), twist ); q.multiply( qz ); m.compose( new Vector3( x + nx * drop, y + ny * drop, z ), q, new Vector3( 1, 1, r.range( 0.985, 1.0 ) ) ); items.push( m.clone() ); };
    for ( const [ p, e ] of DECK_BANDS ) {
      const n = Math.round( ( e - p ) * 16.4 / W );
      for ( let i = 0; i < n; i ++ ) for ( let k = 0; k < BAYS * 2; k ++ ) {
        if ( r.chance( 0.028 ) ) continue;
        const phi = p + ( e - p ) * ( i + 0.5 ) / n, v = vault( phi, 0.03 ), loose = r.chance( 0.05 );
        put( v.x, v.y, Math.atan2( v.ny, v.nx ) - Math.PI / 2, Z0 - LEN * ( k + 0.5 ), loose ? r.range( - 0.02, 0.02 ) : r.range( - 0.002, 0.002 ), loose ? r.range( - 0.06, 0.05 ) : r.range( - 0.008, 0.01 ), v.nx, v.ny );
      }
    }
    for ( const s of [ - 1, 1 ] ) for ( const [ t0, t1 ] of [ [ - 0.02, 0.18 ], [ 0.76, 1.03 ] ] ) {
      const len = ( t1 - t0 ) * Math.hypot( AIS.x1 - AIS.x0, AIS.y1 - AIS.y0 ), n = Math.round( len / W ), slope = Math.atan2( AIS.y1 - AIS.y0, - ( AIS.x1 - AIS.x0 ) );
      for ( let i = 0; i < n; i ++ ) for ( let k = 0; k < BAYS * 2; k ++ ) {
        const zb = Z0 - LEN * ( k + 0.5 ), ruin = s < 0 && zb > 28 && zb < 62;
        if ( r.chance( ruin ? 0.26 : 0.025 ) ) continue;
        const a = aislePoint( t0 + ( t1 - t0 ) * ( i + 0.5 ) / n, 0.02 );
        put( s < 0 ? a[ 0 ] : - a[ 0 ], a[ 1 ], s < 0 ? slope - Math.PI : Math.PI - slope, Z0 - LEN * ( k + 0.5 ), r.range( - 0.003, 0.003 ), r.range( - 0.01, 0.01 ), 0, 1 );
      }
    }
    const g = new GeoBuilder(); g.set( 0.4, 0.2, 4 ).tint( 0.78, 0.64, 0.50 ).box( 0, 0, 0, W * 1.03, 0.035, LEN );
    const mesh = new InstancedMesh( g.build(), surface( 'mixed' ), items.length );
    items.forEach( ( mm, i ) => mesh.setMatrixAt( i, mm ) );
    mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'roof boards'; mesh.frustumCulled = false; parent.add( mesh );
  }

  glazing( parent ) {
    const r = makeRng( 23 ), M = [], P = [];
    const q = new Quaternion(), pos = new Vector3(), X = new Vector3(), Y = new Vector3(), N = new Vector3(), basis = new Matrix4();
    const storm = [];                                                   // clusters of heavy damage
    for ( let i = 0; i < 15; i ++ ) storm.push( [ r.range( Z1, Z0 ), r.range( PHI0, PHI1 ), r.range( 1.4, 3.4 ) ] );
    storm.push( [ 44, 2.42, 3.2 ], [ 37, 2.5, 3.0 ], [ 51, 0.72, 3.2 ], [ 30, 0.85, 3.4 ], [ 22, 0.62, 2.6 ], [ 40, 0.6, 2.2 ], [ 12, 0.8, 2.6 ], [ 57, 3.0, 5.5 ], [ 46.5, 3.0, 4.5 ], [ 35, 3.0, 4.5 ], [ 17, 3.0, 3.5 ] );   // the last four opened up the platform 1 aisle
    const add = ( cx, cy, cz, nx, ny, w, h, phi ) => {
      let hit = 0; for ( const [ sz, sp, sr ] of storm ) { const d = Math.hypot( cz - sz, ( phi - sp ) * 16.5 ) / sr; hit = Math.max( hit, 1 - d ); }
      const u = r(); let dmg = 0;
      if ( u < 0.055 + hit * 0.75 ) return;                             // pane gone
      if ( u < 0.17 + hit * 0.9 ) dmg = r.range( 0.5, 0.95 ); else if ( u < 0.27 ) dmg = r.range( 0.14, 0.34 );
      N.set( nx, ny, 0 ).normalize(); X.set( 0, 0, - 1 ); if ( nx > 0 ) X.set( 0, 0, 1 ); Y.crossVectors( N, X );
      if ( Y.y < 0 ) { Y.negate(); X.negate(); }
      basis.makeBasis( X, Y, N ); q.setFromRotationMatrix( basis );
      const slip = r.chance( 0.04 ) ? r.range( - 0.25, - 0.05 ) : 0;
      pos.set( cx, cy, cz ).addScaledVector( Y, slip ).addScaledVector( N, r.range( - 0.004, 0.012 ) );
      M.push( new Matrix4().compose( pos, q, new Vector3( w, h, 1 ) ) );
      P.push( r(), r.chance( 0.12 ) ? r.range( 0.05, 0.2 ) : r.range( 0.28, 0.82 ), dmg, h / w );
    };
    for ( const [ p, e ] of GLASS_BANDS ) {
      const rows = Math.round( ( e - p ) * 16.6 / 1.06 );
      for ( let i = 0; i < rows; i ++ ) {
        const a = p + ( e - p ) * i / rows, b = p + ( e - p ) * ( i + 1 ) / rows, A = vault( a ), B = vault( b ), mid = vault( ( a + b ) / 2 );
        const h = Math.hypot( B.x - A.x, B.y - A.y ) + 0.03;
        for ( let k = 0; k < BAYS * 12; k ++ ) add( ( A.x + B.x ) / 2, ( A.y + B.y ) / 2 + 0.012, Z0 - ( k + 0.5 ) * PANE_Z, mid.nx, mid.ny, PANE_Z - 0.012, h, ( a + b ) / 2 );
      }
    }
    const nl = ( () => { const a = aislePoint( 0 ), b = aislePoint( 0, 1 ); return [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ]; } )();
    for ( const s of [ - 1, 1 ] ) for ( let i = 0; i < 4; i ++ ) {
      const a = aislePoint( 0.18 + 0.58 * i / 4 ), b = aislePoint( 0.18 + 0.58 * ( i + 1 ) / 4 ), h = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ) + 0.03;
      for ( let k = 0; k < BAYS * 12; k ++ ) add( - s * ( a[ 0 ] + b[ 0 ] ) / 2, ( a[ 1 ] + b[ 1 ] ) / 2 + 0.03, Z0 - ( k + 0.5 ) * PANE_Z, - s * nl[ 0 ], nl[ 1 ], PANE_Z - 0.012, h, s < 0 ? 0.1 : 3.0 );
    }
    const mesh = this.glass = new InstancedMesh( new PlaneGeometry( 1, 1 ), glassMaterial(), M.length );
    mesh.geometry.setAttribute( 'aPane', new InstancedBufferAttribute( new Float32Array( P ), 4 ) );
    M.forEach( ( mm, i ) => mesh.setMatrixAt( i, mm ) );
    mesh.castShadow = true; mesh.customDepthMaterial = glassDepthMaterial(); mesh.renderOrder = 5; mesh.name = 'roof glazing'; mesh.frustumCulled = false;
    parent.add( mesh );
    this.paneCount = M.length;
  }
}
