import { GoogleGenAI } from "@google/genai";
import * as cfg from "./config.ts";

export interface ResearchResult {
  text: string;
  sources: Array<{ url: string; title: string }>;
  provider: "gemini";
}

export interface SynthesisResult {
  verdict: string;
  action: string;
  trends: string[];
  injury_notes: {
    home: string[];
    away: string[];
    lineups: string;
    impact: string;
  };
  model_disagreement: string;
  recommendations: Array<{
    candidate_id: string;
    selection: string;
    odds: number;
    book: string;
    confidence: "High" | "Medium" | "Low";
    stake_pct: number;
    edge: number;
    reasons: string[];
  }>;
  risks: string[];
  provider: "gemini";
}

export function isAiAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY?.trim(),
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

const RESEARCH_SYSTEM =
  "You are the team-news researcher for a professional football betting analyst. " +
  "Search the web and report only verifiable, current facts with their dates. " +
  "Be terse. Never give betting advice. Never guess.";

const SYNTH_SYSTEM = `You are a sharp, sceptical football betting analyst writing a pre-match brief for one professional bettor.
You receive JSON with: Dixon-Coles probabilities (goals-based team ratings with time decay), Bivariate Poisson probabilities, Form/Elo probabilities (rolling form, shots, shots on target, Pythagorean expectation, Elo features), their calibrated ensemble blend, the Shin de-vigged bookmaker market, value candidates computed by code, last-10 stats, head-to-head, team-news research, and the backtest record.

Rules:
- Use only numbers present in the data. Never invent probabilities, odds, or injuries.
- Recommendations may ONLY use candidate_id values from value_candidates. If nothing survives, return an empty array or candidate_id "none".
- Passing is a good outcome. Be honest, sceptical, and concise.`;

export async function researchTeamNews(
  home: string,
  away: string,
  compName: string,
  kickoff: string
): Promise<ResearchResult | null> {
  if (!isAiAvailable()) return null;

  const today = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const prompt = `Match: ${home} vs ${away} - ${compName}, kickoff ${kickoff}.
Today is ${today}.

Find, for BOTH teams:
1. Injuries and suspensions (player, status, importance).
2. Expected or confirmed lineups and rotation risk.
3. Manager press-conference comments and match context.
4. Anything likely to move the betting market.

Output markdown with headings: "### ${home}", "### ${away}", "### Context", "### Market-moving". Concise bullet points (~220 words total).`;

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: cfg.GEMINI_MODEL,
    input: prompt,
    system_instruction: RESEARCH_SYSTEM,
    tools: [{ type: "google_search" }],
    store: false,
  });

  const sources: Array<{ url: string; title: string }> = [];
  const seen = new Set<string>();
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (ann.type === "url_citation" && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title || ann.url });
            }
          }
        }
      }
    }
  }

  return {
    text: interaction.output_text?.trim() || "No team news returned.",
    sources: sources.slice(0, 8),
    provider: "gemini",
  };
}

export async function synthesiseAnalysis(payload: {
  value_candidates: Array<{
    candidate_id: string;
    selection: string;
    odds: number;
    book: string;
    edge: number;
    stake_pct: number;
  }>;
  [k: string]: unknown;
}): Promise<SynthesisResult | null> {
  if (!isAiAvailable()) return null;

  const candidateIds = payload.value_candidates.map((c) => c.candidate_id);
  const schema = {
    type: "object",
    properties: {
      verdict: { type: "string" },
      action: { type: "string" },
      trends: { type: "array", items: { type: "string" } },
      injury_notes: {
        type: "object",
        properties: {
          home: { type: "array", items: { type: "string" } },
          away: { type: "array", items: { type: "string" } },
          lineups: { type: "string" },
          impact: { type: "string" },
        },
        required: ["home", "away", "lineups", "impact"],
      },
      model_disagreement: { type: "string" },
      recommendations: {
        type: "array",
        items: {
          type: "object",
          properties: {
            candidate_id: { type: "string" },
            confidence: { type: "string" },
            stake_pct: { type: "number" },
            reasons: { type: "array", items: { type: "string" } },
          },
          required: ["candidate_id", "confidence", "stake_pct", "reasons"],
        },
      },
      risks: { type: "array", items: { type: "string" } },
    },
    required: [
      "verdict",
      "action",
      "trends",
      "injury_notes",
      "model_disagreement",
      "recommendations",
      "risks",
    ],
  };

  const userInput = `Write the pre-match brief for this upcoming match. Valid candidate_ids: ${JSON.stringify(
    candidateIds.length ? candidateIds : ["none"]
  )}.\nDATA:\n${JSON.stringify(payload)}`;

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: cfg.GEMINI_MODEL,
    input: userInput,
    system_instruction: SYNTH_SYSTEM,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });

  const raw = interaction.output_text?.trim() || "{}";
  const parsed = JSON.parse(raw) as Omit<SynthesisResult, "provider" | "recommendations"> & {
    recommendations: Array<{
      candidate_id: string;
      confidence: string;
      stake_pct: number;
      reasons: string[];
    }>;
  };

  const byId = new Map(payload.value_candidates.map((c) => [c.candidate_id, c]));
  const recommendations: SynthesisResult["recommendations"] = [];
  for (const r of parsed.recommendations ?? []) {
    const c = byId.get(r.candidate_id);
    if (!c) continue;
    const conf = r.confidence === "High" || r.confidence === "Medium" ? r.confidence : "Low";
    recommendations.push({
      candidate_id: c.candidate_id,
      selection: c.selection,
      odds: c.odds,
      book: c.book,
      edge: c.edge,
      confidence: conf,
      stake_pct: Math.min(Number(r.stake_pct) || 0, c.stake_pct),
      reasons: Array.isArray(r.reasons) ? r.reasons : [],
    });
  }

  return {
    verdict: parsed.verdict,
    action: parsed.action,
    trends: parsed.trends ?? [],
    injury_notes: parsed.injury_notes ?? { home: [], away: [], lineups: "", impact: "" },
    model_disagreement: parsed.model_disagreement ?? "",
    recommendations,
    risks: parsed.risks ?? [],
    provider: "gemini",
  };
}
