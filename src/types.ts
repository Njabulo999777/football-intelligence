export interface CompetitionItem {
  code: string;
  name: string;
}

export interface BootstrapInfo {
  latestResultDate: string;
  totalMatches: number;
  totalTeams: number;
  teams: string[];
  competitions: CompetitionItem[];
  liveSource: boolean;
  sourceNote: string;
  aiAvailable: boolean;
  aiProvider: "gemini" | null;
  weights: { "1x2": number; ou25: number; btts: number };
  dcRho: number;
  dcHomeAdv: Record<string, number>;
  backtestLine: string | null;
  upcomingCount?: number;
}

export interface FixtureOddsPreview {
  home: number | null;
  draw: number | null;
  away: number | null;
  over25: number | null;
  under25: number | null;
  provider: string;
}

export interface FixtureItem {
  date: string;
  time: string;
  kickoffIso: string;
  comp: string;
  home: string;
  away: string;
  source: string;
  oddsPreview?: FixtureOddsPreview | null;
}

export interface ProbabilityPoint {
  outcome: string;
  dc: number;
  bivariate: number;
  form: number;
  blend: number;
  market: number | null;
}

export interface SelectionRow {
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
}

export interface AnalysisResponse {
  markdown: string;
  context: {
    home: string;
    away: string;
    comp: string;
    comp_name: string;
    kickoff: string;
    time: string;
    asof: boolean;
    elo: [number, number];
    pyth: [number, number];
    dcLam: number;
    dcNu: number;
    dcRho: number;
    dcRatings: [string, string];
    probabilities: ProbabilityPoint[];
    scoreMatrix: number[][];
    topScores: Array<[string, number]>;
    margins: {
      home2Plus: number;
      home1: number;
      draw: number;
      away1: number;
      away2Plus: number;
      homeWinToNil: number;
      awayWinToNil: number;
      dnbHome: number;
      dnbAway: number;
      dc1X: number;
      dcX2: number;
      dc12: number;
    };
    ahFair: Array<[number, number]>;
    selections: SelectionRow[];
    verdict: string;
    action: string;
    aiProvider: "gemini" | null;
    marketOverround: number | null;
    result: [number, number] | null;
  };
}

export interface SavedReportItem {
  id: string;
  title: string;
  date: string;
  comp: string;
  markdown: string;
  isExample?: boolean;
}

export interface PredictionLogRow {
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

export interface GradedBetItem {
  id: string;
  date: string;
  home: string;
  away: string;
  market: "1X2" | "OU25" | "AH";
  selection: string;
  line: number | null;
  odds: number;
  stake: number;
  matchLabel: string;
  betLabel: string;
  score: string;
  profit: number | null;
  clv: number | null;
  clvPin: number | null;
  note: string;
}

export interface ClvReportResponse {
  bets: GradedBetItem[];
  settledCount: number;
  totalStaked: number;
  totalProfit: number;
  roi: number | null;
  clvCount: number;
  meanClv: number | null;
  clvCi95: number | null;
  beatClosePct: number | null;
  meanClvPin: number | null;
}
