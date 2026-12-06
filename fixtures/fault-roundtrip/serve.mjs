// The fixture with its backend, for breaking requests by hand: node fixtures/fault-roundtrip/serve.mjs
// (through ~/.claude/bin/dev-server). PORT is the page's port; the backend takes the one after it.
import { startApp } from './app.mjs';
import { startBackend } from './backend.mjs';

const port = Number(process.env.PORT ?? 5490);
const backend = await startBackend(port + 1);
const app = await startApp({ api: backend.url, port });
console.log(`page ${app.url}\nbackend ${backend.url}`);
