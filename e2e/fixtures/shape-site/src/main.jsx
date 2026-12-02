import { createRoot } from 'react-dom/client';
import './styles.css';
import { routes } from './routes.jsx';
import { Changelog } from './Changelog.jsx';
import { Nav } from './Nav.jsx';

// a tiny router: the route table, and the changelog, which the table does not name (it is found by its link)
const route = routes.find((r) => r.path === location.pathname);
const Page = route ? route.page : location.pathname === '/changelog' ? Changelog : () => <h1 className="text-3xl">Page not found</h1>;

createRoot(document.getElementById('root')).render(
  <main className="mx-auto max-w-2xl px-6 py-10 font-sans text-gray-900">
    <Nav />
    <Page />
  </main>,
);
