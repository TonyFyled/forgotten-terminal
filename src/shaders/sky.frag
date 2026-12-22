// Hazy sky outside the glass; also the source of all skylight gathered by the probes.
varying vec3 vDir;
uniform vec3 uSunDirW, uSunTint, uZenith, uHorizon;
uniform float uSkyGain, uCloud;
uniform highp sampler3D tNoise;
float luminance_( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
void main() {
  vec3 d = normalize( vDir );
  float h = max( d.y, 0.0 ), m = max( dot( d, uSunDirW ), 0.0 );
  vec3 c = mix( uHorizon, uZenith, 1.0 - exp( - h * 2.6 ) );
  vec2 p = d.xz / ( h + 0.22 );
  float n = texture( tNoise, vec3( p * 0.11, 0.2 ) ).r * 0.6 + texture( tNoise, vec3( p * 0.31, 0.6 ) ).g * 0.4;
  float cl = smoothstep( 0.44, 0.66, n ) * uCloud;
  c = mix( c, vec3( luminance_( uHorizon ) ) * mix( vec3( 1.0 ), uSunTint, 0.35 ) * 1.12, cl * 0.7 );
  c += uSunTint * ( pow( m, 6.0 ) * 0.22 + pow( m, 48.0 ) * 0.9 + pow( m, 900.0 ) * 9.0 );
  c = mix( c, uHorizon * vec3( 0.32, 0.30, 0.26 ), smoothstep( 0.0, - 0.12, d.y ) );
  c *= mix( 0.66, 1.0, smoothstep( 0.03, 0.34, d.y ) );                    // ground mist takes the glare off the horizon
  gl_FragColor = vec4( c * uSkyGain, 1.0 );
}
