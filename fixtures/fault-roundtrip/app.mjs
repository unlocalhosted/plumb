// The fixture's page on a Vite dev server with plumber, pointed at a backend. Used by serve.mjs (by hand) and by
// e2e/fault-roundtrip.test.mjs, which runs it on a copy of this folder.
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { plumb } from '../../dist/hosts/vite.js'; // the fixture has a package.json of its own, so plumber is not found by its name

export async function startApp({ root = fileURLToPath(new URL('.', import.meta.url)), api, port = 0, cacheDir }) {
  const server = await createServer({ root, cacheDir: cacheDir ?? fileURLToPath(new URL('../../node_modules/.vite-fault-roundtrip', import.meta.url)), configFile: false, plugins: [plumb({ watch: false })],
    define: { __API__: JSON.stringify(api) }, logLevel: 'silent',
    optimizeDeps: { include: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client'] },
    oxc: { jsx: { runtime: 'automatic', development: true } }, server: { host: '127.0.0.1', port, strictPort: port !== 0 } });
  await server.listen();
  return { url: `http://127.0.0.1:${server.httpServer.address().port}/`, close: () => server.close() };
}
