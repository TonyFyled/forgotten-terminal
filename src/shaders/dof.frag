// Lens blur: golden-angle disc gather. The disc scales with image height, so an exported still
// has the same depth of field as the live view.
varying vec2 vUv;
uniform sampler2D tDiffuse; uniform highp sampler2D tDepth; uniform mat4 uProjInv; uniform vec2 uTexel; uniform float uFocus, uAperture, uFrame;
float lin( vec2 uv ) { float d = texture2D( tDepth, uv ).r; vec4 p = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return - p.z / p.w; }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  float R = 14.0 / 900.0 / uTexel.y, gain = uAperture * 26.0 / 900.0 / uTexel.y;
  float z = lin( vUv ), c = clamp( gain * abs( z - uFocus ) / z, 0.0, R );
  vec3 s = texture2D( tDiffuse, vUv ).rgb; float w = 1.0; const float N = 80.0;
  float spin = ign( gl_FragCoord.xy ) * 6.2831853, soft = R / sqrt( N ) * 1.4;
  for ( float i = 1.0; i < N; i ++ ) {
    float r = sqrt( i / N ), a = i * 2.39996323 + spin; vec2 uv = vUv + vec2( cos( a ), sin( a ) ) * r * R * uTexel;
    float zz = lin( uv ), cc = clamp( gain * abs( zz - uFocus ) / zz, 0.0, R ); if ( zz > z ) cc = min( cc, c * 2.0 );      // background never bleeds over a sharp foreground
    float k = smoothstep( r * R - soft, r * R + soft, cc ); vec3 t = min( texture2D( tDiffuse, uv ).rgb, vec3( 12.0 ) );
    k *= 1.0 + dot( t, vec3( 0.10 ) ); s += t * k; w += k;
  }
  gl_FragColor = vec4( s / w, 1.0 );
}
