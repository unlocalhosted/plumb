// The fixture on a dev server with plumber, for looking at the states row by hand: node fixtures/every-state-data/serve.mjs
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { plumb } from '../../dist/hosts/vite.js'; // the fixture has a package.json of its own, so plumber is not found by its name

const root = fileURLToPath(new URL('.', import.meta.url));
const server = await createServer({ root, cacheDir: fileURLToPath(new URL('../../node_modules/.vite-every-state-data', import.meta.url)), configFile: false, plugins: [plumb({ watch: false })],
  optimizeDeps: { include: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client'] },
  oxc: { jsx: { runtime: 'automatic', development: true } }, server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5480), strictPort: true } });
await server.listen();
server.printUrls();
