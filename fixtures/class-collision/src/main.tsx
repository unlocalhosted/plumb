import './app.css';
import './globals.css';
import { Spend } from './pages/Spend';
import { Rules } from './pages/Rules';
import { Toolbar } from './components/Toolbar';
import { Banner } from './components/Banner';
import { Orders } from './pages/Orders';

export function App() {
  return (
    <>
      <header className="bar">Ledger</header>
      <Toolbar />
      <Banner />
      <Orders />
      <Spend />
      <Rules />
    </>
  );
}
