# The Forgotten Terminal

An abandoned Victorian railway station, built in Three.js and lit in real time.

**[Open it in your browser](https://forgotten-terminal.vercel.app)** (best on a computer with a good graphics chip)

![The station on a golden morning](shots/preset-golden-hour.jpg)

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5178. `npm run build` writes a static site to `dist/`.

## Getting around

| Input | Action |
| --- | --- |
| Drag / scroll / right-drag | Orbit, zoom to cursor, pan |
| Double-click | Orbit round whatever you clicked, then scroll in to about 12 cm |
| F | Switch between cinematic orbit and first-person walk |
| W A S D, Shift, Space | Walk, hurry, jump (click first to look with the mouse, Esc to release) |
| R | Return to the reference view |
| H | Hide or show the panel |

## Metal and corrosion

The train, track, columns, roof steel, lamps and bench frames share one layered metal material. Paint, undercoat, primer, bare steel, scale rust, pits, dirt and water all come from a single height field measured in metres, so whatever looks raised is also lit, shadowed and wetted as raised.

**Metal & Corrosion Lab** in the panel has groups for corrosion, paint, surface and environment, plus a reset. Every control only changes numbers sent to the graphics card, so nothing recompiles while you drag. The viewpoints *Peeling paint*, *Rust at arm's length* and *Undercarriage* are good places to try it.

To change one kind of part from code:

```js
import { AdvancedMetalMaterial } from './src/materials/AdvancedMetalMaterial.js';
AdvancedMetalMaterial.configure( 'column', { rust: 0.2, cover: 0.35, paint: [ 0.10, 0.12, 0.10 ] } );
```

Parts: `bodyUpper bodyLower carRoof undercarriage interior column truss rail casting lamp furniture fastener handled`. Each value is explained at the top of `src/materials/MetalConfig.js`.

How it is put together:

- `src/shaders/metalNoise.glsl` Perlin, Worley, Voronoi edges, ridged and domain-warped noise. Evaluated once at start-up into three small 3D textures, because evaluating it per pixel per frame is far too slow.
- `src/shaders/metal.frag` the layers, relief, parallax, self-shadowing, scratches, dents and wetness.
- `src/materials/WeatherMap.js` where the seams, rivets, sills and handles are. Painted by the same code that models them, so rust and streaks start in the right places.
- `src/materials/PaintFlakes.js` curled paint flakes as real geometry, placed along broken paint edges and following the paint sliders.
- `src/utils/Detail.js` compiles the shader at three levels of detail and gives each object the lightest one its distance allows (2.7 m and 16.5 m).

## Performance

`Adaptive resolution` (Rendering folder) lowers resolution while the view moves and restores it at rest. If it still feels slow, set Render quality to Medium or Low. Ultra is meant for stills.

## Making the film

The one-minute film of the station (2560 x 1440, 60 fps) is drawn frame by frame, not screen-recorded, so it is smooth however slow the machine. At 315 MB it is too big for this repository. To make it yourself, saved as `video/forgotten-terminal-1440p60.mp4` (about 15 minutes on an M1; keep the tab open):

1. `npm run dev`, and in a second terminal `node tools/film/receiver.mjs video`
2. In the browser console: `const film = await import( '/tools/film/film.js' ); film.render();` and check `film.job` for progress. `film.end()` returns to the normal view.

Everything is at the top of `tools/film/film.js`. `LOOK` holds the settings used only for the film (Ultra, no adaptive resolution, no dust, brightness). `SHOTS` holds each shot's length, camera move, time of day, sun direction (`az`, `el`) and exposure (`ev`). To redo only the ending from one shot onwards: `film.render( { from: film.SHOTS[ 15 ].from, splice: true } )`.

## Layout

- `src/scene` geometry: roof, masonry, train, track, paving, puddles, props, plants
- `src/shaders` GLSL: metal and corrosion, wet stone, water, glass, foliage, dust, raymarched light, AO, temporal resolve, grade
- `src/materials` material definitions, metal parts and noise, texture atlas
- `src/lighting` sun, shadow fitting, baked bounce light, presets and time of day
- `src/environment` post-processing chain, dust, pigeons
- `src/controls`, `src/ui` cameras, walking and collision, control panel
- `src/settings.js` every default and preset
- `tools/film` the film: shots, recorder, MP4 writer

## Credits

Surface scans are from [Poly Haven](https://polyhaven.com) (CC0). `tools/fetch_textures.py` rebuilds them. Everything else is generated in code.
