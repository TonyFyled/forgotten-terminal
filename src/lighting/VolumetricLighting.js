import { Color, Matrix4, ShaderMaterial, Vector3 } from 'three';
import frag from '../shaders/volumetric.frag?raw';
import { settings } from '../settings.js';
import { U } from '../materials/Materials.js';

export const fullscreenVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }';

export class VolumetricLighting {
  constructor( lighting ) {
    this.lighting = lighting;
    this.material = new ShaderMaterial( { vertexShader: fullscreenVert, fragmentShader: frag, depthTest: false, depthWrite: false, uniforms: {
      tDepth: { value: null }, tShadow: { value: null }, tNoise: U.tNoise, tProbes: { value: null }, uInvViewProj: { value: new Matrix4() }, uShadowMatrix: { value: new Matrix4() },
      uCam: { value: new Vector3() }, uSunDirW: U.uSunDirW, uSunCol: U.uSunCol, uShaftCol: { value: new Color() }, uHazeTint: { value: new Color() }, uSkyGlow: U.uSkyGlow,
      uProbesMin: { value: new Vector3() }, uProbesMax: { value: new Vector3() }, uProbesRes: { value: new Vector3() },
      uSunDensity: { value: 0 }, uShaft: { value: 1 }, uShaftLen: { value: 60 }, uG: { value: 0.55 }, uFog: { value: 0 }, uHaze: { value: 1 }, uAmbient: { value: 1 }, uTime: U.uTime, uFrame: U.uFrame, uHasProbes: { value: 0 }, uHasShadow: { value: 0 }, uShadowStrength: { value: 1 }, uSteps: { value: 30 }
    } } );
  }
  update( camera, invViewProj, depth ) {
    const u = this.material.uniforms, s = settings, L = this.lighting, sh = L.sun.shadow;
    u.tDepth.value = depth; u.uInvViewProj.value.copy( invViewProj ); u.uCam.value.copy( camera.position );
    u.tShadow.value = sh.map ? sh.map.depthTexture : null; u.uHasShadow.value = sh.map ? 1 : 0; u.uShadowMatrix.value.copy( sh.matrix );
    const g = L.probes; u.uHasProbes.value = g.texture ? 1 : 0; if ( g.texture ) { u.tProbes.value = g.texture; u.uProbesMin.value.copy( g.boundingBox.min ); u.uProbesMax.value.copy( g.boundingBox.max ); u.uProbesRes.value.copy( g.resolution ); }
    u.uSunDensity.value = s.volEnabled ? s.volDensity * 0.0085 : 0; u.uShaft.value = s.shaftIntensity; u.uShaftLen.value = s.shaftLength; u.uG.value = s.shaftScatter;
    u.uFog.value = s.fogDensity * 0.0125; u.uHaze.value = s.haze; u.uAmbient.value = s.ambient; u.uShadowStrength.value = s.shadowStrength; u.uSteps.value = Math.round( s.volSteps );
    u.uShaftCol.value.set( s.shaftColor ); u.uHazeTint.value.set( s.atmosphereColor );
  }
}
