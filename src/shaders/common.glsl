// Shared by every surface shader --------------------------------------------------------------
uniform highp sampler2DArray tAtlasA;   // photo-scanned albedo (sRGB)
uniform highp sampler2DArray tAtlasN;   // normal.xy, roughness
uniform highp sampler3D tNoise;         // tiling: r = low fbm, g = fine fbm, b = cellular, a = ridged cracks
uniform float uTime;
uniform float uFrame;

varying vec3 vWPos;
varying vec3 vWNrm;
varying vec3 vOPos;
varying vec4 vData;      // seed, wear, layer/zone, misc
varying vec3 vTint;

float gMicro = 1.0;           // sunlight left after a surface's own relief has shaded it
vec4 gAniso = vec4( 1.0, 0.0, 0.0, 0.0 );   // brushed direction (world) and strength
varying float vBias;          // how badly this particular object has weathered, 0.5 = average

struct Surf { vec3 albedo; float rough; float metal; vec3 N; float ao; vec3 glow; float wet; };
struct Proj { vec2 uv, gx, gy; vec3 T, B; };

float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec4 noise3( vec3 p ) { return texture( tNoise, p ); }
float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float remap( float x, float a, float b ) { return sat( ( x - a ) / ( b - a ) ); }

// Box projection. The axis is picked per pixel with a dithered weight, so blends between axes cost
// one fetch and the temporal pass resolves them into a smooth transition.
Proj project( vec3 p, vec3 n ) {
  vec3 w = pow( abs( n ), vec3( 6.0 ) ); w /= w.x + w.y + w.z;
  float d = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803 );
  vec3 px = dFdx( p ), py = dFdy( p );
  Proj q;
  if ( d < w.x )            { q.uv = p.zy; q.gx = px.zy; q.gy = py.zy; q.T = vec3( 0, 0, 1 ); q.B = vec3( 0, 1, 0 ); }
  else if ( d < w.x + w.y ) { q.uv = p.xz; q.gx = px.xz; q.gy = py.xz; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 0, 1 ); }
  else                      { q.uv = p.xy; q.gx = px.xy; q.gy = py.xy; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 1, 0 ); }
  return q;
}
Proj rotated( Proj q ) { q.uv = q.uv.yx; q.gx = q.gx.yx; q.gy = q.gy.yx; vec3 t = q.T; q.T = q.B; q.B = t; return q; }
vec3 texA( Proj q, float layer, float s, vec2 o ) { return textureGrad( tAtlasA, vec3( q.uv * s + o, layer ), q.gx * s, q.gy * s ).rgb; }
vec3 texN( Proj q, float layer, float s, vec2 o ) { vec3 t = textureGrad( tAtlasN, vec3( q.uv * s + o, layer ), q.gx * s, q.gy * s ).rgb; return vec3( t.xy * 2.0 - 1.0, t.z ); }
vec3 bump( vec3 N, Proj q, vec2 t, float k ) { return normalize( N + ( q.T * t.x + q.B * t.y ) * k ); }

// Turns any scalar height field into a normal using screen-space derivatives.
vec3 heightBump( vec3 N, float h, float k ) {
  vec3 dx = dFdx( vWPos ), dy = dFdy( vWPos );
  vec3 r1 = cross( dy, N ), r2 = cross( N, dx );
  float det = dot( dx, r1 );
  float fade = 1.0 / ( 1.0 + 30.0 * dot( dx, dx ) * 1e3 );
  vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
  return normalize( abs( det ) * N - g * k * fade );
}
