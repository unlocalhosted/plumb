import './index.css';
import { Card } from './components/card/Card';
import { Bad } from './Bad';
import { Good } from './Good';
export default function App() { return <><Card title="Billing">Text</Card><Bad active /><Good active={false} /></>; }
