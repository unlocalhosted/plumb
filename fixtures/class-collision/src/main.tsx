import './globals.css';
import { Spend } from './pages/Spend';
import { Rules } from './pages/Rules';
import { Toolbar } from './components/Toolbar';
import { Banner } from './components/Banner';

export function App() {
  return (
    <>
      <header className="bar">Ledger</header>
      <Toolbar />
      <Banner />
      <Spend />
      <Rules />
    </>
  );
}
