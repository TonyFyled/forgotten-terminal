import { Frustum, InstancedMesh, Matrix4, Sphere, Vector3 } from 'three';
import { occupied, Placement } from './Detail.js';

const _m = new Matrix4(), _pv = new Matrix4(), _f = new Frustum(), _s = new Sphere(), _c = new Vector3(), _mir = new Matrix4().makeScale( 1, - 1, 1 );
const all = [];

/**
 * Repeated architecture as instanced meshes with per-instance level of detail and culling.
 * levels: [{ geo, far }] ordered near to far. The last level's `far` is ignored.
 * Metal also comes in several shader builds (see Detail.js); `detail` caps which of them these objects may use.
 */
export class InstanceLOD {

  constructor( parent, levels, material, matrices, { cast = true, receive = true, reflect = true, depthMaterial = null, bake = true, name = '', detail = 2 } = {} ) {
    this.matrices = matrices; this.levels = levels; this.parent = parent; this.options = { cast, receive, reflect, bake, depthMaterial, name };
    this.builds = ( material.userData.builds ?? [ material ] ).slice( 0, detail + 1 );
    this.spheres = matrices.map( m => levels[ 0 ].geo.boundingSphere.clone().applyMatrix4( m ) );
    if ( this.builds.length > 1 ) { const cells = occupied( levels[ 0 ].geo ); this.places = matrices.map( ( m, i ) => new Placement( cells, m, this.spheres[ i ] ) ); }
    this.meshes = []; this.key = '';
    all.push( this );
  }

  // One instanced mesh per level and shader build, made the first time it is wanted
  mesh( slot ) {
    if ( this.meshes[ slot ] ) return this.meshes[ slot ];
    const l = Math.floor( slot / this.builds.length ), o = this.options, mesh = this.meshes[ slot ] = new InstancedMesh( this.levels[ l ].geo, this.builds[ slot % this.builds.length ], this.matrices.length );
    mesh.name = `${ o.name }:${ l }`; mesh.castShadow = o.cast; mesh.receiveShadow = o.receive; mesh.frustumCulled = false;
    if ( o.depthMaterial ) mesh.customDepthMaterial = o.depthMaterial;
    if ( ! o.reflect ) mesh.userData.noReflect = true;
    if ( ! o.bake ) mesh.userData.noBake = true;
    this.parent.add( mesh ); return mesh;
  }

  assign( pick ) {
    const lists = Array.from( { length: this.levels.length * this.builds.length }, () => [] );
    for ( let i = 0; i < this.matrices.length; i ++ ) { const s = pick( i ); if ( s >= 0 ) lists[ s ].push( i ); }
    const key = lists.map( l => l.join() ).join( '|' );
    if ( key === this.key ) return;
    this.key = key;
    lists.forEach( ( list, s ) => {
      if ( ! list.length && ! this.meshes[ s ] ) return;
      const mesh = this.mesh( s );
      list.forEach( ( i, n ) => mesh.setMatrixAt( n, this.matrices[ i ] ) );
      mesh.count = list.length; mesh.visible = list.length > 0; mesh.instanceMatrix.needsUpdate = true;
    } );
  }

  slot( i, level, cam ) { return level * this.builds.length + ( this.places && cam ? Math.min( this.builds.length - 1, this.places[ i ].detail( cam ) ) : 0 ); }

  lodFor( i, cam, bias ) {
    const d = Math.max( 0, _c.copy( this.spheres[ i ].center ).sub( cam ).length() - this.spheres[ i ].radius * 0.5 ) / bias;
    for ( let l = 0; l < this.levels.length - 1; l ++ ) if ( d < this.levels[ l ].far ) return l;
    return this.levels.length - 1;
  }
}

// Per-frame: keep instances seen by the camera or by its mirror image in the puddles.
export function updateLODs( camera, bias = 1 ) {
  _pv.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );
  _f.setFromProjectionMatrix( _pv );
  for ( const lod of all ) lod.assign( i => {
    _s.copy( lod.spheres[ i ] );
    let seen = _f.intersectsSphere( _s );
    if ( ! seen ) { _s.center.y *= - 1; seen = _f.intersectsSphere( _s ); }
    return seen ? lod.slot( i, lod.lodFor( i, camera.position, bias ), camera.position ) : - 1;
  } );
}

// Shadow and light-probe captures look at the hall from everywhere, so they need every instance.
export function showAllLODs( camera, bias = 1, coarse = false ) {
  for ( const lod of all ) lod.assign( i => lod.slot( i, coarse ? lod.levels.length - 1 : lod.lodFor( i, camera.position, bias ) ) );
}

export const translate = ( x, y, z, ry = 0 ) => { _m.makeRotationY( ry ); _m.setPosition( x, y, z ); return _m.clone(); };
