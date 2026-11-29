// The shape of a `/** @machine */` table (the state oracle `sm`, its spec section 2.4): a phase field, its states, and
// the events that move it. The table is data; the owner's `send` looks the next state up in it, and nothing else writes
// the phase.
export interface MachineState { on?: Record<string, string>; ignores?: string[]; flight?: string; final?: true }
export interface Machine {
  id: string; owner: string; field: string; token?: string; send?: string; function?: string; initial: string;
  cancel?: string[]; states: Record<string, MachineState>; flights?: Record<string, { ifLeft: 'drop' | 'handOff' }>;
}
