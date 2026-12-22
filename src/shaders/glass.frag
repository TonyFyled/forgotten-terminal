// Roof and window glazing. Panes are individually seeded: grime in the corners and along the lower
// edge, run marks, wiped scratches, radial cracks, and holes with jagged rims cut per fragment.
varying vec4 vPane;      // seed, dirt, damage, size ratio
varying vec2 vPaneUv;
uniform vec3 uSkyGlow;
uniform vec3 uSunCol;
uniform vec3 uSunDirW;
uniform float uGlassDirt;

float hash1( float n ) { return fract( sin( n ) * 43758.5453 ); }

// > 0 where glass remains; the value falls to 0 at the broken rim
float paneHole( vec2 uv, vec4 pane ) {
  if ( pane.z < 0.35 ) return 1.0;
  vec2 c = vec2( 0.25 + 0.5 * hash1( pane.x * 91.7 ), 0.25 + 0.5 * hash1( pane.x * 37.1 ) );
  vec2 d = ( uv - c ) * vec2( 1.0, pane.w );
  float a = atan( d.y, d.x ) / 6.28318 + 0.5, n = 7.0 + floor( hash1( pane.x * 11.0 ) * 6.0 );
  float i = floor( a * n ), f = fract( a * n );
  float r0 = hash1( i + pane.x * 57.0 ), r1 = hash1( mod( i + 1.0, n ) + pane.x * 57.0 );
  float r = mix( r0, r1, f ) * 0.55 + 0.45 + ( f < 0.5 ? f : 1.0 - f ) * 0.3;
  return length( d ) - r * ( pane.z - 0.35 ) * 1.05;
}
float paneCracks( vec2 uv, vec4 pane ) {
  if ( pane.z < 0.12 ) return 0.0;
  vec2 c = vec2( 0.25 + 0.5 * hash1( pane.x * 91.7 ), 0.25 + 0.5 * hash1( pane.x * 37.1 ) );
  vec2 d = ( uv - c ) * vec2( 1.0, pane.w );
  float l = length( d ), a = atan( d.y, d.x ) / 6.28318 + 0.5 + 0.006 * sin( l * 31.0 + pane.x * 9.0 ), n = 9.0;
  float i = floor( a * n + hash1( pane.x ) );
  float f = abs( fract( a * n + hash1( pane.x ) ) - 0.5 + ( hash1( i + pane.x * 5.0 ) - 0.5 ) * 0.6 );
  return smoothstep( 0.0016 / max( l, 0.05 ), 0.0, f / n ) * step( l, 0.35 + hash1( i ) * 0.9 ) * 0.7;
}
float paneDirt( vec2 uv, vec3 p, vec4 pane ) {
  vec4 a = noise3( vec3( uv * vec2( 0.32, 0.16 ), pane.x * 3.0 ) ), b = noise3( p * 0.9 );
  vec2 e = min( uv, 1.0 - uv );
  float rim = 1.0 - smoothstep( 0.0, 0.17, min( e.x, e.y ) + ( b.g - 0.5 ) * 0.13 );
  float sill = 1.0 - smoothstep( 0.0, 0.42, uv.y + ( a.r - 0.5 ) * 0.45 );
  float run = smoothstep( 0.45, 0.8, noise3( vec3( uv.x * 1.3, uv.y * 0.07, pane.x * 5.0 ) ).g );
  // Whole stretches of the roof have silted up while others were washed clean, so light arrives as broad separate beams
  float bay = noise3( vec3( p.x * 0.021 + 0.13, p.y * 0.014, p.z * 0.034 + 0.31 ) ).r * 0.7 + noise3( vec3( p.x * 0.06, 0.6, p.z * 0.082 ) ).r * 0.3;
  float silt = smoothstep( 0.44, 0.56, bay ) * mix( 0.62, 0.15, smoothstep( - 17.0, - 17.6, p.x ) ) - 0.14;
  return sat( pane.y * ( 0.45 + 0.75 * a.g ) + rim * 0.42 + sill * 0.24 + run * 0.20 - 0.10 + silt ) * uGlassDirt;
}
