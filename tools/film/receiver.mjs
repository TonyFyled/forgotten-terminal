// Receives encoded H.264 frames from the page and writes a finished MP4: index first, so it starts playing before it has fully loaded.
// Usage: node tools/film/receiver.mjs <output folder>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve( process.argv[ 2 ] || 'video' ), PORT = 5190, HEAD = 256 * 1024; fs.mkdirSync( dir, { recursive: true } );
const u32 = ( ...v ) => { const b = Buffer.alloc( v.length * 4 ); v.forEach( ( x, i ) => b.writeUInt32BE( x >>> 0, i * 4 ) ); return b; }, u16 = ( ...v ) => { const b = Buffer.alloc( v.length * 2 ); v.forEach( ( x, i ) => b.writeUInt16BE( x, i * 2 ) ); return b; };
const box = ( type, ...parts ) => { const body = Buffer.concat( parts ); return Buffer.concat( [ u32( body.length + 8 ), Buffer.from( type, 'latin1' ), body ] ); }, full = ( type, flags, ...parts ) => box( type, u32( flags ), ...parts );
const MATRIX = u32( 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000 ), ftyp = box( 'ftyp', Buffer.from( 'isom' ), u32( 512 ), Buffer.from( 'isomiso2avc1mp41' ) );
let film = null;

function start( q ) {
  const from = + q.get( 'from' ) || 0;
  if ( from && film ) { while ( film.samples.length > from ) film.at -= film.samples.pop().size; return; }          // carry on after an interruption
  if ( from ) { film = reopen( path.join( dir, path.basename( q.get( 'name' ) ) ), + q.get( 'w' ), + q.get( 'h' ), + q.get( 'fps' ) ); if ( film.samples.length < from ) throw new Error( 'the file is shorter than that' ); return start( q ); }
  const file = path.join( dir, path.basename( q.get( 'name' ) ) ), fd = fs.openSync( file, 'w' ); film = { file, fd, w: + q.get( 'w' ), h: + q.get( 'h' ), fps: + q.get( 'fps' ), samples: [], at: HEAD + 8, avcC: null, color: null };
}

// Take a finished film apart again, so that its ending can be replaced.
function reopen( file, w, h, fps ) {
  const fd = fs.openSync( file, 'r+' ), head = Buffer.alloc( HEAD ); fs.readSync( fd, head, 0, HEAD, 0 );
  const at = type => { const i = head.indexOf( type, 0, 'latin1' ); if ( i < 0 ) throw new Error( `no ${ type } in the file` ); return i + 4; }, z = at( 'stsz' ), k = at( 'stss' ), a = at( 'avcC' ), n = head.readUInt32BE( z + 8 ), keys = new Set(), samples = []; let end = HEAD + 8;
  for ( let i = 0; i < head.readUInt32BE( k + 4 ); i ++ ) keys.add( head.readUInt32BE( k + 8 + i * 4 ) - 1 );
  for ( let i = 0; i < n; i ++ ) { const size = head.readUInt32BE( z + 12 + i * 4 ); samples.push( { size, key: keys.has( i ) } ); end += size; }
  return { file, fd, w, h, fps, samples, at: end, avcC: Buffer.from( head.subarray( a, a - 8 + head.readUInt32BE( a - 8 ) ) ), color: null };
}

