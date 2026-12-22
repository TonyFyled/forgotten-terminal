import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only endpoint: lets the app save full-resolution stills (window.__station.shot()) into ./shots
const shotSaver = {
  name: 'shot-saver',
  apply: 'serve',
  configureServer( server ) {
    server.middlewares.use( '/__shot', ( req, res ) => {
      const name = path.basename( new URL( req.url, 'http://x' ).searchParams.get( 'name' ) || 'shot' ).replace( /[^\w.-]/g, '_' );
      const chunks = [];
      req.on( 'data', c => chunks.push( c ) );
      req.on( 'end', () => {
        fs.mkdirSync( 'shots', { recursive: true } );
        fs.writeFileSync( `shots/${ name }.jpg`, Buffer.concat( chunks ) );
        res.end( 'ok' );
      } );
    } );
  }
};

export default defineConfig( {
  base: './',
  plugins: [ shotSaver ],
  assetsInclude: [ '**/*.glsl' ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { port: 5178, strictPort: true, watch: { ignored: [ '**/shots/**', '**/public/**' ] } }
} );
