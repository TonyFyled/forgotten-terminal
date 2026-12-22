import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _n = new Vector3();

/**
 * Accumulates custom geometry into one buffer.
 *
 * Every vertex carries, besides position and normal:
 *   aData  (seed, edge/wear, layer or metal part, misc)  – read by the GLSL surface shaders
 *   aTint  rgb albedo multiplier, a: how badly the object has weathered (0.5 = average)
 */
export class GeoBuilder {

  constructor( part = 0 ) {
    this.part = part; this.bias = 0.5;
    this.p = []; this.n = []; this.d = []; this.t = []; this.i = [];
    this.m = new Matrix4(); this.stack = []; this.identity = true;
    this.data = [ 0.5, 0, part, 0 ]; this.tintv = [ 1, 1, 1 ];
  }

  set( seed, edge = 0, z = this.part, w = 0 ) { this.data = [ seed, edge, z, w ]; return this; }
  tint( r, g, b ) { this.tintv = [ r, g, b ]; return this; }
  get vertexCount() { return this.p.length / 3; }
  get triangles() { return this.i.length / 3; }

  push( m ) { this.stack.push( this.m.clone(), this.identity ); this.m.multiply( m ); this.identity = false; return this; }
  pop() { this.identity = this.stack.pop(); this.m.copy( this.stack.pop() ); return this; }
  at( x, y, z, ry = 0, rx = 0, rz = 0, s = 1 ) {
    const m = new Matrix4().makeTranslation( x, y, z );
    if ( ry ) m.multiply( new Matrix4().makeRotationY( ry ) );
    if ( rx ) m.multiply( new Matrix4().makeRotationX( rx ) );
    if ( rz ) m.multiply( new Matrix4().makeRotationZ( rz ) );
    if ( s !== 1 ) m.multiply( new Matrix4().makeScale( s, s, s ) );
    return this.push( m );
  }

  v( x, y, z, nx, ny, nz, edge = this.data[ 1 ] ) {
    if ( ! this.identity ) {
      _a.set( x, y, z ).applyMatrix4( this.m ); x = _a.x; y = _a.y; z = _a.z;
      _n.set( nx, ny, nz ).transformDirection( this.m ); nx = _n.x; ny = _n.y; nz = _n.z;
    }
    this.p.push( x, y, z ); this.n.push( nx, ny, nz );
    this.d.push( this.data[ 0 ], edge, this.data[ 2 ], this.data[ 3 ] );
    this.t.push( this.tintv[ 0 ], this.tintv[ 1 ], this.tintv[ 2 ], this.bias );
    return this.p.length / 3 - 1;
  }

  tri( a, b, c ) { this.i.push( a, b, c ); }

