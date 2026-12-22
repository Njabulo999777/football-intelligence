import * as cfg from "./config.ts";
import { scoreMatrix } from "./dixonColes.ts";
import { fromMatrix } from "./markets.ts";
import { Resolver } from "./teams.ts";
import type { Fixture, MatchRow, OddsBundle, PriceInfo } from "./types.ts";

const FD_BASE = "https://football-data.co.uk";

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseFdDate(raw: string): { iso: string; ms: number } | null {
  const s = raw.trim();
  if (!s) return null;
  // Formats: DD/MM/YYYY or DD/MM/YY or YYYY-MM-DD
  let y = 0, m = 0, d = 0;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    [y, m, d] = s.slice(0, 10).split("-").map(Number);
  } else if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) {
    const parts = s.split("/").map(Number);
    d = parts[0];
    m = parts[1];
    y = parts[2] < 100 ? 2000 + parts[2] : parts[2];
  } else {
    return null;
  }
  if (!y || !m || !d) return null;
  const iso = `${y.toString().padStart(4, "0")}-${m.toString().padStart(2, "0")}-${d
    .toString()
    .padStart(2, "0")}`;
  const ms = Date.UTC(y, m - 1, d);
  return Number.isFinite(ms) ? { iso, ms } : null;
}

function toNum(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toOdds(v: string | undefined): number | null {
  const n = toNum(v);
  return n !== null && n > 1.0 ? n : null;
}

function pickFirstOddsSet(
  row: Record<string, string>,
  sets: string[][]
): Array<number | null> {
  for (const cols of sets) {
    const vals = cols.map((c) => toOdds(row[c]));
    if (vals.every((v) => v !== null)) return vals;
  }
  return new Array(sets[0].length).fill(null);
}

function parseFdCsv(text: string, compOverride: string | null, season: number): MatchRow[] {
  const clean = text.replace(/^\uFEFF/, "");
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]);
  const divMap: Record<string, string> = { E0: "EPL", E1: "CHAMP", SP1: "LALIGA" };
  const rows: MatchRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 5) continue;
    const r: Record<string, string> = {};
    for (let j = 0; j < header.length && j < cols.length; j++) {
      r[header[j]] = cols[j];
    }
    const home = r["HomeTeam"]?.trim();
    const away = r["AwayTeam"]?.trim();
    if (!home || !away) continue;
    const comp = compOverride ?? divMap[r["Div"]?.trim() ?? ""];
    if (!comp) continue;
    const dt = parseFdDate(r["Date"] ?? "");
    if (!dt) continue;

    const [odds_h, odds_d, odds_a] = pickFirstOddsSet(r, [
      ["PSH", "PSD", "PSA"],
      ["AvgH", "AvgD", "AvgA"],
      ["B365H", "B365D", "B365A"],
    ]);
    const [max_h, max_d, max_a] = pickFirstOddsSet(r, [["MaxH", "MaxD", "MaxA"]]);
    const [odds_over, odds_under] = pickFirstOddsSet(r, [
      ["P>2.5", "P<2.5"],
      ["Avg>2.5", "Avg<2.5"],
      ["B365>2.5", "B365<2.5"],
    ]);
    const [max_over, max_under] = pickFirstOddsSet(r, [["Max>2.5", "Max<2.5"]]);
    const [odds_ahh, odds_aha] = pickFirstOddsSet(r, [
      ["PAHH", "PAHA"],
      ["AvgAHH", "AvgAHA"],
      ["B365AHH", "B365AHA"],
    ]);
    const [max_ahh, max_aha] = pickFirstOddsSet(r, [["MaxAHH", "MaxAHA"]]);

    rows.push({
      matchId: 0,
      date: dt.iso,
      dateMs: dt.ms,
      time: r["Time"]?.trim() || "",
      comp,
      season: season || cfg.seasonStartYear(new Date(dt.ms)),
      home,
      away,
      hg: toNum(r["FTHG"]),
      ag: toNum(r["FTAG"]),
      h_shots: toNum(r["HS"]),
      a_shots: toNum(r["AS"]),
      h_sot: toNum(r["HST"]),
      a_sot: toNum(r["AST"]),
      h_corners: toNum(r["HC"]),
      a_corners: toNum(r["AC"]),
      h_xg: toNum(r["HxG"]),
      a_xg: toNum(r["AxG"]),
      odds_h,
      odds_d,
      odds_a,
      max_h,
      max_d,
      max_a,
      odds_over,
      odds_under,
      max_over,
      max_under,
      ah_line: toNum(r["AHh"]),
      odds_ahh,
      odds_aha,
      max_ahh,
      max_aha,
      b365_h: toOdds(r["B365H"]),
      b365_d: toOdds(r["B365D"]),
      b365_a: toOdds(r["B365A"]),
      b365_over: toOdds(r["B365>2.5"]),
      b365_under: toOdds(r["B365<2.5"]),
      b365_ahh: toOdds(r["B365AHH"]),
      b365_aha: toOdds(r["B365AHA"]),
      avgc_h: toOdds(r["AvgCH"]),
      avgc_d: toOdds(r["AvgCD"]),
      avgc_a: toOdds(r["AvgCA"]),
      avgc_over: toOdds(r["AvgC>2.5"]),
      avgc_under: toOdds(r["AvgC<2.5"]),
      close_ah_line: toNum(r["AHCh"]),
      avgc_ahh: toOdds(r["AvgCAHH"]),
      avgc_aha: toOdds(r["AvgCAHA"]),
      psc_h: toOdds(r["PSCH"]),
      psc_d: toOdds(r["PSCD"]),
      psc_a: toOdds(r["PSCA"]),
      psc_over: toOdds(r["PC>2.5"]),
      psc_under: toOdds(r["PC<2.5"]),
      psc_ahh: toOdds(r["PCAHH"]),
      psc_aha: toOdds(r["PCAHA"]),
    });
  }
  return rows;
}

