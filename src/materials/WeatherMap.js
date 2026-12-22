import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { makeRng } from '../utils/rng.js';

// Corrosion around real joints. Every seam, rivet, sill and handle paints itself here while the geometry is being
// built, so rust gathers exactly where the ironwork gives it a foothold and water runs down from there.
//   red    joints, rivets, crevices      green  run-off below them, straight down       blue  rubbed and handled
// Four strips, 40 m long and 2.9 m high: driving carriage, two coaches, and one face of a column (laid on its side).
export const STRIP = { cab: 0, coachA: 1, coachB: 2, column: 3 };
const W = 4096, H = 1024, U = W / 40, V = H / 4 / 2.9;

class Strip {
  constructor( ctx, row, seed, side ) { this.c = ctx; this.row = row; this.r = makeRng( seed ); this.side = side; }
  px( u, v ) { return [ u * U, ( this.row + 0 ) * H / 4 + v * V ]; }
  // Soft spot, radii in metres
  spot( ch, u, v, ru, rv, k ) {
    const c = this.c, [ x, y ] = this.px( u, v ), a = ru * U, b = rv * V; c.save(); c.beginPath(); c.rect( 0, this.row * H / 4, W, H / 4 ); c.clip(); c.translate( x, y ); c.scale( a, b );
    const g = c.createRadialGradient( 0, 0, 0, 0, 0, 1 ), col = [ '255,0,0', '0,255,0', '0,0,255' ][ ch ]; g.addColorStop( 0, `rgba(${ col },${ k })` ); g.addColorStop( 0.45, `rgba(${ col },${ k * 0.55 })` ); g.addColorStop( 1, `rgba(${ col },0)` );
    c.fillStyle = g; c.fillRect( - 1, - 1, 2, 2 ); c.restore();
  }
  line( ch, u0, v0, u1, v1, width, k ) { const n = Math.max( 1, Math.ceil( Math.hypot( u1 - u0, v1 - v0 ) / ( width * 0.8 ) ) ); for ( let i = 0; i <= n; i ++ ) { const t = i / n; this.spot( ch, u0 + ( u1 - u0 ) * t, v0 + ( v1 - v0 ) * t, width, width, k * this.r.range( 0.45, 1 ) ); } }
  // Rainwater leaving a joint: several threads that wander slightly, thin out and stop at different heights
  run( u, v, len, width, k ) {
    const c = this.c, r = this.r; c.save(); c.beginPath(); c.rect( 0, this.row * H / 4, W, H / 4 ); c.clip();
    for ( let i = 0, n = r.int( 1, 3 ); i < n; i ++ ) {
      let x = u + r.range( - 0.5, 0.5 ) * width, y = v; const L = len * r.range( 0.35, 1 ), w0 = width * r.range( 0.25, 0.6 ), st = 14, dir = this.side ? [ - 1, 0 ] : [ 0, - 1 ];
      for ( let j = 0; j < st; j ++ ) {
        const t = j / st, d = L / st, nx = x + dir[ 0 ] * d + ( this.side ? 0 : r.range( - 1, 1 ) * 0.0035 ), ny = y + dir[ 1 ] * d + ( this.side ? r.range( - 1, 1 ) * 0.0035 : 0 ), [ a, b ] = this.px( x, y ), [ e, f ] = this.px( nx, ny );
        c.strokeStyle = `rgba(0,255,0,${ k * ( 1 - t ) ** 0.8 * r.range( 0.7, 1 ) })`; c.lineWidth = Math.max( 0.8, w0 * U * ( 1 - 0.55 * t ) ); c.lineCap = 'butt'; c.beginPath(); c.moveTo( a, b ); c.lineTo( e, f ); c.stroke(); x = nx; y = ny;
      }
    }
    c.restore();
  }
  rivet( u, v, r = 0.012, drip = 0.35 ) { this.spot( 0, u, v, r * 4.2, r * 4.2, 0.85 ); if ( this.r.chance( drip ) ) this.run( u, v, this.r.range( 0.06, 0.38 ), r * 2.4, this.r.range( 0.35, 0.85 ) ); }
}

const canvas = document.createElement( 'canvas' ); canvas.width = W; canvas.height = H;
const ctx = canvas.getContext( '2d' ); ctx.fillStyle = '#000'; ctx.fillRect( 0, 0, W, H ); ctx.globalCompositeOperation = 'lighter';
const strips = {};
export const weatherStrip = name => strips[ name ] ??= new Strip( ctx, STRIP[ name ], 400 + STRIP[ name ], name === 'column' );

export function weatherTexture( renderer ) {
  const t = new CanvasTexture( canvas ); t.colorSpace = NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  renderer.initTexture( t ); t.onUpdate = null; return t;
}