function finish() {
  const { fd, w, h, fps, samples, avcC, color } = film, n = samples.length, scale = 15360, step = scale / fps, dur = n * step, PER = fps, offsets = [], keys = []; let at = HEAD + 8;
  samples.forEach( ( s, i ) => { if ( i % PER === 0 ) offsets.push( at ); if ( s.key ) keys.push( i + 1 ); at += s.size; } );
  const rest = n % PER, runs = [ [ 1, PER, 1 ] ]; if ( rest ) n < PER ? runs[ 0 ][ 1 ] = rest : runs.push( [ offsets.length, rest, 1 ] );
  const nclx = { bt709: 1, 'iec61966-2-1': 13, smpte170m: 6, bt470bg: 5, rgb: 0 }, c = color || {};
  const avc1 = box( 'avc1', Buffer.alloc( 6 ), u16( 1 ), Buffer.alloc( 16 ), u16( w, h ), u32( 0x480000, 0x480000, 0 ), u16( 1 ), Buffer.alloc( 32 ), u16( 24, 0xffff ), box( 'avcC', avcC ),
    box( 'colr', Buffer.from( 'nclx' ), u16( nclx[ c.primaries ] ?? 1, nclx[ c.transfer ] ?? 1, nclx[ c.matrix ] ?? 1 ), Buffer.from( [ c.fullRange ? 0x80 : 0 ] ) ), box( 'pasp', u32( 1, 1 ) ) );
  const stbl = box( 'stbl', full( 'stsd', 0, u32( 1 ), avc1 ), full( 'stts', 0, u32( 1, n, step ) ), full( 'stss', 0, u32( keys.length, ...keys ) ), full( 'stsc', 0, u32( runs.length, ...runs.flat() ) ), full( 'stsz', 0, u32( 0, n ), u32( ...samples.map( s => s.size ) ) ), full( 'stco', 0, u32( offsets.length, ...offsets ) ) );
  const moov = box( 'moov', full( 'mvhd', 0, u32( 0, 0, scale, dur, 0x10000 ), u16( 0x0100, 0 ), u32( 0, 0 ), MATRIX, Buffer.alloc( 24 ), u32( 2 ) ),
    box( 'trak', full( 'tkhd', 3, u32( 0, 0, 1, 0, dur, 0, 0, 0, 0 ), MATRIX, u32( w * 65536, h * 65536 ) ),
      box( 'mdia', full( 'mdhd', 0, u32( 0, 0, scale, dur ), u16( 0x55c4, 0 ) ), full( 'hdlr', 0, u32( 0 ), Buffer.from( 'vide' ), Buffer.alloc( 12 ), Buffer.from( 'Video\0' ) ),
        box( 'minf', full( 'vmhd', 1, Buffer.alloc( 8 ) ), box( 'dinf', full( 'dref', 0, u32( 1 ), full( 'url ', 1 ) ) ), stbl ) ) ) );
  const free = HEAD - ftyp.length - moov.length; if ( free < 8 ) throw new Error( 'index does not fit' );
  fs.writeSync( fd, Buffer.concat( [ ftyp, moov, u32( free ), Buffer.from( 'free' ) ] ), 0, undefined, 0 ); fs.writeSync( fd, Buffer.concat( [ u32( at - HEAD ), Buffer.from( 'mdat' ) ] ), 0, 8, HEAD );
  fs.ftruncateSync( fd, at ); fs.closeSync( fd ); const out = { file: path.basename( film.file ), frames: n, seconds: n / fps, megabytes: + ( at / 1e6 ).toFixed( 1 ), color }; film = null; return out;
}

http.createServer( ( req, res ) => {
  const url = new URL( req.url, 'http://x' ), q = url.searchParams, parts = []; res.setHeader( 'Access-Control-Allow-Origin', 'http://localhost:5178' );
  req.on( 'data', c => parts.push( c ) ); req.on( 'end', () => {
    try {
      const body = Buffer.concat( parts ); let out = { ok: true };
      if ( url.pathname === '/start' ) start( q );
      else if ( url.pathname === '/config' ) { if ( film.avcC && ! film.avcC.equals( body ) ) throw new Error( 'encoder settings differ from the part already in the file' ); film.avcC = body; film.color = JSON.parse( q.get( 'color' ) || 'null' ); }
      else if ( url.pathname === '/frame' ) { if ( + q.get( 'i' ) !== film.samples.length ) throw new Error( `expected frame ${ film.samples.length }, got ${ q.get( 'i' ) }` ); fs.writeSync( film.fd, body, 0, body.length, film.at ); film.at += body.length; film.samples.push( { size: body.length, key: q.get( 'key' ) === '1' } ); }
      else if ( url.pathname === '/finish' ) out = finish();
      else out = { frames: film?.samples.length ?? null };
      res.end( JSON.stringify( out ) );
    } catch ( e ) { console.error( e ); res.statusCode = 500; res.end( JSON.stringify( { error: e.message } ) ); }
  } );
} ).listen( PORT, '127.0.0.1', () => console.log( `writing to ${ path.basename( dir ) }/ on port ${ PORT }` ) );
