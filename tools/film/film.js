// Renders a film of the station frame by frame and streams it to tools/film/receiver.mjs.
// In the browser console, with the dev server and the receiver both running:
//   const film = await import( '/tools/film/film.js' ); await film.render();
import { WebGL3DRenderTarget, HalfFloatType, LinearFilter, ShaderMaterial, NoBlending, GLSL3, Vector3, MathUtils } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const S = window.__station, { settings, camera, lighting, lights, fx, renderer } = S, lerp = MathUtils.lerp, PORT = 'http://localhost:5190';
export const FPS = 60, W = 2560, H = 1440;

// Everything the film changes from the opening look. Dust is off; highlights are held back so phone screens and upload compression keep them.
export const LOOK = { quality: 'Ultra', adaptive: false, volSteps: 44, taa: true, dustDensity: 0, exposure: 1, bloom: 0.15, haze: 0.5, fogDensity: 0.12, volDensity: 0.7, contrast: 0.45, warmth: 0.45, vignette: 0.32, grain: 0.1, wetness: 0.72, metalWetness: 0.45, reflection: 1.15, ripples: 0.3 };

// Seconds, camera start and end (p position, t target), hours of the day from first to last frame, and exposure.
// az and el override the sun direction that hour would give.
export const SHOTS = [
  { name: 'Reference photograph', s: 5, p: [ [ -10.1, 2.3, 63.6 ], [ -9.6, 2.2, 61.8 ] ], t: [ [ -5.47, 2.3, 50.39 ], [ -4.9, 2.3, 48.5 ] ], fov: 60, shift: 0.077, tod: [ 7.8, 9.4 ], ev: 0.96, az: [ 318, 290 ], el: [ 26, 40 ] },
  { name: 'Puddle level', s: 4.5, p: [ [ -8.6, 0.42, 61.2 ], [ -8.1, 0.36, 59.4 ] ], t: [ [ -6.6, 0.9, 50 ], [ -6.2, 0.9, 48.4 ] ], tod: [ 9.4, 10.3 ], ev: 0.98, az: [ 290, 269 ], el: [ 34, 42 ] },
  { name: 'Paving', s: 4, p: [ [ -11.6, 1.15, 55.6 ], [ -9.8, 1.0, 54.6 ] ], t: [ [ -9.2, 0, 52.6 ], [ -7.4, 0, 51.6 ] ], tod: [ 10.3, 11.4 ], ev: [ 0.86, 1.14 ], az: [ 308, 289 ], el: [ 40, 44 ] },
  { name: 'Train cab', s: 4, p: [ [ -1.9, 1.7, 59.2 ], [ -1.2, 1.6, 57.8 ] ], t: [ [ 2.2, 1.7, 53.6 ], [ 2.2, 1.65, 53.4 ] ], tod: [ 11.4, 12.2 ], ev: 1.1, az: [ 124, 106 ], el: [ 36, 36 ] },
  { name: 'Rust at arm’s length', s: 4.5, p: [ [ 0.42, 1.5, 53.32 ], [ 0.2, 1.58, 52.92 ] ], t: [ [ 1.1, 1.31, 53.7 ], [ 1.05, 1.4, 53.3 ] ], tod: [ 12.2, 13.0 ], ev: 1.3, az: [ 185, 168 ], el: [ 37, 35 ] },
  { name: 'Peeling paint', s: 4, p: [ [ -0.05, 1.6, 51.3 ], [ 0.05, 1.5, 50.3 ] ], t: [ [ 1.05, 1.78, 50.6 ], [ 1.08, 1.68, 49.6 ] ], tod: [ 13.0, 13.7 ], ev: [ 1.02, 1.2 ], az: [ 190, 173 ], el: [ 36, 36 ] },
  { name: 'Undercarriage', s: 3.5, p: [ [ -0.5, 0.6, 51.2 ], [ -0.35, 0.5, 50.1 ] ], t: [ [ 1.4, 0.15, 49.4 ], [ 1.4, 0.12, 48.4 ] ], tod: [ 13.7, 14.4 ], ev: 1.75, az: [ 197, 182 ], el: [ 31, 33 ] },
  { name: 'Along the carriages', s: 3, p: [ [ -0.4, 1.3, 47.5 ], [ -0.4, 1.35, 45.9 ] ], t: [ [ 1.4, 1.9, 38 ], [ 1.4, 1.9, 36.4 ] ], tod: [ 14.4, 15.0 ], ev: 1.2, az: [ 188, 174 ], el: [ 36, 36 ] },
  { name: 'Luggage and bench', s: 3, p: [ [ -11.4, 1.25, 56.3 ], [ -11.9, 1.1, 55.4 ] ], t: [ [ -14.0, 0.45, 51.2 ], [ -14.1, 0.45, 51.0 ] ], tod: [ 15.0, 15.5 ], ev: 1.15, az: [ 303, 290 ], el: [ 42, 40 ] },
  { name: 'Ivy pier', s: 3, p: [ [ -13.6, 2.2, 49.6 ], [ -13.2, 2.5, 48.8 ] ], t: [ [ -17, 3.2, 45 ], [ -17, 3.4, 45 ] ], tod: [ 15.5, 16.0 ], ev: 0.9 },
  { name: 'Station clock', s: 3, p: [ [ -12.2, 4.6, 41.4 ], [ -11.8, 4.9, 40.2 ] ], t: [ [ -15.5, 6.6, 36 ], [ -15.6, 6.7, 36 ] ], tod: [ 16.0, 16.5 ], ev: 0.76 },
  { name: 'Roof trusses', s: 3.5, p: [ [ -2, 13.5, 36 ], [ -1.4, 13.7, 33.6 ] ], t: [ [ 5, 19.5, 12 ], [ 5, 19.5, 9.6 ] ], tod: [ 16.5, 17.1 ], ev: 0.66, az: [ 254, 234 ] },
  { name: 'Far platform', s: 3, p: [ [ 12.6, 1.9, 58.5 ], [ 11.9, 1.9, 57.2 ] ], t: [ [ 6, 3.2, 38 ], [ 5.4, 3.1, 37 ] ], tod: [ 17.1, 17.6 ], ev: 0.88, az: [ 234, 219 ] },
  { name: 'Towards the head house', s: 3, p: [ [ -8, 2.2, 30 ], [ -7.7, 2.2, 31.4 ] ], t: [ [ -3, 5.2, 78 ], [ -3, 5.0, 78 ] ], tod: [ 17.6, 18.1 ], ev: 1.02 },
  { name: 'Open end', s: 3, p: [ [ -6.4, 1.9, -46 ], [ -6.1, 1.9, -47.6 ] ], t: [ [ -1.5, 5.5, -84 ], [ -1.5, 5.2, -84 ] ], tod: [ 18.1, 18.6 ], ev: 0.74 },
  { name: 'Evening', s: 6, p: [ [ -9.4, 1.5, 60.4 ], [ -10.1, 2.3, 63.6 ] ], t: [ [ -4.9, 1.9, 48 ], [ -5.47, 2.3, 50.39 ] ], fov: 60, shift: 0.05, tod: [ 17.9, 19.55 ], ev: [ 1.1, 1.75 ] }
];
let at0 = 0; for ( const s of SHOTS ) { s.from = at0; s.n = Math.round( s.s * FPS ); at0 += s.n; } export const FRAMES = at0;
export const find = i => { const s = SHOTS.find( s => i < s.from + s.n ); return { s, k: ( i - s.from ) / Math.max( 1, s.n - 1 ), first: i === s.from }; };

