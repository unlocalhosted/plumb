import { createRoot } from 'react-dom/client';
import './styles.css';
import { Settings } from './Settings.jsx';
import { About } from './About.jsx';

// two pages of one app, by path: /about, and the settings everywhere else
createRoot(document.getElementById('root')).render(location.pathname === '/about' ? <About /> : <Settings />);
