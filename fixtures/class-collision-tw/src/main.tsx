import './styles.css';
import { Spend } from './pages/Spend';
import { Rules } from './pages/Rules';

export function App() {
  return (
    <main>
      <header className="bar">Ledger</header>
      <Spend />
      <Rules />
    </main>
  );
}
