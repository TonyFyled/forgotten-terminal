// Layered metal and corrosion -----------------------------------------------------------------
//
// One height field, in metres, describes the whole surface: a paint film that cracks, cups and lifts; the
// metal under it; and rust that grows out of it as laminated scale, lumps and grain, eaten into by pits.
// Relief, parallax, self-shadowing, colour, roughness and wetness are all read from that same field, so what
// looks raised is lit as raised and what looks hollow holds dirt and water.
//
// METAL_DETAIL compiles the same source at three costs, chosen per object by distance (see AdvancedMetalMaterial.js):
//   2  within reach      parallax, relief shadows, hairline scratches, exact slopes
//   1  across the hall   full layering, slopes from neighbouring pixels
//   0  far away          only what is still larger than a pixel
#ifndef METAL_DETAIL
#define METAL_DETAIL 0
#endif
uniform highp sampler3D tRelief, tPits, tCells;           // baked by MetalNoise.js from metalNoise.glsl
uniform sampler2D tWeather;                               // r: joints and rivets, g: runs below them, b: handled and rubbed areas
uniform vec4 uPart[ PART_ROWS ];                          // four rows per kind of part, see MetalConfig.js
uniform vec4 uCorrosionA;    // rust coverage, colour variation, depth, patch scale
uniform vec4 uCorrosionB;    // oxidation, pitting, paint coverage, paint fading
uniform vec4 uPaintK;        // peeling, cracks, exposed metal, roughness
uniform vec4 uSurfaceK;      // micro detail, scratches, dents, normal strength
uniform vec4 uExposure;      // wetness, water streaks, dirt, moisture spread
uniform vec3 uRustTint, uSunDirW;

float gPx = 0.001, gLod = 0.0;                            // size of this pixel on the surface, and its level in a 128-texel volume of 1 m
vec4 relief( vec3 p, float s ) { vec4 t = textureLod( tRelief, p * s, gLod + log2( s ) ); return vec4( ( t.xyz - 0.5 ) * RELIEF_SLOPE * s, t.w - 0.5 ); }
float pits( vec3 p, float s ) { return textureLod( tPits, p * s, gLod + log2( s ) ).w; }
vec4 cells( vec3 p, float s ) { return textureLod( tCells, p * s, gLod + log2( s ) ); }
float quantile( float c ) { c = clamp( c, 0.004, 0.996 ); return 0.6 * log( c / ( 1.0 - c ) ); }        // share of the surface -> threshold in standard deviations
vec3 rnd3( vec2 c, float s ) { uvec3 v = uvec3( ivec3( ivec2( c ), int( s ) ) + 32768 ); v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v ) / 4294967295.0; }

// Oxide colours, dark and dense to dry and powdery: #321D18 #54291D #783A23 #A14E2B #BB683B #C28B59 (linear)
vec3 oxide( float t ) {
  t = clamp( t, 0.0, 1.0 ) * 5.0;
  vec3 c = mix( vec3( 0.0319, 0.0123, 0.0091 ), vec3( 0.0887, 0.0222, 0.0123 ), sat( t ) );
  c = mix( c, vec3( 0.1878, 0.0423, 0.0168 ), sat( t - 1.0 ) ); c = mix( c, vec3( 0.3564, 0.0762, 0.0242 ), sat( t - 2.0 ) );
  c = mix( c, vec3( 0.4969, 0.1384, 0.0437 ), sat( t - 3.0 ) ); return mix( c, vec3( 0.5395, 0.2582, 0.0999 ), sat( t - 4.0 ) );
}

// ---- The height field ------------------------------------------------------------------------
struct Ground { float base; vec3 slope; vec3 at; float chip, lift, crack, depth, pit, grain, film, paint; };   // everything that changes slowly
struct Layer { float h, f, fail, under, crack, wall, pit, scale, mid, fine, id; };

