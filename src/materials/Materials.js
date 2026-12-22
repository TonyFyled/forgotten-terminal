import { Color, DoubleSide, FrontSide, Matrix4, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk, Vector2, Vector3 } from 'three';
import common from '../shaders/common.glsl?raw';
import surfVert from '../shaders/surface.vert?raw';
import flakeVert from '../shaders/flake.vert?raw';
import metal from '../shaders/metal.frag?raw';
import masonry from '../shaders/masonry.frag?raw';
import wetGround from '../shaders/wetGround.frag?raw';
import ballast from '../shaders/ballast.frag?raw';
import vegVert from '../shaders/vegetation.vert?raw';
import vegFrag from '../shaders/vegetation.frag?raw';
import glass from '../shaders/glass.frag?raw';
import { metalUniforms, PART_ROWS } from './MetalConfig.js';
import { SLOPE } from './MetalNoise.js';
import { AdvancedMetalMaterial } from './AdvancedMetalMaterial.js';

// One set of uniform objects is shared by every material, so a slider moves the whole scene at once.
export const U = {
  tAtlasA: { value: null }, tAtlasN: { value: null }, tNoise: { value: null },
  uTime: { value: 0 }, uFrame: { value: 0 },
  ...metalUniforms, tFlakes: { value: null },
  uDecay: { value: 0.55 },
  uWetness: { value: 0.55 }, uWaterY: { value: 0 }, uReflectStrength: { value: 1 }, tReflect: { value: null }, uReflectMatrix: { value: new Matrix4() }, uReflectOn: { value: 1 },
  uWindDir: { value: new Vector2( 0.8, 0.6 ) }, uWindStrength: { value: 0.6 },
  uSunDirW: { value: new Vector3( 0, 1, 0 ) }, uSunCol: { value: new Color() }, uSkyGlow: { value: new Color() }, uGlassDirt: { value: 1 },
  uMirror: { value: 0 }, uHazeCol: { value: new Color() }, uHazeDensity: { value: 0.004 }, uSpecIBL: { value: 1 }
};

