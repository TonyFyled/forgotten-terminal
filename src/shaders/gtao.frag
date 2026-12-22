// Ground-truth style horizon AO reconstructed from depth, two rotated slices per frame. Every sample is at least one
// texel away: a pixel compared with itself reads as a horizon and falsely darkens surfaces seen edge-on.
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform mat4 uProjInv; uniform mat4 uProj;
uniform vec2 uTexel, uFull; uniform float uFrame, uRadius, uNear, uFar;
vec3 viewPos( vec2 uv ) { uv = ( floor( uv * uFull + 0.25 ) + 0.5 ) / uFull; float d = texture2D( tDepth, uv ).r; vec4 p = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return p.xyz / p.w; }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  vec3 P = viewPos( vUv );
  if ( - P.z > 170.0 ) { gl_FragColor = vec4( 1.0, - P.z, 0.0, 1.0 ); return; }
  vec3 r = viewPos( vUv + vec2( uTexel.x, 0 ) ) - P, l = P - viewPos( vUv - vec2( uTexel.x, 0 ) ), u = viewPos( vUv + vec2( 0, uTexel.y ) ) - P, d = P - viewPos( vUv - vec2( 0, uTexel.y ) );
  vec3 N = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
  vec3 V = normalize( - P );
  float n1 = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803 ), n2 = fract( ign( gl_FragCoord.yx + 17.0 ) + uFrame * 0.75488 );
  float px = clamp( uRadius * uProj[ 1 ][ 1 ] * 0.5 / - P.z, uTexel.y * 3.0, 0.16 );
  float occ = 0.0; const int SL = 2, ST = 5;
  for ( int s = 0; s < SL; s ++ ) {
    float a = ( float( s ) + n1 ) * 3.14159265 / float( SL ); vec2 dir = vec2( cos( a ) * uTexel.x / uTexel.y, sin( a ) );
    vec3 sd = vec3( cos( a ), sin( a ), 0.0 ), axis = normalize( cross( sd, V ) ), T = cross( V, axis ), pn = N - axis * dot( N, axis );
    float pl = max( length( pn ), 1e-4 ), g = sign( dot( T, pn ) ) * acos( clamp( dot( pn, V ) / pl, - 1.0, 1.0 ) );
    vec2 hz = vec2( - 1.0 );
    for ( int k = 0; k < 2; k ++ ) { float sg = k == 0 ? - 1.0 : 1.0;
      for ( int j = 0; j < ST; j ++ ) { float t = ( float( j ) + n2 ) / float( ST ); vec3 q = viewPos( vUv + sg * dir * max( px * t * t, uTexel.y ) ) - P; float len = length( q ), w = clamp( 1.0 - ( len * len ) / ( uRadius * uRadius ), 0.0, 1.0 ); hz[ k ] = max( hz[ k ], mix( - 1.0, dot( q, V ) / max( len, 1e-4 ), w ) ); } }
    float h0 = - acos( hz.x ), h1 = acos( hz.y ); h0 = g + max( h0 - g, - 1.5708 ); h1 = g + min( h1 - g, 1.5708 );
    occ += pl * 0.25 * ( - cos( 2.0 * h0 - g ) + cos( g ) + 2.0 * h0 * sin( g ) - cos( 2.0 * h1 - g ) + cos( g ) + 2.0 * h1 * sin( g ) );
  }
  gl_FragColor = vec4( clamp( occ / float( SL ), 0.0, 1.0 ), - P.z, 0.0, 1.0 );
}