async function fetchWithTimeout(url: string, ms = 6000, headers?: Record<string, string>): Promise<Response> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, headers });
  } finally {
    clearTimeout(id);
  }
}

function seasonCode(y: number): string {
  return `${String(y % 100).padStart(2, "0")}${String((y + 1) % 100).padStart(2, "0")}`;
}

/**
 * Deterministic seeded PRNG (Mulberry32) for fallback match dataset when live feeds are unreachable.
 */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function samplePoisson(lam: number, rand: () => number): number {
  const L = Math.exp(-lam);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand();
  } while (p > L && k < 9);
  return k - 1;
}

interface ClubSeed {
  name: string;
  att: number;
  dfn: number;
}

const LEAGUE_CLUBS: Record<string, ClubSeed[]> = {
  EPL: [
    { name: "Arsenal", att: 0.42, dfn: 0.42 },
    { name: "Liverpool", att: 0.45, dfn: 0.36 },
    { name: "Man City", att: 0.44, dfn: 0.34 },
    { name: "Chelsea", att: 0.28, dfn: 0.22 },
    { name: "Aston Villa", att: 0.24, dfn: 0.16 },
    { name: "Newcastle", att: 0.22, dfn: 0.18 },
    { name: "Tottenham", att: 0.24, dfn: 0.14 },
    { name: "Brighton", att: 0.15, dfn: 0.12 },
    { name: "Bournemouth", att: 0.14, dfn: 0.10 },
    { name: "Fulham", att: 0.10, dfn: 0.10 },
    { name: "Brentford", att: 0.12, dfn: 0.04 },
    { name: "Nott'm Forest", att: 0.08, dfn: 0.16 },
    { name: "Man United", att: 0.08, dfn: 0.08 },
    { name: "Crystal Palace", att: 0.04, dfn: 0.06 },
    { name: "Everton", att: -0.08, dfn: 0.08 },
    { name: "West Ham", att: 0.02, dfn: -0.06 },
    { name: "Wolves", att: -0.06, dfn: -0.10 },
    { name: "Leeds", att: -0.02, dfn: -0.04 },
    { name: "Sunderland", att: -0.08, dfn: -0.06 },
    { name: "Hull", att: -0.10, dfn: -0.08 },
  ],
  CHAMP: [
    { name: "Burnley", att: 0.22, dfn: 0.26 },
    { name: "Sheffield United", att: 0.20, dfn: 0.20 },
    { name: "Middlesbrough", att: 0.18, dfn: 0.10 },
    { name: "Coventry", att: 0.16, dfn: 0.08 },
    { name: "West Brom", att: 0.12, dfn: 0.16 },
    { name: "Norwich", att: 0.14, dfn: 0.04 },
    { name: "Ipswich", att: 0.22, dfn: 0.14 },
    { name: "Leicester", att: 0.24, dfn: 0.14 },
    { name: "Watford", att: 0.08, dfn: 0.04 },
    { name: "Blackburn", att: 0.06, dfn: 0.06 },
    { name: "Bristol City", att: 0.04, dfn: 0.06 },
    { name: "Millwall", att: -0.02, dfn: 0.10 },
    { name: "Swansea", att: 0.02, dfn: 0.02 },
    { name: "Preston", att: -0.04, dfn: 0.02 },
    { name: "Stoke", att: -0.02, dfn: -0.02 },
    { name: "QPR", att: -0.06, dfn: -0.06 },
    { name: "Derby", att: -0.04, dfn: -0.02 },
    { name: "Portsmouth", att: -0.10, dfn: -0.12 },
  ],
  LALIGA: [
    { name: "Real Madrid", att: 0.48, dfn: 0.40 },
    { name: "Barcelona", att: 0.50, dfn: 0.34 },
    { name: "Ath Madrid", att: 0.32, dfn: 0.40 },
    { name: "Ath Bilbao", att: 0.24, dfn: 0.28 },
    { name: "Villarreal", att: 0.24, dfn: 0.10 },
    { name: "Sociedad", att: 0.14, dfn: 0.22 },
    { name: "Betis", att: 0.16, dfn: 0.14 },
    { name: "Girona", att: 0.14, dfn: 0.06 },
    { name: "Osasuna", att: 0.06, dfn: 0.08 },
    { name: "Celta", att: 0.10, dfn: -0.04 },
    { name: "Mallorca", att: -0.02, dfn: 0.14 },
    { name: "Sevilla", att: 0.04, dfn: 0.04 },
    { name: "Vallecano", att: 0.02, dfn: 0.06 },
    { name: "Getafe", att: -0.12, dfn: 0.16 },
    { name: "Valencia", att: -0.04, dfn: 0.02 },
    { name: "Alaves", att: -0.08, dfn: -0.04 },
    { name: "Espanol", att: -0.10, dfn: -0.10 },
    { name: "Las Palmas", att: -0.12, dfn: -0.14 },
  ],
  UCL: [
    { name: "Real Madrid", att: 0.48, dfn: 0.40 },
    { name: "Barcelona", att: 0.50, dfn: 0.34 },
    { name: "Liverpool", att: 0.45, dfn: 0.36 },
    { name: "Arsenal", att: 0.42, dfn: 0.42 },
    { name: "Man City", att: 0.44, dfn: 0.34 },
    { name: "Bayern Munich", att: 0.46, dfn: 0.32 },
    { name: "Inter", att: 0.38, dfn: 0.38 },
    { name: "Paris SG", att: 0.40, dfn: 0.28 },
    { name: "Leverkusen", att: 0.32, dfn: 0.22 },
    { name: "Ath Madrid", att: 0.32, dfn: 0.40 },
    { name: "Dortmund", att: 0.28, dfn: 0.16 },
    { name: "Milan", att: 0.24, dfn: 0.18 },
    { name: "Benfica", att: 0.20, dfn: 0.14 },
    { name: "Sp Lisbon", att: 0.24, dfn: 0.18 },
  ],
};

