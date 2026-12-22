import GUI from 'lil-gui';
import { PRESETS, settings } from '../settings.js';
import { VIEWS } from '../controls/CameraControls.js';

export class DebugPanel {

  constructor( { lights, cams, quality, still } ) {
    const g = this.gui = new GUI( { title: 'Station render controls', width: 308 } ), s = settings, sun = () => lights.sun(), light = () => lights.light(), look = () => lights.look();
    const refresh = this.refresh = () => g.controllersRecursive().forEach( c => c.updateDisplay() );
    const state = { preset: 'Golden Hour', view: 'Reference photograph' };
    g.add( s, 'mode', { 'Cinematic orbit': 'Orbit', 'First-person walk': 'Walk' } ).name( 'Camera mode' ).onChange( v => { cams.setMode( v ); document.activeElement?.blur(); } );
    g.add( state, 'view', Object.keys( VIEWS ) ).name( 'Viewpoint' ).onChange( v => { if ( s.mode !== 'Orbit' ) cams.setMode( 'Orbit' ); cams.home( v ); refresh(); } );
    g.add( state, 'preset', Object.keys( PRESETS ) ).name( 'Preset' ).onChange( v => { lights.preset( v ); refresh(); } );

    const a = g.addFolder( 'Sun direction' );
    a.add( s, 'azimuth', 0, 360, 0.5 ).name( 'Azimuth °' ).onChange( sun ); a.add( s, 'elevation', - 5, 88, 0.5 ).name( 'Elevation °' ).onChange( sun ); a.add( s, 'timeOfDay', 5, 21, 0.05 ).name( 'Time of day (h)' ).onChange( () => { lights.timeOfDay(); refresh(); } );

    const l = g.addFolder( 'Lighting' );
    l.add( s, 'sunEnabled' ).name( 'Sunlight' ).onChange( light ); l.add( s, 'intensity', 0, 8, 0.05 ).name( 'Sun intensity' ).onChange( light ); l.add( s, 'temperature', 1800, 9500, 50 ).name( 'Colour temperature K' ).onChange( () => { s.useCustomColor = false; refresh(); light(); } );
    l.addColor( s, 'lightColor' ).name( 'Light colour' ).onChange( () => { s.useCustomColor = true; refresh(); light(); } ); l.add( s, 'useCustomColor' ).name( 'Use custom colour' ).onChange( light );
    l.add( s, 'shadowStrength', 0, 1, 0.01 ).name( 'Shadow strength' ).onChange( light ); l.add( s, 'shadowSoftness', 0, 1, 0.01 ).name( 'Shadow softness' ).onChange( look ); l.add( s, 'ambient', 0, 3, 0.01 ).name( 'Ambient and bounce' ).onChange( look ); l.add( s, 'secondary', 0, 4, 0.01 ).name( 'Secondary skylight' ).onChange( look ); l.add( s, 'lamps', 0, 5, 0.05 ).name( 'Lamps' ).onChange( look ); l.add( s, 'sky', 0, 2, 0.01 ).name( 'Sky brightness' ).onChange( light );
    l.add( { f: () => { lights.resetLighting(); refresh(); } }, 'f' ).name( 'Reset lighting settings' );

    const v = g.addFolder( 'Atmosphere' );
    v.add( s, 'volEnabled' ).name( 'Volumetric light' ).onChange( look ); v.add( s, 'volDensity', 0, 2, 0.01 ).name( 'Volumetric density' ).onChange( look ); v.add( s, 'shaftIntensity', 0, 4, 0.01 ).name( 'Shaft intensity' ).onChange( look ); v.add( s, 'shaftLength', 4, 160, 1 ).name( 'Shaft length m' ).onChange( look ); v.add( s, 'shaftScatter', - 0.2, 0.9, 0.01 ).name( 'Scatter anisotropy' ).onChange( look ); v.addColor( s, 'shaftColor' ).name( 'Shaft colour' ).onChange( look ); v.add( s, 'volSteps', 8, 72, 1 ).name( 'Raymarch steps' ).onChange( look );
    v.add( s, 'haze', 0, 3, 0.01 ).name( 'Atmospheric haze' ).onChange( look ); v.add( s, 'fogDensity', 0, 2, 0.01 ).name( 'Fog density' ).onChange( look ); v.addColor( s, 'atmosphereColor' ).name( 'Atmosphere colour' ).onChange( light );

    // Everything here writes uniforms, so the ironwork answers while a slider is still moving
    const lab = g.addFolder( 'Metal & Corrosion Lab' ).close(), slider = ( f, key, name, hi = 1, lo = 0 ) => f.add( s, key, lo, hi, 0.01 ).name( name ).onChange( look );
    const co = lab.addFolder( 'Corrosion' ); slider( co, 'rustCoverage', 'Rust coverage' ); slider( co, 'rustVariation', 'Rust colour variation' ); slider( co, 'corrosionDepth', 'Corrosion depth' ); slider( co, 'rustScale', 'Rust patch scale', 3, 0.3 ); slider( co, 'oxidation', 'Oxidation intensity' ); slider( co, 'pitting', 'Pitting intensity' ); co.addColor( s, 'rustColor' ).name( 'Rust tint' ).onChange( look );
    const pa = lab.addFolder( 'Paint' ); slider( pa, 'paintCoverage', 'Remaining paint' ); slider( pa, 'paintFading', 'Paint fading' ); slider( pa, 'peeling', 'Peeling intensity' ); slider( pa, 'cracks', 'Crack density' ); slider( pa, 'exposedMetal', 'Exposed metal' ); pa.addColor( s, 'paintUpper' ).name( 'Carriage paint, upper' ).onChange( look ); pa.addColor( s, 'paintLower' ).name( 'Carriage paint, lower' ).onChange( look );
    const su = lab.addFolder( 'Surface' ); slider( su, 'metalRoughness', 'Roughness' ); slider( su, 'microDetail', 'Micro-surface detail' ); slider( su, 'scratches', 'Scratch intensity' ); slider( su, 'dents', 'Dent intensity' ); slider( su, 'normalStrength', 'Normal strength', 2 );
    const we = lab.addFolder( 'Environment' ); slider( we, 'metalWetness', 'Wetness' ); slider( we, 'waterStreaks', 'Water streak intensity' ); slider( we, 'dirt', 'Dirt accumulation' ); slider( we, 'moisture', 'Moisture distribution' );
    lab.add( { f: () => { lights.resetMetal(); refresh(); } }, 'f' ).name( 'Reset material settings' );

    const m = g.addFolder( 'Ground, walls and glass' ).close();
    m.add( s, 'decay', 0, 1, 0.01 ).name( 'Plaster decay' ).onChange( look ); m.add( s, 'glassDirt', 0, 1.6, 0.01 ).name( 'Glass dirt' ).onChange( () => { look(); lights.lighting.shadowDirty = true; } );
    m.add( s, 'wetness', 0, 1, 0.01 ).name( 'Wetness' ).onChange( look ); m.add( s, 'reflection', 0, 2, 0.01 ).name( 'Reflection strength' ).onChange( look ); m.add( s, 'ripples', 0, 2, 0.01 ).name( 'Ripples' ).onChange( look ); m.add( s, 'waterDepth', 0.3, 3, 0.01 ).name( 'Water depth' ).onChange( look );

    const e = g.addFolder( 'Environment' ).close();
    e.add( s, 'dustDensity', 0, 2, 0.01 ).name( 'Dust density' ).onChange( look ); e.add( s, 'dustCount', 0, 24000, 500 ).name( 'Particle count' ).onChange( look ); e.add( s, 'windStrength', 0, 3, 0.01 ).name( 'Wind strength' ).onChange( look ); e.add( s, 'windDirection', 0, 360, 1 ).name( 'Wind direction °' ).onChange( look );

    const c = g.addFolder( 'Camera' ).close();
    c.add( s, 'fov', 25, 90, 1 ).name( 'Field of view °' ); c.add( s, 'lensShift', - 0.2, 0.2, 0.001 ).name( 'Lens shift' ); c.add( s, 'walkSpeed', 0.8, 8, 0.1 ).name( 'Walking speed m/s' ); c.add( s, 'dof' ).name( 'Depth of field' ).onChange( look ); c.add( s, 'dofFocus', 0.5, 80, 0.1 ).name( 'Focus distance m' ).onChange( look ); c.add( s, 'dofAperture', 0.02, 1.5, 0.01 ).name( 'Aperture' ).onChange( look );

    const p = g.addFolder( 'Rendering' ).close();
    p.add( s, 'exposure', 0.2, 3, 0.01 ).name( 'Exposure' ); p.add( s, 'bloom', 0, 1.5, 0.01 ).name( 'Bloom' ); p.add( s, 'ao', 0, 1.5, 0.01 ).name( 'Ambient occlusion' ).onChange( look ); p.add( s, 'warmth', 0, 1, 0.01 ).name( 'Grade warmth' ); p.add( s, 'contrast', 0, 1.2, 0.01 ).name( 'Grade contrast' ); p.add( s, 'saturation', 0, 1.6, 0.01 ).name( 'Saturation' ); p.add( s, 'vignette', 0, 1.2, 0.01 ).name( 'Vignette' ); p.add( s, 'grain', 0, 1.5, 0.01 ).name( 'Film grain' );
    p.add( s, 'quality', [ 'Low', 'Medium', 'High', 'Ultra' ] ).name( 'Render quality' ).onChange( quality ); p.add( s, 'adaptive' ).name( 'Adaptive resolution' ).onChange( quality ); p.add( s, 'taa' ).name( 'Temporal antialiasing' ).onChange( look );
    p.add( { f: still }, 'f' ).name( 'Save still image' ); p.add( { f: () => { lights.resetAll(); state.preset = 'Golden Hour'; refresh(); } }, 'f' ).name( 'Reset everything' );
    if ( innerWidth < 760 ) g.close();
  }
}
