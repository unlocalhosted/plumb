import type { Declaration, Finding, Site } from '../report.js';

export interface LedgerEntry {
  /** the entry's shape version (store.ts LEDGER_VERSION); an old line has none */
  v?: number;
  key: string;
  kind: 'debt' | 'exception' | 'decision' | 'declined';
  count?: number;
  resolved?: string;
  why?: string;
  by?: string;
  on?: string;
  inferred?: boolean;
  rule?: string;
  family?: string;
  owner?: string;
  prop?: string;
  authored?: string;
  path?: string;
  anchor?: string;
  value?: string;
  refs?: string[];
  origin?: string;
  tier?: string;
}
export interface LedgerSummary {
  exists: boolean;
  /** accepted tokens no longer in the theme */
  vanished?: number;
  path: string;
  entries: number;
  new: number;
  debt: number;
  /** recorded places whose value is computed at runtime: kept in the ledger, counted apart from debt (12a) */
  unjudged?: number;
  exceptions: number;
  /** places new to the ledger on lines unchanged since it was last written: found by a stricter check or a changed
   * theme, not by new code; counted apart from `new` and never failing */
  before?: number;
  /** broken styles on lines unchanged since the ledger was written: still new (they fail until fixed), but there at setup */
  brokenBefore?: number;
  beforeCause?: 'plumber' | 'theme';
  outOfScope: number;
  stale: number;
  growth: number;
  message: string;
}
export interface LedgerOptions { base?: string; strictLedger?: boolean; changed?: boolean }
export interface FindingGroup {
  entry: LedgerEntry;
  finding: Finding;
  declarations: Declaration[];
  sites: Site[];
}