function buildFallbackDataset(todayMs: number): { matches: MatchRow[]; fixtures: Fixture[] } {
  const rand = mulberry32(20261222);
  const matches: MatchRow[] = [];
  const baseMu = Math.log(1.26);
  const compAdv: Record<string, number> = { EPL: 0.25, CHAMP: 0.27, LALIGA: 0.28, UCL: 0.22 };

  // Generate 24 months of realistic completed league rounds up to 2 days before today
  const startMs = todayMs - 720 * 86400_000;
  const endMs = todayMs - 2 * 86400_000;

  for (const [comp, clubs] of Object.entries(LEAGUE_CLUBS)) {
    const n = clubs.length;
    const roundStepMs = comp === "UCL" ? 18 * 86400_000 : 7 * 86400_000;
    let tMs = startMs + (comp === "CHAMP" ? 1 : comp === "LALIGA" ? 2 : 0) * 86400_000;
    let round = 0;

    while (tMs <= endMs) {
      // Skip June-July off-season
      const month = new Date(tMs).getUTCMonth() + 1;
      if (month === 6 || month === 7) {
        tMs += roundStepMs;
        continue;
      }

      // Pair clubs via circle method
      const order = clubs.map((_, idx) => idx);
      const rot = round % (n - 1);
      const rotated = [order[0], ...order.slice(1 + rot), ...order.slice(1, 1 + rot)];
      const pairsCount = comp === "UCL" ? Math.min(6, Math.floor(n / 2)) : Math.floor(n / 2);

      for (let p = 0; p < pairsCount; p++) {
        const flip = (round + p) % 2 === 1;
        const hClub = clubs[flip ? rotated[n - 1 - p] : rotated[p]];
        const aClub = clubs[flip ? rotated[p] : rotated[n - 1 - p]];

        const lam = Math.exp(baseMu + compAdv[comp] + hClub.att - aClub.dfn);
        const nu = Math.exp(baseMu + aClub.att - hClub.dfn);
        const hg = samplePoisson(lam, rand);
        const ag = samplePoisson(nu, rand);

        const M = scoreMatrix(lam, nu, -0.045);
        const mk = fromMatrix(M);
        // Simulate realistic bookmaker margin (~4.5% pre-closing, ~2.8% closing) + noise
        const nH = Math.max(0.06, mk.home + (rand() - 0.5) * 0.04);
        const nD = Math.max(0.10, mk.draw + (rand() - 0.5) * 0.03);
        const nA = Math.max(0.06, mk.away + (rand() - 0.5) * 0.04);
        const ns = nH + nD + nA;
        const pH = nH / ns, pD = nD / ns, pA = nA / ns;

        const vigPre = 1.048;
        const vigClose = 1.028;
        const round2 = (x: number) => Math.max(1.06, Math.round(x * 100) / 100);

        const avgc_h = round2(1 / (mk.home * vigClose));
        const avgc_d = round2(1 / (mk.draw * vigClose));
        const avgc_a = round2(1 / (mk.away * vigClose));
        const b365_h = round2(1 / (pH * vigPre));
        const b365_d = round2(1 / (pD * vigPre));
        const b365_a = round2(1 / (pA * vigPre));

        const pOv = Math.max(0.2, Math.min(0.8, mk.over[2.5] + (rand() - 0.5) * 0.035));
        const b365_over = round2(1 / (pOv * 1.05));
        const b365_under = round2(1 / ((1 - pOv) * 1.05));
        const avgc_over = round2(1 / (mk.over[2.5] * 1.03));
        const avgc_under = round2(1 / ((1 - mk.over[2.5]) * 1.03));

        const ah_line = Math.round((nu - lam) * 4) / 4;
        const h_shots = Math.max(hg + 2, Math.round(lam * 7.8 + 2.5 + (rand() - 0.5) * 5));
        const a_shots = Math.max(ag + 2, Math.round(nu * 7.6 + 2.0 + (rand() - 0.5) * 5));
        const h_sot = Math.max(hg, Math.min(h_shots, Math.round(h_shots * (0.31 + rand() * 0.14))));
        const a_sot = Math.max(ag, Math.min(a_shots, Math.round(a_shots * (0.31 + rand() * 0.14))));
        const h_xg = comp === "CHAMP" || comp === "UCL" ? null : Math.round((lam * (0.65 + rand() * 0.7)) * 100) / 100;
        const a_xg = comp === "CHAMP" || comp === "UCL" ? null : Math.round((nu * (0.65 + rand() * 0.7)) * 100) / 100;

        const matchDate = new Date(tMs + (p % 3) * 0);
        const iso = matchDate.toISOString().slice(0, 10);

        matches.push({
          matchId: 0,
          date: iso,
          dateMs: Date.UTC(matchDate.getUTCFullYear(), matchDate.getUTCMonth(), matchDate.getUTCDate()),
          time: p % 3 === 0 ? "15:00" : p % 3 === 1 ? "17:30" : "20:00",
          comp,
          season: cfg.seasonStartYear(matchDate),
          home: hClub.name,
          away: aClub.name,
          hg,
          ag,
          h_shots,
          a_shots,
          h_sot,
          a_sot,
          h_corners: Math.round(h_shots * 0.38 + rand() * 2),
          a_corners: Math.round(a_shots * 0.38 + rand() * 2),
          h_xg,
          a_xg,
          odds_h: b365_h,
          odds_d: b365_d,
          odds_a: b365_a,
          max_h: round2(b365_h * 1.03),
          max_d: round2(b365_d * 1.03),
          max_a: round2(b365_a * 1.03),
          odds_over: b365_over,
          odds_under: b365_under,
          max_over: round2(b365_over * 1.02),
          max_under: round2(b365_under * 1.02),
          ah_line,
          odds_ahh: 1.92,
          odds_aha: 1.94,
          max_ahh: 1.97,
          max_aha: 1.98,
          b365_h,
          b365_d,
          b365_a,
          b365_over,
          b365_under,
          b365_ahh: 1.91,
          b365_aha: 1.93,
          avgc_h,
          avgc_d,
          avgc_a,
          avgc_over,
          avgc_under,
          close_ah_line: ah_line,
          avgc_ahh: 1.94,
          avgc_aha: 1.95,
          psc_h: avgc_h,
          psc_d: avgc_d,
          psc_a: avgc_a,
          psc_over: avgc_over,
          psc_under: avgc_under,
          psc_ahh: 1.95,
          psc_aha: 1.96,
        });
      }
      tMs += roundStepMs;
      round++;
    }
  }

  // Generate upcoming fixtures over the next 14 days
  const upcomingPairs: Array<[string, string, string, number, string]> = [
    ["EPL", "Arsenal", "Liverpool", 1, "16:30"],
    ["EPL", "Man City", "Chelsea", 1, "19:00"],
    ["EPL", "Aston Villa", "Newcastle", 2, "15:00"],
    ["EPL", "Tottenham", "Brighton", 2, "17:30"],
    ["EPL", "Bournemouth", "Man United", 3, "20:00"],
    ["EPL", "Hull", "Everton", 4, "15:00"],
    ["CHAMP", "Burnley", "Sheffield United", 1, "15:00"],
    ["CHAMP", "Leeds", "Coventry", 2, "15:00"],
    ["CHAMP", "Middlesbrough", "West Brom", 3, "19:45"],
    ["CHAMP", "Ipswich", "Norwich", 5, "12:30"],
    ["LALIGA", "Real Madrid", "Ath Madrid", 2, "20:00"],
    ["LALIGA", "Barcelona", "Ath Bilbao", 3, "18:30"],
    ["LALIGA", "Villarreal", "Sociedad", 4, "16:15"],
    ["LALIGA", "Betis", "Sevilla", 6, "20:00"],
    ["UCL", "Arsenal", "Bayern Munich", 5, "20:00"],
    ["UCL", "Liverpool", "Real Madrid", 6, "20:00"],
    ["UCL", "Inter", "Barcelona", 8, "20:00"],
    ["UCL", "Paris SG", "Man City", 9, "20:00"],
  ];

  const fixtures: Fixture[] = upcomingPairs.map(([comp, home, away, dayOffset, time]) => {
    const dMs = todayMs + dayOffset * 86400_000;
    const iso = new Date(dMs).toISOString().slice(0, 10);
    const clubs = LEAGUE_CLUBS[comp] ?? LEAGUE_CLUBS.EPL;
    const hc = clubs.find((c) => c.name === home) ?? { att: 0.1, dfn: 0.1 };
    const ac = clubs.find((c) => c.name === away) ?? { att: 0.1, dfn: 0.1 };
    const lam = Math.exp(baseMu + (compAdv[comp] ?? 0.24) + hc.att - ac.dfn);
    const nu = Math.exp(baseMu + ac.att - hc.dfn);
    const mk = fromMatrix(scoreMatrix(lam, nu, -0.045));
    const round2 = (x: number) => Math.max(1.08, Math.round(x * 100) / 100);
    const vig = 1.045;
    const hO = round2(1 / (mk.home * vig));
    const dO = round2(1 / (mk.draw * vig));
    const aO = round2(1 / (mk.away * vig));
    const ovO = round2(1 / (mk.over[2.5] * 1.045));
    const unO = round2(1 / ((1 - mk.over[2.5]) * 1.045));
    const ahL = Math.round((nu - lam) * 4) / 4;

    const kickoffIso = `${iso}T${time}:00Z`;
    return {
      date: iso,
      time,
      kickoffIso,
      comp,
      home,
      away,
      source: "Offline fallback schedule",
      oddsPreview: {
        home: hO,
        draw: dO,
        away: aO,
        over25: ovO,
        under25: unO,
        provider: "Reference",
      },
      oddsRow: {
        matchId: -1,
        date: iso,
        dateMs: dMs,
        time,
        comp,
        season: cfg.seasonStartYear(new Date(dMs)),
        home,
        away,
        hg: null,
        ag: null,
        h_shots: null,
        a_shots: null,
        h_sot: null,
        a_sot: null,
        h_corners: null,
        a_corners: null,
        h_xg: null,
        a_xg: null,
        odds_h: hO,
        odds_d: dO,
        odds_a: aO,
        max_h: round2(hO * 1.03),
        max_d: round2(dO * 1.03),
        max_a: round2(aO * 1.03),
        odds_over: ovO,
        odds_under: unO,
        max_over: round2(ovO * 1.02),
        max_under: round2(unO * 1.02),
        ah_line: ahL,
        odds_ahh: 1.93,
        odds_aha: 1.94,
        max_ahh: 1.97,
        max_aha: 1.98,
        b365_h: hO,
        b365_d: dO,
        b365_a: aO,
        b365_over: ovO,
        b365_under: unO,
        b365_ahh: 1.92,
        b365_aha: 1.93,
        avgc_h: null,
        avgc_d: null,
        avgc_a: null,
        avgc_over: null,
        avgc_under: null,
        close_ah_line: null,
        avgc_ahh: null,
        avgc_aha: null,
        psc_h: null,
        psc_d: null,
        psc_a: null,
        psc_over: null,
        psc_under: null,
        psc_ahh: null,
        psc_aha: null,
      },
    };
  });

  return { matches, fixtures };
}

