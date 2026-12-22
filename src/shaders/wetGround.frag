// Weathered paving: per-slab stone, dirt-packed joints, moss, stains, and a water line that
// follows the real slab heights. Wet stone darkens and turns glossy; it reflects the mirrored scene.
uniform float uWetness;
uniform float uWaterY;
uniform float uReflectStrength;
uniform sampler2D tReflect;
uniform mat4 uReflectMatrix;
uniform float uReflectOn;

float dampness( vec3 p, float clearance ) {
  vec4 a = noise3( vec3( p.x, 0.0, p.z ) * 0.047 ), b = noise3( vec3( p.x, 3.1, p.z ) * 0.23 );
  float edge = clearance - ( b.g - 0.5 ) * 0.016;                              // capillary creep around the puddles
  float shore = 1.0 - smoothstep( 0.001, mix( 0.006, 0.034, sat( uWetness ) ), edge );
  float film = smoothstep( 0.50, 0.66, a.r * 0.7 + b.r * 0.42 + ( uWetness - 0.5 ) * 0.42 ); // rain-damp patches away from water
  return sat( max( shore, film * 0.62 ) * smoothstep( 0.0, 0.12, uWetness ) );
}

Surf wetStone( vec3 p, vec3 N, float seed, float edge, float clearance ) {
  Surf s;
  Proj q; vec3 px = dFdx( p ), py = dFdy( p );
  q.uv = p.xz; q.gx = px.xz; q.gy = py.xz; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 0, 1 );
  if ( abs( N.y ) < 0.6 ) q = project( p, N );
  float turn = seed * 6.283; mat2 R = mat2( cos( turn ), - sin( turn ), sin( turn ), cos( turn ) );
  Proj r = q; r.uv = R * q.uv; r.gx = R * q.gx; r.gy = R * q.gy;
  vec2 o = vec2( seed * 13.1, seed * 5.9 );

  vec3 A = texA( r, 0.0, 0.62, o ), n0 = texN( r, 0.0, 0.62, o );
  vec3 B = texA( r, 1.0, 0.55, o.yx ), n1 = texN( r, 1.0, 0.55, o.yx );
  vec3 G = vec3( 0.40 ), n2 = vec3( 0.0 ), F = vec3( 1.0 ), n3 = vec3( 0.0 );
  float near = 1.0 - smoothstep( 14.0, 24.0, distance( cameraPosition, p ) );
  if ( near > 0.0 ) { G = mix( G, texA( r, 8.0, 0.9, o ), near ); n2 = texN( r, 8.0, 0.9, o ) * near; F = mix( F, texA( r, 2.0, 0.30, o.yx + 0.3 ), near ); n3 = texN( r, 2.0, 0.30, o.yx + 0.3 ) * near; }
  vec4 a = noise3( p * 0.061 ), b = noise3( p * 0.27 + seed ), c = noise3( p * 1.13 ), f = noise3( p * 3.7 );
  float m = smoothstep( 0.3, 0.7, fract( seed * 3.7 ) * 0.6 + b.r * 0.5 );
  A = mix( A, vec3( luma( A ) ), 0.55 ) * vec3( 1.02, 1.0, 0.95 );
  vec3 col = mix( A * vec3( 3.5, 3.3, 2.9 ), B * vec3( 2.4, 2.26, 1.98 ), m );
  col *= 0.55 + 0.9 * luma( G ) / 0.40 * 0.5;                                      // granular aggregate
  float flake = smoothstep( 0.30, 0.18, luma( F ) ) * smoothstep( 0.35, 0.6, b.r );   // spalled surface
  col *= 1.0 - 0.45 * flake;
  col *= 0.72 + 0.50 * fract( seed * 17.3 );                                    // each slab was quarried separately
  col *= 0.72 + 0.56 * a.g;

  // Hairline cracks and pitting
  float crack = smoothstep( 0.885, 0.965, noise3( p * 0.35 + seed * 2.0 ).a ) * smoothstep( 0.42, 0.62, b.g );
  vec4 net = noise3( p * 0.92 + seed * 5.0 ), net2 = noise3( p * 0.27 + seed * 3.0 );
  crack = max( crack, smoothstep( 0.93, 0.985, net.a ) * smoothstep( 0.44, 0.62, net2.r ) * 0.9 );
  float pit = smoothstep( 0.70, 0.82, f.b ) * 0.5;
  col *= 1.0 - 0.72 * crack - 0.35 * pit;

  // Mineral tide marks
  float ring = abs( fract( clearance * 95.0 + b.g * 1.6 ) - 0.5 ) * 2.0;
  col *= 1.0 - 0.16 * smoothstep( 0.75, 1.0, ring ) * ( 1.0 - smoothstep( 0.0, 0.05, clearance ) );

  // Dirt and leaf mould collects at the edges, moss follows it
  float grime = smoothstep( 0.30, 0.95, edge * 0.85 + c.g * 0.42 + ( a.r - 0.5 ) * 0.7 );
  if ( grime > 0.01 ) col = mix( col, texA( q, 11.0, 0.55, vec2( 0.0 ) ) * vec3( 0.52, 0.46, 0.38 ), grime * 0.72 );
  float mossMask = smoothstep( 0.74, 0.92, a.r * 0.60 + b.g * 0.34 + edge * 0.30 + c.r * 0.14 );
  if ( mossMask > 0.01 ) { vec3 moss = texA( q, 12.0, 0.8, vec2( 0.0 ) ) * vec3( 0.50, 0.56, 0.62 ) * ( 0.55 + 0.8 * f.g );
  col = mix( col, moss, mossMask * 0.85 ); }

  vec2 tn = mix( n0.xy, n1.xy, m ) * 1.5 + n2.xy * 0.45 + n3.xy * 0.8 * smoothstep( 0.3, 0.6, b.r ); tn = tn * R;
  s.N = bump( N, q, tn, 1.0 );
  s.N = heightBump( s.N, - crack * 0.0035 - pit * 0.0008 + mossMask * f.g * 0.004, 1.0 );
  s.rough = clamp( mix( n0.z, n1.z, m ) * 0.35 + 0.52 + mossMask * 0.2, 0.5, 1.0 );

  float wet = dampness( p, clearance ) * ( 1.0 - mossMask * 0.5 );
  s.wet = wet;
  col *= mix( 1.0, 0.40, wet );                                                  // water fills the pores: darker, more saturated
  col = mix( vec3( luma( col ) ), col, 1.0 + 0.25 * wet );
  s.rough = mix( s.rough, 0.13 + 0.22 * c.g, wet * wet );
  s.N = normalize( mix( s.N, N, wet * 0.62 ) );
  s.albedo = col; s.metal = 0.0; s.ao = 1.0 - 0.45 * smoothstep( 0.6, 1.0, edge ); s.glow = vec3( 0.0 );
  return s;
}

// Blurred lookup into the planar mirror for damp stone
vec3 wetReflection( vec3 p, vec3 N, float rough ) {
  vec4 c = uReflectMatrix * vec4( p, 1.0 );
  vec2 uv = c.xy / c.w + N.xz * vec2( 0.10, 0.22 );
  return textureLod( tReflect, clamp( uv, 0.002, 0.998 ), rough * 7.0 ).rgb;
}
