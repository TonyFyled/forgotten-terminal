// Merges half-resolution AO and scattering into the full-resolution frame with a depth-aware upsample.
varying vec2 vUv;
uniform sampler2D tColor, tAO, tVol; uniform highp sampler2D tDepth;
uniform mat4 uProjInv; uniform vec2 uHalf; uniform float uAO, uVolOn;
float lin( vec2 uv ) { float d = texture2D( tDepth, uv ).r; vec4 p = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return - p.z / p.w; }
void main() {
  vec4 col = texture2D( tColor, vUv ); float z = lin( vUv );
  vec2 p = vUv / uHalf - 0.5, f = fract( p ), b = ( floor( p ) + 0.5 ) * uHalf;
  float ao = 0.0, w = 0.0; vec4 v = vec4( 0.0 );
  for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i & 1 ), float( i >> 1 ) ), uv = b + o * uHalf; vec2 a = texture2D( tAO, uv ).rg;
    float k = mix( 1.0 - f.x, f.x, o.x ) * mix( 1.0 - f.y, f.y, o.y ) / ( 0.02 + abs( a.g - z ) / z * 8.0 ) + 1e-5; ao += a.r * k; v += texture2D( tVol, uv ) * k; w += k; }
  ao /= w; v /= w;
  // Direct sunlight should not be occluded: fade AO out on bright pixels, tint it by the surface colour (multi-bounce)
  float l = dot( col.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); vec3 alb = clamp( col.rgb / ( l + 0.05 ) * 0.35, 0.0, 1.0 );
  float k = mix( 1.0, ao, uAO * ( 1.0 - smoothstep( 0.25, 1.6, l ) ) );
  vec3 mb = max( vec3( k ), ( ( k * ( 2.0404 * alb - 0.3324 ) + ( - 4.7951 * alb + 0.6417 ) ) * k + ( 2.7552 * alb + 0.6903 ) ) * k );
  col.rgb *= mb;
  if ( uVolOn > 0.5 ) col.rgb = col.rgb * v.a + v.rgb;
  gl_FragColor = vec4( min( col.rgb, vec3( 60.0 ) ), col.a );
}