function americanToDecimal(raw: string | number | undefined | null): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const s = String(raw).trim().toUpperCase();
  if (s === "EVEN" || s === "EV") return 2.0;
  const n = Number(s.replace(/^\+/, ""));
  if (!Number.isFinite(n) || n === 0) return null;
  const dec = n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
  return dec > 1.01 ? Math.round(dec * 100) / 100 : null;
}

function formatEspnDate(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

interface EspnEvent {
  date?: string;
  status?: {
    type?: {
      state?: string;
      completed?: boolean;
    };
  };
  competitions?: Array<{
    competitors?: Array<{
      homeAway?: string;
      team?: { displayName?: string; shortDisplayName?: string; name?: string };
    }>;
    odds?: Array<{
      provider?: { name?: string };
      overUnder?: number;
      moneyline?: {
        home?: { close?: { odds?: string }; open?: { odds?: string } };
        draw?: { close?: { odds?: string }; open?: { odds?: string } };
        away?: { close?: { odds?: string }; open?: { odds?: string } };
      };
      total?: {
        over?: { close?: { odds?: string; line?: string }; open?: { odds?: string; line?: string } };
        under?: { close?: { odds?: string; line?: string }; open?: { odds?: string; line?: string } };
      };
      pointSpread?: {
        home?: { close?: { line?: string; odds?: string }; open?: { line?: string; odds?: string } };
        away?: { close?: { line?: string; odds?: string }; open?: { line?: string; odds?: string } };
      };
    }>;
  }>;
}

/**
 * Fetches REAL upcoming pre-match fixtures + live DraftKings/ESPN bookmaker odds
 * across EPL, Championship, La Liga, and Champions League using ESPN's public single-date
 * scoreboard API (no API key required). Strictly excludes completed and past matches.
 */
async function fetchEspnUpcomingFixtures(
  resolver: Resolver,
  horizonDays = 30
): Promise<Fixture[]> {
  const nowMs = Date.now();
  const todayUtcMs = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate()
  );

  const requests: Array<{ comp: string; slug: string; dateParam: string }> = [];
  for (const [comp, c] of Object.entries(cfg.COMPETITIONS)) {
    if (!c.espn) continue;
    for (let offset = 0; offset <= horizonDays; offset++) {
      requests.push({
        comp,
        slug: c.espn,
        dateParam: formatEspnDate(todayUtcMs + offset * 86400_000),
      });
    }
  }

  const out: Fixture[] = [];
  const seen = new Set<string>();
  const batchSize = 18;

  for (let i = 0; i < requests.length; i += batchSize) {
    const batch = requests.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async ({ comp, slug, dateParam }) => {
        const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${dateParam}`;
        try {
          const res = await fetchWithTimeout(url, 4000, {
            Accept: "application/json",
            "User-Agent": "Mozilla/5.0 FootballMatchIntelligence/1.0",
          });
          if (!res.ok) return [] as Array<{ comp: string; ev: EspnEvent }>;
          const json = (await res.json()) as { events?: EspnEvent[] };
          return (json.events ?? []).map((ev) => ({ comp, ev }));
        } catch {
          return [] as Array<{ comp: string; ev: EspnEvent }>;
        }
      })
    );

    for (const group of results) {
      for (const { comp, ev } of group) {
        if (!ev.date) continue;
        // Strictly upcoming (pre-match) games only — never past or completed matches
        const state = ev.status?.type?.state;
        const completed = Boolean(ev.status?.type?.completed);
        if (completed || (state && state !== "pre")) continue;

        const koMs = Date.parse(ev.date);
        if (!Number.isFinite(koMs) || koMs < nowMs - 15 * 60_000) continue;

        const compObj = ev.competitions?.[0];
        const competitors = compObj?.competitors ?? [];
        const homeRaw = competitors.find((c) => c.homeAway === "home")?.team?.displayName;
        const awayRaw = competitors.find((c) => c.homeAway === "away")?.team?.displayName;
        if (!homeRaw || !awayRaw) continue;

        const home = resolver.resolve(homeRaw) ?? homeRaw.trim();
        const away = resolver.resolve(awayRaw) ?? awayRaw.trim();
        const dt = new Date(koMs);
        const dateIso = dt.toISOString().slice(0, 10);
        const timeUtc = dt.toISOString().slice(11, 16);
        const kickoffIso = dt.toISOString();

        const key = `${comp}|${dateIso}|${home}|${away}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // Parse live bookmaker odds if available
        const o0 = compObj?.odds?.[0];
        const provider = o0?.provider?.name || "DraftKings";
        const oddsH = americanToDecimal(
          o0?.moneyline?.home?.close?.odds ?? o0?.moneyline?.home?.open?.odds
        );
        const oddsD = americanToDecimal(
          o0?.moneyline?.draw?.close?.odds ?? o0?.moneyline?.draw?.open?.odds
        );
        const oddsA = americanToDecimal(
          o0?.moneyline?.away?.close?.odds ?? o0?.moneyline?.away?.open?.odds
        );

        const overLineRaw = o0?.total?.over?.close?.line ?? o0?.total?.over?.open?.line ?? "";
        const isOu25 =
          o0?.overUnder === 2.5 ||
          String(overLineRaw).replace(/[^0-9.]/g, "") === "2.5";
        const oddsOver = isOu25
          ? americanToDecimal(o0?.total?.over?.close?.odds ?? o0?.total?.over?.open?.odds)
          : null;
        const oddsUnder = isOu25
          ? americanToDecimal(o0?.total?.under?.close?.odds ?? o0?.total?.under?.open?.odds)
          : null;

        const ahLineRaw = o0?.pointSpread?.home?.close?.line ?? o0?.pointSpread?.home?.open?.line;
        const ahLineNum = ahLineRaw !== undefined ? Number(ahLineRaw) : NaN;
        const ahLine = Number.isFinite(ahLineNum) ? ahLineNum : null;
        const oddsAhh =
          ahLine !== null
            ? americanToDecimal(o0?.pointSpread?.home?.close?.odds ?? o0?.pointSpread?.home?.open?.odds)
            : null;
        const oddsAha =
          ahLine !== null
            ? americanToDecimal(o0?.pointSpread?.away?.close?.odds ?? o0?.pointSpread?.away?.open?.odds)
            : null;

        const hasAnyOdds = Boolean(oddsH || oddsD || oddsA || oddsOver || oddsUnder || oddsAhh);

        const oddsRow: MatchRow | undefined = hasAnyOdds
          ? {
              matchId: -1,
              date: dateIso,
              dateMs: Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()),
              time: timeUtc,
              comp,
              season: cfg.seasonStartYear(dt),
              home,
              away,
              hg: null,
              ag: null,
              h_shots: null,
              a_shots: null,
              h_sot: null,
              a_sot: null,
              h_corners: null,
              a_corners: null,
              h_xg: null,
              a_xg: null,
              odds_h: oddsH,
              odds_d: oddsD,
              odds_a: oddsA,
              max_h: oddsH,
              max_d: oddsD,
              max_a: oddsA,
              odds_over: oddsOver,
              odds_under: oddsUnder,
              max_over: oddsOver,
              max_under: oddsUnder,
              ah_line: ahLine,
              odds_ahh: oddsAhh,
              odds_aha: oddsAha,
              max_ahh: oddsAhh,
              max_aha: oddsAha,
              b365_h: oddsH,
              b365_d: oddsD,
              b365_a: oddsA,
              b365_over: oddsOver,
              b365_under: oddsUnder,
              b365_ahh: oddsAhh,
              b365_aha: oddsAha,
              avgc_h: null,
              avgc_d: null,
              avgc_a: null,
              avgc_over: null,
              avgc_under: null,
              close_ah_line: null,
              avgc_ahh: null,
              avgc_aha: null,
              psc_h: null,
              psc_d: null,
              psc_a: null,
              psc_over: null,
              psc_under: null,
              psc_ahh: null,
              psc_aha: null,
            }
          : undefined;

        out.push({
          date: dateIso,
          time: timeUtc,
          kickoffIso,
          comp,
          home,
          away,
          source: hasAnyOdds ? `Live ESPN (${provider})` : "Live ESPN schedule",
          oddsPreview: hasAnyOdds
            ? {
                home: oddsH,
                draw: oddsD,
                away: oddsA,
                over25: oddsOver,
                under25: oddsUnder,
                provider,
              }
            : null,
          oddsRow,
        });
      }
    }
  }

  out.sort((a, b) => Date.parse(a.kickoffIso) - Date.parse(b.kickoffIso) || a.comp.localeCompare(b.comp));
  return out;
}