  // Flat quad from four [x,y,z] corners, counter-clockwise from the outside.
  quad( a, b, c, d, edges ) {
    _a.set( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], b[ 2 ] - a[ 2 ] ); _b.set( d[ 0 ] - a[ 0 ], d[ 1 ] - a[ 1 ], d[ 2 ] - a[ 2 ] );
    _c.crossVectors( _a, _b );
    if ( _c.lengthSq() < 1e-14 ) { _a.set( c[ 0 ] - a[ 0 ], c[ 1 ] - a[ 1 ], c[ 2 ] - a[ 2 ] ); _c.crossVectors( _a, _b ); }
    _c.normalize();
    const x = _c.x, y = _c.y, z = _c.z, e = edges || [ this.data[ 1 ], this.data[ 1 ], this.data[ 1 ], this.data[ 1 ] ];
    const i0 = this.v( ...a, x, y, z, e[ 0 ] ), i1 = this.v( ...b, x, y, z, e[ 1 ] ), i2 = this.v( ...c, x, y, z, e[ 2 ] ), i3 = this.v( ...d, x, y, z, e[ 3 ] );
    this.i.push( i0, i1, i2, i0, i2, i3 );
  }

  box( cx, cy, cz, sx, sy, sz ) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.quad( [ x0, y0, z1 ], [ x1, y0, z1 ], [ x1, y1, z1 ], [ x0, y1, z1 ] );
    this.quad( [ x1, y0, z0 ], [ x0, y0, z0 ], [ x0, y1, z0 ], [ x1, y1, z0 ] );
    this.quad( [ x1, y0, z1 ], [ x1, y0, z0 ], [ x1, y1, z0 ], [ x1, y1, z1 ] );
    this.quad( [ x0, y0, z0 ], [ x0, y0, z1 ], [ x0, y1, z1 ], [ x0, y1, z0 ] );
    this.quad( [ x0, y1, z1 ], [ x1, y1, z1 ], [ x1, y1, z0 ], [ x0, y1, z0 ] );
    this.quad( [ x0, y0, z0 ], [ x1, y0, z0 ], [ x1, y0, z1 ], [ x0, y0, z1 ] );
    return this;
  }

  // Box with chamfered edges – edges catch the light, which is most of what stops geometry looking synthetic.
  cbox( cx, cy, cz, sx, sy, sz, b = 0.015 ) {
    b = Math.min( b, sx * 0.45, sy * 0.45, sz * 0.45 );
    const h = [ sx / 2, sy / 2, sz / 2 ], c = [ cx, cy, cz ], E = 0.6;
    const pt = ( s, k ) => { const o = [ 0, 0, 0 ]; for ( let a = 0; a < 3; a ++ ) o[ a ] = c[ a ] + s[ a ] * ( a === k ? h[ a ] : h[ a ] - b ); return o; };
    const base = this.data[ 1 ];
    for ( let k = 0; k < 3; k ++ ) for ( const s of [ - 1, 1 ] ) {
      const u = ( k + 1 ) % 3, w = ( k + 2 ) % 3;
      const P = ( su, sw ) => { const q = [ 0, 0, 0 ]; q[ k ] = s; q[ u ] = su; q[ w ] = sw; return pt( q, k ); };
      s > 0 ? this.quad( P( - 1, - 1 ), P( 1, - 1 ), P( 1, 1 ), P( - 1, 1 ) ) : this.quad( P( - 1, - 1 ), P( - 1, 1 ), P( 1, 1 ), P( 1, - 1 ) );
    }
    this.data[ 1 ] = Math.max( base, E );
    for ( let k = 0; k < 3; k ++ ) {           // edges parallel to axis k
      const u = ( k + 1 ) % 3, w = ( k + 2 ) % 3;
      for ( const su of [ - 1, 1 ] ) for ( const sw of [ - 1, 1 ] ) {
        const P = ( sk, face ) => { const q = [ 0, 0, 0 ]; q[ k ] = sk; q[ u ] = su; q[ w ] = sw; return pt( q, face ); };
        const A = P( - 1, u ), B = P( 1, u ), C = P( 1, w ), D = P( - 1, w );
        su * sw > 0 ? this.quad( A, D, C, B ) : this.quad( A, B, C, D );
      }
    }
    for ( const x of [ - 1, 1 ] ) for ( const y of [ - 1, 1 ] ) for ( const z of [ - 1, 1 ] ) {
      const s = [ x, y, z ], A = pt( s, 0 ), B = pt( s, 1 ), C = pt( s, 2 ), q = 0.57735;
      const a = this.v( ...A, x * q, y * q, z * q ), bb = this.v( ...B, x * q, y * q, z * q ), cc = this.v( ...C, x * q, y * q, z * q );
      x * y * z > 0 ? this.tri( a, bb, cc ) : this.tri( a, cc, bb );
    }
    this.data[ 1 ] = base;
    return this;
  }

  // Rectangular bar between two points. w is across, h is along `up`.
  beam( a, b, w, h, up = [ 0, 1, 0 ], caps = false ) {
    const d = _a.set( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], b[ 2 ] - a[ 2 ] ).normalize();
    const s = _b.crossVectors( d, _c.set( ...up ) );
    if ( s.lengthSq() < 1e-6 ) s.crossVectors( d, _c.set( 1, 0, 0.01 ) );
    s.normalize(); const u = _c.crossVectors( s, d ).normalize();
    const sx = s.x * w / 2, sy = s.y * w / 2, sz = s.z * w / 2, ux = u.x * h / 2, uy = u.y * h / 2, uz = u.z * h / 2;
    const P = ( e, i, j ) => [ e[ 0 ] + i * sx + j * ux, e[ 1 ] + i * sy + j * uy, e[ 2 ] + i * sz + j * uz ];
    const C = [ [ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ] ];
    for ( let k = 0; k < 4; k ++ ) { const p = C[ k ], q = C[ ( k + 1 ) % 4 ]; this.quad( P( a, ...p ), P( b, ...p ), P( b, ...q ), P( a, ...q ) ); }
    if ( caps ) { this.quad( P( a, - 1, - 1 ), P( a, 1, - 1 ), P( a, 1, 1 ), P( a, - 1, 1 ) ); this.quad( P( b, - 1, - 1 ), P( b, - 1, 1 ), P( b, 1, 1 ), P( b, 1, - 1 ) ); }
    return this;
  }

  /**
   * Sweep a 2D profile [[u,v],…] along frames [{o,u,v}] (o origin, u/v axes as [x,y,z]).
   * Faces are smooth along the path; across the profile they are flat unless smooth is set.
   */
  sweep( profile, frames, { closed = true, smooth = false, loop = false, caps = false, edge } = {} ) {
    const N = profile.length, M = frames.length, segs = closed ? N : N - 1;
    const P = ( f, q ) => [ f.o[ 0 ] + f.u[ 0 ] * q[ 0 ] + f.v[ 0 ] * q[ 1 ], f.o[ 1 ] + f.u[ 1 ] * q[ 0 ] + f.v[ 1 ] * q[ 1 ], f.o[ 2 ] + f.u[ 2 ] * q[ 0 ] + f.v[ 2 ] * q[ 1 ] ];
    const f0 = frames[ 0 ], f1 = frames[ 1 ];
    const flip = _a.set( ...f0.u ).cross( _b.set( ...f0.v ) ).dot( _c.set( f1.o[ 0 ] - f0.o[ 0 ], f1.o[ 1 ] - f0.o[ 1 ], f1.o[ 2 ] - f0.o[ 2 ] ) ) < 0;
    const strip = ( a, b ) => flip ? this.i.push( a, b + 1, a + 1, a, b, b + 1 ) : this.i.push( a, a + 1, b + 1, a, b + 1, b );
    const nrm2 = ( k ) => { const a = profile[ ( k + N ) % N ], b = profile[ ( k + 1 + N ) % N ]; const x = b[ 1 ] - a[ 1 ], y = - ( b[ 0 ] - a[ 0 ] ), l = Math.hypot( x, y ) || 1; return [ x / l, y / l ]; };
    for ( let k = 0; k < segs; k ++ ) {
      const a = profile[ k ], b = profile[ ( k + 1 ) % N ];
      let na = nrm2( k ), nb = na;
      if ( smooth ) {
        const pr = ( closed || k > 0 ) ? nrm2( k - 1 ) : na, nx = ( closed || k < segs - 1 ) ? nrm2( k + 1 ) : na;
        na = [ na[ 0 ] + pr[ 0 ], na[ 1 ] + pr[ 1 ] ]; nb = [ nb[ 0 ] + nx[ 0 ], nb[ 1 ] + nx[ 1 ] ];
      }
      let first = - 1, prev = - 1;
      for ( let j = 0; j < M; j ++ ) {
        const f = frames[ j ], e = edge ? edge( k, j ) : this.data[ 1 ];
        const w = q => { const x = f.u[ 0 ] * q[ 0 ] + f.v[ 0 ] * q[ 1 ], y = f.u[ 1 ] * q[ 0 ] + f.v[ 1 ] * q[ 1 ], z = f.u[ 2 ] * q[ 0 ] + f.v[ 2 ] * q[ 1 ], l = Math.hypot( x, y, z ) || 1; return [ x / l, y / l, z / l ]; };
        const cur = this.v( ...P( f, a ), ...w( na ), e ); this.v( ...P( f, b ), ...w( nb ), e );
        if ( prev >= 0 ) strip( prev, cur );
        if ( first < 0 ) first = cur;
        prev = cur;
      }
      if ( loop ) strip( prev, first );
    }
    if ( caps && closed ) for ( const j of [ 0, M - 1 ] ) {
      const f = frames[ j ], pts = profile.map( q => new Vector2( q[ 0 ], q[ 1 ] ) );
      const g = frames[ j ? M - 2 : 1 ], dir = _a.set( f.o[ 0 ] - g.o[ 0 ], f.o[ 1 ] - g.o[ 1 ], f.o[ 2 ] - g.o[ 2 ] ).normalize().toArray();
      const base = this.vertexCount; for ( const q of profile ) this.v( ...P( f, q ), ...dir );
      for ( const t of ShapeUtils.triangulateShape( pts, [] ) ) this.orientTri( base + t[ 0 ], base + t[ 1 ], base + t[ 2 ] );
    }
    return this;
  }

  // Adds a triangle wound to agree with its stored vertex normal.
  orientTri( a, b, c ) {
    const p = this.p, n = this.n;
    _a.set( p[ b * 3 ] - p[ a * 3 ], p[ b * 3 + 1 ] - p[ a * 3 + 1 ], p[ b * 3 + 2 ] - p[ a * 3 + 2 ] );
    _b.set( p[ c * 3 ] - p[ a * 3 ], p[ c * 3 + 1 ] - p[ a * 3 + 1 ], p[ c * 3 + 2 ] - p[ a * 3 + 2 ] );
    _c.crossVectors( _a, _b );
    _c.x * n[ a * 3 ] + _c.y * n[ a * 3 + 1 ] + _c.z * n[ a * 3 + 2 ] >= 0 ? this.i.push( a, b, c ) : this.i.push( a, c, b );
  }

  // Surface of revolution about local +Y. Profile [[r,y],…] from bottom to top; corners sharper than `crease` stay hard.
  lathe( profile, segs = 12, { crease = 0.6, arc = Math.PI * 2, start = 0, edge } = {} ) {
    const full = arc > 6.28, dirs = [];
    for ( let k = 0; k < profile.length - 1; k ++ ) { const dr = profile[ k + 1 ][ 0 ] - profile[ k ][ 0 ], dy = profile[ k + 1 ][ 1 ] - profile[ k ][ 1 ], l = Math.hypot( dr, dy ) || 1; dirs.push( [ dy / l, - dr / l ] ); }
    const mixn = ( a, b ) => ( a && b && a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] > Math.cos( crease ) ) ? ( l => [ ( a[ 0 ] + b[ 0 ] ) / l, ( a[ 1 ] + b[ 1 ] ) / l ] )( Math.hypot( a[ 0 ] + b[ 0 ], a[ 1 ] + b[ 1 ] ) ) : null;
    for ( let k = 0; k < dirs.length; k ++ ) {
      const n0 = mixn( dirs[ k ], dirs[ k - 1 ] ) || dirs[ k ], n1 = mixn( dirs[ k ], dirs[ k + 1 ] ) || dirs[ k ];
      const [ r0, y0 ] = profile[ k ], [ r1, y1 ] = profile[ k + 1 ], base = this.vertexCount, cnt = segs + 1;
      const e = edge ? edge( k ) : this.data[ 1 ];
      for ( let s = 0; s < cnt; s ++ ) {
        const a = start + arc * s / segs, c = Math.cos( a ), z = Math.sin( a );
        this.v( r0 * c, y0, r0 * z, n0[ 0 ] * c, n0[ 1 ], n0[ 0 ] * z, e ); this.v( r1 * c, y1, r1 * z, n1[ 0 ] * c, n1[ 1 ], n1[ 0 ] * z, e );
      }
      for ( let s = 0; s < segs; s ++ ) { const b = base + s * 2; if ( r0 > 1e-6 ) this.i.push( b, b + 1, b + 2 ); if ( r1 > 1e-6 ) this.i.push( b + 1, b + 3, b + 2 ); }
    }
    return full, this;
  }

  // Round bar following a polyline of [x,y,z].
  tube( pts, r, segs = 6, taper = 1 ) {
    const N = pts.length, dirs = pts.map( ( p, i ) => { const a = pts[ Math.max( 0, i - 1 ) ], b = pts[ Math.min( N - 1, i + 1 ) ]; return new Vector3( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], b[ 2 ] - a[ 2 ] ).normalize(); } );
    let u = new Vector3( 0, 1, 0 ); if ( Math.abs( dirs[ 0 ].y ) > 0.9 ) u.set( 1, 0, 0 );
    const base = this.vertexCount;
    for ( let i = 0; i < N; i ++ ) {
      const d = dirs[ i ], v = new Vector3().crossVectors( d, u ).normalize(); u = new Vector3().crossVectors( v, d ).normalize();
      const rr = ( typeof r === 'function' ? r( i / ( N - 1 ) ) : r * ( 1 + ( taper - 1 ) * i / ( N - 1 ) ) );
      for ( let s = 0; s < segs; s ++ ) { const a = Math.PI * 2 * s / segs, c = Math.cos( a ), q = Math.sin( a ), nx = u.x * c + v.x * q, ny = u.y * c + v.y * q, nz = u.z * c + v.z * q; this.v( pts[ i ][ 0 ] + nx * rr, pts[ i ][ 1 ] + ny * rr, pts[ i ][ 2 ] + nz * rr, nx, ny, nz ); }
    }
    for ( let i = 0; i < N - 1; i ++ ) for ( let s = 0; s < segs; s ++ ) { const a = base + i * segs + s, b = base + i * segs + ( s + 1 ) % segs, c = a + segs, d = b + segs; this.i.push( a, b, c, b, d, c ); }
    return this;
  }

  // Domed rivet head. `fine` is a true dome for heads you can walk up to.
  rivet( x, y, z, nx, ny, nz, r = 0.02, fine = false ) {
    const n = _a.set( nx, ny, nz ).clone(), u = new Vector3( Math.abs( ny ) > 0.9 ? 1 : 0, Math.abs( ny ) > 0.9 ? 0 : 1, 0 ).cross( n ).normalize(), w = new Vector3().crossVectors( n, u );
    const S = fine ? 12 : 6, rings = fine ? [ [ 0.50, 0.606, 0.40 ], [ 0.82, 0.40, 1.0 ], [ 0.98, 0.146, 3.0 ], [ 1.0, 0, 5.0 ] ] : [ [ 1, 0, 2.1 ] ], keep = this.data[ 0 ]; this.data[ 0 ] = ( keep + Math.abs( x * 13.7 + y * 7.9 + z * 3.3 ) ) % 1;   // no two heads corrode alike
    const top = this.v( x + nx * r * 0.7, y + ny * r * 0.7, z + nz * r * 0.7, nx, ny, nz, 0.8 ); let prev = - 1;
    for ( const [ q, h, tilt ] of rings ) {
      const b = this.vertexCount;
      for ( let s = 0; s < S; s ++ ) { const a = s * Math.PI * 2 / S, c = Math.cos( a ), e = Math.sin( a ), dx = u.x * c + w.x * e, dy = u.y * c + w.y * e, dz = u.z * c + w.z * e; this.v( x + ( dx * q + nx * h ) * r, y + ( dy * q + ny * h ) * r, z + ( dz * q + nz * h ) * r, dx * tilt + nx, dy * tilt + ny, dz * tilt + nz, 0.8 + 0.2 * q ); }
      for ( let s = 0; s < S; s ++ ) { const t = ( s + 1 ) % S; prev < 0 ? this.i.push( top, b + s, b + t ) : this.i.push( prev + s, b + s, b + t, prev + s, b + t, prev + t ); }
      prev = b;
    }
    this.data[ 0 ] = keep; return this;
  }

  // Hexagon bolt head on a round washer, with the end of the thread showing when `nut` is set.
  bolt( x, y, z, nx, ny, nz, r = 0.016, nut = false ) {
    const n = new Vector3( nx, ny, nz ), q = new Quaternion().setFromUnitVectors( new Vector3( 0, 1, 0 ), n ), keep = [ ...this.data ]; this.data[ 0 ] = Math.abs( x * 17.3 + y * 5.1 + z * 9.7 ) % 1; this.data[ 1 ] = 0.85;
    this.push( new Matrix4().compose( new Vector3( x, y, z ), q, new Vector3( 1, 1, 1 ) ) ).push( new Matrix4().makeRotationY( this.data[ 0 ] * 6.28 ) );
    this.lathe( [ [ r * 1.75, 0 ], [ r * 1.7, r * 0.22 ], [ r * 1.0, r * 0.24 ] ], 12 ); this.lathe( [ [ r, r * 0.2 ], [ r, r * 0.95 ], [ r * 0.82, r * 1.12 ], [ 0, r * 1.15 ] ], 6, { crease: 0.2 } );
    if ( nut ) this.lathe( [ [ r * 0.52, r * 1.1 ], [ r * 0.5, r * 1.75 ], [ 0, r * 1.8 ] ], 8 );
    this.data = keep; return this.pop().pop();
  }

  /**
   * Slab with a 2D outline [[x,y],…] and optional holes, in the local XY plane, from z=0 back to z=-depth.
   * `edgeOf(x,y)` supplies the wear mask per vertex.
   */
  plate( outline, holes = [], depth = 0.05, { back = true, sides = true, edgeOf } = {} ) {
    const toV = a => a.map( q => new Vector2( q[ 0 ], q[ 1 ] ) );
    let c = toV( outline ); if ( ShapeUtils.isClockWise( c ) ) c = c.reverse();
    const hs = holes.map( h => { let q = toV( h ); if ( ! ShapeUtils.isClockWise( q ) ) q = q.reverse(); return q; } );
    const all = c.concat( ...hs ), tris = ShapeUtils.triangulateShape( c, hs );
    const E = q => edgeOf ? edgeOf( q.x, q.y ) : this.data[ 1 ];
    const f = this.vertexCount; for ( const q of all ) this.v( q.x, q.y, 0, 0, 0, 1, E( q ) );
    for ( const t of tris ) this.i.push( f + t[ 0 ], f + t[ 1 ], f + t[ 2 ] );
    if ( back ) { const b = this.vertexCount; for ( const q of all ) this.v( q.x, q.y, - depth, 0, 0, - 1, E( q ) ); for ( const t of tris ) this.i.push( b + t[ 0 ], b + t[ 2 ], b + t[ 1 ] ); }
    if ( sides ) for ( const ring of [ c, ...hs ] ) for ( let k = 0; k < ring.length; k ++ ) { const a = ring[ k ], b = ring[ ( k + 1 ) % ring.length ]; this.quad( [ a.x, a.y, - depth ], [ b.x, b.y, - depth ], [ b.x, b.y, 0 ], [ a.x, a.y, 0 ] ); }
    return this;
  }

  append( geo, seed ) {
    const p = geo.attributes.position, n = geo.attributes.normal, base = this.vertexCount;
    for ( let k = 0; k < p.count; k ++ ) this.v( p.getX( k ), p.getY( k ), p.getZ( k ), n.getX( k ), n.getY( k ), n.getZ( k ) );
    if ( geo.index ) for ( let k = 0; k < geo.index.count; k ++ ) this.i.push( base + geo.index.getX( k ) ); else for ( let k = 0; k < p.count; k ++ ) this.i.push( base + k );
    return this;
  }

  build() {
    const g = new BufferGeometry(), N = this.vertexCount;
    g.setAttribute( 'position', new BufferAttribute( new Float32Array( this.p ), 3 ) );
    const n = new Int16Array( N * 4 ), t = new Uint8Array( N * 4 );
    for ( let k = 0; k < N; k ++ ) {
      const x = this.n[ k * 3 ], y = this.n[ k * 3 + 1 ], z = this.n[ k * 3 + 2 ], l = 32767 / ( Math.hypot( x, y, z ) || 1 );
      n[ k * 4 ] = x * l; n[ k * 4 + 1 ] = y * l; n[ k * 4 + 2 ] = z * l;
      for ( let c = 0; c < 3; c ++ ) t[ k * 4 + c ] = Math.min( 255, Math.max( 0, this.t[ k * 4 + c ] * 127.5 ) );   // 127.5 = 1.0, so tints reach 2x
      t[ k * 4 + 3 ] = Math.min( 255, Math.max( 0, this.t[ k * 4 + 3 ] * 255 ) );
    }
    g.setAttribute( 'normal', new BufferAttribute( n, 4, true ) );
    g.setAttribute( 'aTint', new BufferAttribute( t, 4, true ) );
    g.setAttribute( 'aData', new BufferAttribute( new Float32Array( this.d ), 4 ) );
    g.setIndex( new BufferAttribute( N > 65535 ? new Uint32Array( this.i ) : new Uint16Array( this.i ), 1 ) );
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
