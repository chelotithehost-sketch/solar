import { build } from 'esbuild';
const common = { bundle: true, logLevel: 'info' };
await build({ ...common, entryPoints: ['src/client/main.ts'], outfile: 'public/app.js', platform: 'browser', target: 'es2020', minify: true });
await build({ ...common, entryPoints: ['src/server/index.ts'], outfile: 'dist/server.js', platform: 'node', target: 'node18', format: 'cjs', packages: 'external' });
