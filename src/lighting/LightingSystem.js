import { BackSide, Color, CubeCamera, DirectionalLight, HalfFloatType, HemisphereLight, MathUtils, Mesh, PMREMGenerator, PointLight, ShaderMaterial, SphereGeometry, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget } from 'three';
import { LightProbeGridWebGL as LightProbeGrid } from 'three/addons/lighting/LightProbeGridWebGL.js';
import skyFrag from '../shaders/sky.frag?raw';
import { settings } from '../settings.js';
import { U } from '../materials/Materials.js';
import { showAllLODs } from '../utils/InstanceLOD.js';
import { WALL_X, Z0, Z1 } from '../scene/Layout.js';

const SUN_SCALE = 4.2;                    // GUI intensity 3.0 -> roughly 12:1 against the open sky

export function kelvin( k, out = new Color() ) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow( t - 60, - 0.1332047592 );
  const g = t <= 66 ? 99.4708025861 * Math.log( t ) - 161.1195681661 : 288.1221695283 * Math.pow( t - 60, - 0.0755148492 );
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log( t - 10 ) - 305.0447927307;
  return out.setRGB( MathUtils.clamp( r, 0, 255 ) / 255, MathUtils.clamp( g, 0, 255 ) / 255, MathUtils.clamp( b, 0, 255 ) / 255, 'srgb' );
}

export class LightingSystem {

  constructor( scene, renderer ) {
    this.scene = scene; this.renderer = renderer;
    this.dir = new Vector3(); this.color = new Color();

    const sun = this.sun = new DirectionalLight( 0xffffff, 1 );
    sun.castShadow = true; sun.shadow.mapSize.set( 2048, 6144 ); sun.shadow.bias = - 0.0004; sun.shadow.normalBias = 0.03;
    sun.shadow.camera.up.set( 0, 0, 1 );                                 // align the map's long axis with the hall
    sun.shadow.autoUpdate = false; renderer.shadowMap.autoUpdate = false;
    scene.add( sun, sun.target );

    this.fill = new DirectionalLight( 0xffffff, 0 ); this.fill.position.set( 30, 60, 40 ); scene.add( this.fill, this.fill.target );
    this.hemi = new HemisphereLight( 0xffffff, 0x3b2f22, 0 ); scene.add( this.hemi );
    this.lamps = [ [ - 15.4, 7.5, 45.1 ], [ - 16.9, 6.35, 37.75 ], [ 15.4, 6.8, 36.1 ] ].map( p => { const l = new PointLight( 0xffb469, 0, 16, 2 ); l.position.set( ...p ); scene.add( l ); return l; } );

    this.sky = new Mesh( new SphereGeometry( 420, 32, 20 ), new ShaderMaterial( {
      side: BackSide, depthWrite: false, fragmentShader: skyFrag,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
      uniforms: { uSunDirW: U.uSunDirW, uSunTint: { value: new Color() }, uZenith: { value: new Color() }, uHorizon: { value: new Color() }, uSkyGain: { value: 1 }, uCloud: { value: 0.75 }, tNoise: U.tNoise }
    } ) );
    this.sky.frustumCulled = false; this.sky.renderOrder = - 10; this.sky.name = 'sky'; scene.add( this.sky );

    // Baked irradiance volume: sunlight really bounces off the paving, the train and the walls
    const w = 2 * WALL_X + 0.6, z = Z0 - Z1 + 30;
    this.probes = new LightProbeGrid( w, 27.6, z, 5, 3, 13 ); this.probes.position.set( 0, 13.1, - 14 ); scene.add( this.probes );
    this.probeCount = 5 * 3 * 13; this.cursor = - 1; this.pass = 0; this.baked = false;

    this.cubeRT = new WebGLCubeRenderTarget( 128, { type: HalfFloatType, generateMipmaps: true } );
    this.cube = new CubeCamera( 0.2, 500, this.cubeRT ); this.cube.position.set( - 6, 5, 36 ); scene.add( this.cube );
    this.pmrem = new PMREMGenerator( renderer ); this.envRT = null;
    this.shadowPass = new WebGLRenderTarget( 8, 8, { type: HalfFloatType } );
    this.shadowDirty = true;
  }

