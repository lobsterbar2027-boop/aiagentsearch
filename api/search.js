"use strict";

/**
 * aiagentsearch — x402-native web search API for AI agents.
 *
 * Flow:
 *   1. Agent sends GET /search?q=...
 *   2. Server replies 402 Payment Required (x402) with our Base wallet + price.
 *   3. Agent pays $0.01 USDC on Base and retries with the payment header.
 *   4. Server verifies the payment via the facilitator, queries Brave Search,
 *      and returns clean, token-efficient JSON.
 *
 * No API keys, accounts, or auth of any kind beyond the x402 payment.
 */

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const axios = require("axios");
const { paymentMiddleware } = require("x402-express");
const { facilitator: cdpFacilitator } = require("@coinbase/x402");

// ---------------------------------------------------------------------------
// Configuration (all secrets come from environment variables — never hardcode)
// ---------------------------------------------------------------------------
const BRAVE_API_KEY = process.env.BRAVE_API_KEY;
const WALLET_ADDRESS = process.env.WALLET_ADDRESS;
const NETWORK = process.env.NETWORK || "base";

const PRICE_USDC = 0.01;
const PRICE_STRING = "$0.01";
const SITE_URL = process.env.SITE_URL || "https://aiagentsearch.xyz";
const CANONICAL_RESOURCE = `${SITE_URL}/search`;

const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

// Map friendly freshness values to Brave's freshness codes. Anything else is
// ignored so we never forward an invalid value upstream.
const FRESHNESS_MAP = {
  day: "pd",
  week: "pw",
  month: "pm",
  year: "py",
  pd: "pd",
  pw: "pw",
  pm: "pm",
  py: "py",
};

/**
 * Choose a facilitator for verify/settle.
 *
 * Base *mainnet* settlement must go through the CDP facilitator, which reads
 * CDP_API_KEY_ID / CDP_API_KEY_SECRET from the environment. When those keys are
 * present we use it; otherwise we fall back to the signup-free x402.org
 * facilitator, which only supports testnets (e.g. base-sepolia).
 */
function resolveFacilitator() {
  if (process.env.CDP_API_KEY_ID && process.env.CDP_API_KEY_SECRET) {
    return cdpFacilitator;
  }
  return { url: "https://x402.org/facilitator" };
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
const app = express();

app.disable("x-powered-by");
app.use(cors());

// The x402 payment gate. Every request to the search routes must carry a valid
// $0.01 USDC payment before the handler runs.
if (WALLET_ADDRESS) {
  const routeConfig = {
    price: PRICE_STRING,
    network: NETWORK,
    config: {
      description:
        "Web search built for AI agents. Returns clean, token-efficient JSON " +
        "(title, url, snippet, published date) from a live web index.",
      mimeType: "application/json",
      resource: CANONICAL_RESOURCE,
      discoverable: true,
    },
  };

  app.use(
    paymentMiddleware(
      WALLET_ADDRESS,
      {
        // Registered under both paths so the gate applies whether the request
        // arrives as /search or is rewritten to /api/search by Vercel.
        "GET /search": routeConfig,
        "GET /api/search": routeConfig,
      },
      resolveFacilitator(),
    ),
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function parseLimit(raw) {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return DEFAULT_LIMIT;
  return Math.min(Math.max(n, 1), MAX_LIMIT);
}

function stripHtml(value) {
  if (typeof value !== "string") return value;
  return value.replace(/<[^>]*>/g, "").trim();
}

function transformResults(braveData, limit) {
  const rows = (braveData && braveData.web && braveData.web.results) || [];
  return rows.slice(0, limit).map((r) => ({
    title: stripHtml(r.title) || null,
    url: r.url || null,
    snippet: stripHtml(r.description) || null,
    published: r.page_age || r.age || null,
  }));
}

function estimateTokens(results) {
  const chars = JSON.stringify(results).length;
  return Math.round(chars / 4);
}

// ---------------------------------------------------------------------------
// Search handler (only reached once payment is verified)
// ---------------------------------------------------------------------------
async function handleSearch(req, res) {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

  if (!query) {
    return res.status(400).json({
      error: "Missing required query parameter 'q'.",
    });
  }

  if (!BRAVE_API_KEY) {
    // Misconfiguration on our side — do not leak details.
    return res.status(500).json({ error: "Search is temporarily unavailable." });
  }

  const limit = parseLimit(req.query.limit);
  const freshness = FRESHNESS_MAP[String(req.query.freshness || "").toLowerCase()];

  const params = {
    q: query,
    count: limit,
  };
  if (freshness) params.freshness = freshness;

  try {
    const braveResponse = await axios.get(BRAVE_ENDPOINT, {
      params,
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip",
        "X-Subscription-Token": BRAVE_API_KEY,
      },
      timeout: 12000,
    });

    const results = transformResults(braveResponse.data, limit);

    return res.status(200).json({
      query,
      results,
      tokens: estimateTokens(results),
      cost_usdc: PRICE_USDC,
    });
  } catch (err) {
    // Never expose the upstream error or the Brave API key.
    return res.status(500).json({ error: "Search request failed. Please try again." });
  }
}

app.get(["/search", "/api/search"], handleSearch);

// Lightweight health check (free — declare no price for this path).
app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

// ---------------------------------------------------------------------------
// Export for Vercel serverless; also run a local server when invoked directly.
// ---------------------------------------------------------------------------
module.exports = app;

if (require.main === module) {
  const port = process.env.PORT || 4021;
  app.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`aiagentsearch listening on http://localhost:${port}`);
  });
}