const p = new Vector3(), t = new Vector3(), a = new Vector3(), b = new Vector3();
function aim( s, k ) {
  const e = s.from === 0 ? k + 0.12 * Math.sin( Math.PI * k ) * ( k - 1 ) : k;
  p.lerpVectors( a.set( ...s.p[ 0 ] ), b.set( ...s.p[ 1 ] ), e ); t.lerpVectors( a.set( ...s.t[ 0 ] ), b.set( ...s.t[ 1 ] ), e ); camera.position.copy( p ); camera.lookAt( t ); settings.fov = s.fov ?? 58; settings.lensShift = s.shift ?? 0;
}
// The sun-direction controls, driven by the clock: azimuth, elevation, colour, strength and sky all follow.
function sun( s, k ) {
  settings.timeOfDay = lerp( ...s.tod, k ); lights.timeOfDay();
  if ( s.az ) settings.azimuth = lerp( ...s.az, k ); if ( s.el ) settings.elevation = lerp( ...s.el, k ); if ( s.az || s.el ) lights.sun();
  if ( s.lamps !== undefined ) { settings.lamps = s.lamps; lighting.apply(); }
}
const fade = i => MathUtils.smoothstep( i, -1, 24 ) * ( 1 - MathUtils.smoothstep( i, FRAMES - 50, FRAMES - 2 ) );
function expose( s, k, i ) { const ev = Array.isArray( s.ev ) ? lerp( ...s.ev, k ) : s.ev; settings.exposure = LOOK.exposure * ev * ( i === undefined ? 1 : fade( i ) ); }

