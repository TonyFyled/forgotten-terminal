import { DepthTexture, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoBlending, NormalBlending, ShaderMaterial, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { fullscreenVert, VolumetricLighting } from '../lighting/VolumetricLighting.js';
import gtao from '../shaders/gtao.frag?raw';
import composite from '../shaders/composite.frag?raw';
import taa from '../shaders/taa.frag?raw';
import dof from '../shaders/dof.frag?raw';
import grade from '../shaders/grade.frag?raw';
import { DustPass } from './Particles.js';
import { settings } from '../settings.js';
import { U } from '../materials/Materials.js';

const mat = ( fragmentShader, uniforms ) => new ShaderMaterial( { vertexShader: fullscreenVert, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false } );
const halton = ( i, b ) => { let f = 1, r = 0; while ( i > 0 ) { f /= b; r += f * ( i % b ); i = Math.floor( i / b ); } return r; };

// Renders the linear HDR scene with depth, then AO and scattering at half resolution, and merges them.
class ScenePass extends Pass {
  constructor( fx ) {
    super(); this.fx = fx; this.needsSwap = true; this.quad = new FullScreenQuad();
    this.rt = new WebGLRenderTarget( 4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter } );
    this.rt.depthTexture = new DepthTexture( 4, 4, UnsignedIntType ); this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = NearestFilter;
    const half = () => new WebGLRenderTarget( 2, 2, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter } );
    this.aoRT = half(); this.volRT = half();
    this.vol = new VolumetricLighting( fx.lighting );
    this.ao = mat( gtao, { tDepth: { value: null }, uProjInv: { value: new Matrix4() }, uProj: { value: new Matrix4() }, uTexel: { value: new Vector2() }, uFull: { value: new Vector2() }, uFrame: U.uFrame, uRadius: { value: 1.3 }, uNear: { value: 0 }, uFar: { value: 1 } } );
    this.comp = mat( composite, { tColor: { value: null }, tAO: { value: null }, tVol: { value: null }, tDepth: { value: null }, uProjInv: { value: new Matrix4() }, uHalf: { value: new Vector2() }, uAO: { value: 1 }, uVolOn: { value: 1 } } );
  }
  setSize( w, h ) { this.rt.setSize( w, h ); const a = Math.max( 1, Math.ceil( w / 2 ) ), b = Math.max( 1, Math.ceil( h / 2 ) ); this.aoRT.setSize( a, b ); this.volRT.setSize( a, b ); this.half = [ a, b ]; }
  blit( r, material, target ) { this.quad.material = material; r.setRenderTarget( target ); this.quad.render( r ); }
  render( r, write ) {
    const { scene, camera } = this.fx, d = this.rt.depthTexture;
    r.setRenderTarget( this.rt ); r.clear(); r.render( scene, camera );
    const a = this.ao.uniforms; a.tDepth.value = d; a.uProj.value.copy( camera.projectionMatrix ); a.uProjInv.value.copy( camera.projectionMatrixInverse ); a.uTexel.value.set( 1 / this.half[ 0 ], 1 / this.half[ 1 ] ); a.uFull.value.set( this.rt.width, this.rt.height ); this.blit( r, this.ao, this.aoRT );
    this.vol.update( camera, this.fx.invVP, d ); this.blit( r, this.vol.material, this.volRT );
    const c = this.comp.uniforms; c.tColor.value = this.rt.texture; c.tAO.value = this.aoRT.texture; c.tVol.value = this.volRT.texture; c.tDepth.value = d; c.uProjInv.value.copy( camera.projectionMatrixInverse ); c.uHalf.value.set( 1 / this.half[ 0 ], 1 / this.half[ 1 ] ); c.uAO.value = settings.ao;
    this.blit( r, this.comp, this.renderToScreen ? null : write );
  }
}

