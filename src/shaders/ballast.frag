Surf ballastBed( vec3 p, vec3 N, float seed, float wear ) {
  Surf s;
  Proj q; vec3 px = dFdx( p ), py = dFdy( p );
  q.uv = p.xz; q.gx = px.xz; q.gy = py.xz; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 0, 1 );
  if ( abs( N.y ) < 0.5 ) q = project( p, N );
  vec4 a = noise3( p * 0.07 ), b = noise3( p * 0.33 );
  vec3 G = texA( q, 15.0, 0.36, vec2( 0.0 ) ), n = texN( q, 15.0, 0.36, vec2( 0.0 ) );
  vec3 G2 = texA( q, 15.0, 0.83, vec2( 0.4 ) ); G = mix( G, G2, 0.3 ); float gl = luma( G ), pit = smoothstep( 0.085, 0.02, gl );
  G = mix( G, vec3( gl ) * vec3( 1.06, 1.0, 0.90 ), 0.72 );
  vec3 E = texA( q, 11.0, 0.45, vec2( 0.0 ) ), en = texN( q, 11.0, 0.45, vec2( 0.0 ) );
  float earth = smoothstep( 0.52, 0.72, a.g * 0.6 + b.r * 0.5 + wear * 0.5 );
  s.albedo = mix( G * vec3( 2.35, 2.2, 2.0 ) * ( 1.0 - 0.6 * pit ), E * vec3( 0.62, 0.58, 0.48 ), earth ) * ( 0.6 + 0.7 * b.g );
  s.N = bump( N, q, mix( n.xy * 1.9, en.xy, earth ), 1.2 );
  s.rough = 0.95; s.metal = 0.0; s.ao = 0.85; s.glow = vec3( 0.0 ); s.wet = 0.0;
  return s;
}
