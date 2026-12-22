// Single source of truth for every live control. GUI, presets and time of day all write here.
export const settings = {
  sunEnabled: true, azimuth: 236, elevation: 37, intensity: 3.0, temperature: 4700, useCustomColor: false, lightColor: '#ffc98a',
  shadowStrength: 1.0, shadowSoftness: 0.5, ambient: 1.5, secondary: 1.0, lamps: 0.6,
  volEnabled: true, volDensity: 0.85, shaftIntensity: 1.0, shaftLength: 70, shaftScatter: 0.42, volSteps: 30, haze: 0.7, fogDensity: 0.15, shaftColor: '#fff0d8',
  // Metal & Corrosion Lab
  rustCoverage: 0.75, rustVariation: 0.6, corrosionDepth: 0.65, rustScale: 1.0, oxidation: 0.5, pitting: 0.6, rustColor: '#ffffff',
  paintCoverage: 0.45, paintFading: 0.5, peeling: 0.6, cracks: 0.5, exposedMetal: 0.35, paintUpper: '#bcb29c', paintLower: '#777866',
  metalRoughness: 0.85, microDetail: 0.8, scratches: 0.5, dents: 0.5, normalStrength: 1.0,
  metalWetness: 0.3, waterStreaks: 0.6, dirt: 0.5, moisture: 0.5,
  decay: 0.55, glassDirt: 1.0,
  wetness: 0.55, reflection: 1.0, ripples: 0.35, waterDepth: 1.0,
  dustDensity: 0.6, dustCount: 9000, windStrength: 0.6, windDirection: 37,
  timeOfDay: 16.8, atmosphereColor: '#fff0da', sky: 1.0,
  exposure: 1.12, bloom: 0.26, ao: 1.0, vignette: 0.35, grain: 0.3, warmth: 0.55, contrast: 0.38, saturation: 1.0, dof: false, dofFocus: 14, dofAperture: 0.35,
  quality: 'High', adaptive: true, taa: true,
  mode: 'Orbit', fov: 60, lensShift: 0.077, walkSpeed: 2.6
};

// The opening look is itself the Golden Hour preset, so the two can never drift apart.
const LOOK = [ 'sunEnabled', 'azimuth', 'elevation', 'intensity', 'temperature', 'useCustomColor', 'shadowStrength', 'shadowSoftness', 'ambient', 'secondary', 'lamps', 'volEnabled', 'volDensity', 'shaftIntensity', 'shaftLength', 'shaftScatter', 'shaftColor', 'haze', 'fogDensity', 'atmosphereColor', 'sky', 'exposure', 'bloom', 'warmth', 'contrast', 'saturation', 'wetness', 'metalWetness', 'timeOfDay' ];
const GOLDEN = Object.fromEntries( LOOK.map( k => [ k, settings[ k ] ] ) );

export const PRESETS = {
  'Golden Hour': GOLDEN,
  'Overcast Afternoon': { ...GOLDEN, azimuth: 236, elevation: 52, intensity: 0.22, temperature: 6900, shadowStrength: 0.7, shadowSoftness: 1, ambient: 1.7, secondary: 1.5, lamps: 0.6, volDensity: 0.3, shaftIntensity: 0.4, shaftScatter: 0.4, haze: 1.1, fogDensity: 0.4, atmosphereColor: '#dfe6ea', sky: 1.05, exposure: 1.3, bloom: 0.15, warmth: 0.05, contrast: 0.3, saturation: 0.85, wetness: 0.85, metalWetness: 0.7, timeOfDay: 14 },
  'Dark and Moody': { ...GOLDEN, azimuth: 246, elevation: 29, intensity: 2.6, temperature: 4800, shadowSoftness: 0.35, ambient: 1.15, secondary: 0.6, lamps: 1.8, volDensity: 0.95, shaftIntensity: 1.25, shaftScatter: 0.6, haze: 0.6, fogDensity: 0.4, atmosphereColor: '#c9d2d4', sky: 0.42, exposure: 1.05, bloom: 0.3, warmth: 0.2, contrast: 0.5, saturation: 0.8, wetness: 0.8, metalWetness: 0.6, timeOfDay: 18 },
  'Bright Morning': { ...GOLDEN, azimuth: 312, elevation: 42, intensity: 3.6, temperature: 5600, shadowSoftness: 0.3, ambient: 1.5, secondary: 1.2, lamps: 0, volDensity: 0.6, shaftIntensity: 0.9, shaftScatter: 0.45, haze: 0.75, fogDensity: 0.17, atmosphereColor: '#fff4e2', sky: 1.15, exposure: 1, bloom: 0.22, warmth: 0.2, contrast: 0.4, saturation: 1, wetness: 0.4, metalWetness: 0.12, timeOfDay: 9 },
  'Late Evening': { ...GOLDEN, azimuth: 246, elevation: 15, intensity: 4.5, temperature: 3100, shadowSoftness: 0.7, ambient: 2, secondary: 1.4, lamps: 2.4, volDensity: 0.45, shaftIntensity: 1.2, shaftLength: 140, shaftScatter: 0.5, haze: 0.8, fogDensity: 0.35, atmosphereColor: '#ffc79a', sky: 0.55, exposure: 1.3, bloom: 0.45, warmth: 0.35, contrast: 0.32, saturation: 0.95, wetness: 0.6, metalWetness: 0.35, timeOfDay: 19.2 }
};

export const DEFAULTS = { ...settings };
export const METAL_KEYS = [ 'rustCoverage', 'rustVariation', 'corrosionDepth', 'rustScale', 'oxidation', 'pitting', 'rustColor', 'paintCoverage', 'paintFading', 'peeling', 'cracks', 'exposedMetal', 'paintUpper', 'paintLower', 'metalRoughness', 'microDetail', 'scratches', 'dents', 'normalStrength', 'metalWetness', 'waterStreaks', 'dirt', 'moisture' ];
export const LIGHT_KEYS = [ 'sunEnabled', 'azimuth', 'elevation', 'intensity', 'temperature', 'useCustomColor', 'lightColor', 'shadowStrength', 'shadowSoftness', 'ambient', 'secondary', 'lamps', 'volEnabled', 'volDensity', 'shaftIntensity', 'shaftLength', 'shaftScatter', 'volSteps', 'haze', 'fogDensity', 'shaftColor', 'timeOfDay', 'atmosphereColor', 'sky', 'exposure', 'bloom' ];
