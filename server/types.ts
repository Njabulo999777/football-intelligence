export interface MatchRow {
  matchId: number;
  date: string; // YYYY-MM-DD
  dateMs: number;
  time: string;
  comp: string;
  season: number;
  home: string;
  away: string;
  hg: number | null;
  ag: number | null;
  h_shots: number | null;
  a_shots: number | null;
  h_sot: number | null;
  a_sot: number | null;
  h_corners: number | null;
  a_corners: number | null;
  h_xg: number | null;
  a_xg: number | null;
  odds_h: number | null;
  odds_d: number | null;
  odds_a: number | null;
  max_h: number | null;
  max_d: number | null;
  max_a: number | null;
  odds_over: number | null;
  odds_under: number | null;
  max_over: number | null;
  max_under: number | null;
  ah_line: number | null;
  odds_ahh: number | null;
  odds_aha: number | null;
  max_ahh: number | null;
  max_aha: number | null;
  b365_h: number | null;
  b365_d: number | null;
  b365_a: number | null;
  b365_over: number | null;
  b365_under: number | null;
  b365_ahh: number | null;
  b365_aha: number | null;
  avgc_h: number | null;
  avgc_d: number | null;
  avgc_a: number | null;
  avgc_over: number | null;
  avgc_under: number | null;
  close_ah_line: number | null;
  avgc_ahh: number | null;
  avgc_aha: number | null;
  psc_h: number | null;
  psc_d: number | null;
  psc_a: number | null;
  psc_over: number | null;
  psc_under: number | null;
  psc_ahh: number | null;
  psc_aha: number | null;
}

export interface FixtureOddsPreview {
  home: number | null;
  draw: number | null;
  away: number | null;
  over25: number | null;
  under25: number | null;
  provider: string;
}

export interface Fixture {
  date: string;
  time: string;
  kickoffIso: string;
  comp: string;
  home: string;
  away: string;
  source: string;
  oddsPreview?: FixtureOddsPreview | null;
  oddsRow?: MatchRow;
}

export interface PriceInfo {
  mine: number | null;
  book: string;
  best: number | null;
  avg: number | null;
  sharp: number | null;
}

export interface OddsBundle {
  source: string;
  updated: string;
  captured_at: number | null;
  age_basis: string;
  fallback_error: string | null;
  "1x2": { home: PriceInfo | null; draw: PriceInfo | null; away: PriceInfo | null } | null;
  ou25: { over: PriceInfo | null; under: PriceInfo | null } | null;
  btts: { yes: PriceInfo | null; no: PriceInfo | null } | null;
  ah: { line: number; home: PriceInfo | null; away: PriceInfo | null } | null;
}

export interface TeamGameRow {
  matchId: number;
  date: string;
  dateMs: number;
  comp: string;
  season: number;
  team: string;
  opp: string;
  venue: "H" | "A";
  gf: number;
  ga: number;
  sf: number | null;
  sa: number | null;
  sotf: number | null;
  sota: number | null;
  cf: number | null;
  ca: number | null;
  xgf: number | null;
  xga: number | null;
  pts: number;
  gd: number;
  res: "W" | "D" | "L";
}

export interface FormSummary {
  n: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  ppg: number;
  gf_pg: number | null;
  ga_pg: number | null;
  xgf: number | null;
  xga: number | null;
  sf: number | null;
  sa: number | null;
  sotf: number | null;
  sota: number | null;
  cf: number | null;
  ca: number | null;
  g_minus_xg: number | null;
}

export interface MatrixMarkets {
  home: number;
  draw: number;
  away: number;
  over: Record<number, number>;
  btts: number;
  xg_home: number;
  xg_away: number;
  top_scores: Array<[string, number]>;
  clean_sheet_home: number;
  clean_sheet_away: number;
}

export interface ModelProbs {
  home: number;
  draw: number;
  away: number;
  over25: number;
  btts: number;
}

export interface SegmentTrack {
  n: number;
  clv: number;
}

export interface SelectionAssessment {
  candidate_id: string;
  market: string;
  selection: string;
  price: number | null;
  book: string;
  p_model: number;
  p_dc: number | null;
  p_xgb: number | null;
  p_market: number | null;
  p_bet: number;
  edge: number | null;
  raw_edge: number | null;
  agree: boolean;
  value: boolean;
  confidence: "High" | "Medium" | "Low";
  stake: number;
  no_price?: boolean;
  blocked?: string;
  untested?: boolean;
  paper?: boolean;
  track?: SegmentTrack | null;
}

export interface BacktestSummary {
  line: string;
  generated: string;
  weights: { "1x2": number; ou25: number; btts: number };
  segments: Record<string, SegmentTrack>;
  market_better: Record<string, boolean>;
}

export interface PredictionLogEntry {
  analysed_at: string;
  kickoff: string;
  comp: string;
  home: string;
  away: string;
  dc_h: number;
  dc_d: number;
  dc_a: number;
  xgb_h: number;
  xgb_d: number;
  xgb_a: number;
  blend_h: number;
  blend_d: number;
  blend_a: number;
  blend_over25: number;
  blend_btts: number;
  mkt_h: number | null;
  mkt_d: number | null;
  mkt_a: number | null;
  mkt_over: number | null;
  bets: string;
}

export interface SavedReport {
  id: string;
  title: string;
  date: string;
  comp: string;
  markdown: string;
  isExample?: boolean;
}

export interface BetLedgerInput {
  date: string;
  home: string;
  away: string;
  market: "1X2" | "OU25" | "AH";
  selection: string;
  line: number | null;
  odds: number;
  stake: number;
}
