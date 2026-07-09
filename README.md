# aiagentsearch

A web search API built for AI agents. An agent sends a plain `GET` request, the
server replies `402 Payment Required` via the [x402 protocol](https://x402.org),
the agent pays **$0.01 USDC on Base**, and the server returns clean,
token-efficient JSON search results powered by [Brave Search](https://brave.com/search/api/).

No API keys. No accounts. No auth beyond the x402 payment.

- **Endpoint:** `GET https://aiagentsearch.xyz/search`
- **Agent briefing:** [`/llms.txt`](public/llms.txt) · [`/skill.md`](public/skill.md)

## API

`GET /search`

| Param       | Type    | Required | Default | Description                              |
| ----------- | ------- | -------- | ------- | ---------------------------------------- |
| `q`         | string  | yes      | —       | Search query (400 if missing).           |
| `limit`     | integer | no       | 5       | Results to return. Min 1, max 10.        |
| `freshness` | string  | no       | —       | Recency: `day`, `week`, `month`, `year`. |

### Response

```json
{
  "query": "x402 protocol",
  "results": [
    {
      "title": "x402 Hits 200K Daily Transactions",
      "url": "https://example.com/article",
      "snippet": "The x402 payment protocol...",
      "published": "2026-07-01"
    }
  ],
  "tokens": 198,
  "cost_usdc": 0.01
}
```

Each result is trimmed to `title`, `url`, `snippet`, `published`. `tokens` is a
rough estimate (characters / 4). Errors return `{ "error": "..." }` with a
generic message — the Brave API key is never exposed.

## Environment variables

Set these in Vercel (or a local `.env` — see `.env.example`):

| Variable          | Required            | Description                                        |
| ----------------- | ------------------- | -------------------------------------------------- |
| `BRAVE_API_KEY`   | yes                 | Brave Search API key.                              |
| `WALLET_ADDRESS`  | yes                 | Base wallet address that receives USDC.            |
| `NETWORK`         | yes                 | `base` (mainnet) or `base-sepolia` (testnet).      |
| `CDP_API_KEY_ID`  | mainnet only        | Coinbase CDP API key id (for Base mainnet settle). |
| `CDP_API_KEY_SECRET` | mainnet only     | Coinbase CDP API key secret.                       |

> **Base mainnet needs CDP keys.** Real USDC settlement on Base mainnet goes
> through the Coinbase CDP facilitator, which requires `CDP_API_KEY_ID` and
> `CDP_API_KEY_SECRET` (get them at <https://portal.cdp.coinbase.com>). When they
> are absent the app uses the free x402.org facilitator, which only supports
> testnets like `base-sepolia`. Set `NETWORK=base-sepolia` to test without CDP keys.

## Run locally

```bash
npm install
cp .env.example .env    # then fill in your values
npm run dev             # starts http://localhost:4021
```

Test it (you will get a 402 until an x402 client pays):

```bash
curl "http://localhost:4021/search?q=hello&limit=3"
```

To exercise the full paid flow, call the endpoint with an x402 client
(`x402-fetch` / `x402-axios` in TS, or `x402` for Python) using a funded Base
wallet — see [`public/skill.md`](public/skill.md) for snippets.

## Deploy to Vercel

The Node runtime is pinned to Node 18 via `engines.node` in `package.json`, and
`vercel.json` rewrites `/search` to the `api/search.js` serverless function
(static files in `public/` — the landing page, `llms.txt`, `skill.md` — are
served automatically).

```bash
npm install -g vercel
vercel --prod
```

Then add the environment variables (see below), and redeploy if you added them
after the first deploy.

## License

MIT
