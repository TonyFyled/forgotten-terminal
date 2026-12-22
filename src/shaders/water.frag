// Puddle surface: mirrored scene through a planar reflection, Fresnel-weighted, disturbed by a faint
// draught and by the occasional drip from the roof. Depth (from the paving) sets how murky it looks.
varying vec3 vWPos; varying float vDepth;
uniform sampler2D tReflect; uniform mat4 uReflectMatrix; uniform highp sampler3D tNoise;
uniform vec3 uSunDirW, uSunCol, uSkyGlow; uniform float uTime, uRipple, uReflectStrength, uWetness, uDepthScale;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
vec2 drips( vec2 p ) {
  vec2 g = vec2( 0.0 ), c = floor( p / 1.7 );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    vec2 k = c + vec2( float( x ), float( y ) ); float per = 5.0 + 9.0 * hash( k ), t = mod( uTime + hash( k + 7.0 ) * per, per ), n = floor( ( uTime + hash( k + 7.0 ) * per ) / per );
    vec2 o = ( k + 0.2 + 0.6 * vec2( hash( k + n ), hash( k + n + 3.0 ) ) ) * 1.7, d = p - o; float r = length( d ), w = r - t * 0.32;
    g += d / max( r, 0.01 ) * sin( w * 58.0 ) * exp( - abs( w ) * 13.0 ) * exp( - t * 1.5 ) * smoothstep( 0.0, 0.05, r );
  }
  return g;
}
void main() {
  float depth = ( vDepth + ( uWetness - 0.55 ) * 0.02 ) * uDepthScale;
  float shore = smoothstep( 0.0, 0.007, depth ); if ( shore < 0.01 ) discard;
  vec3 V = normalize( cameraPosition - vWPos ); float dist = length( cameraPosition - vWPos );
  vec2 p = vWPos.xz;
  vec4 a = texture( tNoise, vec3( p * 0.33 + uTime * 0.006, uTime * 0.011 ) ), b = texture( tNoise, vec3( p.yx * 1.05 - uTime * 0.012, uTime * 0.02 + 0.4 ) );
  vec2 n = ( a.rg - 0.5 ) * 0.006 + ( b.rg - 0.5 ) * 0.0025 + drips( p ) * 0.018;
  n *= uRipple * ( 0.35 + smoothstep( 0.0, 0.03, depth ) );
  vec3 N = normalize( vec3( n.x, 1.0, n.y ) );
  float F = 0.02 + 0.98 * pow( 1.0 - max( dot( V, N ), 0.0 ), 5.0 );
  vec4 c = uReflectMatrix * vec4( vWPos, 1.0 ); vec2 uv = c.xy / c.w;
  uv += n * vec2( - 1.0, 1.0 ) * ( 0.9 + 2.0 / dist );
  float scum = smoothstep( 0.55, 0.78, texture( tNoise, vec3( p * 0.21, 0.7 ) ).g + 0.18 * smoothstep( 0.012, 0.0, depth ) );   // dust film
  vec3 mir = textureLod( tReflect, clamp( uv, 0.002, 0.998 ), scum * 3.2 + ( 1.0 - shore ) * 2.5 ).rgb;
  float k = clamp( F * 1.75 * uReflectStrength + 0.06, 0.0, 0.94 ) * ( 1.0 - scum * 0.35 );
  float absorb = ( 1.0 - exp( - depth * 26.0 ) ) * 0.88;
  vec3 murk = vec3( 0.022, 0.017, 0.011 ) * ( 0.35 + 0.35 * dot( uSkyGlow, vec3( 0.333 ) ) ) + scum * vec3( 0.02, 0.016, 0.010 );
  vec3 H = normalize( V + uSunDirW );
  float al = ( k + ( 1.0 - k ) * absorb ) * shore;
  gl_FragColor = vec4( ( mir * k + murk * absorb * ( 1.0 - k ) ) * shore, al );
}
