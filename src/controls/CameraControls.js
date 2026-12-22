import { MathUtils, MOUSE, Raycaster, TOUCH, Vector2, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FirstPersonControls } from './FirstPersonControls.js';
import { settings } from '../settings.js';

// position, look-at point, lens shift
export const VIEWS = {
  'Reference photograph': { p: [ - 10.1, 2.3, 63.6 ], yaw: 19.3, d: 14, shift: 0.077, fov: 60 },
  'Train cab': { p: [ - 1.6, 1.7, 58.6 ], t: [ 2.2, 1.7, 53.6 ] },
  'Along the carriages': { p: [ - 0.4, 1.3, 47.5 ], t: [ 1.4, 1.9, 38 ] },
  'Peeling paint': { p: [ 0.0, 1.55, 50.9 ], t: [ 1.05, 1.75, 50.2 ] },
  'Rust at arm’s length': { p: [ 0.42, 1.5, 53.3 ], t: [ 1.08, 1.3, 53.72 ] },
  'Undercarriage': { p: [ - 0.4, 0.55, 50.6 ], t: [ 1.4, 0.15, 49.0 ] },
  'Luggage and bench': { p: [ - 11.4, 1.25, 56.3 ], t: [ - 14.0, 0.45, 51.2 ] },
  'Ivy pier': { p: [ - 13.6, 2.2, 49.6 ], t: [ - 17, 3.2, 45 ] },
  'Station clock': { p: [ - 12.2, 4.6, 41.4 ], t: [ - 15.5, 6.6, 36 ] },
  'Roof trusses': { p: [ - 2, 13.5, 36 ], t: [ 5, 19.5, 12 ] },
  'Puddle level': { p: [ - 8.6, 0.42, 61.2 ], t: [ - 6.6, 0.9, 50 ] },
  'Far platform': { p: [ 12.6, 1.9, 58.5 ], t: [ 6, 3.2, 38 ] },
  'Towards the head house': { p: [ - 8, 2.2, 30 ], t: [ - 3, 5.2, 78 ] },
  'Open end': { p: [ - 6.4, 1.9, - 46 ], t: [ - 1.5, 5.5, - 84 ] }
};

export class CameraControls {

  constructor( camera, dom, colliders, scene ) {
    this.camera = camera; this.dom = dom; this.scene = scene; this.fps = new FirstPersonControls( camera, dom, colliders ); this.hint = document.getElementById( 'walk-hint' ); this.reticle = document.getElementById( 'reticle' );
    const o = this.orbit = new OrbitControls( camera, dom ); o.enableDamping = true; o.dampingFactor = 0.07; o.minDistance = 0.12; o.maxDistance = 90; o.zoomToCursor = true; o.rotateSpeed = 0.55; o.panSpeed = 0.7; o.zoomSpeed = 0.7; o.maxPolarAngle = Math.PI * 0.97; o.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }; o.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
    dom.addEventListener( 'dblclick', e => this.focus( e ) ); this.fps.lock.addEventListener( 'lock', () => this.status() ); this.fps.lock.addEventListener( 'unlock', () => this.status() );
    this.home( 'Reference photograph', true );
  }

  home( name, instant = false ) {
    const v = VIEWS[ name ]; if ( ! v ) return; const p = new Vector3( ...v.p ), t = v.t ? new Vector3( ...v.t ) : new Vector3( Math.sin( v.yaw * Math.PI / 180 ), 0, - Math.cos( v.yaw * Math.PI / 180 ) ).multiplyScalar( v.d ).add( p );
    const go = { p0: this.camera.position.clone(), t0: this.orbit.target.clone(), p, t, s0: settings.lensShift, s: v.shift || 0, f0: settings.fov, f: v.fov || 58, k: 0 };
    if ( instant || matchMedia( '(prefers-reduced-motion: reduce)' ).matches ) { this.camera.position.copy( p ); this.orbit.target.copy( t ); settings.lensShift = go.s; settings.fov = go.f; this.orbit.update(); this.move = null; } else { this.orbit.enabled = false; this.move = go; }
  }

  setMode( mode ) {
    settings.mode = mode; const walk = mode === 'Walk'; this.move = null; this.orbit.enabled = ! walk;
    if ( walk ) this.fps.enable( true ); else { this.fps.enable( false ); const d = new Vector3(); this.camera.getWorldDirection( d ); this.orbit.target.copy( this.camera.position ).addScaledVector( d, 8 ); settings.lensShift = 0; this.orbit.update(); } this.status();
  }
  status() { const walk = settings.mode === 'Walk'; this.hint.hidden = ! walk || this.fps.lock.isLocked; this.reticle.hidden = ! walk; this.hint.textContent = 'Click to look around. W A S D to walk, Shift to hurry, Space to jump, Esc to release, F for orbit'; }

  // Double-click anything to orbit round it
  focus( e ) {
    if ( settings.mode !== 'Orbit' ) return; const r = this.dom.getBoundingClientRect(), n = new Vector2( ( e.clientX - r.left ) / r.width * 2 - 1, - ( e.clientY - r.top ) / r.height * 2 + 1 ), rc = new Raycaster(); this.camera.updateMatrixWorld(); rc.setFromCamera( n, this.camera );
    const hit = rc.intersectObjects( this.scene.children.filter( o => o.visible && ! o.userData.proxy && o.name !== 'sky' ), true ).find( h => h.object.visible && ! h.object.userData.proxy && ! /glazing|cobweb/.test( h.object.name ) ); if ( ! hit ) return;
    const d = Math.min( this.camera.position.distanceTo( hit.point ), Math.max( 1.6, hit.distance * 0.55 ) ), dir = this.camera.position.clone().sub( hit.point ).normalize(); this.orbit.enabled = false; this.move = { p0: this.camera.position.clone(), t0: this.orbit.target.clone(), p: hit.point.clone().addScaledVector( dir, d ), t: hit.point, s0: settings.lensShift, s: 0, f0: settings.fov, f: settings.fov, k: 0 };
  }

  update( dt ) {
    if ( settings.mode === 'Walk' ) return this.fps.update( dt );
    if ( this.move ) { const m = this.move; m.k = Math.min( 1, m.k + dt / 1.5 ); const e = m.k < 0.5 ? 4 * m.k ** 3 : 1 - ( - 2 * m.k + 2 ) ** 3 / 2; this.camera.position.lerpVectors( m.p0, m.p, e ); this.orbit.target.lerpVectors( m.t0, m.t, e ); settings.lensShift = MathUtils.lerp( m.s0, m.s, e ); settings.fov = MathUtils.lerp( m.f0, m.f, e ); this.camera.lookAt( this.orbit.target ); if ( m.k >= 1 ) { this.move = null; this.orbit.enabled = true; } return; }
    this.orbit.update( dt ); const p = this.camera.position, q = p.clone();                     // stay inside the shed
    p.x = MathUtils.clamp( p.x, - 22, 22 ); p.z = MathUtils.clamp( p.z, - 105, 80 ); const roof = 11.2 + 14.2 * Math.sqrt( Math.max( 0, 1 - ( p.x / 17 ) ** 2 ) ); p.y = MathUtils.clamp( p.y, Math.abs( p.x - 0.1 ) < 4 ? - 0.15 : 0.15, Math.abs( p.x ) > 16.5 ? 11 : roof );
    if ( ! p.equals( q ) ) this.camera.lookAt( this.orbit.target );
  }
}
