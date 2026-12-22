// Motes drift on slow curl-like currents in a box that follows the camera, so density stays constant
// wherever you walk. Each one asks the sun's shadow map whether it is in a beam.
attribute vec4 aSeed;
uniform float uTime, uSize, uPixels, uDustGain; uniform vec3 uCenter, uBox; uniform mat4 uShadowMatrix;
uniform highp sampler2DShadow tShadow; uniform float uHasShadow; uniform vec2 uWind;
varying float vLit, vFade, vSpark;
void main() {
  vec3 p = position * uBox;
  float t = uTime, s = aSeed.x * 6.2831;
  p += vec3( sin( t * 0.11 + s ) + 0.5 * sin( t * 0.27 + s * 2.3 ), 0.6 * sin( t * 0.09 + s * 1.7 ) + 0.35 * sin( t * 0.23 + aSeed.y * 9.0 ), cos( t * 0.10 + s * 1.3 ) + 0.5 * sin( t * 0.21 + aSeed.z * 9.0 ) ) * ( 0.25 + 0.5 * aSeed.w );
  p.xz += uWind * t * 0.035 * ( 0.5 + aSeed.y ); p.y -= t * 0.006 * aSeed.z;
  p = mod( p - uCenter + 0.5 * uBox, uBox ) - 0.5 * uBox + uCenter;             // wrap around the viewer
  vec4 c = uShadowMatrix * vec4( p, 1.0 );
  vLit = uHasShadow > 0.5 ? texture( tShadow, vec3( c.xy, c.z - 0.0006 ) ) : 0.0;
  vec4 mv = viewMatrix * vec4( p, 1.0 ); float d = - mv.z;
  vec3 e = abs( p - uCenter ) / ( 0.5 * uBox );
  vFade = ( 1.0 - smoothstep( 0.75, 1.0, max( e.x, max( e.y, e.z ) ) ) ) * smoothstep( 0.25, 0.9, d ) * step( 0.03, p.y ) * step( abs( p.x ), 22.4 );
  float px = uSize * ( 0.45 + aSeed.w * aSeed.w * 1.5 ) * uPixels / max( d, 0.1 );
  vSpark = ( 0.6 + 0.4 * sin( t * ( 0.7 + aSeed.y * 1.9 ) + s * 5.0 ) ) * min( 1.0, px * px / 2.2 );   // sub-pixel motes dim instead of shrinking away
  gl_PointSize = clamp( px, 1.5, 9.0 );
  gl_Position = projectionMatrix * mv;
}
