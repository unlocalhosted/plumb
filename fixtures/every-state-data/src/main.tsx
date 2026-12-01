import { createRoot } from 'react-dom/client';
import './styles.css';
import { Reviews } from './Reviews';
import { Questions } from './Questions';
import { Save } from './Save';
import { Note } from './Note';
import { Subscribe } from './Subscribe';
import { Stock } from './Stock';

createRoot(document.getElementById('root')!).render(
  <main className="page">
    <h1>Linen watch strap</h1>
    <p className="lede">Soft, washable, and it fits every 20 mm lug.</p>
    <Stock />
    <Save />
    <Reviews />
    <Questions />
    <Note />
    <Subscribe />
  </main>,
);
