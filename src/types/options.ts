export interface OptionChainRow {
  strike: number;
  callOI: number;
  putOI: number;
  callChangeOI: number;
  putChangeOI: number;
  callLTP: number;
  putLTP: number;
  /** Premium change vs previous session close, in percent (simulated). */
  callChangePct: number;
  putChangePct: number;
  callIV: number;
  putIV: number;
}

export type OptionChain = OptionChainRow[];

export interface PivotLevels {
  p: number;
  r1: number;
  s1: number;
  r2: number;
  s2: number;
  r3: number;
  s3: number;
}

export interface RiskRewardResult {
  risk: number;
  reward: number;
  rr: number;
  winRateNeeded: number;
}
