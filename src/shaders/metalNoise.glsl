// Procedural noise used by the corrosion system. Every function repeats with period P (in cells), so the
// results can be stored in a tiling volume. Domain warping and incommensurate scales hide the repeat.

uvec3 pcg3( uvec3 v ) {
  v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v;
}
vec3 hash33( vec3 c, float P, float seed ) { c = mod( c, P ); return vec3( pcg3( uvec3( c + 0.5 ) + uvec3( uint( seed ) * 7919u, uint( seed ) * 104729u, uint( seed ) * 1299709u ) ) ) / 4294967295.0; }

// 3D Perlin gradient noise, quintic fade, range about -0.7 .. 0.7
float perlin( vec3 p, float P, float seed ) {
  vec3 i = floor( p ), f = p - i, u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  #define G( o ) dot( normalize( hash33( i + o, P, seed ) * 2.0 - 1.0 + 1e-4 ), f - o )
  float a = mix( mix( mix( G( vec3( 0, 0, 0 ) ), G( vec3( 1, 0, 0 ) ), u.x ), mix( G( vec3( 0, 1, 0 ) ), G( vec3( 1, 1, 0 ) ), u.x ), u.y ),
                 mix( mix( G( vec3( 0, 0, 1 ) ), G( vec3( 1, 0, 1 ) ), u.x ), mix( G( vec3( 0, 1, 1 ) ), G( vec3( 1, 1, 1 ) ), u.x ), u.y ), u.z );
  #undef G
  return a;
}

// Fractal Brownian motion
float fbm( vec3 p, float P, int octaves, float gain, float seed ) {
  float v = 0.0, a = 1.0, n = 0.0;
  for ( int i = 0; i < octaves; i ++ ) { v += a * perlin( p, P, seed + float( i ) ); n += a * a; p *= 2.0; P *= 2.0; a *= gain; }
  return v / sqrt( n );
}

// Ridged multifractal: sharp crests that branch, weighted by the previous octave
float ridged( vec3 p, float P, int octaves, float seed ) {
  float v = 0.0, a = 0.5, w = 1.0;
  for ( int i = 0; i < octaves; i ++ ) { float n = 1.0 - abs( perlin( p, P, seed + float( i ) ) ) * 1.9; n *= n * w; w = clamp( n * 2.0, 0.0, 1.0 ); v += n * a; p *= 2.0; P *= 2.0; a *= 0.5; }
  return v;
}

// Domain warping: the noise is looked up at a position that other noise has pushed around
float warped( vec3 p, float P, int octaves, float amount, float seed ) {
  vec3 w = vec3( fbm( p, P, 2, 0.5, seed + 11.0 ), fbm( p + 3.7, P, 2, 0.5, seed + 23.0 ), fbm( p + 9.1, P, 2, 0.5, seed + 37.0 ) );
  return fbm( p + w * amount, P, octaves, 0.55, seed );
}

// Worley cellular noise. x: distance to the nearest point, y: distance to the cell wall (Voronoi edge), z: cell id
vec3 worley( vec3 p, float P, float seed ) {
  vec3 i = floor( p ), f = p - i, best = vec3( 0.0 ), cell = vec3( 0.0 ); float d = 9.0;
  for ( int z = - 1; z <= 1; z ++ ) for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    vec3 o = vec3( float( x ), float( y ), float( z ) ), r = o + hash33( i + o, P, seed ) - f; float q = dot( r, r ); if ( q < d ) { d = q; best = r; cell = o; }
  }
  float e = 9.0;
  for ( int z = - 2; z <= 2; z ++ ) for ( int y = - 2; y <= 2; y ++ ) for ( int x = - 2; x <= 2; x ++ ) {
    vec3 o = vec3( float( x ), float( y ), float( z ) ), r = o + hash33( i + o, P, seed ) - f, s = r - best;
    if ( dot( s, s ) > 1e-5 ) e = min( e, dot( 0.5 * ( best + r ), normalize( s ) ) );
  }
  return vec3( sqrt( d ), e, hash33( i + cell, P, seed + 5.0 ).x );
}
