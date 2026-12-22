import { MathUtils } from 'three';
import { DEFAULTS, LIGHT_KEYS, METAL_KEYS, PRESETS, settings } from '../settings.js';
import { applyMetalSettings } from '../materials/MetalConfig.js';
import { U } from '../materials/Materials.js';

// Routes every setting to the light, uniform or renderer state it owns.
export class LightControls {

  constructor( lighting, fx, water, flakes ) { this.lighting = lighting; this.fx = fx; this.water = water; this.flakes = flakes; }

  // The sun moved: new light position, new shadow map, fresh bounce light.
  sun() { this.lighting.applySun(); this.lighting.apply(); this.fx.still = 0; }

  // Brightness or colour changed: same shadows, new bounce light.
  light() { this.lighting.apply(); this.lighting.requestBake(); this.fx.still = 0; }

  // Takes effect without rebaking.
  look() { this.lighting.apply(); this.surfaces(); this.fx.still = 0; }

  surfaces() {
    const s = settings, a = MathUtils.degToRad( s.windDirection );
    applyMetalSettings( s ); this.flakes.dirty = true; U.uDecay.value = s.decay; U.uGlassDirt.value = s.glassDirt;
    U.uWetness.value = s.wetness; U.uReflectStrength.value = s.reflection; this.water.uniforms.uRipple.value = s.ripples; this.water.uniforms.uDepthScale.value = s.waterDepth;
    U.uWindDir.value.set( Math.cos( a ), Math.sin( a ) ); U.uWindStrength.value = s.windStrength;
  }

  // Hours -> solar arc across the shed, with matching colour, strength and sky.
  timeOfDay() {
    const s = settings, k = ( s.timeOfDay - 5.5 ) / 14.5, el = 62 * Math.sin( Math.PI * k ), low = 1 - MathUtils.smoothstep( el, 2, 62 ), day = MathUtils.smoothstep( el, - 6, 24 );
    s.elevation = Math.max( - 5, el ); s.azimuth = MathUtils.euclideanModulo( 333 - 125 * k, 360 ); s.useCustomColor = false; s.temperature = Math.round( MathUtils.lerp( 5700, 2900, low * 0.95 ) ); s.intensity = ( 2.8 + 1.9 * low * low ) * MathUtils.smoothstep( el, - 1, 9 ); s.sky = 0.14 + 0.91 * day;
    s.exposure = MathUtils.lerp( 1.5, DEFAULTS.exposure, day ); s.ambient = MathUtils.lerp( 2.1, DEFAULTS.ambient, day );             // the eye opens up as daylight goes
    s.lamps = 0.6 + 2.6 * ( 1 - day ); s.atmosphereColor = '#' + [ [ 255, 255 ], [ 246, 206 ], [ 232, 160 ] ].map( ( [ a, b ] ) => Math.round( MathUtils.lerp( a, b, low * low ) ).toString( 16 ).padStart( 2, '0' ) ).join( '' );
    this.sun();
  }

  preset( name ) { Object.assign( settings, PRESETS[ name ] ); this.all(); }
  resetMetal() { for ( const k of METAL_KEYS ) settings[ k ] = DEFAULTS[ k ]; this.look(); }
  resetLighting() { for ( const k of LIGHT_KEYS ) settings[ k ] = DEFAULTS[ k ]; this.all(); }
  resetAll( keep = [ 'mode', 'quality', 'adaptive' ] ) { const k = Object.fromEntries( keep.map( n => [ n, settings[ n ] ] ) ); Object.assign( settings, DEFAULTS, k ); this.all(); }
  all() { this.surfaces(); this.sun(); }
}
