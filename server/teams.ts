const RAW_ALIASES: Record<string, string> = {
  // England
  "Manchester United": "Man United",
  "Man Utd": "Man United",
  "Man U": "Man United",
  "Manchester Utd": "Man United",
  "Manchester City": "Man City",
  "Tottenham Hotspur": "Tottenham",
  Spurs: "Tottenham",
  "Wolverhampton Wanderers": "Wolves",
  Wolverhampton: "Wolves",
  "Brighton & Hove Albion": "Brighton",
  "Brighton and Hove Albion": "Brighton",
  "Newcastle United": "Newcastle",
  "Newcastle Utd": "Newcastle",
  "West Ham United": "West Ham",
  "Nottingham Forest": "Nott'm Forest",
  "Nottm Forest": "Nott'm Forest",
  Forest: "Nott'm Forest",
  "Leicester City": "Leicester",
  "Leeds United": "Leeds",
  "Leeds Utd": "Leeds",
  "Sheffield Utd": "Sheffield United",
  "Sheff Utd": "Sheffield United",
  "Sheffield Wednesday": "Sheffield Weds",
  "Sheff Wed": "Sheffield Weds",
  "Ipswich Town": "Ipswich",
  "Luton Town": "Luton",
  "Norwich City": "Norwich",
  "Stoke City": "Stoke",
  "Swansea City": "Swansea",
  "Cardiff City": "Cardiff",
  "Hull City": "Hull",
  "Coventry City": "Coventry",
  "Derby County": "Derby",
  "Preston North End": "Preston",
  "Queens Park Rangers": "QPR",
  "West Bromwich Albion": "West Brom",
  "West Bromwich": "West Brom",
  WBA: "West Brom",
  "Blackburn Rovers": "Blackburn",
  "Plymouth Argyle": "Plymouth",
  "Oxford United": "Oxford",
  "Birmingham City": "Birmingham",
  "Charlton Athletic": "Charlton",
  "Huddersfield Town": "Huddersfield",
  "Rotherham United": "Rotherham",
  "Wigan Athletic": "Wigan",
  "Bolton Wanderers": "Bolton",
  "Peterborough United": "Peterboro",
  "AFC Bournemouth": "Bournemouth",
  Villa: "Aston Villa",
  Boro: "Middlesbrough",
  // Spain
  "Atletico Madrid": "Ath Madrid",
  "Atletico de Madrid": "Ath Madrid",
  Atleti: "Ath Madrid",
  "Club Atletico de Madrid": "Ath Madrid",
  "Athletic Bilbao": "Ath Bilbao",
  "Athletic Club": "Ath Bilbao",
  Athletic: "Ath Bilbao",
  "Real Betis": "Betis",
  "Real Betis Balompie": "Betis",
  "Celta Vigo": "Celta",
  "Celta de Vigo": "Celta",
  "RC Celta de Vigo": "Celta",
  Espanyol: "Espanol",
  "RCD Espanyol de Barcelona": "Espanol",
  "Real Sociedad": "Sociedad",
  "Real Sociedad de Futbol": "Sociedad",
  "Rayo Vallecano": "Vallecano",
  "Rayo Vallecano de Madrid": "Vallecano",
  Rayo: "Vallecano",
  "Deportivo Alaves": "Alaves",
  "Real Mallorca": "Mallorca",
  "Real Valladolid": "Valladolid",
  Barca: "Barcelona",
  "Real Oviedo": "Oviedo",
  "Sporting Gijon": "Sp Gijon",
  "Real Sporting de Gijon": "Sp Gijon",
  // Germany
  "FC Bayern Munchen": "Bayern Munich",
  "Bayern Munchen": "Bayern Munich",
  Bayern: "Bayern Munich",
  "Borussia Dortmund": "Dortmund",
  BVB: "Dortmund",
  "Bayer 04 Leverkusen": "Leverkusen",
  "Bayer Leverkusen": "Leverkusen",
  "RasenBallsport Leipzig": "RB Leipzig",
  Leipzig: "RB Leipzig",
  "Eintracht Frankfurt": "Ein Frankfurt",
  "Borussia Monchengladbach": "M'gladbach",
  Gladbach: "M'gladbach",
  // Italy
  "FC Internazionale Milano": "Inter",
  Internazionale: "Inter",
  "Inter Milan": "Inter",
  "AC Milan": "Milan",
  // France
  "Paris Saint-Germain": "Paris SG",
  "Paris Saint Germain": "Paris SG",
  PSG: "Paris SG",
  "Olympique de Marseille": "Marseille",
  "Olympique Marseille": "Marseille",
  "LOSC Lille": "Lille",
  "Lille OSC": "Lille",
  "Olympique Lyonnais": "Lyon",
  "Olympique Lyon": "Lyon",
  // Other Europe & ESPN club name variants
  "AFC Sunderland": "Sunderland",
  "Sunderland AFC": "Sunderland",
  "Burnley FC": "Burnley",
  "Watford FC": "Watford",
  "Millwall FC": "Millwall",
  "Portsmouth FC": "Portsmouth",
  "Middlesbrough FC": "Middlesbrough",
  "Bristol City FC": "Bristol City",
  "Levante UD": "Levante",
  "Elche CF": "Elche",
  "Ajax Amsterdam": "Ajax",
  PSV: "PSV Eindhoven",
  "Feyenoord Rotterdam": "Feyenoord",
  "Sport Lisboa e Benfica": "Benfica",
  "SL Benfica": "Benfica",
  "Sporting CP": "Sp Lisbon",
  "Sporting Lisbon": "Sp Lisbon",
  Sporting: "Sp Lisbon",
  "Club Brugge KV": "Club Brugge",
  "FC Red Bull Salzburg": "Salzburg",
  "Red Bull Salzburg": "Salzburg",
  "FK Bodo/Glimt": "Bodo/Glimt",
  "Bodø/Glimt": "Bodo/Glimt",
  "Galatasaray SK": "Galatasaray",
  "FC Porto": "Porto",
  "AS Monaco": "Monaco",
  "Atalanta BC": "Atalanta",
  "Juventus FC": "Juventus",
  "SSC Napoli": "Napoli",
  "Celtic FC": "Celtic",
};

