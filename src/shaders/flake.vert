// A loose flake of paint: a small sheet hinged where the coating still holds, rolled up and away from the metal at the
// edge where it broke. tFlakes holds, for each candidate spot, how far the break is and which way (see PaintFlakes.js).
attribute vec3 iPos, iNrm; attribute vec4 iRnd;
uniform sampler2D tFlakes; uniform vec4 uPaintK;
varying vec2 vFlake;
vec3 flakePos, flakeN;

void placeFlake() {
  int id = int( iRnd.w + 0.5 ); vec3 m = texelFetch( tFlakes, ivec2( id & 255, id >> 8 ), 0 ).xyz, N = iNrm;
  vec3 T = abs( N.y ) > 0.92 ? vec3( 1, 0, 0 ) : normalize( cross( vec3( 0, 1, 0 ), N ) ); T = normalize( T - N * dot( T, N ) ); vec3 B = cross( N, T );
  float d = m.x, size = mix( 0.014, 0.040, iRnd.x * iRnd.x );                                                      // metres of paint left before the break
  vec3 D = normalize( T * m.y + B * m.z + 1e-6 ), A = cross( N, D );                                             // towards bare metal, along the break
  float keep = step( 0.001, d ) * step( d, size ) * step( iRnd.y, uPaintK.x * 1.25 ) * smoothstep( 6.0, 4.2, distance( cameraPosition, ( modelMatrix * vec4( iPos, 1.0 ) ).xyz ) );
  float len = ( d + 0.004 + 0.012 * iRnd.z ) * keep, wide = size * ( 0.9 + 0.7 * fract( iRnd.z * 7.0 ) ) * keep;
  float roll = mix( 0.35, 1.9, fract( iRnd.x * 13.0 + iRnd.z ) ) * ( 0.4 + uPaintK.x ), a = roll * position.y, x = position.x * mix( 1.0, 0.45 + 0.6 * iRnd.y, position.y ) + 0.5 * ( iRnd.z - 0.5 ) * position.y;
  float cup = wide * 0.55 * x * x * position.y;                                                                  // edges lift a little more than the middle
  flakePos = iPos + D * ( len * sin( a ) / roll ) + N * ( 0.0003 + len * ( 1.0 - cos( a ) ) / roll + cup ) + A * x * wide;
  flakeN = normalize( N * cos( a ) - D * sin( a ) - A * 1.1 * x * position.y ); vFlake = position.xy;
}
