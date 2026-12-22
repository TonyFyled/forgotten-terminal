import { NoToneMapping, PCFShadowMap, PerspectiveCamera, Vector3, WebGLRenderer } from 'three';
import { settings } from './settings.js';
import { loadAtlas, makeNoise3D } from './materials/Atlas.js';
import { U } from './materials/Materials.js';
import { AdvancedMetalMaterial } from './materials/AdvancedMetalMaterial.js';
import { PaintFlakes } from './materials/PaintFlakes.js';
import { StationScene } from './scene/StationScene.js';
import { LightingSystem } from './lighting/LightingSystem.js';
import { AtmosphericEffects } from './environment/AtmosphericEffects.js';
import { updateLODs } from './utils/InstanceLOD.js';
import { forceDetail, updateDetail } from './utils/Detail.js';
import { LightControls } from './lighting/LightControls.js';
import { CameraControls } from './controls/CameraControls.js';
import { DebugPanel } from './ui/DebugPanel.js';

const canvas = document.getElementById( 'view' ), bar = document.getElementById( 'bar' ), status = document.getElementById( 'status' );
let done = 0; const progress = ( label, n = 1 ) => { done += n; bar.style.width = Math.min( 100, done / 46 * 100 ) + '%'; if ( label ) status.textContent = label; };

const renderer = new WebGLRenderer( { canvas, antialias: true, powerPreference: 'high-performance', stencil: false } );
renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.toneMapping = NoToneMapping; renderer.info.autoReset = false;

const camera = new PerspectiveCamera( 60, 16 / 9, 0.08, 900 );
const lookYaw = ( yaw, pitch = 0 ) => { const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180; camera.lookAt( camera.position.x + Math.sin( a ) * Math.cos( b ), camera.position.y + Math.sin( b ), camera.position.z - Math.cos( a ) * Math.cos( b ) ); };
camera.position.set( - 10.1, 2.3, 63.6 ); lookYaw( 19.3 );

const [ atlas ] = await Promise.all( [ loadAtlas( renderer, () => progress( null ) ) ] );
U.tAtlasA.value = atlas.albedo; U.tAtlasN.value = atlas.normal; U.tNoise.value = makeNoise3D();

const station = new StationScene(); await station.build( progress );
progress( 'Rusting the ironwork' ); await new Promise( r => setTimeout( r ) ); AdvancedMetalMaterial.prepare( renderer );
const flakes = new PaintFlakes( station.train.carriages );
const lighting = new LightingSystem( station.scene, renderer ), fx = new AtmosphericEffects( renderer, station.scene, camera, lighting, station.particles );
lighting.proxy = station.proxy; lighting.sky.userData.bake = true;
const lights = new LightControls( lighting, fx, station.water, flakes ), cams = new CameraControls( camera, canvas, station.colliders, station.scene );
lights.all(); lighting.prime( camera );

const state = { time: 0, w: 0, h: 0, scale: 1, avg: 16, hold: 0, rest: 0, moveScale: 1, mirror: false };
let warming = false;
const last = { p: new Vector3(), q: camera.quaternion.clone(), f: 0 };

// ---- Resolution ---------------------------------------------------------------------------------
const QUALITY = { Low: { px: 0.62, steps: 16, lod: 0.7 }, Medium: { px: 0.8, steps: 22, lod: 0.85 }, High: { px: 1, steps: 30, lod: 1 }, Ultra: { px: 2, steps: 44, lod: 1.6 } };
function resize( w = innerWidth, h = innerHeight, ratio = null ) {
  const q = QUALITY[ settings.quality ], r = ratio ?? ( settings.quality === 'Ultra' ? Math.min( q.px, devicePixelRatio ) : q.px * state.scale );
  state.w = Math.max( 2, Math.round( w * r ) ); state.h = Math.max( 2, Math.round( h * r ) );
  renderer.setPixelRatio( 1 ); renderer.setSize( state.w, state.h, false ); fx.setSize( state.w, state.h ); station.water.setSize( Math.round( state.w / 2 ), Math.round( state.h / 2 ) );
  state.mirror = false;   // resizing empties the mirror image, so the next frame has to redraw it or the puddles flash black
}
function setQuality() { state.scale = state.moveScale = 1; settings.volSteps = QUALITY[ settings.quality ].steps; panel?.refresh(); resize(); }

// Trades resolution for smoothness while the view moves, then returns to full resolution once it rests.
function govern( ms, moving ) {
  if ( ! settings.adaptive || settings.quality === 'Ultra' ) return;
  const set = s => { state.scale = s; state.hold = 24; state.avg = 30; resize(); };
  if ( moving ) {
    // Go straight back to the size the last move settled on, instead of visibly stepping down to it again.
    if ( state.rest >= 40 && state.moveScale < 1 ) { state.rest = 0; set( state.moveScale ); return; }
    state.rest = 0; state.avg += ( ms - state.avg ) * 0.10; if ( state.hold -- > 0 ) return;
    if ( state.avg > 36 && state.scale > 0.56 ) set( Math.max( 0.55, state.scale * 0.85 ) ); else if ( state.avg < 21 && state.scale < 1 ) set( Math.min( 1, state.scale * 1.12 ) );
  } else if ( ++ state.rest === 40 ) { state.moveScale = state.scale; if ( state.scale < 1 ) set( 1 ); }
}