// ---- Bounce light ---------------------------------------------------------------------------------------------------
// A full bake is too slow for every frame, so it runs every KEY frames, one step ahead, and the frames between blend the two.
const KEY = 12; let A = null, B = null, mix = null, quad = null, keyA = -1, held = null;
const volume = () => { const q = lighting.probes._renderTarget, v = new WebGL3DRenderTarget( q.width, q.height, q.depth, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } ); return v; };
function prepare() {
  if ( A ) return; A = volume(); B = volume(); mix = volume();
  quad = new FullScreenQuad( new ShaderMaterial( { glslVersion: GLSL3, depthTest: false, depthWrite: false, blending: NoBlending, uniforms: { x: { value: null }, y: { value: null }, k: { value: 0 }, z: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: 'precision highp sampler3D; uniform sampler3D x, y; uniform float k; uniform int z; out vec4 o; void main() { ivec3 c = ivec3( ivec2( gl_FragCoord.xy ), z ); o = mix( texelFetch( x, c, 0 ), texelFetch( y, c, 0 ), k ); }' } ) );
}
function blend( x, y, k, out ) { const u = quad.material.uniforms, r = renderer.getRenderTarget(); u.x.value = x.texture; u.y.value = y.texture; u.k.value = k; for ( let z = 0; z < out.depth; z ++ ) { u.z.value = z; renderer.setRenderTarget( out, z ); quad.render( renderer ); } renderer.setRenderTarget( r ); }
function bake( passes = 1 ) {                                          // for the sun as it is set now
  const P = lighting.probes; P.texture = P._renderTarget.texture; lighting.shadowDirty = true; lighting.updateShadow( camera ); lighting.requestBake = held; const env = lighting.updateEnv; lighting.updateEnv = () => {};
  for ( let i = 0; i < passes; i ++ ) { lighting.requestBake(); while ( lighting.cursor >= 0 ) lighting.bakeStep( camera, 200 ); } lighting.updateEnv = env; lighting.requestBake = () => {};
}
function bounce( s, k, i, n ) {
  const P = lighting.probes, j = i - ( s.from ?? 0 ), key = Math.floor( j / KEY ), at = q => Math.min( 1, q * KEY / Math.max( 1, n - 1 ) );
  if ( j === 0 || key !== keyA ) {
    if ( j === 0 ) { sun( s, 0 ); bake( 2 ); blend( P._renderTarget, P._renderTarget, 0, A ); } else [ A, B ] = [ B, A ];
    sun( s, at( key + 1 ) ); bake(); blend( P._renderTarget, P._renderTarget, 0, B ); keyA = key;
  }
  sun( s, k ); blend( A, B, ( j % KEY ) / KEY, mix ); P.texture = mix.texture; lighting.shadowDirty = true; lighting.updateShadow( camera ); lighting.updateEnv( camera );
}

// ---- Frames ---------------------------------------------------------------------------------------------------------
let saved = null;
const hold = e => e.stopImmediatePropagation();          // the picture keeps its size, whatever happens to the window
// Contact shading takes more samples than it can afford live: a moving camera leaves too few frames to average the difference away.
function contact( slices, steps ) { const m = fx.scenePass.ao, f = m.fragmentShader.replace( /SL = \d+, ST = \d+/, `SL = ${ slices }, ST = ${ steps }` ); if ( f !== m.fragmentShader ) { m.fragmentShader = f; m.needsUpdate = true; } }
export function begin( w = W, h = H ) {
  if ( ! saved ) { saved = { ...settings }; held = lighting.requestBake.bind( lighting ); }
  S.pause( true ); addEventListener( 'resize', hold, true ); lights.preset( 'Golden Hour' ); Object.assign( settings, LOOK ); lights.surfaces(); S.resize( w, h, 1 ); prepare(); lighting.requestBake = () => {}; S.state.time = 40; contact( 4, 10 );
}
export function end() {
  if ( ! saved ) return; contact( 2, 5 ); removeEventListener( 'resize', hold, true ); delete lighting.requestBake; lighting.probes.texture = lighting.probes._renderTarget.texture; Object.assign( settings, saved ); saved = null; keyA = -1; lights.all(); S.bakeAll(); S.cams.home( 'Reference photograph', true ); S.panel.refresh(); S.resize(); S.pause( false );
}
export function frame( i, still = false ) {
  const { s, k, first } = find( i );
  bounce( s, k, i, s.n ); expose( s, k, still ? undefined : i );
  if ( first || still ) { fx.temporal.reset = true; for ( let q = still ? 10 : 12; q > 0; q -- ) { aim( s, k - q / s.n ); S.state.mirror = false; S.frame( 1 / FPS, 0 ); } }       // let the picture settle before a cut is shown
  aim( s, k ); S.state.mirror = false; S.frame( 1 / FPS, 0 );
}

// ---- Checking -------------------------------------------------------------------------------------------------------
const cv = document.createElement( 'canvas' ), g = cv.getContext( '2d', { willReadFrequently: true } );
export function levels() { cv.width = 320; cv.height = 180; g.drawImage( renderer.domElement, 0, 0, 320, 180 ); const d = g.getImageData( 0, 0, 320, 180 ).data, l = []; for ( let i = 0; i < d.length; i += 4 ) l.push( 0.2126 * d[ i ] + 0.7152 * d[ i + 1 ] + 0.0722 * d[ i + 2 ] ); l.sort( ( x, y ) => x - y ); const q = f => Math.round( l[ Math.floor( f * ( l.length - 1 ) ) ] ); return { mean: Math.round( l.reduce( ( x, y ) => x + y ) / l.length ), p5: q( 0.05 ), p50: q( 0.5 ), p95: q( 0.95 ), white: + ( l.filter( v => v > 246 ).length / l.length * 100 ).toFixed( 1 ) }; }
export async function sheet( name, list, { w = 640, h = 360, cols = 4 } = {} ) {       // stills of [ shot index, 0..1 ] pairs on one page
  begin( w * 2, h * 2 ); const c = document.createElement( 'canvas' ), x = c.getContext( '2d' ); c.width = w * cols; c.height = h * Math.ceil( list.length / cols ); const out = [];
  for ( const [ n, [ j, k ] ] of list.entries() ) { const s = SHOTS[ j ], keep = [ s.from, s.n ]; await still( s, k ); x.drawImage( renderer.domElement, n % cols * w, Math.floor( n / cols ) * h, w, h ); out.push( `${ s.name } ${ k }: ` + JSON.stringify( levels() ).replace( /["{}]/g, '' ) ); [ s.from, s.n ] = keep; }
  await save( c, name ); return out;
}
export async function still( s, k ) { sun( s, k ); bake( 2 ); const P = lighting.probes; P.texture = P._renderTarget.texture; lighting.updateEnv( camera ); expose( s, k ); fx.temporal.reset = true; for ( let q = 12; q >= 0; q -- ) { aim( s, k - q / s.n ); S.state.mirror = false; S.frame( 1 / FPS, 0 ); } }
export async function save( c, name ) { await fetch( '/__shot?name=' + name, { method: 'POST', body: await ( await fetch( c.toDataURL( 'image/jpeg', 0.9 ) ) ).blob() } ); }

// ---- Recording ------------------------------------------------------------------------------------------------------
// Encodes with the graphics chip's own H.264 encoder and hands every frame to the receiver, which writes the file.
// Returns at once; progress and the result are in `job`. Starting part-way only works on the first frame of a shot; with
// `splice`, the new frames replace everything from there on in a film that is already finished.
export const job = { state: 'idle', done: 0, frames: 0 };
const post = async ( path, body ) => { const r = await fetch( PORT + path, { method: 'POST', body } ), o = await r.json(); if ( o.error ) throw new Error( o.error ); return o; };
const ch = new MessageChannel(), waiting = []; ch.port1.onmessage = () => waiting.shift()?.(); const breathe = () => new Promise( r => { waiting.push( r ); ch.port2.postMessage( 0 ); } );   // unlike a timer, not slowed down when the tab is in the background
export function render( { name = 'forgotten-terminal-1440p60.mp4', w = W, h = H, from = 0, to = FRAMES, bitrate = 42e6, watch = false, splice = false } = {} ) { job.promise = run( { name, w, h, from, to, bitrate, watch, splice } ).catch( e => { job.state = 'failed: ' + e.message; console.error( e ); } ); return job; }
async function run( { name, w, h, from, to, bitrate, watch, splice } ) {
  if ( ! find( from ).first ) throw new Error( 'start on the first frame of a shot' );
  Object.assign( job, { state: 'running', done: 0, frames: to - from, started: performance.now(), stop: false, result: null, watch: [] } ); begin( w, h );
  await post( `/start?name=${ encodeURIComponent( name ) }&w=${ w }&h=${ h }&fps=${ FPS }&from=${ splice ? from : 0 }` );
  let chain = Promise.resolve(), pending = 0, sent = 0, last = - 1, broken = null;
  const enc = new VideoEncoder( { error: e => { broken = e; }, output( chunk, meta ) {
    const data = new Uint8Array( chunk.byteLength ), key = chunk.type === 'key' ? 1 : 0; chunk.copyTo( data ); if ( chunk.timestamp <= last ) broken = new Error( 'frames out of order' ); last = chunk.timestamp; pending ++;
    const c = meta?.decoderConfig?.description && sent === 0 && { d: meta.decoderConfig.description, color: meta.decoderConfig.colorSpace }, i = sent ++;
    chain = chain.then( async () => { if ( c ) await post( '/config?color=' + encodeURIComponent( JSON.stringify( c.color ) ), c.d ); await post( `/frame?i=${ i + ( splice ? from : 0 ) }&key=${ key }`, data ); pending --; } ).catch( e => { broken ??= e; } );
  } } );
  enc.configure( { codec: 'avc1.640033', width: w, height: h, bitrate, framerate: FPS, latencyMode: 'quality', bitrateMode: 'variable', hardwareAcceleration: 'prefer-hardware', avc: { format: 'avc' } } );
  for ( let i = from; i < to && ! job.stop; i ++ ) {
    frame( i ); if ( renderer.domElement.width !== w || renderer.domElement.height !== h ) throw new Error( 'the picture changed size' ); const n = i - from, v = new VideoFrame( renderer.domElement, { timestamp: Math.round( n * 1e6 / FPS ), duration: Math.round( 1e6 / FPS ) } );
    if ( watch ) job.watch.push( glance() );
    enc.encode( v, { keyFrame: n % FPS === 0 || find( i ).first } ); v.close(); job.done = n + 1; job.perFrame = Math.round( ( performance.now() - job.started ) / job.done );
    do await breathe(); while ( ! broken && ( enc.encodeQueueSize > 3 || pending > 12 ) ); if ( broken ) throw broken;
  }
  await enc.flush(); await chain; if ( broken ) throw broken; enc.close(); job.result = await post( '/finish' ); job.seconds = Math.round( ( performance.now() - job.started ) / 1000 ); job.state = 'finished';
}
const eye = document.createElement( 'canvas' ).getContext( '2d', { willReadFrequently: true } ); eye.canvas.width = 32; eye.canvas.height = 18; let before = null;
function glance() { eye.drawImage( renderer.domElement, 0, 0, 32, 18 ); const d = eye.getImageData( 0, 0, 32, 18 ).data, l = new Float32Array( 576 ); let m = 0, c = 0; for ( let i = 0; i < 576; i ++ ) { l[ i ] = 0.2126 * d[ i * 4 ] + 0.7152 * d[ i * 4 + 1 ] + 0.0722 * d[ i * 4 + 2 ]; m += l[ i ]; if ( before ) c += Math.abs( l[ i ] - before[ i ] ); } before = l; return [ + ( m / 576 ).toFixed( 2 ), + ( c / 576 ).toFixed( 2 ) ]; }   // mean brightness, and how much changed since the frame before
