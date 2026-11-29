// The shape of a `/** @machine */` table (the state oracle `sm`, its spec section 2.4): a phase field, its states, and
// the events that move it. The table is data; the owner's `send` looks the next state up in it, and nothing else writes
// the phase.
export interface MachineState { on?: Record<string, string>; ignores?: string[]; flight?: string; final?: true }
/** A flight: what happens to an answer that lands after its state was left; the event its code sends when the answer is
 * slow; whether the code compares the phase after its guard (sm spec 16.2). */
export interface MachineFlight { ifLeft: 'drop' | 'handOff'; timeout?: string; checksPhase?: boolean }
/** What must always hold, one kind each, checked by everystate (sm spec 16.1). */
export type MachinePromise = { why?: string } & (
  | { answered: string } | { oneAtATime: string } | { settles: string | string[] } | { tla: string }
);
export interface Machine {
  id: string; owner: string; field: string; token?: string; send?: string; function?: string; initial: string;
  cancel?: string[]; states: Record<string, MachineState>; flights?: Record<string, MachineFlight>;
  promises?: Record<string, MachinePromise>;
}
