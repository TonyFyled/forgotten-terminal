// Single-scattering raymarch through dusty air. Each step asks the sun's shadow map whether that
// point is lit, so shafts exist only where the roof really lets light through, and they move,
// stretch and disappear with the sun. Ambient in-scatter comes from the baked light-probe grid.
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform highp sampler2DShadow tShadow;
uniform highp sampler3D tNoise;
uniform highp sampler3D tProbes;
uniform mat4 uInvViewProj, uShadowMatrix;
uniform vec3 uCam, uSunDirW, uSunCol, uShaftCol, uHazeTint, uProbesMin, uProbesMax, uProbesRes, uSkyGlow;
uniform float uSunDensity, uShaft, uShaftLen, uG, uFog, uHaze, uAmbient, uTime, uFrame, uHasProbes, uHasShadow, uShadowStrength;
uniform int uSteps;

float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float henyey( float c, float g ) { float g2 = g * g; return ( 1.0 - g2 ) / ( 12.5663706 * pow( 1.0 + g2 - 2.0 * g * c, 1.5 ) ); }

vec3 ambientAt( vec3 p ) {
  if ( uHasProbes < 0.5 ) return uSkyGlow * 0.25;
  vec3 uvw = clamp( ( p - uProbesMin ) / ( uProbesMax - uProbesMin ), 0.5 / uProbesRes, 1.0 - 0.5 / uProbesRes );
  float z = ( uvw.z * uProbesRes.z + 1.0 ) / ( 7.0 * ( uProbesRes.z + 2.0 ) );
  return max( texture( tProbes, vec3( uvw.xy, z ) ).rgb * 0.282095, 0.0 );     // band 0 = mean radiance
}

void main() {
  vec2 full = vec2( textureSize( tDepth, 0 ) );
  float depth = texture2D( tDepth, ( floor( vUv * full + 0.25 ) + 0.5 ) / full ).r;
  vec4 h = uInvViewProj * vec4( vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0 );
  vec3 ray = h.xyz / h.w - uCam;
  float dist = length( ray ); ray /= dist; dist = min( dist, 210.0 );

  // Leave the building only through the open end
  vec3 bmin = vec3( - 22.6, - 1.2, - 81.0 ), bmax = vec3( 22.6, 27.4, 81.0 );
  vec3 t1 = ( mix( bmin, bmax, step( 0.0, ray ) ) - uCam ) / ( abs( ray ) + 1e-5 ) * sign( ray + 1e-9 );
  t1 = abs( t1 );
  float side = min( t1.x, t1.y );
  if ( side < t1.z || ray.z > 0.0 ) dist = min( dist, min( side, t1.z ) + 0.5 );

  float c = dot( ray, uSunDirW );
  float phase = mix( henyey( c, uG ), henyey( c, - 0.25 ), 0.22 );
  float jitter = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803399 );
  vec3 scatter = vec3( 0.0 ); float T = 1.0, prev = 0.0;
  float N = float( uSteps );
  for ( int i = 0; i < uSteps; i ++ ) {
    float a = ( float( i ) + 1.0 ) / N, t = dist * pow( a, 1.55 ), dt = t - prev;
    vec3 p = uCam + ray * ( prev + dt * jitter ); prev = t;
    float outside = step( p.z, - 81.0 );
    float swirl = texture( tNoise, p * vec3( 0.021, 0.034, 0.021 ) + vec3( uTime * 0.0022, - uTime * 0.0012, uTime * 0.0016 ) ).r;
    float puff = texture( tNoise, p * 0.085 + vec3( - uTime * 0.004, uTime * 0.002, 0.0 ) ).g;
    float dens = ( 0.38 + 1.25 * swirl * swirl * 1.6 ) * ( 0.75 + 0.5 * puff ) * mix( 1.25, 0.72, clamp( p.y / 24.0, 0.0, 1.0 ) );
    float ext = uFog * dens * ( 1.0 + outside * 0.5 ), dust = uSunDensity * dens * ( 1.0 - outside * 0.75 );
    float lit = 1.0;
    if ( uHasShadow > 0.5 && outside < 0.5 ) { vec4 s = uShadowMatrix * vec4( p, 1.0 ); lit = texture( tShadow, vec3( s.xy, s.z - 0.0004 ) ); lit = mix( 1.0, lit, uShadowStrength ); }
    // Beams lose strength with the dusty path travelled since the roof
    float roof = 11.2 + 15.6 * sqrt( max( 0.0, 1.0 - p.x * p.x / 306.0 ) );
    float path = max( roof - p.y, 0.0 ) / max( uSunDirW.y, 0.12 );
    lit *= exp( - path / uShaftLen );
    vec3 L = uSunCol * uShaftCol * ( lit * phase * uShaft * dust );
    L += ( outside > 0.5 ? uSkyGlow * 0.8 : ambientAt( p ) ) * uHazeTint * ( uHaze * uAmbient * ext );
    float tr = exp( - ( ext + dust * 0.30 ) * dt );
    scatter += T * L * dt * ( tr + 1.0 ) * 0.5; T *= tr;
    if ( T < 0.01 ) break;
  }
  gl_FragColor = vec4( scatter, T );
}
