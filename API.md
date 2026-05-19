# Mock API Contract

Start the mock API with:

```bash
npm install
npm start
```

Default base URL: `http://localhost:5179`

## Latency and failure simulation

All endpoints accept:

- `delay=<ms>` — simulated response delay, capped at 3000 ms
- `fail=true` — returns a simulated `503` error

Example:

```txt
GET /accounts?delay=1200
GET /accounts?fail=true
```

## Endpoints

### Health

```txt
GET /health
```

### List accounts

```txt
GET /accounts
```

Optional query params:

- `q` — free-text search
- `status` — `active`, `restricted`, `closed`
- `currency` — e.g. `SEK`, `USD`, `EUR`
- `sortBy` — e.g. `name`, `balance`, `changeToday`, `status`
- `direction` — `asc` or `desc`

Example:

```txt
GET /accounts?q=fund&sortBy=balance&direction=desc
```

### Account details

```txt
GET /accounts/:id
GET /accounts/:id/holdings
GET /accounts/:id/transactions
GET /accounts/:id/performance
```

### Create a transaction

```txt
POST /accounts/:id/transactions
```

Request body:

```json
{
  "date": "2026-05-18",
  "description": "Buy ABC",
  "amount": 1500,
  "type": "trade"
}
```

Required fields: `date` (`YYYY-MM-DD`), `description` (non-empty, ≤ 200 chars), `amount` (non-zero number), `type` (one of `trade`, `dividend`, `fee`, `interest`, `cash`). `currency` is optional and defaults to the account's currency; if supplied it must match the account.

Success — `201 Created`:

```json
{
  "id": "txn-1234",
  "date": "2026-05-18",
  "description": "Buy ABC",
  "amount": 1500,
  "currency": "SEK",
  "type": "trade"
}
```

Validation error — `400 Bad Request`:

```json
{
  "error": "Validation failed",
  "fields": {
    "amount": "Required. Must be a non-zero finite number.",
    "type": "Required. Must be one of: trade, dividend, fee, interest, cash."
  }
}
```

Unknown account — `404 Not Found`. The endpoint also respects `?delay=<ms>` and `?fail=true` so you can exercise loading and failure states.

Writes are **in-memory only** and reset when the server restarts — `data/transactions.json` is never modified.

### Portfolio performance (all accounts)

```txt
GET /performance
```

Returns a single time series across all (or selected) accounts, FX-converted into one base currency. Forward-fills per-account values across the date union so accounts with sparse data points do not cause dips in the aggregate.

> **Note:** Performance values are an opaque daily NAV series. They are **not** reconciled with the transaction stream — do not assume `NAV[d] − NAV[d−1]` equals net cashflow plus market PnL for that day. Treat them as independent mock data points.

Optional query params:

- `currency` — base currency (`SEK`, `USD`, `EUR`). Default `SEK`.
- `from`, `to` — ISO date bounds, inclusive (`YYYY-MM-DD`)
- `accountIds` — comma-separated list, e.g. `acc-001,acc-003`. Defaults to all accounts.

Example:

```txt
GET /performance?currency=USD&from=2026-01-01&to=2026-05-15
```

### All transactions (paginated)

```txt
GET /transactions
```

Flat list across all accounts, each item tagged with its `accountId`.

Optional query params:

- `q` — free-text search on description, type, accountId
- `accountId` — exact match
- `type` — `trade`, `dividend`, `fee`, `interest`, `cash`
- `from`, `to` — ISO date bounds, inclusive
- `sortBy` — `date` (default), `amount`, `description`, `type`
- `direction` — `asc` or `desc` (default `desc`)
- `limit` — 1–100, default `25`
- `offset` — default `0`

Response envelope:

```txt
{ "items": [...], "total": 230, "limit": 25, "offset": 0 }
```

### All holdings (all accounts)

```txt
GET /holdings
```

Flat list across all accounts, each item tagged with `accountId` and the parent account's `currency`. `marketValue` remains in the account's native currency — callers that need a unified portfolio exposure must apply FX themselves.

Optional query params:

- `q` — free-text search on symbol, name
- `accountId` — exact match
- `sortBy` — `marketValue` (default), `symbol`, `name`, `quantity`, `weight`
- `direction` — `asc` or `desc` (default `desc`)

### FX rates

The aggregated `/performance` endpoint converts via a fixed mock FX table, expressed as SEK per 1 unit of source currency:

```txt
SEK = 1
USD = 10.5
EUR = 11.4
```

These are static seed values, not live FX — treat them as part of the mock contract.

### Preferences defaults

```txt
GET /preferences
```

You can persist preference changes client-side; this mock API does not store mutations.
