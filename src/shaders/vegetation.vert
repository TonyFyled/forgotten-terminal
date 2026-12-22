// Wind: a slow travelling gust bends the whole plant, a fast flutter shakes individual leaves.
// aData.w is flexibility (0 at the root, 1 at the tip); applied in <begin_vertex>.
uniform vec2 uWindDir;
uniform float uWindStrength;
vec3 windOffset( vec3 world, float flex, float seed ) {
  float gust = sin( dot( world.xz, uWindDir ) * 0.35 - uTimeV * 1.1 ) * 0.5 + sin( dot( world.xz, uWindDir ) * 0.13 - uTimeV * 0.43 + 1.7 ) * 0.5;
  float flutter = sin( uTimeV * ( 3.1 + seed * 2.7 ) + seed * 40.0 );
  vec3 d = vec3( uWindDir.x, 0.0, uWindDir.y );
  vec3 side = vec3( - uWindDir.y, 0.35, uWindDir.x );
  return ( d * ( 0.55 + gust ) * 0.06 + side * flutter * 0.012 ) * flex * flex * uWindStrength;
}
