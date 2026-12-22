import { BufferAttribute, BufferGeometry, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NearestFilter, NoBlending, Points, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from 'three';
import { makeRng } from '../utils/rng.js';
import { metalSource, patch, U } from './Materials.js';

const WIDE = 256, REACH = 6, STRETCH = 2.2;
const _v = new Vector3();

/**
 * Curled paint flakes as real geometry.
 *
 * Tens of thousands of candidate spots are scattered over the carriage sides. A small render pass runs the metal shader's
 * own paint field at each of them and notes how far away the nearest break is, and in which direction. The flake's vertex
 * shader reads that back: spots close to a break grow a flake hinged on the sound paint, all others collapse to nothing.
 * Because it is the same field, flakes follow the edges when the paint sliders move.
 */
export class PaintFlakes {

  constructor( carriages, density = 260 ) {
    const r = makeRng( 4711 ), sheet = new BufferGeometry(), grid = [], ix = [], NX = 4, NY = 5; let id = 0;
    for ( let j = 0; j <= NY; j ++ ) for ( let i = 0; i <= NX; i ++ ) grid.push( i / NX - 0.5, j / NY, 0 );
    for ( let j = 0; j < NY; j ++ ) for ( let i = 0; i < NX; i ++ ) { const a = j * ( NX + 1 ) + i, c = a + NX + 1; ix.push( a, c, a + 1, a + 1, c, c + 1 ); }
    sheet.setAttribute( 'position', new BufferAttribute( new Float32Array( grid ), 3 ) ); sheet.setAttribute( 'normal', new BufferAttribute( new Float32Array( grid.length ), 3 ) ); sheet.setIndex( ix );
    const mat = this.material = new MeshStandardMaterial( { side: DoubleSide } ); mat.name = 'paint flakes'; mat.defines.METAL_DETAIL = 1; mat.defines.METAL_FLAKE = ''; patch( mat, 'flake' );
    this.patches = []; this.scene = new Scene(); this.dirty = true;

    const probe = new ShaderMaterial( { uniforms: U, blending: NoBlending, depthTest: false, depthWrite: false, defines: { FLAKE_PASS: '', METAL_DETAIL: 1 },
      vertexShader: `attribute vec3 iPos, iNrm; attribute vec4 iRnd, aData, aTint; varying vec3 vWPos, vWNrm, vOPos, vTint; varying vec4 vData; varying float vBias; uniform float uRows;
        void main() { vWPos = ( modelMatrix * vec4( iPos, 1.0 ) ).xyz; vWNrm = iNrm; vOPos = iPos; vData = aData; vTint = aTint.rgb * 2.0; vBias = aTint.a;
          float id = floor( iRnd.w + 0.5 ), y = floor( id / ${ WIDE }.0 ); gl_PointSize = 1.0; gl_Position = vec4( ( vec2( id - y * ${ WIDE }.0, y ) + 0.5 ) / vec2( ${ WIDE }.0, uRows ) * 2.0 - 1.0, 0.0, 1.0 ); }`,
      fragmentShader: "uniform float uMirror;\n" + metalSource + `\nvoid main() { gl_FragColor = vec4( metal( vWPos, normalize( vWNrm ), vData, vBias, vTint ).albedo, 1.0 ); }` } );

    for ( const car of carriages ) {
      car.updateWorldMatrix( true, false );
      const geo = car.geometry, P = geo.attributes.position, N = geo.attributes.normal, A = geo.attributes.aData, C = geo.attributes.aTint, I = geo.index.array, bins = new Map();
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), e = new Vector3(), n = new Vector3(), mix = ( at, i, j, k, u, v, w ) => { const o = []; for ( let q = 0; q < at.itemSize; q ++ ) o.push( at.getComponent( i, q ) * u + at.getComponent( j, q ) * v + at.getComponent( k, q ) * w ); return o; };
      for ( let t = 0; t < I.length; t += 3 ) {
        const [ i, j, k ] = [ I[ t ], I[ t + 1 ], I[ t + 2 ] ]; if ( A.getZ( i ) > 1.5 || A.getW( i ) < 0.5 || Math.abs( N.getY( i ) ) > 0.3 ) continue;                  // outer body panels only: they have a place on the joint map
        a.fromBufferAttribute( P, i ); b.fromBufferAttribute( P, j ); c.fromBufferAttribute( P, k ); const area = e.subVectors( b, a ).cross( n.subVectors( c, a ) ).length() / 2; if ( area < 0.0025 ) continue;
        const want = area * density; for ( let q = Math.floor( want ) + ( r() < want % 1 ? 1 : 0 ); q > 0; q -- ) {
          let u = r(), v = r(); if ( u + v > 1 ) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, p = mix( P, i, j, k, u, v, w ), key = `${ Math.floor( p[ 2 ] / STRETCH ) } ${ p[ 0 ] > 0 }`;
          n.set( ...mix( N, i, j, k, u, v, w ) ).normalize(); if ( ! bins.has( key ) ) bins.set( key, { iPos: [], iNrm: [], aData: [], aTint: [], iRnd: [] } ); const o = bins.get( key );
          o.iPos.push( ...p ); o.iNrm.push( n.x, n.y, n.z ); o.aData.push( ...mix( A, i, j, k, u, v, w ) ); o.aTint.push( ...mix( C, i, j, k, u, v, w ) ); o.iRnd.push( r(), r(), r(), id ++ );
        }
      }
      for ( const o of bins.values() ) {
        const g = new InstancedBufferGeometry(), pts = new BufferGeometry(), count = o.iRnd.length / 4; g.index = sheet.index; g.attributes.position = sheet.attributes.position; g.attributes.normal = sheet.attributes.normal; g.instanceCount = count;
        for ( const [ name, list ] of Object.entries( o ) ) { const size = name === 'iPos' || name === 'iNrm' ? 3 : 4, data = new Float32Array( list ); g.setAttribute( name, new InstancedBufferAttribute( data, size ) ); pts.setAttribute( name, new BufferAttribute( data, size ) ); }
        pts.setAttribute( 'position', pts.attributes.iPos ); pts.computeBoundingSphere(); g.boundingSphere = pts.boundingSphere;
        const m = new Mesh( g, mat ); m.receiveShadow = true; m.visible = false; m.name = 'paint flakes'; m.userData.noReflect = m.userData.noBake = true; car.add( m ); this.patches.push( { m, at: pts.boundingSphere.center.clone().applyMatrix4( car.matrixWorld ), r: pts.boundingSphere.radius } );
        const p = new Points( pts, probe ); p.frustumCulled = false; p.matrixAutoUpdate = false; p.matrix.copy( car.matrixWorld ); this.scene.add( p );
      }
    }
    this.count = id; const rows = Math.ceil( id / WIDE ); probe.uniforms = { ...U, uRows: { value: rows } };
    this.map = new WebGLRenderTarget( WIDE, rows, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } ); U.tFlakes.value = this.map.texture;
  }

  // Runs again only when a material setting has changed
  measure( renderer, camera ) { const t = renderer.getRenderTarget(); renderer.setRenderTarget( this.map ); renderer.render( this.scene, camera ); renderer.setRenderTarget( t ); this.dirty = false; }

  update( renderer, camera, all = false ) {
    if ( this.dirty ) this.measure( renderer, camera );
    for ( const p of this.patches ) p.m.visible = all || _v.copy( p.at ).distanceTo( camera.position ) - p.r < REACH;
  }
}
