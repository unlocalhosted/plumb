import { Home } from './Home.jsx';
import { Pricing } from './Pricing.jsx';
import { Team } from './Team.jsx';

// the app's route table (the team page is named here and linked from nowhere)
export const routes = [
  { path: '/', page: Home },
  { path: '/pricing', page: Pricing },
  { path: '/team', page: Team },
];