#if METAL_DETAIL > 0
// level 0: parallax and shadow rays, 1: middle distance, 2: full
Layer layers( vec3 p, Ground g, int level ) {
  Layer r; vec4 F = relief( p, 8.3 ); vec4 C = cells( p, 2.7 );
  float M = g.base + dot( g.slope, p - g.at );
  vec4 c = level == 2 ? cells( p + 5.3, 8.9 ) : vec4( 0.5 );
  r.mid = M; r.fine = F.w; r.wall = C.r; r.id = C.g;

  // Where the coating has gone. Whole chips let go along the crack network, so its cell ids break up the edge.
  r.f = M + F.w * 0.30 + ( ( C.g - 0.5 ) * 0.20 + ( c.g - 0.5 ) * 0.11 ) * g.chip;
  float aa = 0.006 + gPx * 1.3; r.fail = mix( 1.0, smoothstep( - aa, aa, r.f ), g.paint );

  float layer = 0.030 + 0.16 * sat( C.a * 1.4 - 0.55 + F.w * 0.9 + ( c.g - 0.5 ) * 0.35 ); r.under = smoothstep( - aa, aa, r.f + layer ) * g.paint;      // the top coat sheds first and leaves an older one showing

  // Coating: cracked into cells that cup upwards as they dry, most of all beside a break
  float edge = exp( min( r.f, 0.0 ) * 8.0 ), groove = 0.030 + gPx * 14.0, zone = edge * 0.75 + ( C.b - 0.35 ) * 0.75 + F.w * 0.5;
  float cr = ( 1.0 - smoothstep( 0.0, groove, C.r ) ) * smoothstep( 0.55 - g.crack * 0.75, 0.95 - g.crack * 0.75, zone );
  float cr2 = ( 1.0 - smoothstep( 0.0, groove * 2.4, c.r ) ) * smoothstep( 0.72 - g.crack * 0.7, 1.05 - g.crack * 0.7, zone + F.w * 0.4 ) * 0.7;
  r.crack = max( cr, cr2 ) * min( 1.0, 0.006 / gPx );
  float cup = ( 1.0 - C.r ); float coat = g.film * ( 1.0 - 0.45 * r.under ) + g.lift * edge * cup * cup + g.lift * 0.45 * edge * sat( c.g - 0.4 ) * ( 1.0 - c.r ) - r.crack * g.film * 1.6;

  // Rust: laminated scale in terraces, lumps, then pits that eat back through it, then grain
  float age = smoothstep( - 0.02, 0.34, r.f ), x = ( F.w * 1.3 + M * 1.6 + 0.5 * ( C.r - 0.3 ) * age ) * 5.0, k = floor( x ), q = x - k;
  r.scale = smoothstep( 0.0, 0.16 + gPx * 30.0, q );
  float oxideH = ( ( k + r.scale ) * 0.00075 + F.w * 0.0030 ) * ( 0.35 + 0.65 * age );
  float d = pits( p + F.xyz * 0.000012, 7.0 ), herd = smoothstep( 0.40, 0.72, C.b + F.w * 0.5 + M * 0.25 ), size = ( 0.05 + 0.50 * sat( 0.40 + F.w * 2.6 + C.a * 1.6 - 0.8 ) ) * ( 0.35 + 0.65 * herd ) * min( 0.5 + g.pit * 0.6, 1.4 ); r.pit = ( 1.0 - smoothstep( size * 0.35, size + 0.03, d ) ) * sat( g.pit * 1.4 ) * smoothstep( 0.07, 0.16, size );
  oxideH -= r.pit * 0.0023 * ( 0.4 + 0.6 * age );
  if ( level == 2 ) { float s = pits( p + 2.7, 23.0 ), e = pits( p, 61.0 ); float small = ( 1.0 - smoothstep( 0.06, 0.30, s ) ) * sat( g.pit ) * ( 0.25 + 0.75 * herd ); r.pit = max( r.pit, small * 0.5 ); oxideH += ( ( s - 0.55 ) * 0.0007 + ( e - 0.55 ) * 0.00034 ) * g.grain - small * 0.0006; coat += ( e - 0.55 ) * 0.00003 * g.grain; }
  r.h = mix( coat, oxideH * g.depth, r.fail );
  return r;
}
#else
// Every finer pattern has averaged out by now, so what is left is the large field and typical values for the rest
Layer layers( vec3 p, Ground g, int level ) {
  float f = g.base + dot( g.slope, p - g.at ), aa = 0.05 + gPx * 1.3, fail = mix( 1.0, smoothstep( - aa, aa, f ), g.paint );
  return Layer( 0.0, f, fail, smoothstep( - aa, aa, f + 0.05 ) * g.paint, 0.05 * g.crack, 0.3, 0.16 * g.pit, 0.5, f, 0.0, 0.5 );
}
#endif