  // Spherical coordinates -> light position. Nothing visual is rotated: this moves the actual light.
  applySun() {
    const s = settings, az = MathUtils.degToRad( s.azimuth ), el = MathUtils.degToRad( s.elevation ), R = 140;
    this.dir.set( Math.cos( el ) * Math.cos( az ), Math.sin( el ), Math.cos( el ) * Math.sin( az ) );
    this.sun.position.copy( this.dir ).multiplyScalar( R ).add( this.sun.target.position.set( 0, 10, 0 ) );
    this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
    // Fit the shadow frustum tightly round the building for this light direction
    const cam = this.sun.shadow.camera; cam.position.copy( this.sun.position ); cam.lookAt( this.sun.target.position ); cam.updateMatrixWorld();
    const inv = cam.matrixWorld.clone().invert(), v = new Vector3(), lo = new Vector3( 1e9, 1e9, 1e9 ), hi = new Vector3( - 1e9, - 1e9, - 1e9 );
    for ( const x of [ - 23.6, 23.6 ] ) for ( const y of [ - 0.8, 11.9 ] ) for ( const z of [ Z1 - 1, Z0 + 1 ] ) { v.set( x, y, z ).applyMatrix4( inv ); lo.min( v ); hi.max( v ); }
    for ( const x of [ - 9, 9 ] ) for ( const z of [ Z1 - 1, Z0 + 1 ] ) { v.set( x, 26.2, z ).applyMatrix4( inv ); lo.min( v ); hi.max( v ); }
    cam.left = lo.x; cam.right = hi.x; cam.bottom = lo.y; cam.top = hi.y; cam.near = Math.max( 0.5, - hi.z - 4 ); cam.far = - lo.z + 4; cam.updateProjectionMatrix();
    this.shadowDirty = true;
  }

  apply() {
    const s = settings;
    if ( s.useCustomColor ) this.color.set( s.lightColor ); else kelvin( s.temperature, this.color );
    // A low sun is dimmed and reddened by the air it crosses
    const air = MathUtils.smoothstep( s.elevation, - 2, 16 ), power = s.sunEnabled ? s.intensity * SUN_SCALE * air : 0;
    this.color.lerp( new Color( 1, 0.42, 0.14 ), ( 1 - MathUtils.smoothstep( s.elevation, 2, 24 ) ) * 0.35 );
    this.sun.color.copy( this.color ); this.sun.intensity = power; 
    this.sun.shadow.intensity = s.shadowStrength; this.sun.shadow.radius = 0.6 + s.shadowSoftness * 7;

    const sky = this.sky.material.uniforms, warm = 1 - MathUtils.smoothstep( s.elevation, 8, 55 ), tint = new Color( s.atmosphereColor );
    sky.uZenith.value.setRGB( 0.62, 0.80, 1.02 ).lerp( new Color( 0.88, 0.90, 0.92 ), 0.45 ).lerp( tint, 0.18 );
    sky.uHorizon.value.setRGB( 1.18, 1.16, 1.12 ).lerp( new Color( 1.5, 1.2, 0.82 ), warm * 0.6 ).multiply( new Color( 1, 1, 1 ).lerp( tint, 0.75 ) );
    sky.uSunTint.value.copy( this.color ).multiplyScalar( Math.min( 1.6, power * 0.13 ) ); sky.uSkyGain.value = s.sky * 1.65;
    U.uSunDirW.value.copy( this.dir ); U.uSunCol.value.copy( this.color ).multiplyScalar( power );
    U.uSkyGlow.value.copy( sky.uZenith.value ).lerp( sky.uHorizon.value, 0.45 ).multiplyScalar( s.sky * 1.65 );
    U.uHazeCol.value.copy( U.uSkyGlow.value ).multiply( tint ).multiplyScalar( 0.33 * s.haze );
    U.uHazeDensity.value = s.fogDensity * 0.0125;

    // Secondary light: cool skylight through the shaded panes, applied instantly on top of the baked bounce
    this.probes.intensity = s.ambient;
    this.fill.color.setRGB( 0.62, 0.78, 1.0 ); this.fill.intensity = 0.055 * s.secondary * s.sky;
    this.hemi.color.setRGB( 0.70, 0.82, 1.0 ); this.hemi.groundColor.copy( this.color ).multiplyScalar( 0.35 ); this.hemi.intensity = 0.05 * s.secondary * s.ambient * ( 0.35 + 0.65 * s.sky );
    for ( const l of this.lamps ) { l.intensity = s.lamps * 9; }
  }

