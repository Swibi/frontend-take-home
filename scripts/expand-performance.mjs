#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '..', 'data');
const performancePath = path.join(dataDir, 'performance.json');
const accountsPath = path.join(dataDir, 'accounts.json');

const START_DATE = '2025-11-15';
const END_DATE = '2026-05-15';

const SEEDS = {
  'acc-001': 4001,
  'acc-002': 4002,
  'acc-003': 4003,
  'acc-004': 4004,
  'acc-005': 4005,
  'acc-006': 4006,
};

const VOLATILITY = { Low: 0.0005, Medium: 0.006, High: 0.012 };
const DRIFT = { Low: 0.00005, Medium: 0.0003, High: 0.0005 };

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

function round2(n) {
  return Math.round(n * 100) / 100;
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function dailyDates(startIso, endIso) {
  const dates = [];
  const cur = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  while (cur <= end) {
    dates.push(isoDate(cur));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

function sparseDates(startIso, endIso) {
  const dates = [startIso];
  const cur = new Date(`${startIso}T00:00:00Z`);
  cur.setUTCDate(1);
  cur.setUTCMonth(cur.getUTCMonth() + 1);
  const end = new Date(`${endIso}T00:00:00Z`);
  while (cur < end) {
    dates.push(isoDate(cur));
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  dates.push(endIso);
  return [...new Set(dates)];
}

function generateSeries(dates, balance, volatility, drift, seed) {
  const rng = mulberry32(seed);
  const values = new Array(dates.length);
  values[dates.length - 1] = balance;
  for (let i = dates.length - 2; i >= 0; i--) {
    const jitter = (rng() * 2 - 1) * volatility;
    const step = 1 + drift + jitter;
    values[i] = values[i + 1] / step;
  }
  return dates.map((date, i) => ({ date, value: round2(values[i]) }));
}

async function main() {
  const accounts = JSON.parse(await readFile(accountsPath, 'utf8'));
  const result = {};

  for (const account of accounts) {
    const { id, type, status, balance, riskLevel } = account;

    if (status === 'closed' || balance === 0) {
      result[id] = [];
      continue;
    }

    const dates = type === 'Cash'
      ? sparseDates(START_DATE, END_DATE)
      : dailyDates(START_DATE, END_DATE);

    const volatility = VOLATILITY[riskLevel] ?? VOLATILITY.Medium;
    const drift = DRIFT[riskLevel] ?? DRIFT.Medium;
    const seed = SEEDS[id] ?? 9999;

    result[id] = generateSeries(dates, balance, volatility, drift, seed);
  }

  await writeFile(performancePath, JSON.stringify(result, null, 2) + '\n', 'utf8');

  for (const account of accounts) {
    const series = result[account.id];
    const range = series.length
      ? ` (${series[0].date} → ${series[series.length - 1].date})`
      : '';
    console.log(`${account.id}: ${series.length} points${range}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
