import { Data3DTexture, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three';
import { makeRng } from '../utils/rng.js';

const LAYERS = 16, SIZE = 1024;

async function layerPixels( url, ctx ) {
  const blob = await ( await fetch( url ) ).blob();
  const bmp = await createImageBitmap( blob, { colorSpaceConversion: 'none' } );
  ctx.drawImage( bmp, 0, 0 ); bmp.close();
  return ctx.getImageData( 0, 0, SIZE, SIZE ).data;
}

// Packs the photo-scanned layers into two array textures, so every surface shader can blend any
// combination of materials with only two samplers bound.
export async function loadAtlas( renderer, onProgress = () => {} ) {
  const make = async ( suffix, colorSpace ) => {
    const canvas = new OffscreenCanvas( SIZE, SIZE ), ctx = canvas.getContext( '2d', { willReadFrequently: true } );
    const data = new Uint8Array( SIZE * SIZE * 4 * LAYERS );
    for ( let i = 0; i < LAYERS; i ++ ) {
      data.set( await layerPixels( `${ import.meta.env.BASE_URL }textures/${ String( i ).padStart( 2, '0' ) }_${ suffix }.jpg`, ctx ), i * SIZE * SIZE * 4 );
      onProgress();
    }
    const t = new DataArrayTexture( data, SIZE, SIZE, LAYERS );
    t.format = RGBAFormat; t.type = UnsignedByteType; t.colorSpace = colorSpace;
    t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
    t.anisotropy = Math.min( 4, renderer.capabilities.getMaxAnisotropy() ); t.generateMipmaps = true;
    t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; };      // free the 64 MB CPU copy once it is on the GPU
    t.needsUpdate = true; renderer.initTexture( t );
    return t;
  };
  const [ albedo, normal ] = await Promise.all( [ make( 'a', SRGBColorSpace ), make( 'n', NoColorSpace ) ] );
  return { albedo, normal };
}

// 64³ tiling noise volume shared by all GLSL: r low fbm, g fine fbm, b cellular, a ridged.
export function makeNoise3D() {
  const S = 64, rnd = makeRng( 77 ), perm = new Uint8Array( 512 ), grad = [];
  for ( let i = 0; i < 256; i ++ ) perm[ i ] = i;
  for ( let i = 255; i > 0; i -- ) { const j = Math.floor( rnd() * ( i + 1 ) ); [ perm[ i ], perm[ j ] ] = [ perm[ j ], perm[ i ] ]; }
  for ( let i = 0; i < 256; i ++ ) { perm[ i + 256 ] = perm[ i ]; const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt( 1 - z * z ); grad.push( r * Math.cos( a ), r * Math.sin( a ), z ); }
  const perlin = ( x, y, z, P, o ) => {
    const X = Math.floor( x ), Y = Math.floor( y ), Z = Math.floor( z ), fx = x - X, fy = y - Y, fz = z - Z;
    const u = fx * fx * fx * ( fx * ( fx * 6 - 15 ) + 10 ), v = fy * fy * fy * ( fy * ( fy * 6 - 15 ) + 10 ), w = fz * fz * fz * ( fz * ( fz * 6 - 15 ) + 10 );
    const g = ( i, j, k ) => { const h = perm[ perm[ perm[ ( ( X + i ) % P ) + o ] + ( Y + j ) % P ] + ( Z + k ) % P ] * 3; return grad[ h ] * ( fx - i ) + grad[ h + 1 ] * ( fy - j ) + grad[ h + 2 ] * ( fz - k ); };
    const L = ( a, b, t ) => a + ( b - a ) * t;
    return L( L( L( g( 0, 0, 0 ), g( 1, 0, 0 ), u ), L( g( 0, 1, 0 ), g( 1, 1, 0 ), u ), v ), L( L( g( 0, 0, 1 ), g( 1, 0, 1 ), u ), L( g( 0, 1, 1 ), g( 1, 1, 1 ), u ), v ), w );
  };
  const C = 8, cells = new Float32Array( C * C * C * 3 ).map( () => rnd() );
  const N = S * S * S, ch = [ new Float32Array( N ), new Float32Array( N ), new Float32Array( N ), new Float32Array( N ) ];
  for ( let z = 0, i = 0; z < S; z ++ ) for ( let y = 0; y < S; y ++ ) for ( let x = 0; x < S; x ++, i ++ ) {
    const px = x / S, py = y / S, pz = z / S, n = ( f, o ) => perlin( px * f, py * f, pz * f, f, o );
    const n16 = n( 16, 3 );
    ch[ 0 ][ i ] = n( 4, 1 ) + n( 8, 2 ) * 0.5 + n16 * 0.25;
    ch[ 1 ][ i ] = n( 8, 5 ) + n16 * 0.6 + n( 32, 4 ) * 0.42;
    ch[ 3 ][ i ] = 1 - Math.abs( n( 4, 9 ) + n16 * 0.22 ) * 2.4;
    const cx = Math.floor( px * C ), cy = Math.floor( py * C ), cz = Math.floor( pz * C ); let best = 9;
    for ( let k = - 1; k < 2; k ++ ) for ( let j = - 1; j < 2; j ++ ) for ( let h = - 1; h < 2; h ++ ) {
      const q = ( ( ( cz + k + C ) % C ) * C * C + ( ( cy + j + C ) % C ) * C + ( cx + h + C ) % C ) * 3;
      const dx = cx + h + cells[ q ] - px * C, dy = cy + j + cells[ q + 1 ] - py * C, dz = cz + k + cells[ q + 2 ] - pz * C;
      best = Math.min( best, dx * dx + dy * dy + dz * dz );
    }
    ch[ 2 ][ i ] = 1 - Math.sqrt( best );
  }
  const data = new Uint8Array( N * 4 );
  ch.forEach( ( c, k ) => {
    let m = 0, s = 0; for ( const v of c ) m += v; m /= N; for ( const v of c ) s += ( v - m ) ** 2; s = Math.sqrt( s / N );
    for ( let i = 0; i < N; i ++ ) data[ i * 4 + k ] = Math.max( 0, Math.min( 255, 255 * ( k === 3 ? c[ i ] : 0.5 + ( c[ i ] - m ) / s * 0.17 ) ) );
  } );
  const t = new Data3DTexture( data, S, S, S );
  t.format = RGBAFormat; t.type = UnsignedByteType; t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.needsUpdate = true;
  return t;
}
