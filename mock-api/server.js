import express from 'express';
import cors from 'cors';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const app = express();
const port = process.env.PORT || 5179;

app.use(cors());
app.use(express.json());

const FX = { SEK: 1, USD: 10.5, EUR: 11.4 };

const TRANSACTION_TYPES = ['trade', 'dividend', 'fee', 'interest', 'cash'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let transactionsState = {};

function convert(value, from, to) {
  if (from === to) return value;
  return (value * FX[from]) / FX[to];
}

async function json(relativePath) {
  const raw = await readFile(path.join(root, relativePath), 'utf8');
  return JSON.parse(raw);
}

function simulateLatency(req, res, next) {
  const delay = Number(req.query.delay ?? process.env.API_DELAY_MS ?? 300);
  const fail = req.query.fail === 'true';
  setTimeout(() => {
    if (fail) {
      res.status(503).json({ error: 'Simulated API failure' });
    } else {
      next();
    }
  }, Math.max(0, Math.min(delay, 3000)));
}

function sortByField(list, sortBy, direction) {
  const sign = direction === 'desc' ? -1 : 1;
  return list.sort((a, b) => {
    const av = a[sortBy] ?? '';
    const bv = b[sortBy] ?? '';
    const result = typeof av === 'number' && typeof bv === 'number'
      ? av - bv
      : String(av).localeCompare(String(bv));
    return sign * result;
  });
}

app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/accounts', simulateLatency, async (req, res) => {
  let accounts = await json('data/accounts.json');
  const { q, status, currency, sortBy = 'name', direction = 'asc' } = req.query;

  if (q) {
    const query = String(q).toLowerCase();
    accounts = accounts.filter((account) =>
      [account.name, account.owner, account.type, account.status]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }
  if (status) accounts = accounts.filter((account) => account.status === status);
  if (currency) accounts = accounts.filter((account) => account.currency === currency);

  sortByField(accounts, sortBy, direction);

  res.json(accounts);
});

app.get('/accounts/:id', simulateLatency, async (req, res) => {
  const accounts = await json('data/accounts.json');
  const account = accounts.find((item) => item.id === req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });
  res.json(account);
});

app.get('/accounts/:id/holdings', simulateLatency, async (req, res) => {
  const holdings = await json('data/holdings.json');
  res.json(holdings[req.params.id] ?? []);
});

app.get('/accounts/:id/transactions', simulateLatency, async (req, res) => {
  res.json(transactionsState[req.params.id] ?? []);
});

app.post('/accounts/:id/transactions', simulateLatency, async (req, res) => {
  const accounts = await json('data/accounts.json');
  const account = accounts.find((item) => item.id === req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const { valid, fields, parsed } = validateTransactionBody(req.body, account);
  if (!valid) {
    return res.status(400).json({ error: 'Validation failed', fields });
  }

  const transaction = {
    id: nextTransactionId(),
    date: parsed.date,
    description: parsed.description,
    amount: parsed.amount,
    currency: parsed.currency,
    type: parsed.type,
  };

  if (!transactionsState[account.id]) transactionsState[account.id] = [];
  transactionsState[account.id].push(transaction);

  res.status(201).json(transaction);
});

function validateTransactionBody(body, account) {
  const fields = {};
  const parsed = {};
  const input = body ?? {};

  if (typeof input.date !== 'string' || !DATE_RE.test(input.date)) {
    fields.date = 'Required. Must be an ISO date in the form YYYY-MM-DD.';
  } else {
    parsed.date = input.date;
  }

  if (typeof input.description !== 'string' || input.description.trim() === '') {
    fields.description = 'Required. Must be a non-empty string.';
  } else if (input.description.length > 200) {
    fields.description = 'Must be 200 characters or fewer.';
  } else {
    parsed.description = input.description.trim();
  }

  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount === 0) {
    fields.amount = 'Required. Must be a non-zero finite number.';
  } else {
    parsed.amount = input.amount;
  }

  if (!TRANSACTION_TYPES.includes(input.type)) {
    fields.type = `Required. Must be one of: ${TRANSACTION_TYPES.join(', ')}.`;
  } else {
    parsed.type = input.type;
  }

  if (input.currency === undefined) {
    parsed.currency = account.currency;
  } else if (typeof input.currency !== 'string' || input.currency !== account.currency) {
    fields.currency = `Must match the account currency (${account.currency}) or be omitted.`;
  } else {
    parsed.currency = input.currency;
  }

  return { valid: Object.keys(fields).length === 0, fields, parsed };
}

