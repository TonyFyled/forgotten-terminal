import { Euler, MathUtils, Vector3 } from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { settings } from '../settings.js';
import { floorHeight } from '../scene/Ground.js';
import { bedHeight } from '../scene/RailwayTracks.js';
import { PLAT_L, PLAT_R, TRACK_END, Z1 } from '../scene/Layout.js';

const RADIUS = 0.32, EYE = 1.68, STEP = 0.66, GRAVITY = 9.8;
const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump' };

export const groundAt = ( x, z ) => {
  if ( z > Z1 && ( x < PLAT_L || x > PLAT_R || z > TRACK_END + 1.6 ) ) return Math.max( 0, floorHeight( x, z ) );
  return bedHeight( x, z ) + ( z > Z1 ? 0.03 : 0 );
};

export class FirstPersonControls {

  constructor( camera, dom, colliders ) {
    this.camera = camera; this.dom = dom; this.colliders = colliders; this.enabled = false; this.key = {}; this.vel = new Vector3(); this.vy = 0; this.grounded = true; this.feet = new Vector3(); this.bob = 0; this.eye = EYE;
    this.lock = new PointerLockControls( camera, dom ); this.lock.pointerSpeed = 0.75; this.e = new Euler( 0, 0, 0, 'YXZ' ); this.drag = false;
    addEventListener( 'keydown', ev => { if ( ! this.enabled || ev.target.closest?.( '.lil-gui' ) ) return; const k = KEYS[ ev.code ]; if ( k ) { this.key[ k ] = true; ev.preventDefault(); } } );
    addEventListener( 'keyup', ev => { const k = KEYS[ ev.code ]; if ( k ) this.key[ k ] = false; } );
    addEventListener( 'blur', () => { this.key = {}; } );
    dom.addEventListener( 'click', () => { if ( this.enabled && ! this.lock.isLocked ) this.lock.lock(); } );
    // Where pointer lock is unavailable (embedded views, touch), drag to look instead
    dom.addEventListener( 'pointerdown', ev => { if ( this.enabled && ! this.lock.isLocked ) this.drag = [ ev.clientX, ev.clientY ]; } );
    addEventListener( 'pointerup', () => { this.drag = false; } );
    addEventListener( 'pointermove', ev => { if ( ! this.enabled || ! this.drag || this.lock.isLocked ) return; this.look( ( ev.clientX - this.drag[ 0 ] ) * 0.0035, ( ev.clientY - this.drag[ 1 ] ) * 0.0035 ); this.drag = [ ev.clientX, ev.clientY ]; } );
  }

  look( dx, dy ) { this.e.setFromQuaternion( this.camera.quaternion ); this.e.y -= dx; this.e.x = MathUtils.clamp( this.e.x - dy, - 1.5, 1.5 ); this.e.z = 0; this.camera.quaternion.setFromEuler( this.e ); }

  enable( on ) {
    this.enabled = on; this.key = {}; this.vel.set( 0, 0, 0 ); this.vy = 0;
    if ( on ) { const c = this.camera; this.e.setFromQuaternion( c.quaternion ); this.e.z = 0; c.quaternion.setFromEuler( this.e ); this.feet.set( MathUtils.clamp( c.position.x, - 22, 22 ), 0, MathUtils.clamp( c.position.z, - 100, 80 ) ); this.resolve(); this.feet.y = Math.max( groundAt( this.feet.x, this.feet.z ), c.position.y - EYE ); this.grounded = false; }
    else if ( this.lock.isLocked ) this.lock.unlock();
  }

  // Push the walker out of every solid box he overlaps, along the shallowest axis.
  resolve() {
    const p = this.feet;
    for ( let pass = 0; pass < 3; pass ++ ) { let hit = false;
      for ( const c of this.colliders ) {
        if ( p.y + 1.75 < c.y0 || p.y + 0.35 > c.y1 ) continue;
        const l = p.x - ( c.x0 - RADIUS ), r = c.x1 + RADIUS - p.x, n = p.z - ( c.z0 - RADIUS ), f = c.z1 + RADIUS - p.z; if ( l <= 0 || r <= 0 || n <= 0 || f <= 0 ) continue;
        const m = Math.min( l, r, n, f ); hit = true; if ( m === l ) p.x -= l; else if ( m === r ) p.x += r; else if ( m === n ) p.z -= n; else p.z += f;
      } if ( ! hit ) break; }
    p.x = MathUtils.clamp( p.x, p.z < Z1 ? - 14 : - 22.2, p.z < Z1 ? 14 : 22.2 ); p.z = MathUtils.clamp( p.z, - 112, 80.4 );
  }

  update( dt ) {
    if ( ! this.enabled ) return; dt = Math.min( dt, 0.1 ); const k = this.key, fw = ( k.f ? 1 : 0 ) - ( k.b ? 1 : 0 ), sd = ( k.r ? 1 : 0 ) - ( k.l ? 1 : 0 );
    this.e.setFromQuaternion( this.camera.quaternion ); const y = this.e.y, len = Math.hypot( fw, sd ) || 1, sp = settings.walkSpeed * ( k.run ? 2.1 : 1 );
    const tx = ( - Math.sin( y ) * fw + Math.cos( y ) * sd ) / len * sp, tz = ( - Math.cos( y ) * fw - Math.sin( y ) * sd ) / len * sp, a = 1 - Math.exp( - dt * ( this.grounded ? 11 : 2 ) );
    this.vel.x += ( tx - this.vel.x ) * a; this.vel.z += ( tz - this.vel.z ) * a;
    const n = Math.max( 1, Math.ceil( Math.hypot( this.vel.x, this.vel.z ) * dt / 0.12 ) );
    for ( let i = 0; i < n; i ++ ) { this.feet.x += this.vel.x * dt / n; this.feet.z += this.vel.z * dt / n; this.resolve(); }
    const g = groundAt( this.feet.x, this.feet.z );
    if ( this.grounded && k.jump ) { this.vy = 3.6; this.grounded = false; }
    if ( this.grounded && g < this.feet.y - 0.12 ) this.grounded = false;                // walked off the platform edge
    if ( ! this.grounded ) { this.vy -= GRAVITY * dt; this.feet.y += this.vy * dt; if ( this.feet.y <= g ) { this.feet.y = this.feet.y < g - STEP ? g : Math.max( this.feet.y, g - STEP ); this.vy = 0; this.grounded = true; } }
    if ( this.grounded ) this.feet.y += ( g - this.feet.y ) * ( 1 - Math.exp( - dt * 10 ) );   // steps and kerbs are climbed smoothly
    const v = Math.hypot( this.vel.x, this.vel.z ); this.bob += v * dt * 1.9; const b = this.grounded ? Math.min( 1, v / 2.5 ) * 0.022 : 0;
    this.camera.position.set( this.feet.x, this.feet.y + EYE + Math.sin( this.bob * 2 ) * b, this.feet.z );
  }
}
