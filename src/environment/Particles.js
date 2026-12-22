import { BufferAttribute, BufferGeometry, CustomBlending, Matrix4, OneFactor, OneMinusSrcAlphaFactor, Points, Scene, ShaderMaterial, Vector3 } from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import vert from '../shaders/dust.vert?raw';
import frag from '../shaders/dust.frag?raw';
import { makeRng } from '../utils/rng.js';
import { U } from '../materials/Materials.js';
import { settings } from '../settings.js';

const MAX = 24000;
// Drawn after the temporal resolve: motes are smaller than a pixel's worth of motion, history would smear them out.
export class DustPass extends Pass {
  constructor( particles, fx ) { super(); this.needsSwap = false; this.p = particles; this.fx = fx; }
  render( r, write, read ) { if ( ! this.p.points.visible ) return; this.p.material.uniforms.tDepth.value = this.fx.scenePass.rt.depthTexture; const a = r.autoClear; r.autoClear = false; r.setRenderTarget( read ); r.render( this.p.scene, this.fx.camera ); r.autoClear = a; }
}

export class Particles {
  constructor() {
    const r = makeRng( 12 ), p = new Float32Array( MAX * 3 ).map( () => r() ), s = new Float32Array( MAX * 4 ).map( () => r() ), g = new BufferGeometry();
    g.setAttribute( 'position', new BufferAttribute( p, 3 ) ); g.setAttribute( 'aSeed', new BufferAttribute( s, 4 ) );
    this.material = new ShaderMaterial( { vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { tDepth: { value: null },
      uTime: U.uTime, uSize: { value: 0.0058 }, uPixels: { value: 900 }, uDustGain: { value: 1 }, uCenter: { value: new Vector3() }, uBox: { value: new Vector3( 17, 9, 17 ) }, uShadowMatrix: { value: new Matrix4() }, tShadow: { value: null }, uHasShadow: { value: 0 }, uWind: U.uWindDir, uSunCol: U.uSunCol, uSkyGlow: U.uSkyGlow, uPhase: { value: 1 } } } );
    this.points = new Points( g, this.material ); this.points.frustumCulled = false; this.points.renderOrder = 8; this.points.name = 'dust'; this.scene = new Scene(); this.scene.add( this.points );
    this.f = new Vector3();
  }
  update( camera, lighting, height ) {
    const u = this.material.uniforms, sh = lighting.sun.shadow; camera.getWorldDirection( this.f ); u.uCenter.value.copy( camera.position ).addScaledVector( this.f, 6.5 ); u.uCenter.value.y = Math.max( 4.4, camera.position.y );
    u.tShadow.value = sh.map ? sh.map.depthTexture : null; u.uHasShadow.value = sh.map ? 1 : 0; u.uShadowMatrix.value.copy( sh.matrix ); u.uPixels.value = height * 0.5 * camera.projectionMatrix.elements[ 5 ];
    u.uDustGain.value = settings.dustDensity * 1.6; const c = this.f.dot( lighting.dir ); u.uPhase.value = 0.35 + 1.5 * Math.pow( Math.max( 0, c * 0.5 + 0.5 ), 4 );
    this.points.geometry.setDrawRange( 0, Math.min( MAX, settings.dustCount ) ); this.points.visible = settings.dustDensity > 0.01 && settings.dustCount > 0;
  }
}