class TemporalPass extends Pass {
  constructor( fx ) {
    super(); this.fx = fx; this.quad = new FullScreenQuad(); const t = () => new WebGLRenderTarget( 4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter } );
    this.a = t(); this.b = t(); this.reset = true;
    this.m = mat( taa, { tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, uInvViewProj: { value: new Matrix4() }, uViewProj: { value: new Matrix4() }, uPrevViewProj: { value: new Matrix4() }, uCam: { value: new Vector3() }, uTexel: { value: new Vector2() }, uBlend: { value: 0.1 }, uStill: { value: 0 }, uReset: { value: 1 } } );
    this.copy = mat( 'varying vec2 vUv; uniform sampler2D t; void main() { gl_FragColor = texture2D( t, vUv ); }', { t: { value: null } } );
  }
  // A change of resolution carries the accumulated image across, so adapting never flashes
  setSize( w, h ) {
    if ( this.a.width === w && this.a.height === h ) return;
    const r = this.fx.renderer, old = this.a, target = r.getRenderTarget(); this.b.setSize( w, h ); this.m.uniforms.uTexel.value.set( 1 / w, 1 / h );
    if ( this.reset ) { this.a.setSize( w, h ); return; }
    this.copy.uniforms.t.value = old.texture; this.quad.material = this.copy; r.setRenderTarget( this.b ); this.quad.render( r ); r.setRenderTarget( target );
    old.setSize( w, h ); this.a = this.b; this.b = old;
  }
  render( r, write, read ) {
    const u = this.m.uniforms, fx = this.fx; u.tCur.value = read.texture; u.tHist.value = this.a.texture; u.tDepth.value = fx.scenePass.rt.depthTexture;
    u.uInvViewProj.value.copy( fx.invVP ); u.uViewProj.value.copy( fx.cleanVP ); u.uPrevViewProj.value.copy( fx.prevVP ); u.uCam.value.copy( fx.camera.position ); u.uStill.value = fx.still > 0 ? 1 : 0; if ( this.reset ) fx.count = 0; u.uBlend.value = Math.max( 1 / ( fx.count + 1 ), fx.minBlend ); u.uReset.value = this.reset ? 1 : 0; this.reset = false;
    this.quad.material = this.m; r.setRenderTarget( this.b ); this.quad.render( r );
    this.copy.uniforms.t.value = this.b.texture; this.quad.material = this.copy; r.setRenderTarget( write ); this.quad.render( r );
    [ this.a, this.b ] = [ this.b, this.a ];
  }
}

class QuadPass extends Pass {
  constructor( m, before ) { super(); this.m = m; this.before = before; this.quad = new FullScreenQuad( m ); }
  render( r, write, read ) { this.m.uniforms.tDiffuse.value = read.texture; this.before( this.m.uniforms ); r.setRenderTarget( this.renderToScreen ? null : write ); this.quad.render( r ); }
}

// Thin bright slits in the roof flick across the glow threshold as the view moves, and the widest glow layers
// spread each flick over the whole picture. Those three layers are averaged over a few frames, at a fixed size
// so that a change of resolution cannot disturb them either; they are far too blurred for the lag to show.
class SteadyBloom extends UnrealBloomPass {
  constructor( fx, ...args ) {
    super( ...args ); this.fx = fx; this.highPassUniforms.smoothWidth.value = 0.4;
    this.past = [ 2, 3, 4 ].map( i => { const t = new WebGLRenderTarget( 256, 256, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter } ); this.compositeMaterial.uniforms[ `blurTexture${ i + 1 }` ].value = t.texture; return t; } );
    this.ease = mat( 'varying vec2 vUv; uniform sampler2D t; uniform float a; void main() { vec3 c = texture2D( t, vUv ).rgb; if ( ! ( c.r + c.g + c.b < 1e4 ) ) c = vec3( 0.0 ); gl_FragColor = vec4( c, a ); }', { t: { value: null }, a: { value: 1 } } ); this.ease.transparent = true; this.ease.blending = NormalBlending; this.easeQuad = new FullScreenQuad( this.ease );
  }
  render( r, ...rest ) {
    super.render( r, ...rest ); const auto = r.autoClear, target = r.getRenderTarget(), u = this.ease.uniforms; r.autoClear = false; u.a.value = Math.max( 1 / Math.max( 1, this.fx.count ), 0.14 );
    this.past.forEach( ( p, i ) => { u.t.value = this.renderTargetsVertical[ i + 2 ].texture; r.setRenderTarget( p ); this.easeQuad.render( r ); } );
    r.setRenderTarget( target ); r.autoClear = auto;
  }
}

export class AtmosphericEffects {

