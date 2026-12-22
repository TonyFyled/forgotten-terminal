uniform vec3 uSunDirW;
uniform vec3 uSunCol;
float segDist( vec2 p, vec2 a, vec2 b, out float t ) { vec2 d = b - a; t = sat( dot( p - a, d ) / dot( d, d ) ); return length( p - a - d * t ); }

Surf leafSurface( vec3 p, vec3 N, float seed, float vein, vec3 tint ) {
  Surf s;
  vec4 a = noise3( p * 0.11 ), c = noise3( p * 5.0 + seed );
  vec3 young = vec3( 0.150, 0.205, 0.052 ), old = vec3( 0.048, 0.080, 0.026 ), dead = vec3( 0.16, 0.095, 0.038 );
  vec3 col = mix( old, young, sat( seed * 0.75 + a.r * 0.5 - 0.15 ) );
  float withered = smoothstep( 0.95, 1.05, fract( seed * 7.31 ) + a.g * 0.12 );
  col = mix( col, dead, withered );
  col *= tint * ( 0.72 + 0.55 * c.g );
  s.N = normalize( N + vec3( 0.0, 0.7, 0.0 ) ); s.rough = 0.52 + 0.25 * c.r;

  // Broad leaves carry their own outline coordinates: draw ribs, side veins and a quilted blade
  vec2 q = vec2( abs( vOPos.x ), vOPos.y ); float fw = max( length( fwidth( q ) ), 1e-4 ), detail = step( 0.5, vData.z ) * ( 1.0 - smoothstep( 0.03, 0.14, fw ) );
  float t0, t1, t2, d0 = segDist( q, vec2( 0.0, 0.0 ), vec2( 0.0, 0.97 ), t0 ), d1 = segDist( q, vec2( 0.0, 0.05 ), vec2( 0.55, 0.52 ), t1 ), d2 = segDist( q, vec2( 0.0, 0.03 ), vec2( 0.47, 0.06 ), t2 );
  float w0 = d0 - 0.016 * ( 1.0 - 0.75 * t0 ), w1 = d1 - 0.012 * ( 1.0 - 0.8 * t1 ), w2 = d2 - 0.010 * ( 1.0 - 0.8 * t2 ), main = min( w0, min( w1, w2 ) );
  float rib = 1.0 - smoothstep( - fw * 0.5, fw + 0.006, main );
  float along = d0 < d1 ? q.y * 13.0 - q.x * 9.0 : ( d1 < d2 ? t1 * 9.0 - d1 * 16.0 : t2 * 7.0 - d2 * 16.0 );
  float tri = abs( fract( along ) - 0.5 ) * 2.0, fine = smoothstep( 1.0 - 0.12 - fw * 14.0, 1.0, tri ) * ( 1.0 - smoothstep( 0.02, 0.07, fw ) );
  vec4 mott = noise3( vec3( vOPos.xy * 0.55, seed * 5.0 ) );
  vec3 blade = col * ( 0.62 + 0.62 * mott.g ) * ( 1.0 - 0.18 * tri );
  blade = mix( blade, dead * 0.75, smoothstep( 0.60, 0.78, mott.r + 0.10 * mott.g ) * 0.65 );                  // browned patches
  blade = mix( blade, blade * 1.5 + vec3( 0.018, 0.022, 0.008 ), fine * 0.40 );
  blade = mix( blade, mix( vec3( 0.20, 0.235, 0.105 ), vec3( 0.17, 0.12, 0.06 ), withered ), rib * 0.72 );
  float puff = - smoothstep( 0.0, 0.09, max( main, 0.0 ) ) * 0.0022 + fine * 0.0006;
  s.N = mix( s.N, heightBump( s.N, - puff, 1.0 ), detail );
  col = mix( mix( col, col * 1.55 + vec3( 0.012, 0.014, 0.004 ), vein * 0.5 ), blade, detail );
  s.rough = mix( s.rough, 0.40 + 0.28 * mott.b + 0.15 * rib, detail );

  s.albedo = col; s.metal = 0.0; s.ao = 1.0; s.wet = 0.0;
  s.glow = col * vec3( 1.25, 1.45, 0.45 );            // tint of light that passes through the blade
  return s;
}
