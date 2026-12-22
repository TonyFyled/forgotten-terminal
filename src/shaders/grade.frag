// Print stage: exposure, ACES filmic, split-tone grade, vignette, fine grain.
#include <common>
#include <tonemapping_pars_fragment>
varying vec2 vUv;
uniform sampler2D tDiffuse; uniform float uExposure, uVignette, uGrain, uWarmth, uContrast, uSaturation, uTime, uAspect;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
void main() {
  vec3 c = texture2D( tDiffuse, vUv ).rgb * uExposure;
  vec2 q = ( vUv - 0.5 ) * vec2( mix( 1.0, uAspect, 0.6 ), 1.0 );
  c *= mix( 1.0, 1.0 - smoothstep( 0.18, 1.05, dot( q, q ) * 1.5 ) * 0.85, uVignette );
  c *= mix( vec3( 1.0 ), vec3( 1.055, 1.0, 0.875 ), uWarmth );
  c = ACESFilmicToneMapping( c );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( l ), c, uSaturation );
  c += uWarmth * ( vec3( 0.012, 0.004, - 0.014 ) * smoothstep( 0.0, 0.5, l ) + vec3( - 0.003, 0.0, 0.003 ) * ( 1.0 - smoothstep( 0.0, 0.25, l ) ) );
  c = clamp( c, 0.0, 1.0 );
  vec3 s = c * c * ( 3.0 - 2.0 * c ); c = mix( c, mix( c, s, 0.7 ), uContrast );
  c = mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  float g = hash( gl_FragCoord.xy + fract( uTime ) * 311.0 ) + hash( gl_FragCoord.yx * 1.37 + fract( uTime * 1.7 ) * 173.0 ) - 1.0;
  c += g * uGrain * 0.045 * ( 1.0 - 0.65 * l );
  gl_FragColor = vec4( c, 1.0 );
}