const STOP = new Set([
  "fc", "afc", "cf", "sc", "ssc", "ss", "as", "ac", "kv", "sk", "fk", "cd", "ud", "rcd",
  "sd", "rc", "club", "de", "the", "calcio", "cp", "sv", "vfb", "vfl", "tsg", "bk", "if",
  "ff", "sad", "hotspur", "and", "acf", "ogc", "losc", "bsc", "krc", "rsc", "1", "04",
  "05", "1846", "1848", "1893", "1899", "1909",
]);

export function normalise(name: string): string {
  const s = String(name)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .replace(/\./g, " ")
    .replace(/\//g, " ")
    .replace(/[^a-z0-9 ]/g, " ");
  return s
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t))
    .join(" ");
}

const ALIASES = new Map<string, string>();
for (const [k, v] of Object.entries(RAW_ALIASES)) {
  ALIASES.set(normalise(k), v);
}

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  const dist = dp[n];
  return 1 - dist / Math.max(m, n);
}

export class Resolver {
  public known: string[];
  private normMap = new Map<string, string>();
  private knownSet: Set<string>;
  private memo = new Map<string, string | null>();

  constructor(known: Iterable<string>) {
    this.known = Array.from(new Set(known)).sort();
    this.knownSet = new Set(this.known);
    for (const k of this.known) {
      const nk = normalise(k);
      if (!this.normMap.has(nk)) {
        this.normMap.set(nk, k);
      }
    }
  }

  resolve(name: string): string | null {
    if (this.memo.has(name)) return this.memo.get(name)!;
    const out = this._resolve(name);
    this.memo.set(name, out);
    return out;
  }

  private _resolve(name: string): string | null {
    if (!name || typeof name !== "string") return null;
    const trimmed = name.trim();
    if (this.knownSet.has(trimmed)) return trimmed;
    const n = normalise(trimmed);
    const tries: string[] = [];
    const alias = ALIASES.get(n);
    if (alias) {
      if (this.knownSet.has(alias)) return alias;
      tries.push(normalise(alias));
    }
    tries.push(n);

    for (const t of tries) {
      if (this.normMap.has(t)) return this.normMap.get(t)!;
    }

    for (const t of tries) {
      const tt = new Set(t.split(" ").filter(Boolean));
      if (!tt.size) continue;
      const hits = new Set<string>();
      for (const [nk, k] of this.normMap.entries()) {
        if (!nk) continue;
        const nkt = new Set(nk.split(" ").filter(Boolean));
        const subA = Array.from(nkt).every((tok) => tt.has(tok));
        const subB = Array.from(tt).every((tok) => nkt.has(tok));
        if (subA || subB) hits.add(k);
      }
      if (hits.size === 1) return Array.from(hits)[0];
    }

    for (const t of tries) {
      let bestKey: string | null = null;
      let bestScore = 0.78;
      for (const [nk, k] of this.normMap.entries()) {
        const sc = similarity(t, nk);
        if (sc > bestScore) {
          bestScore = sc;
          bestKey = k;
        }
      }
      if (bestKey) return bestKey;
    }

    return null;
  }

  suggest(name: string, n = 3): string[] {
    const q = normalise(name);
    const scored: Array<[number, string]> = [];
    for (const [nk, k] of this.normMap.entries()) {
      const sc = similarity(q, nk);
      if (sc >= 0.4) scored.push([sc, k]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.slice(0, n).map((x) => x[1]);
  }
}

export function cleanDisplay(name: string): string {
  return String(name)
    .replace(/\b(FC|AFC|CF|SC|SK|FK|KV|AC|AS)\b\.?/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
