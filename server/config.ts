import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(ROOT, ".env") });

export const EXAMPLES_DIR = path.join(ROOT, "examples");

export const GEMINI_API_KEY = (process.env.GEMINI_API_KEY ?? "").trim();
export const ODDS_API_KEY = (process.env.ODDS_API_KEY ?? "").trim();
export const FOOTBALL_DATA_ORG_KEY = (process.env.FOOTBALL_DATA_ORG_KEY ?? "").trim();
export const API_FOOTBALL_KEY = (process.env.API_FOOTBALL_KEY ?? "").trim();

export interface CompetitionConfig {
  code: string;
  name: string;
  fd: string | null;
  espn: string;
  understat: string | null;
  fdorg: string;
  odds_api: string;
  api_football: number;
}

export const COMPETITIONS: Record<string, CompetitionConfig> = {
  EPL: {
    code: "EPL",
    name: "Premier League",
    fd: "E0",
    espn: "eng.1",
    understat: "EPL",
    fdorg: "PL",
    odds_api: "soccer_epl",
    api_football: 39,
  },
  CHAMP: {
    code: "CHAMP",
    name: "Championship",
    fd: "E1",
    espn: "eng.2",
    understat: null,
    fdorg: "ELC",
    odds_api: "soccer_efl_champ",
    api_football: 40,
  },
  LALIGA: {
    code: "LALIGA",
    name: "La Liga",
    fd: "SP1",
    espn: "esp.1",
    understat: "La_Liga",
    fdorg: "PD",
    odds_api: "soccer_spain_la_liga",
    api_football: 140,
  },
  UCL: {
    code: "UCL",
    name: "Champions League",
    fd: null,
    espn: "uefa.champions",
    understat: null,
    fdorg: "CL",
    odds_api: "soccer_uefa_champs_league",
    api_football: 2,
  },
};

export const ELO_START: Record<string, number> = {
  EPL: 1600,
  LALIGA: 1590,
  D1: 1570,
  I1: 1570,
  F1: 1540,
  CHAMP: 1420,
  N1: 1460,
  P1: 1460,
  B1: 1430,
  T1: 1420,
  SC0: 1380,
  G1: 1390,
  AUT: 1370,
  SWZ: 1370,
  DNK: 1370,
  NOR: 1340,
  UCL: 1450,
};

export const N_SEASONS = 3;
export const DATA_MAX_AGE_HOURS = 12;

export function seasonStartYear(d: Date = new Date()): number {
  const m = d.getUTCMonth() + 1;
  const y = d.getUTCFullYear();
  return m >= 7 ? y : y - 1;
}

export const DC_XI = 0.0019;
export const DC_REG = 2.0;
export const DC_MAX_GOALS = 10;
export const DC_LOW_DATA = 8.0;

export const XGB_BURN_IN_DAYS = 150;
export const FORM_WINDOW = 10;

export const DEFAULT_BLEND_W_DC = { "1x2": 0.15, ou25: 0.35, btts: 0.4 };
export const DISAGREE_PP = 0.07;

export const MARKET_SHRINK = 0.5;
export const MIN_EDGE = 0.04;
export const MAX_ODDS = 5.0;
export const KELLY_FRACTION = 0.25;
export const GATE_MIN_BETS = 30;
export const GATE_MIN_CLV = 0.0;
export const MAX_STAKE = 0.02;

export const MY_BOOKMAKERS: string[] = ["betway"];
export const SHARP_BOOKS = ["pinnacle"];
export const EXCHANGES = new Set([
  "betfair_ex_uk",
  "betfair_ex_eu",
  "betfair_ex_au",
  "matchbook",
  "smarkets",
]);
export const ODDS_API_REGIONS = "uk,eu";
export const ODDS_CACHE_MINUTES = 20;
export const ODDS_MAX_AGE_HOURS = 12;

// Free-tier Gemini model alias (via @google/genai Interactions API)
export const GEMINI_MODEL = "gemini-helium";
