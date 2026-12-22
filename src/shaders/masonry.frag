// Plaster over brick, dressed stone and roof boards. The coat fails in patches, exposing what is underneath.
uniform float uDecay;

Surf plasterWall( vec3 p, vec3 N, Proj q, float seed, float wear ) {
  Surf s;
  vec4 a = noise3( p * 0.043 + seed ), b = noise3( p * 0.19 ), c = noise3( p * 0.83 );
  vec3 A = texA( q, 2.0, 0.34, vec2( seed ) ), An = vec3( 0.0, 0.0, 0.9 ), Dn = An, Rn = An;
  vec3 D = texA( q, 3.0, 0.40, vec2( 0.31 ) );
  vec3 R = texA( q, 4.0, 0.62, vec2( 0.0 ) );
  float relief = 1.0 - smoothstep( 32.0, 45.0, distance( cameraPosition, p ) );
  if ( relief > 0.0 ) { vec3 k = vec3( relief, relief, 1.0 ); An = texN( q, 2.0, 0.34, vec2( seed ) ) * k; Dn = texN( q, 3.0, 0.40, vec2( 0.31 ) ) * k; Rn = texN( q, 4.0, 0.62, vec2( 0.0 ) ) * k; }
  float low = 1.0 - smoothstep( 0.0, 3.2, p.y );
  float f = a.r * 0.75 + b.g * 0.45 + ( 0.62 - luma( A ) ) * 0.35 + low * 0.10 + wear * 0.08;
  float t1 = mix( 0.95, 0.62, uDecay ), brick = smoothstep( t1, t1 + 0.022, f ), scar = smoothstep( t1 - 0.11, t1 - 0.05, f ) * ( 1.0 - brick );
  vec3 plaster = mix( A, vec3( luma( A ) ), 0.25 ) * vec3( 0.98, 0.88, 0.72 );
  plaster = mix( plaster, D * vec3( 0.80, 0.70, 0.58 ), scar );
  vec4 k = noise3( vec3( p.x * 0.55, p.y * 0.03, p.z * 0.55 ) + 0.37 );
  float run = smoothstep( 0.56, 0.86, k.g * 0.5 + k.r * 0.5 + ( a.g - 0.5 ) * 0.7 );
  plaster *= mix( 1.0, 0.5, run * 0.8 );
  plaster *= 0.70 + 0.55 * b.r; plaster *= mix( vec3( 1.0 ), vec3( 0.78, 0.70, 0.60 ), smoothstep( 0.35, 0.7, a.r ) );
  s.albedo = mix( plaster, R * vec3( 0.78, 0.64, 0.55 ) * ( 0.6 + 0.6 * c.r ), brick );
  s.N = bump( N, q, mix( mix( An.xy, Dn.xy, scar ), Rn.xy * 1.35, brick ), 0.9 );
  s.N = heightBump( s.N, ( 1.0 - brick ) * 0.012, 0.8 );
  s.rough = mix( An.z, 0.95, 0.5 );
  // Damp and algae rise from the floor and follow the leaks
  float damp = sat( low * 0.9 * ( 0.4 + b.g ) + run * 0.25 - 0.15 );
  s.albedo = mix( s.albedo, s.albedo * vec3( 0.46, 0.46, 0.36 ), damp );
  s.metal = 0.0; s.ao = 1.0 - 0.3 * scar; s.glow = vec3( 0.0 ); s.wet = damp * 0.2;
  return s;
}

Surf dressedStone( vec3 p, vec3 N, Proj q, float seed, float wear, vec3 tint ) {
  Surf s;
  vec4 a = noise3( p * 0.07 + seed * 3.0 ), b = noise3( p * 0.31 + seed ), c = noise3( p * 1.7 );
  vec3 A = texA( q, 1.0, 0.55, vec2( seed * 5.1, seed * 2.3 ) ), n = texN( q, 1.0, 0.55, vec2( seed * 5.1, seed * 2.3 ) );
  vec3 M = texA( q, 0.0, 0.41, vec2( seed ) ), mn = texN( q, 0.0, 0.41, vec2( seed ) );
  float m = smoothstep( 0.38, 0.62, a.g * 0.5 + b.r * 0.5 );
  s.albedo = mix( A * vec3( 1.42, 1.28, 1.05 ), M * vec3( 1.25, 1.12, 0.95 ), m ) * tint;
  vec4 k = noise3( vec3( p.x * 0.8, p.y * 0.05, p.z * 0.8 ) + seed );
  float soot = sat( smoothstep( 0.42, 0.75, k.g * 0.7 + k.r * 0.45 ) * ( 1.0 - abs( N.y ) ) + max( - N.y, 0.0 ) * 0.7 + max( N.y, 0.0 ) * 0.35 * b.g );
  s.albedo *= mix( 1.0, 0.40, soot );
  s.albedo *= 1.0 + wear * 0.35 * c.r;
  float moss = smoothstep( 0.56, 0.74, a.r * 0.5 + b.g * 0.42 + max( N.y, 0.0 ) * 0.2 + ( 1.0 - smoothstep( 0.0, 1.2, p.y ) ) * 0.16 );
  s.albedo = mix( s.albedo, texA( q, 12.0, 0.9, vec2( 0.0 ) ) * vec3( 0.6, 0.72, 0.5 ), moss * 0.55 );
  s.N = bump( N, q, mix( n.xy, mn.xy, m ), 0.8 );
  s.rough = mix( 0.78, 0.96, c.g ); s.metal = 0.0; s.ao = 1.0; s.glow = vec3( 0.0 ); s.wet = 0.0;
  return s;
}

Surf timber( vec3 p, vec3 N, Proj q, float seed, float wear, float layer, vec3 tint, bool turn ) {
  Surf s;
  if ( turn ) q = rotated( q );
  vec2 o = vec2( seed * 9.7, floor( seed * 7.0 ) * 0.137 );
  vec3 A = texA( q, layer, 0.5, o ), n = texN( q, layer, 0.5, o );
  vec4 a = noise3( p * 0.13 + seed ), c = noise3( p * 0.9 );
  s.albedo = A * tint * ( 0.62 + 0.75 * fract( seed * 13.7 ) ) * ( 0.7 + 0.6 * a.r );
  float stain = smoothstep( 0.5, 0.75, a.g * 0.8 + c.g * 0.3 );
  s.albedo *= mix( 1.0, 0.38, stain );
  s.albedo = mix( s.albedo, vec3( luma( s.albedo ) ) * vec3( 1.02, 1.0, 0.95 ), 0.25 );
  s.N = bump( N, q, n.xy, 0.9 );
  s.rough = clamp( n.z + 0.08 - wear * 0.1, 0.45, 1.0 ); s.metal = 0.0; s.ao = 1.0; s.glow = vec3( 0.0 ); s.wet = 0.0;
  return s;
}