// ---- Frame --------------------------------------------------------------------------------------
function frame( dt, bake = 5 ) {
  state.time += dt; U.uTime.value = state.time;
  if ( lighting.updateShadow( camera ) ) lighting.requestBake();
  if ( lighting.bakeStep( camera, bake ) ) fx.still = Math.min( fx.still, 5 );
  const f = settings.fov + settings.lensShift * 100, moved = last.p.distanceToSquared( camera.position ) > 1e-8 || 1 - Math.abs( last.q.dot( camera.quaternion ) ) > 1e-9 || last.f !== f;
  last.p.copy( camera.position ); last.q.copy( camera.quaternion ); last.f = f;
  fx.prepareCamera( moved ); updateLODs( camera, QUALITY[ settings.quality ].lod ); updateDetail( camera.position ); flakes.update( renderer, camera, warming ); station.vegetation.update( camera.position.z ); station.particles.update( camera, lighting, state.h ); station.birds.update( state.time ); renderer.info.reset();
  if ( settings.reflection > 0 && settings.wetness > 0 && ( ! state.mirror || fx.frame % ( moved || fx.still < 4 ? 2 : 4 ) === 0 ) ) { station.water.render( renderer, station.scene, camera ); state.mirror = true; }   // looked up with its own matrix, so a frame of lag is invisible
  fx.render(); return moved;
}

async function still() {
  const ratio = Math.min( 3, 2880 / innerWidth ), keep = state.scale; resize( innerWidth, innerHeight, ratio ); for ( let i = 0; i < 48; i ++ ) frame( 1 / 240, 0 );
  const a = document.createElement( 'a' ); a.href = canvas.toDataURL( 'image/png' ); a.download = 'forgotten-terminal.png'; a.click(); state.scale = keep; resize();
}
let panel = null; panel = new DebugPanel( { lights, cams, quality: setQuality, still } );
resize(); addEventListener( 'resize', () => resize() );
addEventListener( 'keydown', e => {
  if ( e.target.closest?.( '.lil-gui' ) || e.metaKey || e.ctrlKey ) return;
  if ( e.code === 'KeyF' ) { cams.setMode( settings.mode === 'Orbit' ? 'Walk' : 'Orbit' ); panel.refresh(); }
  if ( e.code === 'KeyR' && settings.mode === 'Orbit' ) cams.home( 'Reference photograph' );
  if ( e.code === 'KeyH' ) panel.gui.domElement.toggleAttribute( 'hidden' );
} );

// ---- Warm-up: compile, first shadow map, bounce light -------------------------------------------
const tick = () => new Promise( r => setTimeout( r ) );
progress( 'Compiling shaders' ); await tick(); lighting.updateShadow( camera );
// Compile every shader build now instead of when something is first approached
warming = true; for ( const d of [ 2, 1, 0 ] ) { forceDetail( d ); frame( 0, 0 ); warming = false; progress( null, 0.6 ); await tick(); } forceDetail();
lighting.requestBake();
while ( lighting.cursor >= 0 ) { progress( 'Letting the light settle', 0.4 ); await tick(); lighting.bakeStep( camera, 40 ); }
frame( 0, 0 ); bar.style.width = '100%'; document.getElementById( 'loader' ).classList.add( 'done' );

let paused = false, then = performance.now();
renderer.setAnimationLoop( now => { if ( paused ) return; const ms = now - then; then = now; const dt = Math.min( 0.1, ms / 1000 ); cams.update( dt ); govern( Math.min( ms, 200 ), frame( dt ) ); } );

window.__station = {
  settings, camera, renderer, scene: station.scene, lighting, lights, flakes, cams, panel, fx, U, station, state, frame, lookYaw, resize, pause: v => { paused = v; },
  bakeAll() { lighting.updateShadow( camera ); lighting.requestBake(); while ( lighting.cursor >= 0 ) lighting.bakeStep( camera, 60 ); },
  async shot( name, { frames = 24, w = 1600, h = 900, view, pos, yaw, pitch, look, quality = 0.9 } = {} ) {
    paused = true; if ( view ) cams.home( view, true ); if ( pos ) camera.position.set( ...pos ); if ( look ) camera.lookAt( ...look ); if ( yaw !== undefined ) lookYaw( yaw, pitch || 0 );
    if ( state.w !== w || state.h !== h ) resize( w, h, 1 ); for ( let i = 0; i < frames; i ++ ) frame( 1 / 60, 0 );
    const b = await ( await fetch( canvas.toDataURL( 'image/jpeg', quality ) ) ).blob(); await fetch( `/__shot?name=${ name }`, { method: 'POST', body: b } );
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
};
window.__ready = true;
