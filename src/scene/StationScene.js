import { Scene } from 'three';
import { Roof } from './Roof.js';
import { StationArchitecture } from './StationArchitecture.js';
import { Train } from './Train.js';
import { RailwayTracks } from './RailwayTracks.js';
import { Ground } from './Ground.js';
import { Water } from './Water.js';
import { Vegetation } from './Vegetation.js';
import { Props } from './Props.js';
import { Particles } from '../environment/Particles.js';
import { Birds } from '../environment/Birds.js';
import { buildBakeProxy } from '../lighting/BakeProxy.js';

const tick = () => new Promise( r => setTimeout( r ) );

export class StationScene {
  constructor() { this.scene = new Scene(); this.colliders = []; }

  async build( progress ) {
    const { scene, colliders } = this, steps = [
      [ 'Raising the roof', () => { this.roof = new Roof( scene ); } ],
      [ 'Setting columns and masonry', () => { this.architecture = new StationArchitecture( scene, colliders ); } ],
      [ 'Laying paving', () => { this.ground = new Ground( scene, colliders ); this.water = new Water( this.ground.water ); } ],
      [ 'Laying track', () => { this.tracks = new RailwayTracks( scene ); } ],
      [ 'Shunting the train in', () => { this.train = new Train( scene, colliders ); } ],
      [ 'Leaving luggage behind', () => { this.props = new Props( scene, colliders ); } ],
      [ 'Letting nature back in', () => { this.vegetation = new Vegetation( scene, this.ground ); } ],
      [ 'Settling the dust', () => { this.particles = new Particles(); this.birds = new Birds( scene ); } ]
    ];
    for ( const [ label, fn ] of steps ) { progress( label ); await tick(); const t = performance.now(); fn(); console.info( `${ label }: ${ Math.round( performance.now() - t ) } ms` ); }
    this.proxy = buildBakeProxy( scene );
    scene.traverse( o => { if ( [ 'roof glazing', 'window glazing', 'roof boards', 'sky' ].includes( o.name ) ) o.userData.bake = true; } );
    // Everything below the platform is under the mirror plane, and bare stems are lost in a puddle
    for ( const n of [ 'sleepers', 'ballast', 'rails', 'subgrade', 'platform walls', 'ivy stems', 'cobweb' ] ) scene.traverse( o => { if ( o.name && o.name.startsWith( n ) ) o.userData.noReflect = true; } );
    for ( const n of [ 'sleepers', 'ballast stones', 'paving near', 'rails', 'subgrade' ] ) scene.traverse( o => { if ( o.name && o.name.startsWith( n ) ) o.userData.noBake = true; } );
  }
}
