import { InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3, DoubleSide } from 'three';
import { GeoBuilder } from '../utils/GeoBuilder.js';
import { makeRng } from '../utils/rng.js';
import { U } from '../materials/Materials.js';

// The pigeons that moved in after the passengers left.
export class Birds {
  constructor( parent ) {
    const g = new GeoBuilder(); g.set( 0.5, 0, 0, 0 );
    const body = [ [ 0, 0, - 0.17, 0.006 ], [ 0, 0.004, - 0.14, 0.028 ], [ 0, 0.012, - 0.10, 0.034 ], [ 0, 0.0, - 0.05, 0.052 ], [ 0, - 0.008, 0.02, 0.058 ], [ 0, 0, 0.10, 0.034 ], [ 0, 0.004, 0.15, 0.016 ] ]; g.tint( 0.10, 0.105, 0.12 ); g.tube( body.map( b => b.slice( 0, 3 ) ), t => body[ Math.min( 6, Math.round( t * 6 ) ) ][ 3 ], 8 );
    for ( const s of [ 1, - 1 ] ) { g.tint( 0.13, 0.135, 0.15 ); const P = [ [ 0.04, - 0.06 ], [ 0.17, - 0.095 ], [ 0.33, - 0.04 ], [ 0.31, 0.02 ], [ 0.17, 0.055 ], [ 0.04, 0.075 ] ], c = g.set( 0.5, 0, 0, 0.4 ).v( s * 0.12, 0.012, 0, 0, 1, 0 ), v = P.map( ( [ x, z ] ) => { g.tint( x > 0.28 ? 0.03 : 0.13, x > 0.28 ? 0.03 : 0.135, x > 0.28 ? 0.035 : 0.15 ); return g.set( 0.5, 0, 0, x / 0.33 ).v( s * x, 0.012, z, 0, 1, 0 ); } ); for ( let i = 0; i < 6; i ++ ) g.orientTri( c, v[ i ], v[ ( i + 1 ) % 6 ] ); }
    g.tint( 0.07, 0.072, 0.08 ); g.quad( [ - 0.02, 0.004, 0.13 ], [ - 0.06, 0.004, 0.25 ], [ 0.06, 0.004, 0.25 ], [ 0.02, 0.004, 0.13 ] );
    const m = this.material = new MeshStandardMaterial( { roughness: 0.75, side: DoubleSide } );
    m.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.vertexShader = sh.vertexShader.replace( '#include <common>', '#include <common>\nattribute vec4 aData; attribute vec4 aTint; attribute vec2 aFlap; uniform float uTime; varying vec3 vC;' ).replace( '#include <begin_vertex>', `#include <begin_vertex>\nvC = aTint.rgb * 2.0; { float f = sin( uTime * aFlap.x + aFlap.y ) * 0.95 + 0.25, w = aData.w; float a = f * w * 1.05, x = abs( position.x ); if ( w > 0.0 ) { transformed.x = sign( position.x ) * ( 0.03 + ( x - 0.03 ) * cos( a ) ); transformed.y += ( x - 0.03 ) * sin( a ); } }` ); sh.fragmentShader = sh.fragmentShader.replace( '#include <common>', '#include <common>\nvarying vec3 vC;' ).replace( '#include <map_fragment>', 'diffuseColor.rgb = vC * 0.42;' ).replace( '#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.0;   // reactive: skip temporal history' ); };
    const r = makeRng( 15 ), N = 11; this.list = Array.from( { length: N }, ( _, i ) => ( { c: new Vector3( i < 8 ? r.range( 2, 9 ) : r.range( - 8, 8 ), i < 8 ? r.range( 7, 12.5 ) : r.range( 14, 20 ), i < 8 ? r.range( 46, 53 ) : r.range( - 20, 20 ) ), a: r.range( 2, 4.5 ), b: r.range( 2.5, 5.5 ), s: r.range( 0.20, 0.33 ) * r.sign(), p: r() * 6.28, h: r.range( 0.4, 1.4 ) } ) );
    const flap = new Float32Array( N * 2 ); for ( let i = 0; i < N; i ++ ) { flap[ i * 2 ] = r.range( 13, 19 ); flap[ i * 2 + 1 ] = r() * 6; }
    const geo = g.build(); geo.setAttribute( 'aFlap', new InstancedBufferAttribute( flap, 2 ) ); this.mesh = new InstancedMesh( geo, m, N ); this.mesh.frustumCulled = false; this.mesh.name = 'pigeons'; this.mesh.userData.noBake = true; parent.add( this.mesh );
    this.m = new Matrix4(); this.x = new Vector3(); this.y = new Vector3(); this.z = new Vector3();
  }
  update( t ) {
    this.list.forEach( ( b, i ) => {
      const a = t * b.s + b.p, P = q => this.x.set( b.c.x + Math.cos( q ) * b.a, b.c.y + Math.sin( q * 1.7 + b.p ) * b.h, b.c.z + Math.sin( q ) * b.b ), p = P( a ).clone(), n = P( a + 0.02 * Math.sign( b.s ) );
      this.z.copy( p ).sub( n ).normalize(); this.y.set( - Math.cos( a ) * 0.35, 1, - Math.sin( a ) * 0.2 ).normalize(); this.x.crossVectors( this.y, this.z ).normalize(); this.y.crossVectors( this.z, this.x );
      this.m.makeBasis( this.x, this.y, this.z ).setPosition( p ); this.m.scale( this.x.set( 1.75, 1.75, 1.75 ) ); this.mesh.setMatrixAt( i, this.m );
    } ); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
