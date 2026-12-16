import { StrictMode, Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './globals.css';
import { Go, Link } from './link';
import { Spend } from './pages/Spend';
import { Rules } from './pages/Rules';

// loaded on a first visit: their stylesheets arrive with them and stay
const Home = lazy(() => import('./pages/Home'));
const Changelog = lazy(() => import('./pages/Changelog'));

function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => { const back = () => setPath(location.pathname); addEventListener('popstate', back); return () => removeEventListener('popstate', back); }, []);
  const go = (to: string) => { history.pushState({}, '', to); setPath(to); };
  return (
    <Go.Provider value={go}>
      <nav className="nav"><Link to="/">Home</Link><Link to="/changelog">Changelog</Link><Link to="/spend">Spend</Link><Link to="/rules">Rules</Link></nav>
      <Suspense fallback={null}>
        {path === '/changelog' ? <Changelog /> : path === '/spend' ? <Spend /> : path === '/rules' ? <Rules /> : <Home />}
      </Suspense>
    </Go.Provider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
