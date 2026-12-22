// Injected after <project_vertex> in every PBR surface material.
{
  vec4 wp = vec4( transformed, 1.0 );
  vec3 wn = objectNormal;
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
    wn = mat3( instanceMatrix ) * wn;
  #endif
  vOPos = position;
  vWPos = ( modelMatrix * wp ).xyz;
  vWNrm = normalize( mat3( modelMatrix ) * wn );
  vData = aData;
  vTint = aTint.rgb * 2.0;
  vBias = aTint.a;
  #ifdef USE_INSTANCING
    vData.x = fract( vData.x + dot( instanceMatrix[ 3 ].xyz, vec3( 0.137, 0.071, 0.193 ) ) );
    vBias = clamp( vBias + ( fract( sin( dot( instanceMatrix[ 3 ].xz, vec2( 12.99, 78.23 ) ) ) * 4375.85 ) - 0.5 ) * 0.5, 0.0, 1.0 );
  #endif
}