function nextTransactionId() {
  let max = 1000;
  for (const list of Object.values(transactionsState)) {
    for (const tx of list) {
      const match = /^txn-(\d+)$/.exec(tx.id);
      if (match) {
        const n = Number(match[1]);
        if (n > max) max = n;
      }
    }
  }
  return `txn-${max + 1}`;
}

app.get('/accounts/:id/performance', simulateLatency, async (req, res) => {
  const performance = await json('data/performance.json');
  res.json(performance[req.params.id] ?? []);
});

app.get('/performance', simulateLatency, async (req, res) => {
  const accounts = await json('data/accounts.json');
  const performance = await json('data/performance.json');

  const baseCurrency = String(req.query.currency ?? 'SEK').toUpperCase();
  if (!(baseCurrency in FX)) {
    return res.status(400).json({ error: `Unsupported currency: ${baseCurrency}` });
  }

  const { from, to } = req.query;
  const accountIdsParam = req.query.accountIds;
  const accountIds = accountIdsParam
    ? String(accountIdsParam).split(',').map((s) => s.trim()).filter(Boolean)
    : null;

  const includedAccounts = accountIds
    ? accounts.filter((a) => accountIds.includes(a.id))
    : accounts;

  const dateSet = new Set();
  for (const account of includedAccounts) {
    for (const point of performance[account.id] ?? []) {
      dateSet.add(point.date);
    }
  }
  const dates = [...dateSet].sort();

  const totals = dates.map((date) => ({ date, value: 0 }));
  for (const account of includedAccounts) {
    const series = performance[account.id] ?? [];
    if (series.length === 0) continue;
    const byDate = new Map(series.map((p) => [p.date, p.value]));
    let lastValue = null;
    for (let i = 0; i < dates.length; i++) {
      const date = dates[i];
      if (byDate.has(date)) {
        lastValue = byDate.get(date);
      }
      if (lastValue !== null) {
        totals[i].value += convert(lastValue, account.currency, baseCurrency);
      }
    }
  }

  let result = totals.map((p) => ({ date: p.date, value: Math.round(p.value * 100) / 100 }));
  if (from) result = result.filter((p) => p.date >= String(from));
  if (to) result = result.filter((p) => p.date <= String(to));

  res.json(result);
});

app.get('/transactions', simulateLatency, async (req, res) => {
  const transactionsByAccount = transactionsState;
  const {
    q,
    accountId,
    type,
    from,
    to,
    sortBy = 'date',
    direction = 'desc',
  } = req.query;

  let items = [];
  for (const [accId, list] of Object.entries(transactionsByAccount)) {
    for (const tx of list) {
      items.push({ ...tx, accountId: accId });
    }
  }

  if (accountId) items = items.filter((t) => t.accountId === accountId);
  if (type) items = items.filter((t) => t.type === type);
  if (from) items = items.filter((t) => t.date >= String(from));
  if (to) items = items.filter((t) => t.date <= String(to));
  if (q) {
    const query = String(q).toLowerCase();
    items = items.filter((t) =>
      [t.description, t.type, t.accountId].join(' ').toLowerCase().includes(query)
    );
  }

  sortByField(items, sortBy, direction);

  const total = items.length;
  const limit = Math.min(Math.max(Number(req.query.limit ?? 25), 1), 100);
  const offset = Math.max(Number(req.query.offset ?? 0), 0);
  const paged = items.slice(offset, offset + limit);

  res.json({ items: paged, total, limit, offset });
});

app.get('/holdings', simulateLatency, async (req, res) => {
  const accounts = await json('data/accounts.json');
  const holdingsByAccount = await json('data/holdings.json');
  const currencyByAccount = Object.fromEntries(accounts.map((a) => [a.id, a.currency]));

  const {
    q,
    accountId,
    sortBy = 'marketValue',
    direction = 'desc',
  } = req.query;

  let items = [];
  for (const [accId, list] of Object.entries(holdingsByAccount)) {
    for (const h of list) {
      items.push({ ...h, accountId: accId, currency: currencyByAccount[accId] });
    }
  }

  if (accountId) items = items.filter((h) => h.accountId === accountId);
  if (q) {
    const query = String(q).toLowerCase();
    items = items.filter((h) =>
      [h.symbol, h.name].join(' ').toLowerCase().includes(query)
    );
  }

  sortByField(items, sortBy, direction);

  res.json(items);
});

app.get('/preferences', simulateLatency, async (_req, res) => {
  res.json(await json('data/preferences.json'));
});

async function start() {
  transactionsState = await json('data/transactions.json');
  app.listen(port, () => {
    console.log(`Mock API running on http://localhost:${port}`);
  });
}

start();