#if METAL_DETAIL > 0
// ---- Scratches: real line segments in metres, so they stay crisp however close the camera gets ----
// Returns depth in x and the groove's cross slope in y. `len` and `wide` in metres, `spread` in radians.
vec2 scratch( vec2 uv, vec2 cell, float wide, float share, float spread, float seed, out float turn ) {
  vec2 i = floor( uv / cell ), f = uv - ( i + 0.5 ) * cell; vec3 a = rnd3( i, seed ), b = rnd3( i, seed + 1.0 ); turn = ( a.y - 0.5 ) * 2.0 * spread;
  if ( a.x > share ) return vec2( 0.0 );
  float co = cos( turn ), si = sin( turn ), half_ = min( cell.x * 0.48, cell.y * 0.40 / max( abs( si ), 0.02 ) ) * ( 0.45 + 0.55 * b.x );
  f.y -= ( b.y - 0.5 ) * cell.y * 0.3 * ( 1.0 - abs( si ) ); vec2 q = vec2( co * f.x + si * f.y, co * f.y - si * f.x ); q.y += q.x * q.x * ( b.z - 0.5 ) * 0.5;
  float ends = 1.0 - smoothstep( half_ * 0.5, half_, abs( q.x ) ), w = wide * ( 0.4 + a.z ) * ( 0.35 + 0.65 * ends ), v = abs( q.y );
  float m = ( 1.0 - smoothstep( w * 0.5, w + gPx, v ) ) * min( 1.0, 2.0 * w / gPx ) * ends;
  return vec2( m, m * clamp( q.y / w, - 1.0, 1.0 ) );
}
#endif