export interface LoadedDataset {
  matches: MatchRow[];
  fixtures: Fixture[];
  liveSource: boolean;
  sourceNote: string;
}

export async function loadFootballDataset(): Promise<LoadedDataset> {
  const now = new Date();
  const nowMs = now.getTime();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const curSeason = cfg.seasonStartYear(now);
  // Download current & previous 2 seasons of real historical results from football-data.co.uk
  const seasonYears = [curSeason - 2, curSeason - 1, curSeason];
  const tasks: Array<Promise<MatchRow[]>> = [];

  for (const s of seasonYears) {
    for (const [comp, c] of Object.entries(cfg.COMPETITIONS)) {
      if (!c.fd) continue;
      const url = `${FD_BASE}/mmz4281/${seasonCode(s)}/${c.fd}.csv`;
      tasks.push(
        fetchWithTimeout(url, 4500)
          .then(async (res) => (res.ok ? parseFdCsv(await res.text(), comp, s) : []))
          .catch(() => [])
      );
    }
  }

  // Also check football-data.co.uk fixtures.csv for any additional upcoming matches
  const fxTask = fetchWithTimeout(`${FD_BASE}/fixtures.csv`, 4500)
    .then(async (res) => (res.ok ? parseFdCsv(await res.text(), null, curSeason) : []))
    .catch(() => [] as MatchRow[]);

  const [seasonResults, fdFixturesRows] = await Promise.all([Promise.all(tasks), fxTask]);
  const liveMatches = seasonResults.flat().filter((m) => m.hg !== null && m.ag !== null);

  if (liveMatches.length >= 250) {
    // Deduplicate and index
    const seen = new Set<string>();
    const deduped: MatchRow[] = [];
    for (const m of liveMatches) {
      const k = `${m.date}|${m.home}|${m.away}`;
      if (!seen.has(k)) {
        seen.add(k);
        deduped.push(m);
      }
    }
    deduped.sort((a, b) => a.dateMs - b.dateMs || a.comp.localeCompare(b.comp) || a.home.localeCompare(b.home));
    deduped.forEach((m, idx) => (m.matchId = idx));

    const resolver = new Resolver(deduped.flatMap((m) => [m.home, m.away]));

    // Fetch real upcoming fixtures + live bookmaker odds from ESPN across next 30 days
    const espnFixtures = await fetchEspnUpcomingFixtures(resolver, 30);

    // Merge any strictly upcoming football-data.co.uk fixtures not already covered by ESPN
    const merged: Fixture[] = [...espnFixtures];
    const fxKeys = new Set(espnFixtures.map((f) => `${f.comp}|${f.date}|${f.home}|${f.away}`));
    for (const r of fdFixturesRows) {
      const timeStr = /^\d{2}:\d{2}$/.test(r.time) ? r.time : "15:00";
      const kickoffIso = `${r.date}T${timeStr}:00Z`;
      const koMs = Date.parse(kickoffIso);
      if (!Number.isFinite(koMs) || koMs < nowMs - 15 * 60_000) continue;

      const home = resolver.resolve(r.home) ?? r.home;
      const away = resolver.resolve(r.away) ?? r.away;
      const key = `${r.comp}|${r.date}|${home}|${away}`;
      if (fxKeys.has(key)) continue;
      fxKeys.add(key);

      merged.push({
        date: r.date,
        time: timeStr,
        kickoffIso,
        comp: r.comp,
        home,
        away,
        source: "football-data.co.uk",
        oddsPreview:
          r.odds_h || r.odds_d || r.odds_a
            ? {
                home: r.odds_h,
                draw: r.odds_d,
                away: r.odds_a,
                over25: r.odds_over,
                under25: r.odds_under,
                provider: "Market avg",
              }
            : null,
        oddsRow: r,
      });
    }

    merged.sort((a, b) => Date.parse(a.kickoffIso) - Date.parse(b.kickoffIso) || a.comp.localeCompare(b.comp));

    return {
      matches: deduped,
      fixtures: merged,
      liveSource: true,
      sourceNote: `football-data.co.uk (${deduped.length} real results) + Live ESPN upcoming schedule (${merged.length} upcoming fixtures)`,
    };
  }

  // Fallback dataset only when external network downloads are completely unreachable
  const fb = buildFallbackDataset(todayMs);
  fb.matches.sort((a, b) => a.dateMs - b.dateMs || a.comp.localeCompare(b.comp) || a.home.localeCompare(b.home));
  fb.matches.forEach((m, idx) => (m.matchId = idx));
  const fbResolver = new Resolver(fb.matches.flatMap((m) => [m.home, m.away]));
  const espnFallback = await fetchEspnUpcomingFixtures(fbResolver, 30);

  return {
    matches: fb.matches,
    fixtures: espnFallback.length ? espnFallback : fb.fixtures,
    liveSource: espnFallback.length > 0,
    sourceNote: espnFallback.length
      ? `Live ESPN upcoming schedule (${espnFallback.length} fixtures) + local historical model baseline`
      : `Offline fallback dataset (${fb.matches.length} matches)`,
  };
}

