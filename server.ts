import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addClvBet,
  analyseMatch,
  deleteClvBet,
  ensureReady,
  executeBacktest,
  getBacktestState,
  getBootstrapInfo,
  getClvReport,
  getFixtures,
  getPastReports,
} from "./server/engine.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Bootstrap metadata, model status, competitions, teams
  app.get("/api/bootstrap", async (_req, res) => {
    try {
      res.json(await getBootstrapInfo());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Failed to initialize models" });
    }
  });

  // Upcoming fixtures
  app.get("/api/fixtures", async (req, res) => {
    try {
      const days = Math.max(1, Math.min(30, Number(req.query.days) || 14));
      const compsRaw = typeof req.query.comps === "string" ? req.query.comps : "";
      const comps = compsRaw ? compsRaw.split(",").filter(Boolean) : undefined;
      const fixtures = await getFixtures(days, comps);
      res.json({ fixtures });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load fixtures" });
    }
  });

  // Refresh data and retrain models
  app.post("/api/refresh", async (_req, res) => {
    try {
      await ensureReady(true);
      res.json(await getBootstrapInfo());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Refresh failed" });
    }
  });

  // Run full pre-match quantitative (and optional AI) analysis
  app.post("/api/analyse", async (req, res) => {
    try {
      const { matchText, comp, asof, useAi, manualOdds } = req.body ?? {};
      if (!matchText || typeof matchText !== "string") {
        return res.status(400).json({ error: 'Provide a match such as "Arsenal vs Liverpool".' });
      }
      const result = await analyseMatch({
        matchText,
        comp: typeof comp === "string" ? comp : undefined,
        asof: typeof asof === "string" ? asof : undefined,
        useAi: Boolean(useAi),
        manualOdds: manualOdds ?? null,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Analysis failed" });
    }
  });

  // Past reports & prediction log
  app.get("/api/reports", async (_req, res) => {
    try {
      res.json(await getPastReports());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load reports" });
    }
  });

  // Backtest view & trigger
  app.get("/api/backtest", async (_req, res) => {
    try {
      res.json(await getBacktestState());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load backtest" });
    }
  });

  app.post("/api/backtest/run", async (_req, res) => {
    try {
      res.json(await executeBacktest());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Backtest failed" });
    }
  });

  // CLV bet ledger
  app.get("/api/clv", async (_req, res) => {
    try {
      res.json(await getClvReport());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Failed to grade ledger" });
    }
  });

  app.post("/api/clv/bets", async (req, res) => {
    try {
      const { date, home, away, market, selection, line, odds, stake } = req.body ?? {};
      const report = await addClvBet({
        date: String(date ?? ""),
        home: String(home ?? ""),
        away: String(away ?? ""),
        market: market === "OU25" || market === "AH" ? market : "1X2",
        selection: String(selection ?? "home"),
        line: line !== null && line !== undefined && line !== "" ? Number(line) : null,
        odds: Number(odds),
        stake: Number(stake) || 1,
      });
      res.json(report);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Invalid bet entry" });
    }
  });

  app.delete("/api/clv/bets/:id", async (req, res) => {
    try {
      res.json(await deleteClvBet(req.params.id));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Failed to delete bet" });
    }
  });

  // Vite dev middleware or production static assets
  const distDir = path.join(__dirname, "dist");
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Football Match Intelligence listening on http://0.0.0.0:${PORT}`);
    // Pre-warm dataset and models in background after port is bound
    ensureReady().catch((err) => console.error("Warm-up error:", err));
  });
}

startServer();
