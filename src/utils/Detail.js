import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from 'three';

// Metres from the camera at which the metal shader changes build. Its fine layers have faded out just inside these.
const NEAR = 2.7, MID = 16.5;
const _v = new Vector3(), watched = [];
let forced = - 1;

// The space a geometry really fills, as a list of small boxes. A roof rib spans the whole hall, so its bounding box
// would put the camera "inside" it from every platform.
export function occupied( geo, size = 1 ) {
  const p = geo.attributes.position.array, ix = geo.index.array, cells = new Map();
  const add = ( x, y, z ) => {
    const k = ( Math.floor( x / size ) + 512 ) * 1048576 + ( Math.floor( y / size ) + 512 ) * 1024 + Math.floor( z / size ) + 512, c = cells.get( k );
    if ( ! c ) cells.set( k, [ x, y, z, x, y, z ] ); else { if ( x < c[ 0 ] ) c[ 0 ] = x; if ( y < c[ 1 ] ) c[ 1 ] = y; if ( z < c[ 2 ] ) c[ 2 ] = z; if ( x > c[ 3 ] ) c[ 3 ] = x; if ( y > c[ 4 ] ) c[ 4 ] = y; if ( z > c[ 5 ] ) c[ 5 ] = z; }
  };
  for ( let t = 0; t < ix.length; t += 3 ) {
    const a = ix[ t ] * 3, b = ix[ t + 1 ] * 3, c = ix[ t + 2 ] * 3, ux = p[ b ] - p[ a ], uy = p[ b + 1 ] - p[ a + 1 ], uz = p[ b + 2 ] - p[ a + 2 ], vx = p[ c ] - p[ a ], vy = p[ c + 1 ] - p[ a + 1 ], vz = p[ c + 2 ] - p[ a + 2 ];
    const n = Math.max( 1, Math.ceil( Math.sqrt( Math.max( ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz ) ) / size * 2 ) );
    for ( let i = 0; i <= n; i ++ ) for ( let j = 0; j <= n - i; j ++ ) { const s = i / n, r = j / n; add( p[ a ] + ux * s + vx * r, p[ a + 1 ] + uy * s + vy * r, p[ a + 2 ] + uz * s + vz * r ); }
  }
  return new Float32Array( [ ...cells.values() ].flat() );
}

function nearest( c, x, y, z ) {
  let best = 1e9;
  for ( let i = 0; i < c.length; i += 6 ) { const dx = Math.max( c[ i ] - x, x - c[ i + 3 ], 0 ), dy = Math.max( c[ i + 1 ] - y, y - c[ i + 4 ], 0 ), dz = Math.max( c[ i + 2 ] - z, z - c[ i + 5 ], 0 ), d = dx * dx + dy * dy + dz * dz; if ( d < best ) best = d; }
  return Math.sqrt( best );
}

// One placed object: which build does it need from here?
export class Placement {
  constructor( cells, matrix, sphere ) { this.cells = cells; this.inv = matrix.clone().invert(); this.sphere = sphere; this.scale = matrix.getMaxScaleOnAxis(); }
  detail( cam ) {
    if ( forced >= 0 ) return forced;
    if ( this.sphere.center.distanceTo( cam ) - this.sphere.radius > MID ) return 0;
    _v.copy( cam ).applyMatrix4( this.inv ); const d = nearest( this.cells, _v.x, _v.y, _v.z ) * this.scale; return d < NEAR ? 2 : d < MID ? 1 : 0;
  }
}

// A single mesh whose material follows the camera. `most` caps the build for things with only a trace of metal.
export function watchDetail( mesh, most = 2 ) {
  mesh.updateWorldMatrix( true, false ); if ( ! mesh.geometry.boundingSphere ) mesh.geometry.computeBoundingSphere();
  watched.push( { mesh, most, builds: mesh.material.userData.builds, at: new Placement( occupied( mesh.geometry ), mesh.matrixWorld, mesh.geometry.boundingSphere.clone().applyMatrix4( mesh.matrixWorld ) ) } ); return mesh;
}
export function updateDetail( cam ) { for ( const w of watched ) w.mesh.material = w.builds[ Math.min( w.most, w.at.detail( cam ) ) ]; }
export function forceDetail( d = - 1 ) { forced = d; }                       // used once at start-up to compile every build

// Cuts a long mesh into pieces along z that share its vertex buffers, so only the stretch beside the camera is drawn in full.
export function inStretches( geo, length, material, finish ) {
  const p = geo.attributes.position, ix = geo.index.array, bins = new Map();
  for ( let t = 0; t < ix.length; t += 3 ) { const k = Math.floor( ( p.getZ( ix[ t ] ) + p.getZ( ix[ t + 1 ] ) + p.getZ( ix[ t + 2 ] ) ) / 3 / length ); if ( ! bins.has( k ) ) bins.set( k, [] ); bins.get( k ).push( ix[ t ], ix[ t + 1 ], ix[ t + 2 ] ); }
  for ( const [ , list ] of bins ) {
    const g = new BufferGeometry(), pts = []; for ( const n in geo.attributes ) g.setAttribute( n, geo.attributes[ n ] );
    g.setIndex( new BufferAttribute( new Uint32Array( list ), 1 ) ); for ( const i of new Set( list ) ) pts.push( new Vector3().fromBufferAttribute( p, i ) ); g.boundingSphere = new Sphere().setFromPoints( pts );
    const m = new Mesh( g, material ); finish( m ); watchDetail( m );
  }
}
