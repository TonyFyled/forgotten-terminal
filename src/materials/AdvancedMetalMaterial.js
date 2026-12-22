import { FrontSide, MeshStandardMaterial } from 'three';
import { bakeMetalNoise } from './MetalNoise.js';
import { weatherTexture } from './WeatherMap.js';
import { METAL_PARTS, metalUniforms, PART, setMetalPart } from './MetalConfig.js';
import { patch } from './Materials.js';

/**
 * Painted, corroded iron and steel.
 *
 * A MeshStandardMaterial with the layered corrosion GLSL injected, so lights, shadow maps, light probes, environment
 * reflections and fog keep working as they do on every other surface. All parts share one compiled program: a vertex
 * says which part it belongs to (aData.z), and that picks four rows of parameters from a uniform table. Changing a
 * part with `AdvancedMetalMaterial.configure( 'column', { rust: 0.2 } )` therefore never recompiles anything.
 *
 * `detail` picks how much of the source is compiled in: 2 for surfaces within arm's reach, 1 across a platform, 0 far off.
 */
export class AdvancedMetalMaterial extends MeshStandardMaterial {
  constructor( { side = FrontSide, detail = 2 } = {} ) {
    super( { side } ); this.name = 'metal'; this.shadowSide = FrontSide; this.defines.METAL_ANISO = ''; this.defines.METAL_DETAIL = detail; patch( this, 'metal' );
  }
  static parts = METAL_PARTS;
  static PART = PART;
  static configure( part, values ) { setMetalPart( part, values ); }
  // Runs the GLSL noise generators once and uploads the joint map. Call after the scene is built, before the first frame.
  static prepare( renderer ) {
    const v = bakeMetalNoise( renderer ); metalUniforms.tRelief.value = v.relief; metalUniforms.tPits.value = v.pits; metalUniforms.tCells.value = v.cells; metalUniforms.tWeather.value = weatherTexture( renderer );
  }
}