  constructor( renderer, scene, camera, lighting, particles ) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.lighting = lighting;
    this.invVP = new Matrix4(); this.cleanVP = new Matrix4(); this.prevVP = new Matrix4(); this.still = 0; this.frame = 0; this.minBlend = 0.035; this.count = 0; this.seen = 0;
    this.composer = new EffectComposer( renderer, new WebGLRenderTarget( 4, 4, { type: HalfFloatType, depthBuffer: false } ) );
    this.scenePass = new ScenePass( this ); this.temporal = new TemporalPass( this );
    this.dof = new QuadPass( mat( dof, { tDiffuse: { value: null }, tDepth: { value: null }, uProjInv: { value: new Matrix4() }, uTexel: { value: new Vector2() }, uFocus: { value: 10 }, uAperture: { value: 0.3 }, uFrame: U.uFrame } ), u => { u.tDepth.value = this.scenePass.rt.depthTexture; u.uProjInv.value.copy( this.camera.projectionMatrixInverse ); u.uFocus.value = settings.dofFocus; u.uAperture.value = settings.dofAperture; u.uTexel.value.set( 1 / this.w, 1 / this.h ); } );
    this.bloom = new SteadyBloom( this, new Vector2( 256, 256 ), 0.25, 0.75, 0.8 );
    this.grade = new QuadPass( mat( grade, { tDiffuse: { value: null }, uExposure: { value: 1 }, toneMappingExposure: { value: 1 }, uVignette: { value: 0 }, uGrain: { value: 0 }, uWarmth: { value: 0 }, uContrast: { value: 0 }, uSaturation: { value: 1 }, uTime: U.uTime, uAspect: { value: 1.7 } } ), u => { const s = settings; u.uExposure.value = s.exposure; u.uVignette.value = s.vignette; u.uGrain.value = s.grain; u.uWarmth.value = s.warmth; u.uContrast.value = s.contrast; u.uSaturation.value = s.saturation; u.uAspect.value = this.w / this.h; } );
    for ( const p of [ this.scenePass, this.temporal, new DustPass( particles, this ), this.dof, this.bloom, this.grade ] ) this.composer.addPass( p );
  }

  setSize( w, h ) { this.w = w; this.h = h; this.composer.setPixelRatio( 1 ); this.composer.setSize( w, h ); this.bloom.setSize( Math.round( w / 2 ), Math.round( h / 2 ) ); this.still = Math.min( this.still, 6 ); }

  // Lens shift and sub-pixel jitter are applied to the projection itself, so every pass agrees on them.
  prepareCamera( moved ) {
    const c = this.camera, s = settings; c.fov = s.fov; c.aspect = this.w / this.h; c.updateProjectionMatrix();
    const e = c.projectionMatrix.elements; e[ 9 ] += 2 * ( s.mode === 'Orbit' ? s.lensShift : 0 ); c.projectionMatrixInverse.copy( c.projectionMatrix ).invert();
    c.updateMatrixWorld(); this.prevVP.copy( this.cleanVP ); this.cleanVP.multiplyMatrices( c.projectionMatrix, c.matrixWorldInverse );
    // How many frames of history to trust. Moving keeps a running average; a lighting change (which sets
    // `still` back from outside) shortens it so the new light shows up quickly.
    if ( this.still < this.seen ) this.count = Math.min( this.count, this.still + 2 );
    this.still = moved ? 0 : this.still + 1; this.seen = this.still; this.count = Math.min( this.count + 1, moved ? 9 : 1e4 ); this.frame ++;
    if ( s.taa ) { const i = this.frame % 32 + 1; e[ 8 ] += ( halton( i, 2 ) - 0.5 ) * 2 / this.w; e[ 9 ] += ( halton( i, 3 ) - 0.5 ) * 2 / this.h; c.projectionMatrixInverse.copy( c.projectionMatrix ).invert(); }
    this.invVP.multiplyMatrices( c.matrixWorld, c.projectionMatrixInverse ); U.uFrame.value = s.taa ? this.frame % 64 : 0;
  }

  render() {
    this.temporal.enabled = settings.taa; this.dof.enabled = settings.dof; this.bloom.enabled = settings.bloom > 0.001; this.bloom.strength = settings.bloom;
    this.scenePass.comp.uniforms.uVolOn.value = settings.volEnabled || settings.fogDensity > 0 ? 1 : 0;
    this.composer.render();
  }
}
