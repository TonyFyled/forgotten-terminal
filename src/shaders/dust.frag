uniform highp sampler2D tDepth; uniform vec3 uSunCol, uSkyGlow; uniform float uDustGain, uPhase;
varying float vLit, vFade, vSpark;
void main() {
  if ( texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r < gl_FragCoord.z ) discard;
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot( q, q ); if ( r > 1.0 ) discard;
  float a = ( 1.0 - r ) * ( 1.0 - r ) * vFade * vSpark * uDustGain;
  vec3 c = uSunCol * vLit * 0.20 * uPhase + uSkyGlow * 0.022;
  gl_FragColor = vec4( c * a, a * 0.02 );
}