  // Pass 0 and pass 1 share one shader variant because the grid is always bound (it starts black),
  // and a placeholder environment exists from the first frame. That halves the programs to compile.
  prime( camera ) { this.withCaptureScene( camera, () => { const v = this.scene.children.filter( o => o !== this.sky && o.visible && ! o.isLight ); v.forEach( o => o.visible = false ); this.cube.update( this.renderer, this.scene ); v.forEach( o => o.visible = true ); } ); this.envRT = this.pmrem.fromCubemap( this.cubeRT.texture ); this.scene.environment = this.envRT.texture; }

  requestBake() { this.cursor = 0; this.pass = 1; }

  withCaptureScene( camera, fn, coarse = true ) {
    const hidden = [], proxies = this.proxy || []; if ( coarse ) this.scene.traverse( o => { if ( o.visible && o.isMesh && ! o.userData.bake && ! o.userData.proxy ) { o.visible = false; hidden.push( o ); } } );
    else this.scene.traverse( o => { if ( o.visible && o.userData.noBake ) { o.visible = false; hidden.push( o ); } } );
    if ( coarse ) for ( const p of proxies ) p.visible = true; else showAllLODs( camera, 0.4 ); const m = U.uReflectOn.value; U.uReflectOn.value = 0; fn(); U.uReflectOn.value = m; for ( const o of hidden ) o.visible = true; for ( const p of proxies ) p.visible = false;
  }

  // Three.js draws a pending shadow map inside whichever render comes next. The bounce-light and puddle
  // captures both hide parts of the scene, so the map gets a pass of its own with everything present.
  updateShadow( camera ) {
    if ( ! this.shadowDirty ) return false;
    const r = this.renderer, target = r.getRenderTarget();
    showAllLODs( camera, 1.0 ); this.sun.shadow.needsUpdate = true; r.shadowMap.needsUpdate = true; this.shadowDirty = false;
    r.setRenderTarget( this.shadowPass ); r.render( this.scene, camera ); r.setRenderTarget( target );
    return true;
  }

  // Progressive rebake: a handful of probes per frame, two bounces, so sliders stay responsive.
  bakeStep( camera, count ) {
    if ( this.cursor < 0 ) return false;
    const n = Math.min( count, this.probeCount - this.cursor );
    this.withCaptureScene( camera, () => this.probes.bake( this.renderer, this.scene, { cubemapSize: 12, near: 0.15, far: 460, start: this.cursor, count: n, pass: this.pass } ) );
    this.cursor += n;
    if ( this.cursor >= this.probeCount ) { if ( this.pass < 2 ) { this.pass ++; this.cursor = 0; } else { this.cursor = - 1; this.baked = true; } this.updateEnv( camera ); }
    return true;
  }

  updateEnv( camera ) {
    this.withCaptureScene( camera, () => this.cube.update( this.renderer, this.scene ), false );
    const old = this.envRT; this.envRT = this.pmrem.fromCubemap( this.cubeRT.texture ); this.scene.environment = this.envRT.texture; if ( old ) old.dispose();
  }
}
