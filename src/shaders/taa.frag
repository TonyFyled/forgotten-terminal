// Temporal resolve: sub-pixel jitter, depth reprojection, variance clipping. When the camera rests it
// keeps accumulating, so a held view converges towards a clean, supersampled photograph.
varying vec2 vUv;
uniform sampler2D tCur, tHist; uniform highp sampler2D tDepth;
uniform mat4 uInvViewProj, uViewProj, uPrevViewProj; uniform vec3 uCam; uniform vec2 uTexel; uniform float uBlend, uStill, uReset;
vec3 toY( vec3 c ) { return vec3( 0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, - 0.25 * c.r + 0.5 * c.g - 0.25 * c.b ); }
vec3 toR( vec3 c ) { return vec3( c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z ); }
vec3 tm( vec3 c ) { return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
vec3 itm( vec3 c ) { return c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 1e-3 ); }
vec3 hist( vec2 uv ) {                                     // softened 5-tap Catmull-Rom keeps history sharp in motion
  vec2 s = uv / uTexel, c = floor( s - 0.5 ) + 0.5, f = s - c, w0 = f * ( - 0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( - 2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( - 0.5 + 0.5 * f ), w12 = w1 + w2;
  vec2 t0 = ( c - 1.0 ) * uTexel, t3 = ( c + 2.0 ) * uTexel, t12 = ( c + w2 / w12 ) * uTexel;
  vec4 r = vec4( tm( texture2D( tHist, vec2( t12.x, t0.y ) ).rgb ), 1.0 ) * ( w12.x * w0.y ) + vec4( tm( texture2D( tHist, vec2( t0.x, t12.y ) ).rgb ), 1.0 ) * ( w0.x * w12.y ) + vec4( tm( texture2D( tHist, t12 ).rgb ), 1.0 ) * ( w12.x * w12.y ) + vec4( tm( texture2D( tHist, vec2( t3.x, t12.y ) ).rgb ), 1.0 ) * ( w3.x * w12.y ) + vec4( tm( texture2D( tHist, vec2( t12.x, t3.y ) ).rgb ), 1.0 ) * ( w12.x * w3.y );
  // Full Catmull-Rom overshoots on highlights and the error compounds every frame, so the picture brightened
  // while moving and dimmed again at rest. Half-way to bilinear the two errors cancel: brightness holds steady.
  return mix( tm( texture2D( tHist, uv ).rgb ), clamp( r.rgb / r.a, 0.0, 0.98 ), 0.5 );
}
void main() {
  vec3 cur = tm( texture2D( tCur, vUv ).rgb );
  if ( uReset > 0.5 ) { gl_FragColor = vec4( itm( cur ), 1.0 ); return; }
  float mask = texture2D( tCur, vUv ).a, rc = mask;               // 0 = birds, 0.5 to 1 = how much of a mirror the surface is
  vec3 m1 = vec3( 0.0 ), m2 = vec3( 0.0 ), lo = vec3( 9.0 ), hi = vec3( - 9.0 ); float best = 1.0; vec2 bo = vec2( 0.0 );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) { vec2 o = vec2( float( x ), float( y ) ) * uTexel; vec4 s = texture2D( tCur, vUv + o ); rc = min( rc, s.a ); vec3 c = toY( tm( s.rgb ) ); m1 += c; m2 += c * c; lo = min( lo, c ); hi = max( hi, c ); float d = texture2D( tDepth, vUv + o ).r; if ( d < best ) { best = d; bo = o; } }
  vec2 uv = vUv;
  if ( uStill < 0.5 ) { bool mirror = mask > 0.4 && mask < 0.8 && hi.x > 0.12; if ( mirror ) best = texture2D( tDepth, vUv ).r;
    vec2 q = mirror ? vUv : vUv + bo; vec4 w = uInvViewProj * vec4( q * 2.0 - 1.0, best * 2.0 - 1.0, 1.0 ); w /= w.w;
    if ( mirror ) { vec3 r = normalize( w.xyz - uCam ); w.xyz += r * min( 17.0 / max( abs( r.y ), 0.02 ), 120.0 ); }   // a puddle shows the roof, which moves like something that far below the floor
    vec4 a = uViewProj * w, b = uPrevViewProj * w; uv = vUv - ( a.xy / a.w - b.xy / b.w ) * 0.5; }
  if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) { gl_FragColor = vec4( itm( cur ), 1.0 ); return; }
  vec3 h = uStill > 0.5 ? tm( texture2D( tHist, vUv ).rgb ) : hist( uv );
  m1 /= 9.0; vec3 sd = sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) ); float g = uStill > 0.5 ? 3.5 : 1.15;
  vec3 hy = toY( h ), e = sd * g + ( uStill > 0.5 ? 0.012 : 0.001 ), d = hy - m1, a = abs( d / e ); float k = max( a.x, max( a.y, a.z ) );
  if ( k > 1.0 ) hy = m1 + d / k;
  if ( uStill < 0.5 ) hy = clamp( hy, lo, hi );
  h = max( toR( hy ), 0.0 );
  float bl = uBlend;
  rc = min( rc * 2.0, 1.0 ); float past = texture2D( tHist, uv ).a, react = 1.0 - min( rc, past );
  if ( react > 0.02 ) bl = max( bl, mix( bl, 0.85, react ) );
  gl_FragColor = vec4( itm( mix( h, cur, bl ) ), rc );
}
