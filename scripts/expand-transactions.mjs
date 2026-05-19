#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '..', 'data');
const dataPath = path.join(dataDir, 'transactions.json');
const holdingsPath = path.join(dataDir, 'holdings.json');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

const ACCOUNT_PLANS = [
  {
    accountId: 'acc-001',
    currency: 'SEK',
    seed: 1001,
    count: 110,
    idPrefix: 'txn-1',
    idStart: 1100,
    weights: { trade: 55, dividend: 20, fee: 10, interest: 5, cash: 10 },
    amountRanges: {
      trade: [-90000, -8000, 8000, 90000],
      dividend: [400, 12000],
      fee: [-2200, -120],
      interest: [80, 1600],
      cash: [-150000, -10000, 10000, 250000],
    },
  },
  {
    accountId: 'acc-003',
    currency: 'USD',
    seed: 3003,
    count: 110,
    idPrefix: 'txn-3',
    idStart: 3100,
    weights: { trade: 55, dividend: 20, fee: 10, interest: 5, cash: 10 },
    amountRanges: {
      trade: [-22000, -1200, 1200, 22000],
      dividend: [25, 1400],
      fee: [-260, -15],
      interest: [10, 220],
      cash: [-25000, -1500, 1500, 40000],
    },
  },
];

function weightedType(rng, weights) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (const [type, w] of Object.entries(weights)) {
    if (roll < w) return type;
    roll -= w;
  }
  return Object.keys(weights)[0];
}

function amountFor(rng, type, ranges) {
  const range = ranges[type];
  if (range.length === 4) {
    const negative = rng() < 0.5;
    const [negMin, negMax, posMin, posMax] = range;
    return negative
      ? round2(negMin + rng() * (negMax - negMin))
      : round2(posMin + rng() * (posMax - posMin));
  }
  const [min, max] = range;
  return round2(min + rng() * (max - min));
}

function describeTrade(rng, instrument, amount) {
  const verb = amount < 0 ? 'Buy' : 'Sell';
  return `${verb} ${instrument}`;
}

function describeDividend(_rng, instrument) {
  return `Dividend ${instrument}`;
}

function describeFee(rng) {
  return pick(rng, ['Management fee', 'Custody fee', 'FX fee', 'Advisory fee', 'Platform fee']);
}

function describeInterest(rng) {
  return pick(rng, ['Interest payment', 'Accrued interest', 'Money market interest']);
}

function describeCash(_rng, amount) {
  return amount >= 0 ? 'Cash deposit' : 'Cash withdrawal';
}

function generateAccount(plan, pool, existingIds) {
  const rng = mulberry32(plan.seed);
  const startMs = Date.parse('2025-11-15');
  const endMs = Date.parse('2026-05-15');
  const span = endMs - startMs;
  const hasInstruments = pool.length > 0;

  const generated = [];
  let nextId = plan.idStart;
  for (let i = 0; i < plan.count; i++) {
    let type = weightedType(rng, plan.weights);
    if (!hasInstruments && (type === 'trade' || type === 'dividend')) {
      type = 'cash';
    }
    const amount = amountFor(rng, type, plan.amountRanges);
    const dateMs = startMs + Math.floor(rng() * span);
    const date = isoDate(new Date(dateMs));

    let description;
    if (type === 'trade') description = describeTrade(rng, pick(rng, pool), amount);
    else if (type === 'dividend') description = describeDividend(rng, pick(rng, pool));
    else if (type === 'fee') description = describeFee(rng);
    else if (type === 'interest') description = describeInterest(rng);
    else description = describeCash(rng, amount);

    let id;
    do {
      id = `${plan.idPrefix}${String(nextId++).padStart(3, '0')}`;
    } while (existingIds.has(id));
    existingIds.add(id);

    generated.push({ id, date, description, amount, currency: plan.currency, type });
  }

  generated.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
  return generated;
}

const ACCOUNT_ORDER = ['acc-001', 'acc-002', 'acc-003', 'acc-004', 'acc-005', 'acc-006'];

async function main() {
  const existing = JSON.parse(await readFile(dataPath, 'utf8'));
  const holdings = JSON.parse(await readFile(holdingsPath, 'utf8'));

  const result = {};
  for (const accountId of ACCOUNT_ORDER) {
    result[accountId] = existing[accountId] ?? [];
  }

  for (const plan of ACCOUNT_PLANS) {
    const pool = (holdings[plan.accountId] ?? [])
      .filter((h) => !h.symbol.startsWith('CASH-'))
      .map((h) => h.name);

    const existingForAccount = (result[plan.accountId] ?? []).filter((t) => {
      if (!t.id.startsWith(plan.idPrefix)) return true;
      const suffix = Number(t.id.slice(plan.idPrefix.length));
      const isGenerated = Number.isFinite(suffix) && suffix >= plan.idStart;
      return !isGenerated;
    });
    const existingIds = new Set(existingForAccount.map((t) => t.id));
    const generated = generateAccount(plan, pool, existingIds);
    const merged = [...existingForAccount, ...generated];
    merged.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
    result[plan.accountId] = merged;
  }

  await writeFile(dataPath, JSON.stringify(result, null, 2) + '\n', 'utf8');

  for (const accountId of ACCOUNT_ORDER) {
    console.log(`${accountId}: ${result[accountId].length} transactions`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
