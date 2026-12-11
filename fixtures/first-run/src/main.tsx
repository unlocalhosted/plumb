import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { Home } from './pages/Home';
import { Templates } from './pages/Templates';
import { Standards } from './pages/Standards';
import { FilmPage } from './pages/FilmPage';
import { Rules } from './pages/Rules';

const pages: Record<string, () => React.JSX.Element> = { '/': Home, '/templates': Templates, '/standards': Standards, '/film': FilmPage, '/samples': () => <App width={120} />, '/rules': Rules };
const Page = pages[location.pathname] ?? Home;
createRoot(document.getElementById('root')!).render(<Page />);