function makePrice(
  mine: number | null,
  book: string,
  best: number | null,
  avg: number | null,
  sharp: number | null
): PriceInfo | null {
  const valid = (v: number | null) => (v !== null && Number.isFinite(v) && v > 1 ? v : null);
  const out: PriceInfo = {
    mine: valid(mine),
    book: valid(mine) ? book : "",
    best: valid(best),
    avg: valid(avg),
    sharp: valid(sharp),
  };
  return out.mine || out.best || out.avg || out.sharp ? out : null;
}

export function buildOddsBundle(options: {
  manual?: { "1x2"?: number[]; ou25?: number[]; btts?: number[] } | null;
  histRow?: MatchRow | null;
  fixtureRow?: MatchRow | null;
  sourceLabel?: string;
  bookLabel?: string;
}): OddsBundle {
  const empty: OddsBundle = {
    source: "none",
    updated: "",
    captured_at: null,
    age_basis: "",
    fallback_error: null,
    "1x2": null,
    ou25: null,
    btts: null,
    ah: null,
  };

  if (options.manual && (options.manual["1x2"] || options.manual.ou25 || options.manual.btts)) {
    const out: OddsBundle = {
      ...empty,
      source: "manual odds",
      captured_at: Date.now() / 1000,
      age_basis: "entered manually",
    };
    if (options.manual["1x2"]?.length === 3) {
      const [h, d, a] = options.manual["1x2"];
      out["1x2"] = {
        home: makePrice(h, "manual", h, h, h),
        draw: makePrice(d, "manual", d, d, d),
        away: makePrice(a, "manual", a, a, a),
      };
    }
    if (options.manual.ou25?.length === 2) {
      const [o, u] = options.manual.ou25;
      out.ou25 = {
        over: makePrice(o, "manual", o, o, o),
        under: makePrice(u, "manual", u, u, u),
      };
    }
    if (options.manual.btts?.length === 2) {
      const [y, n] = options.manual.btts;
      out.btts = {
        yes: makePrice(y, "manual", y, y, y),
        no: makePrice(n, "manual", n, n, n),
      };
    }
    return out;
  }

  const row = options.histRow ?? options.fixtureRow;
  if (!row) return empty;

  const isHist = Boolean(options.histRow);
  const bookName = options.bookLabel || (isHist ? "Bet365/ref" : "Live book");
  const priceFrom = (ref: number | null, mx: number | null, b365: number | null) => {
    const mine = b365 ?? ref ?? mx;
    const book = mine ? bookName : "";
    return makePrice(mine, book, mx ?? ref, ref, ref);
  };

  const has1x2 = row.odds_h !== null || row.odds_d !== null || row.odds_a !== null;
  const hasOu25 = row.odds_over !== null || row.odds_under !== null;

  return {
    source:
      options.sourceLabel ??
      (isHist ? "historical pre-match market odds" : "Live ESPN / DraftKings odds"),
    updated: new Date().toISOString().slice(0, 16).replace("T", " "),
    captured_at: isHist ? null : Date.now() / 1000,
    age_basis: isHist ? "historical pre-closing snapshot" : "live pre-match market snapshot",
    fallback_error: null,
    "1x2": has1x2
      ? {
          home: priceFrom(row.odds_h, row.max_h, row.b365_h),
          draw: priceFrom(row.odds_d, row.max_d, row.b365_d),
          away: priceFrom(row.odds_a, row.max_a, row.b365_a),
        }
      : null,
    ou25: hasOu25
      ? {
          over: priceFrom(row.odds_over, row.max_over, row.b365_over),
          under: priceFrom(row.odds_under, row.max_under, row.b365_under),
        }
      : null,
    btts: null,
    ah:
      row.ah_line !== null && (row.odds_ahh !== null || row.odds_aha !== null)
        ? {
            line: row.ah_line,
            home: priceFrom(row.odds_ahh, row.max_ahh, row.b365_ahh),
            away: priceFrom(row.odds_aha, row.max_aha, row.b365_aha),
          }
        : null,
  };
}
