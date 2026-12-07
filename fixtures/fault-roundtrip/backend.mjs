// The fixture's backend: a small API on a port of its own, as a real app's is. Its answers carry what real answers
// carry and a recording must not keep: a session cookie, a token, an email. `hits` counts what reached it.
import { createServer } from 'node:http';

export const SECRETS = {
  jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI3IiwibmFtZSI6IlByaXlhIn0.c2lnbmF0dXJlLW9mLXRoZS1maXh0dXJl',
  email: 'priya.raman@acme-corp.io',
  cookie: 'sid=s3ss10n-0f-th3-f1xtur3',
  apiKey: 'sk_live_' + 'f1xtur3K3yf1xtur3K3y9911',
};

export async function startBackend(port = 0) {
  const errands = [{ id: 1, title: 'Water the plants' }, { id: 2, title: 'Call the bank' }];
  const hits = [];
  const notes = [{ id: 1, title: 'Ideas for the garden' }, { id: 2, title: 'Books to read' }];
  let likes = 0, starred = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    res.setHeader('access-control-allow-origin', req.headers.origin ?? '*');
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE');
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    if (url.pathname !== '/graphql') hits.push(`${req.method} ${url.pathname.replace(/\/\d+$/, '/:id')}`);
    const json = (value, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'set-cookie': `${SECRETS.cookie}; HttpOnly` }); res.end(JSON.stringify(value)); };
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      if (url.pathname === '/api/me') return json({ id: 7, name: 'Priya', email: SECRETS.email, accessToken: SECRETS.jwt, billing: { apiKey: SECRETS.apiKey } });
      if (url.pathname === '/api/errands' && req.method === 'GET') return json(errands);
      if (url.pathname === '/api/errands' && req.method === 'POST') { const errand = { id: errands.length + 1, title: JSON.parse(body || '{}').title ?? 'Untitled' }; errands.push(errand); return json(errand, 201); }
      if (url.pathname === '/api/likes' && req.method === 'POST') return json({ likes: ++likes });
      // the second page (src/Notes.jsx): a list, a save, a rename, a delete, and a tracker
      if (url.pathname === '/api/notes' && req.method === 'GET') return json(notes);
      if (url.pathname === '/api/notes' && req.method === 'POST') { const note = { id: (notes.at(-1)?.id ?? 0) + 1, title: JSON.parse(body || '{}').title ?? 'Untitled' }; notes.push(note); return json(note, 201); }
      const one = /^\/api\/notes\/(\d+)$/.exec(url.pathname), at = one ? notes.findIndex((n) => n.id === Number(one[1])) : -1;
      if (one && at < 0) return json({ error: 'no such note' }, 404);
      if (one && req.method === 'PATCH') { notes[at].title = JSON.parse(body || '{}').title ?? notes[at].title; return json(notes[at]); }
      if (one && req.method === 'DELETE') { notes.splice(at, 1); return json({ ok: true }); }
      if (/^\/api\/notes\/\d+\/pin$/.test(url.pathname) && req.method === 'POST') return json({ ok: true });
      if (url.pathname === '/api/track' && req.method === 'POST') return json({ ok: true });
      // asked for once and kept by the page: its plan and what is switched on
      if (url.pathname === '/api/setup' && req.method === 'GET') return json({ plan: 'free', features: ['notes', 'details', 'archive'] });
      // one address, many operations: a hit is named by its operation, as the page's requests are
      if (url.pathname === '/graphql' && req.method === 'POST') {
        const { operationName: op, variables } = JSON.parse(body || '{}');
        hits.push(`POST /graphql ${op}`);
        if (op === 'ListStats') return json({ data: { stats: { open: errands.length } } });
        if (op === 'StarList') { starred = !!variables?.starred; return json({ data: { starList: { starred } } }); }
        return json({ errors: [{ message: 'unknown operation' }] });
      }
      json({ error: 'not found' }, 404);
    });
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, hits, close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); }) };
}
