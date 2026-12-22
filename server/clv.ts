import { ahProfit } from "./backtest.ts";
import { devig } from "./markets.ts";
import { Resolver } from "./teams.ts";
import type { BetLedgerInput, MatchRow } from "./types.ts";

export interface GradedBet extends BetLedgerInput {
  id: string;
  matchLabel: string;
  betLabel: string;
  score: string;
  profit: number | null;
  clv: number | null;
  clvPin: number | null;
  note: string;
}

export interface ClvReport {
  bets: GradedBet[];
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

export function gradeLedger(
  entries: Array<BetLedgerInput & { id: string }>,
  matches: MatchRow[],
  resolver: Resolver
): ClvReport {
  const completed = matches.filter((m) => m.hg !== null && m.ag !== null);
  const graded: GradedBet[] = [];

  for (const b of entries) {
    const home = resolver.resolve(b.home) ?? b.home;
    const away = resolver.resolve(b.away) ?? b.away;
    const dMs = Date.parse(`${b.date}T00:00:00Z`);
    const hit = completed.find(
      (m) => m.home === home && m.away === away && Math.abs(m.dateMs - dMs) <= 2 * 86400_000
    );

    const betLabel =
      `${b.market} ${b.selection}` +
      (b.market === "AH" && b.line !== null ? ` ${b.line >= 0 ? "+" : ""}${b.line}` : "");

    if (!hit) {
      graded.push({
        ...b,
        matchLabel: `${home} vs ${away}`,
        betLabel,
        score: "pending",
        profit: null,
        clv: null,
        clvPin: null,
        note: "Not yet in completed results",
      });
      continue;
    }

    const hg = hit.hg!;
    const ag = hit.ag!;
    let profit: number | null = null;
    let clv: number | null = null;
    let clvPin: number | null = null;
    let note = "";

    const sel = b.selection.toLowerCase();
    if (b.market === "1X2") {
      const idx = sel === "home" ? 0 : sel === "draw" ? 1 : 2;
      const won = (idx === 0 && hg > ag) || (idx === 1 && hg === ag) || (idx === 2 && hg < ag);
      profit = b.stake * (won ? b.odds - 1 : -1);
      const avgFair = devig([hit.avgc_h, hit.avgc_d, hit.avgc_a]);
      if (avgFair) clv = b.odds * avgFair[idx] - 1;
      const pinFair = devig([hit.psc_h, hit.psc_d, hit.psc_a]);
      if (pinFair) clvPin = b.odds * pinFair[idx] - 1;
    } else if (b.market === "OU25") {
      const idx = sel === "over" ? 0 : 1;
      const won = idx === 0 ? hg + ag > 2.5 : hg + ag < 2.5;
      profit = b.stake * (won ? b.odds - 1 : -1);
      const avgFair = devig([hit.avgc_over, hit.avgc_under]);
      if (avgFair) clv = b.odds * avgFair[idx] - 1;
      const pinFair = devig([hit.psc_over, hit.psc_under]);
      if (pinFair) clvPin = b.odds * pinFair[idx] - 1;
    } else if (b.market === "AH") {
      const line = b.line ?? 0;
      const margin = sel === "home" ? hg - ag : ag - hg;
      profit = b.stake * ahProfit(margin, line, b.odds);
      const homeLine = sel === "home" ? line : -line;
      if (hit.close_ah_line !== null && Math.abs(hit.close_ah_line - homeLine) < 1e-6) {
        const side = sel === "home" ? 0 : 1;
        const avgFair = devig([hit.avgc_ahh, hit.avgc_aha]);
        if (avgFair) clv = b.odds * avgFair[side] - 1;
        const pinFair = devig([hit.psc_ahh, hit.psc_aha]);
        if (pinFair) clvPin = b.odds * pinFair[side] - 1;
      } else {
        note =
          hit.close_ah_line !== null
            ? `Closing line ${hit.close_ah_line >= 0 ? "+" : ""}${hit.close_ah_line} differs`
            : "No closing AH line";
      }
    }

    graded.push({
      ...b,
      matchLabel: `${home} vs ${away}`,
      betLabel,
      score: `${hg}-${ag}`,
      profit,
      clv,
      clvPin,
      note,
    });
  }

  const settled = graded.filter((g) => g.profit !== null);
  const totalStaked = settled.reduce((s, g) => s + g.stake, 0);
  const totalProfit = settled.reduce((s, g) => s + (g.profit ?? 0), 0);
  const withClv = settled.filter((g) => g.clv !== null);
  const meanClv = withClv.length
    ? withClv.reduce((s, g) => s + (g.clv ?? 0), 0) / withClv.length
    : null;

  let clvCi95: number | null = null;
  if (withClv.length > 1 && meanClv !== null) {
    const variance =
      withClv.reduce((s, g) => s + Math.pow((g.clv ?? 0) - meanClv, 2), 0) / (withClv.length - 1);
    clvCi95 = 1.96 * Math.sqrt(variance / withClv.length);
  }

  const beatClosePct = withClv.length
    ? withClv.filter((g) => (g.clv ?? 0) > 0).length / withClv.length
    : null;
  const withPin = settled.filter((g) => g.clvPin !== null);
  const meanClvPin = withPin.length
    ? withPin.reduce((s, g) => s + (g.clvPin ?? 0), 0) / withPin.length
    : null;

  return {
    bets: graded,
    settledCount: settled.length,
    totalStaked,
    totalProfit,
    roi: totalStaked > 0 ? totalProfit / totalStaked : null,
    clvCount: withClv.length,
    meanClv,
    clvCi95,
    beatClosePct,
    meanClvPin,
  };
}
