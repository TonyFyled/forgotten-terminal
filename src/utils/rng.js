// Deterministic random streams, so adding props in one subsystem never reshuffles another.
export function makeRng( seed ) {
  let a = ( seed * 2654435761 ) >>> 0;
  const r = () => {
    a = ( a + 0x6D2B79F5 ) | 0;
    let t = Math.imul( a ^ ( a >>> 15 ), 1 | a );
    t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
    return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;
  };
  r.range = ( lo, hi ) => lo + ( hi - lo ) * r();
  r.sign = () => ( r() < 0.5 ? - 1 : 1 );
  r.int = ( lo, hi ) => Math.floor( r.range( lo, hi + 1 ) );
  r.pick = arr => arr[ Math.floor( r() * arr.length ) ];
  r.chance = p => r() < p;
  return r;
}

export const clamp = ( x, a = 0, b = 1 ) => Math.min( b, Math.max( a, x ) );
export const lerp = ( a, b, t ) => a + ( b - a ) * t;
export const smoothstep = ( a, b, x ) => { const t = clamp( ( x - a ) / ( b - a ) ); return t * t * ( 3 - 2 * t ); };

// Cheap value noise for placing things on the CPU.
const hash2 = ( x, y ) => { let h = Math.imul( x | 0, 374761393 ) + Math.imul( y | 0, 668265263 ); h = Math.imul( h ^ ( h >>> 13 ), 1274126177 ); return ( ( h ^ ( h >>> 16 ) ) >>> 0 ) / 4294967296; };
export function vnoise( x, y ) {
  const ix = Math.floor( x ), iy = Math.floor( y ), fx = x - ix, fy = y - iy;
  const ux = fx * fx * ( 3 - 2 * fx ), uy = fy * fy * ( 3 - 2 * fy );
  return lerp( lerp( hash2( ix, iy ), hash2( ix + 1, iy ), ux ), lerp( hash2( ix, iy + 1 ), hash2( ix + 1, iy + 1 ), ux ), uy );
}
export const fbm = ( x, y, o = 4 ) => { let s = 0, a = 0.5, n = 0; for ( let i = 0; i < o; i ++ ) { s += a * vnoise( x, y ); n += a; x = x * 2.03 + 17.1; y = y * 2.01 + 9.7; a *= 0.5; } return s / n; };
