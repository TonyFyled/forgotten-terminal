import { ConstantAlphaFactor, CustomBlending, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Plane, ReverseSubtractEquation, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget } from 'three';
import frag from '../shaders/water.frag?raw';
import { U } from '../materials/Materials.js';
import { WATER_Y } from './Layout.js';

const N = new Vector3( 0, 1, 0 ), _p = new Vector3(), _t = new Vector3(), _v = new Vector3(), _plane = new Plane(), _c = new Vector4(), _q = new Vector4();

// Planar mirror at the standing-water level, shared by the puddles and the damp paving shader.
export class Water {
  constructor( mesh ) {
    this.rt = new WebGLRenderTarget( 960, 540, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter } );
    this.camera = new PerspectiveCamera(); this.uniforms = { uRipple: { value: 0.35 }, uDepthScale: { value: 1 } };
    U.tReflect.value = this.rt.texture; U.uWaterY.value = WATER_Y;
    mesh.material = new ShaderMaterial( {
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      blendEquationAlpha: ReverseSubtractEquation, blendSrcAlpha: ConstantAlphaFactor, blendDstAlpha: OneFactor, blendAlpha: 0.5,   // frame alpha drops towards 0.5: tells the temporal pass that this is a mirror
      fragmentShader: frag,
      vertexShader: 'attribute float aDepth; varying vec3 vWPos; varying float vDepth; void main() { vWPos = position; vDepth = aDepth; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      uniforms: { tReflect: U.tReflect, uReflectMatrix: U.uReflectMatrix, tNoise: U.tNoise, uSunDirW: U.uSunDirW, uSunCol: U.uSunCol, uSkyGlow: U.uSkyGlow, uTime: U.uTime, uWetness: U.uWetness, uReflectStrength: U.uReflectStrength, ...this.uniforms }
    } );
    this.mesh = mesh;
  }
  setSize( w, h ) { this.rt.setSize( Math.max( 2, w ), Math.max( 2, h ) ); }

  render( renderer, scene, camera ) {
    const cam = this.camera; _p.copy( camera.position ); if ( _p.y < WATER_Y + 0.05 ) return;
    camera.getWorldDirection( _t ); _v.set( 0, 1, 0 ).applyQuaternion( camera.quaternion );
    cam.position.set( _p.x, 2 * WATER_Y - _p.y, _p.z ); cam.up.copy( _v ).reflect( N ); _t.reflect( N ).add( cam.position ); cam.lookAt( _t );
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy( camera.projectionMatrix );
    U.uReflectMatrix.value.set( 0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1 ).multiply( cam.projectionMatrix ).multiply( cam.matrixWorldInverse );
    // Oblique near plane so nothing below the water line leaks into the mirror
    _plane.setFromNormalAndCoplanarPoint( N, _v.set( 0, WATER_Y, 0 ) ).applyMatrix4( cam.matrixWorldInverse ); _c.set( _plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant );
    const e = cam.projectionMatrix.elements; _q.set( ( Math.sign( _c.x ) + e[ 8 ] ) / e[ 0 ], ( Math.sign( _c.y ) + e[ 9 ] ) / e[ 5 ], - 1, ( 1 + e[ 10 ] ) / e[ 14 ] );
    _c.multiplyScalar( 2 / _c.dot( _q ) ); e[ 2 ] = _c.x; e[ 6 ] = _c.y; e[ 10 ] = _c.z + 1; e[ 14 ] = _c.w; cam.projectionMatrixInverse.copy( cam.projectionMatrix ).invert();
    const hidden = []; scene.traverse( o => { if ( o.visible && o.userData.noReflect ) { o.visible = false; hidden.push( o ); } } );
    U.uMirror.value = 1; const old = renderer.getRenderTarget(); renderer.setRenderTarget( this.rt ); renderer.clear(); renderer.render( scene, cam ); renderer.setRenderTarget( old ); U.uMirror.value = 0;
    for ( const o of hidden ) o.visible = true;
  }
}
