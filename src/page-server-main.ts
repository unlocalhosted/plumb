import './native-memory.js';
// The kept page server's own process, started by page-server.ts keptServer: node page-server-main.js <root> <origin>
import { runKeptServer } from './page-server.js';

const [root, origin] = process.argv.slice(2);
if (!root || !origin) { process.stderr.write('usage: page-server-main.js <root> <origin>\n'); process.exit(2); }
runKeptServer(root, origin).catch(error => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`); process.exit(1); });
