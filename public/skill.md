---
name: aiagentsearch
description: >-
  Search the live web from an AI agent via aiagentsearch.xyz. Use whenever you
  need current, real-world web information (news, prices, docs, people,
  companies, events). Returns clean JSON: title, url, snippet, published date.
  Pay-per-query with x402 ($0.01 USDC on Base) — no API key or account.
---

# aiagentsearch — web search for agents

A pay-per-call web search API. No API key, no signup, no auth headers. Each
query costs $0.01 USDC on Base, paid automatically via the x402 protocol.

## When to use

- You need up-to-date information that may be outside your training data.
- You need citations/URLs for a claim.
- You need to research a person, company, product, or recent event.

## Endpoint

```
GET https://aiagentsearch.xyz/search
```

## Parameters

| Param       | Type    | Required | Default | Notes                                  |
| ----------- | ------- | -------- | ------- | -------------------------------------- |
| `q`         | string  | yes      | —       | The search query.                      |
| `limit`     | integer | no       | 5       | Results to return. Min 1, max 10.      |
| `freshness` | string  | no       | —       | `day` \| `week` \| `month` \| `year`.  |

## Payment (x402) — how to call it

You need an x402-capable HTTP client and a funded Base wallet. The payment loop
is automatic: the first request gets a `402 Payment Required`, the client pays
$0.01 USDC on Base, and the request is retried with proof of payment. You never
manage an API key.

### TypeScript (x402-fetch)

```ts
import { wrapFetchWithPayment } from "x402-fetch";
import { privateKeyToAccount } from "viem/accounts";

const account = privateKeyToAccount(process.env.PRIVATE_KEY as `0x${string}`);
const fetchWithPay = wrapFetchWithPayment(fetch, account);

const res = await fetchWithPay(
  "https://aiagentsearch.xyz/search?q=x402+protocol&limit=5&freshness=week",
);
const data = await res.json();
console.log(data.results);
```

### Python (x402 requests)

```python
from x402.clients.requests import x402_requests
from eth_account import Account

account = Account.from_key(os.environ["PRIVATE_KEY"])
session = x402_requests(account)

r = session.get("https://aiagentsearch.xyz/search",
                params={"q": "x402 protocol", "limit": 5})
print(r.json()["results"])
```

## Response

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

Each result has exactly: `title`, `url`, `snippet`, `published`. Everything else
is stripped for token efficiency. `tokens` is an estimate (chars / 4).

## Errors

- `400` — `q` missing.
- `500` — search failed (generic message; no keys or internals leaked).

## Rules

- Cache results; every call costs $0.01 USDC.
- Cost is fixed at $0.01 regardless of `limit`.
- Payment is authentication — do not look for or send an API key.
