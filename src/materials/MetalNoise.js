import { GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoBlending, RepeatWrapping, RGBAFormat, ShaderMaterial, UnsignedByteType, WebGL3DRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import lib from '../shaders/metalNoise.glsl?raw';

const N = 128;

// Each volume runs the GLSL generators once, slice by slice. The first two store a height in alpha and its slope
// in rgb, so one fetch gives both the value and an exact normal contribution at whatever scale it is used. The
// relief volume is half-float: magnified over a smooth painted panel, 8-bit slopes would show as a woven pattern.
const VOLUMES = {
  // Warped Perlin fBm: patches, lumps and grain, depending on the scale it is read at
  relief: { slope: 0.034, height: 'return 0.5 + 0.72 * warped( p * 4.0, 4.0, 4, 0.55, 1.0 );' },
  // Cellular: 0 at the heart of each pit, 1 on the walls between them
  pits: { slope: 0.030, height: 'vec3 w = worley( p * 10.0 + 0.35 * vec3( perlin( p * 10.0, 10.0, 3.0 ), perlin( p * 10.0, 10.0, 4.0 ), perlin( p * 10.0, 10.0, 5.0 ) ), 10.0, 7.0 ); return clamp( w.x * 1.05, 0.0, 1.0 );' },
  // r: Voronoi wall distance (paint cracks), g: cell id (which chips have gone), b: ridged multifractal, a: fine grain
  cells: { body: `
    vec3 q = p * 9.0; q += 0.42 * vec3( fbm( p * 9.0, 9.0, 3, 0.55, 41.0 ), fbm( p * 9.0, 9.0, 3, 0.55, 53.0 ), fbm( p * 9.0, 9.0, 3, 0.55, 61.0 ) );
    vec3 w = worley( q, 9.0, 17.0 );
    outColor = vec4( clamp( w.y * 2.2, 0.0, 1.0 ), w.z, clamp( ridged( p * 6.0, 6.0, 4, 71.0 ) * 1.05, 0.0, 1.0 ), 0.5 + 0.36 * fbm( p * 32.0, 32.0, 2, 0.8, 83.0 ) );` }
};

export function bakeMetalNoise( renderer ) {
  const out = {}, keep = renderer.getRenderTarget();
  for ( const [ name, v ] of Object.entries( VOLUMES ) ) {
    const rt = new WebGL3DRenderTarget( N, N, N, { format: RGBAFormat, type: name === 'relief' ? HalfFloatType : UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: true, depthBuffer: false } );
    rt.texture.wrapR = RepeatWrapping; rt.texture.mipmapsAutoUpdate = false;
    const quad = new FullScreenQuad( new ShaderMaterial( {
      glslVersion: GLSL3, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false, uniforms: { uZ: { value: 0 } },
      vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `precision highp float; precision highp int; in vec2 vUv; out vec4 outColor; uniform float uZ;\n${ lib }
        ${ v.height ? `float height( vec3 p ) { ${ v.height } }` : '' }
        void main() { vec3 p = vec3( vUv, uZ );
          ${ v.height ? `const vec2 e = vec2( 0.6 / ${ N }.0, 0.0 ); float h = height( p );
          vec3 g = vec3( height( p + e.xyy ) - height( p - e.xyy ), height( p + e.yxy ) - height( p - e.yxy ), height( p + e.yyx ) - height( p - e.yyx ) ) / ( 2.0 * e.x );
          outColor = vec4( 0.5 + g * ${ v.slope.toFixed( 4 ) }, h );` : v.body } }`
    } ) );
    for ( let z = 0; z < N; z ++ ) { rt.texture.mipmapsAutoUpdate = z === N - 1; quad.material.uniforms.uZ.value = ( z + 0.5 ) / N; renderer.setRenderTarget( rt, z ); quad.render( renderer ); }
    quad.material.dispose(); quad.dispose(); out[ name ] = rt.texture;
    if ( v.slope ) out[ name ].userData = { slope: v.slope };
  }
  renderer.setRenderTarget( keep );
  return out;
}

export const SLOPE = { relief: 1 / VOLUMES.relief.slope, pits: 1 / VOLUMES.pits.slope };