const CALL = {
  // aData.z: PART id, aData.w: place on the joint map
  metal: 'S = metal( vWPos, gN, vData, vBias, vTint );',
  flake: `
    float rag = relief( vWPos, 37.0 ).w * 0.75 + relief( vWPos + 3.0, 13.0 ).w * 0.6, rim = 0.47 - pow( pow( abs( vFlake.x ), 2.4 ) + pow( max( vFlake.y - 0.30, 0.0 ) * 0.72, 2.4 ), 0.4167 ) - rag;
    if ( rim < 0.0 ) discard;
    S = metal( vWPos, gN, vData, vBias, vTint );
    if ( ! gl_FrontFacing ) { S.albedo = mix( vec3( 0.125, 0.062, 0.038 ), S.albedo * 0.6, sat( 0.30 + rag * 2.0 ) ); S.rough = 0.95; S.metal = 0.0; S.ao *= mix( 0.35, 1.0, vFlake.y ); }      // the side that let go: primer and rust dust
    else S.albedo *= mix( 1.25, 1.0, smoothstep( 0.0, 0.05, rim ) );    // the broken edge shows clean paint
  `,
  // aData.z: 0 plaster, 1 dressed stone, 2 timber along z/y, 3 painted metal, 4 roof boards, 5 leather, 6 plain, 7 brass, 8 timber turned, 9 fallen brick
  mixed: `
    float zone = floor( vData.z + 0.5 );
    Proj q = project( vWPos, gN );
    if ( zone == 0.0 ) S = plasterWall( vWPos, gN, q, vData.x, vData.y );
    else if ( zone == 1.0 ) S = dressedStone( vWPos, gN, q, vData.x, vData.y, vTint );
    else if ( zone == 2.0 || zone == 8.0 ) S = timber( vWPos, gN, q, vData.x, vData.y, 9.0, vTint, zone == 8.0 );
    else if ( zone == 4.0 ) S = timber( vWPos, gN, q, vData.x, vData.y, 13.0, vTint, abs( gN.x ) > 0.6 );
    else if ( zone == 3.0 ) S = metal( vWPos, gN, vec4( vData.xy, vData.w > 0.5 ? vData.w : 10.0, 0.0 ), vBias, vTint );
    else {
      vec4 a = noise3( vWPos * 0.21 + vData.x ), c = noise3( vWPos * 1.9 + vData.x * 3.0 );
      float layer = zone == 5.0 ? 10.0 : zone == 9.0 ? 4.0 : zone == 7.0 ? 5.0 : 1.0;
      float sc = zone == 5.0 ? 1.4 : 0.9;
      vec3 A = texA( q, layer, sc, vec2( vData.x * 7.0 ) ), n = texN( q, layer, sc, vec2( vData.x * 7.0 ) );
      if ( zone == 5.0 ) {                                       // hide: desaturate the scan, then age it
        vec3 hide = luma( A ) * vec3( 1.18, 0.96, 0.74 ); A = mix( A, hide, 0.72 );
        vec4 fine = noise3( vWPos * 6.3 + vData.x ), hair = noise3( vWPos * vec3( 9.0, 1.7, 9.0 ) + vData.x * 2.0 );
        float scuff = smoothstep( 0.54, 0.86, fine.g * 0.50 + c.g * 0.22 + vData.y * 0.46 ), scar = smoothstep( 0.93, 0.99, hair.a ) * smoothstep( 0.45, 0.65, a.g );
        A = mix( A * vTint * ( 0.72 + 0.5 * c.r ), vec3( 0.21, 0.145, 0.09 ) * ( 0.5 + luma( A ) * 2.6 ), scuff * 0.55 ); A = mix( A, vec3( 0.23, 0.17, 0.115 ), scar * 0.4 ) / max( vTint, vec3( 0.05 ) );
      }
      S.albedo = zone == 5.0 ? A * vTint * 1.5 : zone == 9.0 ? A * vTint : vTint * ( 0.55 + 1.8 * luma( A ) );
      S.albedo *= 0.55 + 0.6 * a.g + 0.25 * c.r;
      S.albedo = mix( S.albedo, vec3( 0.105, 0.088, 0.066 ), sat( max( gN.y, 0.0 ) * 0.42 * a.r + vData.y * 0.22 ) );   // settled dust, scuffed edges
      S.N = bump( gN, q, n.xy, zone == 5.0 ? 0.8 : 0.35 );
      S.rough = zone == 7.0 ? 0.34 + 0.4 * c.g : zone == 5.0 ? clamp( n.z * 0.7 + 0.18 + 0.3 * a.r, 0.35, 0.95 ) : 0.72 + 0.2 * c.g;
      S.metal = zone == 7.0 ? 0.85 * step( 0.35, c.r + a.g * 0.4 ) : 0.0;
      S.ao = 1.0; S.glow = vec3( 0.0 ); S.wet = 0.0;
    }`,
  slab: `S = wetStone( vWPos, gN, vData.x, vData.y, vWPos.y - uWaterY );`,
  ballast: `S = ballastBed( vWPos, gN, vData.x, vData.y ); S.albedo *= vTint;`,
  leaf: `S = leafSurface( vWPos, gN, vData.x, vData.y, vTint );`
};
const metalLib = `#define PART_ROWS ${ PART_ROWS }\n#define RELIEF_SLOPE ${ SLOPE.relief.toFixed( 4 ) }\n${ metal }`;
const LIBS = { metal: metalLib, flake: metalLib + 'varying vec2 vFlake;', mixed: metalLib + masonry, slab: wetGround, ballast, leaf: vegFrag };

