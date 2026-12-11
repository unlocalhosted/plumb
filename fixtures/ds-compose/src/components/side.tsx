import { Indicator } from './indicator';
// the same in a stylesheet: .track gives its glide its own corners; .rail gives its glide other ones
export function Side() { return <nav className="track"><Indicator className="glide" /></nav>; }
export function Rail() { return <nav className="rail"><Indicator className="glide" /></nav>; }
