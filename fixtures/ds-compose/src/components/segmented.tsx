import { Indicator } from './indicator';
import { Pad } from './pad';
// the indicator takes its track's pill shape; the second strip gives it corners its track doesn't have
export function Segmented() {
  return <div className="relative inline-flex rounded-full"><Indicator className="rounded-full" /><Pad className="rounded-[3px]">Day</Pad></div>;
}
export function Squared() {
  return <div className="relative inline-flex rounded-md"><Indicator className="rounded-full" /></div>;
}