// The probe grid already supplies diffuse GI, so the environment map contributes specular only,
// scaled by local irradiance: a mirror-bright sky must not show up in the corner of a dark aisle.
const shadowPars = ShaderChunk.shadowmap_pars_fragment.replaceAll( 'interleavedGradientNoise( gl_FragCoord.xy )', 'fract( interleavedGradientNoise( gl_FragCoord.xy ) + uFrame * 0.61803399 )' )
  // Ten taps instead of five: with five, soft shadow edges show a woven pattern on smooth paint and stone up close.
  .replace( /shadow = \(\s*texture\( shadowMap, vec3[\s\S]*?\) \* 0\.2;/, 'shadow = 0.0; for ( int i = 0; i < 10; i ++ ) shadow += 0.1 * texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 10, phi ) * radius, shadowCoord.z ) );' );
// Nine coefficients cannot describe light that comes almost wholly from above: they swing negative for surfaces facing
// down, which three.js clamps to black. Real undersides still see their surroundings, so keep a share of the average.
const probePars = ShaderChunk.lightprobes_pars_fragment.replace( 'return max( result, vec3( 0.0 ) );', 'return max( result, c0 * 0.886227 * 0.16 );' );
// Lamps reach 16 m; the stock loop evaluates their full BRDF on every pixel of the hall anyway.
// The probe lookup is shifted half a cell along the normal. Near the floor that takes everything facing down out of the grid
// and into darkness, so only the surface itself is tested; the lookup is clamped to the grid in any case.
const lightsBegin = ShaderChunk.lights_fragment_begin.replace( 'isInsideLightProbeGrid( probeWorldPos, probeWorldNormal,', 'isInsideLightProbeGrid( probeWorldPos, vec3( 0.0 ),' ).replace( /(getPointLightInfo\([^;]*;[\s\S]*?)(RE_Direct\()/, '$1if ( directLight.visible ) $2' )
  .replace( 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#if UNROLLED_LOOP_INDEX == 0\n directLight.color *= gMicro;\n#endif' );
const lightsMaps = 'irradiance += uSkyGlow * 1.6 * smoothstep( - 86.0, - 100.0, vWPos.z );\n' + ShaderChunk.lights_fragment_maps.replace( 'irradiance += getIBLIrradiance( geometryNormal );', '' );

// The stock anisotropic GGX lobe, driven by the brushed direction the shader reports instead of by a UV tangent.
const aniso = s => s.replaceAll( 'USE_ANISOTROPY', 'METAL_ANISO' );
const lightsPhysical = ShaderChunk.lights_physical_fragment.replace( /#ifdef USE_ANISOTROPY[\s\S]*$/, `
  #ifdef METAL_ANISO
    material.anisotropy = gAniso.w; material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( gAniso.w ) );
    vec3 anT = ( viewMatrix * vec4( gAniso.xyz, 0.0 ) ).xyz; material.anisotropyT = normalize( anT - normal * dot( anT, normal ) + vec3( 1e-5, 0.0, 0.0 ) ); material.anisotropyB = cross( normal, material.anisotropyT );
  #endif\n` );

export function patch( material, kind ) {
  const wind = kind === 'leaf', flake = kind === 'flake';
  material.onBeforeCompile = sh => {
    Object.assign( sh.uniforms, U );
    sh.uniforms.uTimeV = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace( '#include <common>', `#include <common>
        attribute vec4 aData; attribute vec4 aTint;
        varying vec3 vWPos; varying vec3 vWNrm; varying vec3 vOPos; varying vec4 vData; varying vec3 vTint; varying float vBias;
        ${ wind ? 'uniform float uTimeV;\n' + vegVert : flake ? flakeVert : '' }` )
      .replace( '#include <beginnormal_vertex>', flake ? 'placeFlake(); vec3 objectNormal = flakeN;' : '#include <beginnormal_vertex>' )
      .replace( '#include <begin_vertex>', `${ flake ? 'vec3 transformed = flakePos;' : '#include <begin_vertex>' }
        ${ wind ? `{
          vec3 origin = vec3( 0.0 ); mat3 inv = mat3( 1.0 );
          #ifdef USE_INSTANCING
            origin = instanceMatrix[ 3 ].xyz; inv = transpose( mat3( instanceMatrix ) ); inv /= max( dot( inv[ 0 ], inv[ 0 ] ), 1e-6 );
          #endif
          transformed += inv * windOffset( origin + position * 0.2, aData.w, fract( aData.x + origin.x * 3.7 + origin.z * 1.9 ) );
        }` : '' }` )
      .replace( '#include <project_vertex>', '#include <project_vertex>\n' + ( flake ? surfVert.replace( 'vOPos = position', 'vOPos = transformed' ) : surfVert ) );

    sh.fragmentShader = sh.fragmentShader
      .replace( '#include <common>', `#include <common>
        uniform vec3 uHazeCol; uniform float uMirror, uHazeDensity, uSpecIBL; uniform vec3 uSkyGlow;
        ${ common }\n${ LIBS[ kind ] }` )
      .replace( '#include <shadowmap_pars_fragment>', shadowPars )
      .replace( '#include <lights_pars_begin>', ShaderChunk.lights_pars_begin.replace( '#include <lightprobes_pars_fragment>', probePars ) )
      .replace( '#include <map_fragment>', `
        vec3 gN = normalize( vWNrm );
        #ifdef DOUBLE_SIDED
          gN *= gl_FrontFacing ? 1.0 : - 1.0;
        #endif
        Surf S; { ${ CALL[ kind ] } }
        diffuseColor.rgb = max( S.albedo, vec3( 0.0 ) );` )
      .replace( '#include <roughnessmap_fragment>', 'float roughnessFactor = S.rough;' )
      .replace( '#include <metalnessmap_fragment>', 'float metalnessFactor = S.metal;' )
      .replace( '#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( S.N, 0.0 ) ).xyz );' )
      .replace( '#include <envmap_physical_pars_fragment>', aniso( ShaderChunk.envmap_physical_pars_fragment ) )
      .replace( '#include <lights_physical_pars_fragment>', aniso( ShaderChunk.lights_physical_pars_fragment ) )
      .replace( '#include <lights_physical_fragment>', lightsPhysical )
      .replace( '#include <lights_fragment_begin>', lightsBegin )
      .replace( '#include <lights_fragment_maps>', aniso( lightsMaps ) + `
        #if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
          radiance *= clamp( luma( irradiance ) / max( luma( getIBLIrradiance( geometryNormal ) ), 1e-3 ), 0.0, 1.6 ) * uSpecIBL;
          ${ kind === 'slab' ? `
          if ( S.wet > 0.02 && uMirror < 0.5 && uReflectOn > 0.5 ) {
            vec3 mir = wetReflection( vWPos, S.N, S.rough );
            radiance = mix( radiance, mir, smoothstep( 0.02, 0.5, S.wet ) * step( abs( vWPos.y - uWaterY ), 0.25 ) ) * uReflectStrength;
          }` : '' }
        #endif` )
      .replace( '#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= S.ao; reflectedLight.indirectSpecular *= S.ao;
        ${ wind ? `{
          reflectedLight.indirectDiffuse *= 1.25;       // blades are thin: skylight on the far side comes through too
          float shade = 1.0;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            shade = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
          #endif
          vec3 V = normalize( cameraPosition - vWPos );
          float through = sat( - dot( S.N, uSunDirW ) ), hal = pow( sat( dot( - V, uSunDirW ) ), 4.0 );
          reflectedLight.directDiffuse += S.glow * uSunCol * shade * through * ( 0.30 + 0.7 * hal );
        }` : '' }` )
      .replace( '#include <opaque_fragment>', `#include <opaque_fragment>
        if ( uMirror > 0.5 ) {                        // reflections get the haze analytically, the raymarcher only runs on the main view
          float t = 1.0 - exp( - length( cameraPosition - vWPos ) * uHazeDensity );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, uHazeCol, t );
        }` );
  };
  material.customProgramCacheKey = () => 'surf-' + kind;
  return material;
}

// Kinds that show metal exist in three builds of the same source. The far one is handed out; utils/Detail.js swaps in the
// others, found in userData.builds, on whatever the camera comes close to.
export const metalSource = common + metalLib;                       // for PaintFlakes.js, which evaluates the same field in a pass of its own
const cache = {};
export function surface( kind, { side = FrontSide } = {} ) {
  if ( kind === 'iron' || kind === 'train' ) kind = 'metal';
  const key = kind + side;
  if ( ! cache[ key ] ) {
    const make = detail => {
      if ( kind === 'metal' ) return new AdvancedMetalMaterial( { side, detail } );
      const m = new MeshStandardMaterial( { side } ); if ( kind === 'mixed' ) m.defines.METAL_DETAIL = detail;
      m.name = kind; m.shadowSide = kind === 'leaf' ? DoubleSide : FrontSide; return patch( m, kind );
    };
    const builds = kind === 'metal' || kind === 'mixed' ? [ 0, 1, 2 ].map( make ) : [ make( 0 ) ]; cache[ key ] = builds[ 0 ]; for ( const b of builds ) b.userData.builds = builds;
  }
  return cache[ key ];
}

// ---- Glass ---------------------------------------------------------------------------------
const glassVertHead = `
  attribute vec4 aPane; varying vec4 vPane; varying vec2 vPaneUv; varying vec3 vWPos; varying vec3 vWNrm; varying vec3 vOPos; varying vec4 vData; varying vec3 vTint;`;
const glassVertBody = `
  vPane = aPane; vPaneUv = uv; vOPos = position; vData = vec4( 0.0 ); vTint = vec3( 1.0 );
  { vec4 wp = vec4( transformed, 1.0 ); vec3 wn = normal;
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp; wn = mat3( instanceMatrix ) * wn;
    #endif
    vWPos = ( modelMatrix * wp ).xyz; vWNrm = normalize( mat3( modelMatrix ) * wn ); }`;

export function glassMaterial( { tint = 0xffffff, opacityScale = 1, glow = 1, name = 'glass' } = {} ) {
  const m = new MeshPhysicalMaterial( { color: tint, transparent: true, side: DoubleSide, depthWrite: false, roughness: 0.12, metalness: 0, ior: 1.52, specularIntensity: 1 } );
  m.name = name; m.forceSinglePass = true;
  m.onBeforeCompile = sh => {
    Object.assign( sh.uniforms, U );
    sh.vertexShader = sh.vertexShader.replace( '#include <common>', '#include <common>\n#ifndef USE_UV\n#endif\n' + glassVertHead ).replace( '#include <project_vertex>', '#include <project_vertex>\n' + glassVertBody );
    sh.fragmentShader = sh.fragmentShader
      .replace( '#include <common>', `#include <common>\nuniform float uMirror, uHazeDensity, uSpecIBL; uniform vec3 uHazeCol;\n${ common }\n${ glass }` )
      .replace( '#include <shadowmap_pars_fragment>', shadowPars )
      .replace( '#include <map_fragment>', `
        float hole = paneHole( vPaneUv, vPane ); if ( hole < 0.0 ) discard;
        float dirt = paneDirt( vPaneUv, vWPos, vPane ), crk = paneCracks( vPaneUv, vPane );
        float rim = 1.0 - smoothstep( 0.0, 0.018, hole );
        float scratch = smoothstep( 0.86, 0.95, noise3( vec3( vPaneUv * vec2( 1.7, 0.3 ), vPane.x ) ).a ) * 0.25;
        vec3 grime = mix( vec3( 0.62, 0.615, 0.565 ), vec3( 0.36, 0.34, 0.265 ), sat( dirt * 1.1 - 0.1 ) );
        grime = mix( grime, vec3( 0.25, 0.29, 0.17 ), smoothstep( 0.6, 0.85, noise3( vWPos * 0.12 ).g ) * 0.5 );    // algae film
        diffuseColor.rgb *= grime * 0.35;` )
      .replace( '#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.06, 0.55, dirt );' )
      .replace( '#include <normal_fragment_maps>', `
        { vec4 w = noise3( vWPos * 0.55 + vPane.x );      // old cylinder glass is never flat
          normal = normalize( normal + ( w.rgb - 0.5 ) * 0.035 + ( hash1( vPane.x * 71.0 ) - 0.5 ) * 0.03 ); }` )
      .replace( '#include <lights_fragment_maps>', lightsMaps + `\n#if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )\n radiance *= clamp( luma( irradiance ) / max( luma( getIBLIrradiance( geometryNormal ) ), 1e-3 ), 0.0, 1.6 ) * uSpecIBL;\n#endif` )
      .replace( '#include <opaque_fragment>', `
        { float fres = pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 5.0 );
          vec3 out_ = gl_FrontFacing ? vWNrm : vWNrm;
          float behind = sat( dot( normalize( out_ ) , uSunDirW ) * 0.9 + 0.1 );
          vec3 trans = grime * ( uSkyGlow * 0.85 + uSunCol * behind * 0.10 ) * ${ glow.toFixed( 3 ) };       // light diffused by the dirt film
          float a = sat( mix( 0.16, 0.95, dirt ) + rim * 0.5 + crk * 0.55 + scratch + fres * 0.45 ) * ${ opacityScale.toFixed( 2 ) };
          outgoingLight = outgoingLight + trans * ( 0.72 - 0.42 * dirt ) * ${ opacityScale.toFixed( 2 ) } + ( rim * 0.4 + crk * 0.25 ) * uSkyGlow * ${ ( 0.05 + 0.55 * glow ).toFixed( 3 ) };
          diffuseColor.a = a; }
        #include <opaque_fragment>
        if ( uMirror > 0.5 ) { float t = 1.0 - exp( - length( cameraPosition - vWPos ) * uHazeDensity ); gl_FragColor.rgb = mix( gl_FragColor.rgb, uHazeCol, t ); }` );
  };
  m.customProgramCacheKey = () => `glass-${ opacityScale }-${ glow }`;
  return m;
}

// Panes cast a stochastic shadow in proportion to their grime, so dirty glass dims a sunbeam, a hole lets it through.
export function glassDepthMaterial() {
  const m = new MeshDepthMaterial( { side: DoubleSide } );
  m.onBeforeCompile = sh => {
    Object.assign( sh.uniforms, U );
    sh.vertexShader = sh.vertexShader.replace( '#include <common>', '#include <common>\n' + glassVertHead ).replace( '#include <project_vertex>', '#include <project_vertex>\n' + glassVertBody.replace( /wn = normal;/, 'wn = vec3( 0.0, 1.0, 0.0 );' ) );
    sh.fragmentShader = sh.fragmentShader.replace( '#include <common>', `#include <common>\n${ common }\n${ glass }` )
      .replace( '#include <map_fragment>', `
        if ( paneHole( vPaneUv, vPane ) < 0.0 ) discard;
        float block = mix( 0.10, 0.97, sat( paneDirt( vPaneUv, vWPos, vPane ) * 1.35 ) );
        if ( fract( sin( dot( floor( gl_FragCoord.xy ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) > block ) discard;` );
  };
  m.customProgramCacheKey = () => 'glass-depth';
  return m;
}