Surf metal( vec3 P, vec3 N, vec4 data, float bias, vec3 tint ) {
  int row = int( data.z + 0.5 ) * 4; vec4 A = uPart[ row ], B = uPart[ row + 1 ], C = uPart[ row + 2 ], D = uPart[ row + 3 ];
  // A: paint colour, paint share · B: rust, streaks, grime, paint gloss · C: scratches, dents, damp, brushed · D: patch size, pits, polish, oil
  vec3 dx = dFdx( P ), dy = dFdy( P ), V = normalize( cameraPosition - P ), sunL = uSunDirW;
  gPx = clamp( sqrt( length( dx ) * length( dy ) ), 5e-5, 0.5 );
  #ifdef FLAKE_PASS
  gPx = 0.0015;
  #endif
  gLod = log2( gPx * 128.0 );
  float dist = distance( cameraPosition, P ), wear = data.y, side = 1.0 - abs( N.y ), up = max( N.y, 0.0 ); bool mirror = uMirror > 0.5;

  // Surface frame: the horizontal direction and the direction water runs
  vec3 T = abs( N.y ) > 0.92 ? vec3( 1, 0, 0 ) : normalize( cross( vec3( 0, 1, 0 ), N ) ); T = normalize( T - N * dot( T, N ) ); vec3 Bt = cross( N, T );
  vec3 an = abs( N ); vec2 uv = an.y > 0.72 ? P.xz : an.x > an.z ? P.zy : P.xy;

  // Joint, run and rub masks painted from the real position of every seam, rivet, sill and handle
  vec3 W = vec3( 0.0 );
  if ( data.w > 0.5 ) { float r = floor( data.w / 64.0 ), u = data.w - r * 64.0 - 1.0, v = P.y; if ( r > 2.5 ) { u = vOPos.y; v = 1.45 + ( an.x > an.z ? vOPos.z : vOPos.x ); } else v = vOPos.y - 0.9;
    W = textureLod( tWeather, vec2( u / 40.0, ( r + clamp( v / 2.9, 0.012, 0.988 ) ) * 0.25 ), clamp( log2( gPx * 102.0 ), 0.0, 4.0 ) ).rgb; }

  // ---- Large pattern: warped, seeded per part, drawn out downhill on upright faces
  vec3 o = fract( data.x * vec3( 7.31, 3.17, 5.73 ) ) * 4.0; float size = max( D.x * uCorrosionA.w, 0.05 );
  vec3 p = P + o, warp = textureLod( tRelief, p * 0.61 / size + 0.37, gLod - 0.7 ).xyz - 0.5, fall = vec3( 1.0, mix( 1.0, 0.52, side * B.y ), 1.0 );
  vec4 big = relief( ( p + warp * 0.42 * size ) * fall, 0.27 / size ), mid = relief( p + warp * 0.10 + 1.7, 1.55 / size );
  vec4 old = cells( p + warp * 0.3 + vec3( mid.w, relief( p.zxy + 0.6, 6.1 ).w, relief( p.yzx + 1.9, 6.1 ).w ) * 0.055, 0.41 ); float grow = big.w * 1.10 + mid.w * 0.70;

  // Water: runs under joints where the map knows them, elsewhere from noise pulled straight down
  float thin = relief( vec3( p.x, p.y * 0.025, p.z ) + 0.9, 5.1 ).w, wide = relief( vec3( p.x, p.y * 0.05, p.z ) + 2.3, 0.83 ).w;
  float run = side * sat( W.g * ( 0.90 + thin * 2.4 ) * 1.9 + smoothstep( 0.05, 0.26, thin * 0.7 + wide * 0.75 + wear * 0.10 ) * B.y * ( data.w > 0.5 ? 0.45 : 0.85 ) ) * uExposure.y * 1.5;
  float damp = C.z + W.r * 0.30 + W.g * 0.35 + run * 0.22 + up * 0.10 + wear * 0.16 + smoothstep( 1.5, 0.0, P.y ) * 0.16 * side + mid.w * 0.55 + big.w * 0.35;

  // Knocks: shallow bowls whose rims have shed their paint
  vec3 dentN = vec3( 0.0 ); float knock = 0.0;
  #if METAL_DETAIL > 0
  {
    vec2 g = uv / 0.62, i = floor( g ); vec3 r = rnd3( i, 91.0 + floor( data.x * 9.0 ) ); vec2 q = ( g - i - 0.5 - ( r.yz - 0.5 ) * 0.6 ) * 0.62; float R = 0.02 + 0.075 * r.y * r.y, l = length( q ) / R;
    if ( r.x < 0.42 * C.y * uSurfaceK.z * 2.0 && l < 1.5 ) { float bowl = exp( - l * l * 2.2 ); vec2 s = q / R * bowl * ( 0.55 + 0.5 * r.z ); vec3 e1 = an.y > 0.72 ? vec3( 1, 0, 0 ) : an.x > an.z ? vec3( 0, 0, 1 ) : vec3( 1, 0, 0 ), e2 = an.y > 0.72 ? vec3( 0, 0, 1 ) : vec3( 0, 1, 0 ); dentN = ( e1 * s.x + e2 * s.y ) * 0.9; knock = bowl * r.z; }
    vec4 sag = relief( P + 11.0, 0.42 ); dentN -= sag.xyz * 0.055 * C.y * uSurfaceK.z * 2.0;        // sheet metal is never flat
  }
  #endif

  // ---- Assemble the slowly varying part of the field
  float strain = B.x + ( wear - 0.25 ) * 0.26 + W.r * 0.24 + W.b * 0.10 + min( run, 1.0 ) * 0.10 + up * 0.10 + knock * 0.30 + ( bias - 0.5 ) * 0.42;
  Ground G; G.paint = step( 0.001, A.w ); G.at = p; G.slope = big.xyz * fall * 1.10 + mid.xyz * 0.70;
  G.base = grow + strain + 0.205 * quantile( 1.0 - clamp( uCorrosionB.z + A.w - 0.5, 0.0, 1.0 ) ) + ( 1.0 - G.paint ) * 0.25;
  G.chip = 0.45 + 1.1 * uPaintK.x; G.lift = 0.0020 * uPaintK.x * G.paint; G.crack = uPaintK.y; G.film = 0.00045; G.depth = uCorrosionA.z * 1.55; G.pit = uCorrosionB.y * D.y * 1.5; G.grain = uSurfaceK.x * 1.25;

  #ifdef FLAKE_PASS                    // how far away is the nearest broken edge, and which way? Read by PaintFlakes.js
  { Surf Q; float f0 = layers( p, G, 2 ).f, d = 0.0; vec2 g = vec2( 0.0 ); for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 0.7854; vec2 v = vec2( cos( a ), sin( a ) ); g += v * layers( p + ( T * v.x + Bt * v.y ) * 0.012, G, 2 ).f; }
    g = normalize( g + 1e-5 ); vec3 D = T * g.x + Bt * g.y;
    if ( f0 < - 0.01 ) for ( int i = 1; i <= 12; i ++ ) { float t = float( i ) * 0.0025; if ( layers( p + D * t, G, 2 ).f > 0.0 ) { d = layers( p + D * ( t + 0.008 ), G, 2 ).f > 0.0 && layers( p - D * 0.008, G, 2 ).f < 0.0 ? t : 0.0; break; } }
    Q.albedo = vec3( d, g ); return Q; }
  #endif

  // ---- Parallax: march the view ray through the relief, for surfaces within arm's reach
  float reach = 0.0;
  #if METAL_DETAIL > 1
  float ndv = max( dot( N, V ), 0.0 ); reach = mirror ? 0.0 : 1.0 - smoothstep( 1.6, 2.6, dist );
  if ( reach > 0.0 && ndv > 0.05 ) {
    float top = 0.0022 * reach, depth = 0.0058 * reach * ( 0.4 + 0.6 * uCorrosionA.z ), k = 1.0 / max( ndv, 0.22 ); vec3 a = p + V * top * k, st = - V * ( ( top + depth ) * k / 9.0 ); float y = top, dyy = ( top + depth ) / 9.0, prev = - 1.0;
    float j = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803 ); a += st * j; y -= dyy * j;
    for ( int i = 0; i < 9; i ++ ) { float h = layers( a, G, 0 ).h * reach; if ( h > y ) { float w = prev < 0.0 ? ( h - y ) / dyy : ( h - y ) / max( h - y + prev, 1e-6 ); a -= st * w; break; } prev = max( y - h, 0.0 ); a += st; y -= dyy; }
    p = a;
  }
  #endif

  int level = METAL_DETAIL > 0 && dist < 7.0 && ! mirror ? 2 : 1; Layer L = layers( p, G, level );
  #ifdef METAL_FLAKE
  L.f = min( L.f, - 0.10 ); L.fail = L.under = L.h = 0.0; L.crack *= 0.3;            // a flake is all paint, wherever it hangs
  #endif

  // ---- Relief -> normal, from the height field itself. Within reach the slope is measured exactly, by sampling to
  // either side; further off, where a feature covers a few pixels, neighbouring pixels already hold the answer.
  vec3 n = N;
  #if METAL_DETAIL > 0
  vec3 r1 = cross( dy, N ), r2 = cross( N, dx ); float det = dot( dx, r1 ), hx = dFdx( L.h ), hy = dFdy( L.h );
  #if METAL_DETAIL > 1
  if ( reach > 0.0 ) {
    float e = max( gPx * 0.85, 0.00022 ); vec2 s = vec2( layers( p + T * e, G, 2 ).h - L.h, layers( p + Bt * e, G, 2 ).h - L.h ) / e * uSurfaceK.w;
    s /= max( 1.0, length( s ) / 1.6 ); n = normalize( N - T * s.x - Bt * s.y );
  } else
  #endif
  if ( dist < 17.0 && ! mirror ) {
    vec3 s = ( hx * r1 + hy * r2 ) / ( abs( det ) > 1e-12 ? det : 1e-12 ) * uSurfaceK.w; s /= max( 1.0, length( s ) / 1.6 ); n = normalize( N - s * smoothstep( 16.0, 9.0, dist ) );
  }
  #endif
  n = normalize( n + dentN );

  // ---- Which layer is on top here
  float fail = L.fail, age = smoothstep( 0.0, 0.36, L.f ), stain = exp( min( L.f, 0.0 ) * 9.0 ) * ( 1.0 - fail );
  float rustField = L.f * 0.55 + L.fine * 0.55 + ( L.id - 0.5 ) * 0.10 + W.r * 0.2 + ( old.b - 0.47 ) * 0.30 - W.b * 0.35 * D.z - D.z * 0.16 + B.x * 0.3;
  float aa = 0.03 + gPx * 2.0, rusted = smoothstep( - aa, aa, rustField - 0.02 + 0.16 * quantile( uCorrosionA.x ) + 0.20 - uPaintK.z * 0.42 );
  float primer = fail * ( 1.0 - smoothstep( 0.012, 0.045 + 0.05 * L.id, L.f ) ) * G.paint * step( 0.35, L.id + mid.w );

  // ---- Scratches
  float sc = 0.0, shine = 0.0; vec3 scN = vec3( 0.0 );
  #if METAL_DETAIL > 0
  if ( dist < 9.0 && ! mirror ) {
    float amt = C.x * uSurfaceK.y * 2.0, rub = sat( W.b * 1.3 + wear * 0.25 ), t; vec2 s, q = uv + data.x * 3.7; vec2 acc = vec2( 0.0 );
    vec3 e1 = an.y > 0.72 ? vec3( 1, 0, 0 ) : an.x > an.z ? vec3( 0, 0, 1 ) : vec3( 1, 0, 0 ), e2 = an.y > 0.72 ? vec3( 0, 0, 1 ) : vec3( 0, 1, 0 );
    #define SCRATCH( K, DEEP ) sc = max( sc, s.x * DEEP ); acc += vec2( - sin( t ), cos( t ) ) * s.y * K;
    s = scratch( q, vec2( 0.62, 0.085 ), 0.00085, 0.44 * amt + 0.3 * rub, 0.14, 3.0, t ); SCRATCH( 0.6, 0.8 )                       // long
    s = scratch( q.yx + 0.31, vec2( 0.36, 0.36 ), 0.0016, 0.42 * amt, 1.5, 13.0, t ); t = 1.5708 - t; SCRATCH( 0.8, 1.0 )              // deep, any direction
    #if METAL_DETAIL > 1
    if ( dist < 2.6 ) { float close = smoothstep( 2.6, 1.8, dist );
      s = scratch( q + 0.17, vec2( 0.13, 0.0085 ), 0.00016, 0.30 * amt + 0.75 * rub, 0.05, 23.0, t ) * close; SCRATCH( 0.25, 0.45 )            // hairlines
      s = scratch( q + 0.53, vec2( 0.075, 0.0046 ), 0.00012, 0.12 * amt + 0.8 * rub * rub, 0.09, 33.0, t ) * close; SCRATCH( 0.2, 0.4 )   // abrasion
    }
    #endif
    scN = - ( e1 * acc.x + e2 * acc.y ); shine = sat( rub * D.z * 1.5 + 0.18 );
  }
  #endif

  // ---- Paint
  float fade = uCorrosionB.w, m1 = mid.w, sun = sat( 0.5 + big.w * 1.6 + 0.35 * up );
  vec3 paint = A.rgb * tint; float pl = luma( paint );
  paint *= 1.0 + 0.55 * m1 + 0.35 * L.fine + 0.25 * ( L.id - 0.5 ) * sat( stain + 0.25 );
  paint = mix( paint, vec3( pl ) * vec3( 1.10, 1.03, 0.92 ) + 0.018, fade * ( 0.25 + 0.55 * sun ) ); paint *= 1.0 + 0.30 * fade * ( sun - 0.4 );                 // chalked and bleached
  vec3 older = mix( vec3( luma( paint ) ), vec3( 0.23, 0.225, 0.20 ), 0.45 ) * vec3( 1.02, 1.0, 0.90 ) * ( 0.80 + 0.5 * L.fine ); paint = mix( paint, older, L.under * 0.85 );
  float drain = side * smoothstep( 0.02, 0.30, wide * 0.8 + thin * 0.55 + W.g * 0.25 ) * uExposure.y; paint *= mix( vec3( 1.0 ), vec3( 0.46, 0.41, 0.34 ), sat( drain * 1.25 ) * ( 0.4 + 0.6 * B.y ) );       // soot washed down in sheets
  vec3 wash = oxide( 0.50 + thin * 0.9 ); wash = mix( wash, vec3( luma( wash ) ) * vec3( 1.3, 0.98, 0.72 ), 0.35 ); float soak = sat( run * 1.0 + stain * 0.95 * ( 0.60 + thin * 1.8 + L.fine ) );
  paint = mix( paint, paint * vec3( 0.86, 0.60, 0.40 ), sat( soak * 1.1 ) ); paint = mix( paint, wash * 0.85, soak * soak * 0.70 );                         // rust carried down in rainwater
  float grime = sat( B.z * uExposure.z * 2.0 * ( 0.30 + 1.1 * sat( 0.45 + big.w + m1 ) ) + W.r * 0.35 * uExposure.z + wear * 0.20 * uExposure.z );
  float pr = B.w + 0.14 * fade + 0.12 * L.fine, metalness = 0.0;
  paint = mix( paint, vec3( 0.034, 0.028, 0.022 ), grime * 0.62 ); pr = mix( pr, 0.92, grime * 0.7 );
  paint = mix( paint, vec3( 0.022, 0.014, 0.010 ), L.crack * 0.88 );
  paint *= 1.0 - 0.60 * exp( - abs( L.f ) * 55.0 ) * ( 1.0 - fail );                                                                                        // dirt drawn along every broken edge
  if ( sc > 0.0 ) { paint = mix( paint, paint * 1.45 + 0.05, min( sc, 0.6 ) * 1.1 ); }                                                                         // a light scratch only bruises the paint

  // ---- Metal and rust
  float var = uCorrosionA.y, ox = uCorrosionB.x, speck = METAL_DETAIL > 0 ? cells( P, 17.0 ).a - 0.5 : 0.0, blot = old.b - 0.47;
  float tone = 0.375 + ( mid.w * 0.85 + L.fine * 0.95 + speck * 0.9 + blot * 0.55 + thin * 0.35 ) * ( 0.35 + 1.05 * var ) + ( ox - 0.5 ) * 0.5 + run * 0.10 + ( 1.0 - age ) * 0.12 - age * 0.16 - L.pit * 0.20 + ( L.scale - 0.5 ) * 0.13 + ( bias - 0.5 ) * 0.2;
  vec3 rust = oxide( tone ) * uRustTint; rust = mix( rust, vec3( luma( rust ) ) * vec3( 1.31, 0.99, 0.66 ), 0.73 );
  float dead = smoothstep( 0.06, 0.30, big.w * 0.6 - mid.w * 0.5 + blot * 0.8 + L.fine * 0.42 + age * 0.12 + W.r * 0.12 ); rust *= mix( vec3( 1.0 ), vec3( 0.34, 0.33, 0.36 ), dead * ( 0.35 + 0.65 * var ) );      // dense, nearly black magnetite
  float rr = 0.94 + 0.10 * speck - 0.16 * dead - 0.08 * ( 1.0 - L.scale );
  vec3 steel = mix( vec3( 0.105, 0.098, 0.092 ), vec3( 0.30, 0.285, 0.265 ), sat( 0.35 + L.fine * 1.4 + W.b * D.z * 0.6 + D.z * 0.3 ) ); steel = mix( steel, steel * vec3( 0.72, 0.50, 0.36 ), sat( 0.55 + mid.w * 2.0 - D.z ) );
  float sr = clamp( 0.52 + 0.35 * L.fine + 0.25 * m1 - 0.12 * D.z, 0.24, 0.8 );
  vec3 raw = mix( steel, rust, rusted ); float rawR = mix( sr, rr, rusted ), rawM = mix( 0.88, 0.04, rusted );
  raw = mix( raw, vec3( 0.150, 0.050, 0.032 ) * ( 1.0 + L.fine ), primer * 0.75 ); rawR = mix( rawR, 0.85, primer ); rawM *= 1.0 - primer;                    // red-oxide primer shows as a thin band
  raw *= 1.0 - 0.62 * exp( - max( L.f, 0.0 ) * 34.0 ) * G.paint;                                                                                         // shadow and dirt under the lifted lip
  float crust = smoothstep( 0.62, 0.86, old.b + L.fine * 0.7 + run * 0.18 - 0.1 ) * run * 0.55 * ( 1.0 - L.pit ); raw = mix( raw, vec3( 0.36, 0.33, 0.27 ), crust ); paint = mix( paint, vec3( 0.44, 0.41, 0.34 ), crust * 0.6 ); rawR = mix( rawR, 0.97, crust );   // mineral bloom left by drying water
  raw = mix( raw, vec3( 0.026, 0.021, 0.017 ), min( grime * ( 0.22 + 0.42 * smoothstep( 0.5, 1.0, B.z ) + 0.30 * L.pit + 0.25 * wear ), 0.92 ) ); rawM *= 1.0 - 0.6 * grime;

  Surf S; S.albedo = mix( paint, raw, fail ); S.rough = mix( pr, rawR, fail ); metalness = rawM * fail;
  // A deep scratch cuts through to steel. Out in the weather it has rusted over; where hands and boots still rub it is bright.
  if ( sc > 0.0 ) { float cut = smoothstep( 0.42, 0.62, sc ), bright = cut * shine; S.albedo = mix( S.albedo, mix( rust * 0.8, steel * 1.5, shine ), cut * 0.85 ); S.rough = mix( S.rough, mix( 0.85, 0.30, shine ), cut ); metalness = mix( metalness, 0.95 * shine, cut ); n = normalize( n + scN * ( 0.35 + 0.65 * ( 1.0 - fail ) ) ); }
  float polish = W.b * D.z * smoothstep( 0.35, 0.75, W.b + L.fine + mid.w * 0.8 ) * fail; S.albedo = mix( S.albedo, steel, polish * 0.8 ); S.rough = mix( S.rough, 0.36, polish * 0.8 ); metalness = mix( metalness, 0.92, polish * 0.8 );

  // Dry dust settles on ledges
  float dust = up * smoothstep( 0.25, 0.75, up ) * sat( 0.45 + big.w + L.fine ) * uExposure.z; S.albedo = mix( S.albedo, vec3( 0.115, 0.092, 0.068 ), dust * 0.62 ); S.rough = mix( S.rough, 0.96, dust * 0.7 ); metalness *= 1.0 - dust * 0.7;

  // ---- Water. It darkens the pores, fills the hollows and lies smooth over them, so it shines where the metal cannot.
  float wetK = uExposure.x, soakW = smoothstep( 0.0, 0.30, damp * ( 0.55 + 0.9 * uExposure.w ) - 0.62 + wetK * 0.95 ) * smoothstep( 0.0, 0.08, wetK );
  float hollow = sat( 0.5 - L.h * 260.0 * ( 1.0 - 0.7 * fail ) + L.pit * 0.4 ), film = soakW * smoothstep( 0.62, 0.20, 1.0 - soakW * 0.75 - hollow * 0.32 - thin * 1.1 * side + ( 1.0 - fail ) * 0.10 );
  #if METAL_DETAIL > 1
  float bead = smoothstep( 0.30, 0.16, pits( vec3( p.x, p.y * 0.55, p.z ), 11.0 ) ) * soakW * ( 1.0 - fail ) * ( 1.0 - film ) * smoothstep( 2.6, 1.8, dist );
  #else
  const float bead = 0.0;
  #endif
  S.albedo = mix( S.albedo, S.albedo * S.albedo * 0.6 + S.albedo * vec3( 0.46, 0.41, 0.38 ), soakW * mix( 0.35, 0.95, fail ) );
  S.rough = mix( S.rough, S.rough * 0.62, soakW * 0.6 ); S.rough = mix( S.rough, 0.17 + 0.16 * sat( 0.5 + L.fine * 2.0 ), film ); S.rough = mix( S.rough, 0.10, bead * 0.8 );
  n = normalize( mix( n, N + dentN * 0.5, film * 0.62 ) ); metalness *= 1.0 - film * 0.5;
  // Old oil on running gear: black, smooth, patchy
  float oil = D.w * smoothstep( 0.02, 0.20, big.w * 0.7 + mid.w * 0.8 - 0.02 + wear * 0.05 ); S.albedo = mix( S.albedo, vec3( 0.012, 0.010, 0.008 ), oil * 0.8 ); S.rough = mix( S.rough, 0.30 + 0.25 * sat( 0.5 + L.fine * 2.0 ), oil * 0.75 ); metalness *= 1.0 - oil;

  // Roughness control, plus the relief this pixel is too small to show
  S.rough = clamp( S.rough * mix( 0.45, 1.10, uPaintK.w ) + 0.10 * uSurfaceK.w * sat( gPx * 120.0 ) * fail, 0.06, 1.0 ); S.metal = sat( metalness );
  S.ao = 1.0 - fail * ( 0.34 * L.pit + 0.18 * ( 1.0 - L.scale ) ) * sat( uCorrosionA.z * 1.4 ) - 0.5 * L.crack * ( 1.0 - fail ) - 0.30 * exp( - max( L.f, 0.0 ) * 40.0 ) * fail * G.paint;
  S.ao = max( S.ao, 0.25 );
  S.N = n; S.glow = vec3( 0.0 ); S.wet = film;
  gAniso = vec4( abs( N.y ) > 0.92 ? T : Bt, sat( C.w * S.metal * ( 1.0 - film ) + 0.35 * polish ) );

  // ---- Relief casts its own shadows: a short march towards the sun
  #if METAL_DETAIL > 1
  if ( reach > 0.0 ) {
    float ndl = dot( N, sunL );
    if ( ndl > 0.02 ) { float sh = 0.0, h0 = L.h + 0.00012; for ( int i = 1; i <= 5; i ++ ) { float t = 0.0007 * float( i * i ) * ( 0.75 + 0.5 * fract( ign( gl_FragCoord.xy + 3.0 ) + uFrame * 0.75488 ) ); vec3 q = p + ( sunL - N * ndl ) * t; sh = max( sh, ( layers( q, G, 0 ).h - h0 - t * ndl ) / ( 0.00025 + t * 0.10 ) ); } gMicro = 1.0 - sat( sh ) * reach * 0.92; }
  }
  #endif
  return S;
}
