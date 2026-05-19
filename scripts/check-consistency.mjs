#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

async function json(p) {
  return JSON.parse(await readFile(path.join(root, p), 'utf8'));
}

const accounts = await json('data/accounts.json');
const holdings = await json('data/holdings.json');
const transactions = await json('data/transactions.json');
const performance = await json('data/performance.json');

const FMT = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

function instrumentFromTrade(description) {
  return description.replace(/^(Buy|Sell)\s+/i, '').trim();
}
function instrumentFromDividend(description) {
  return description.replace(/^Dividend\s+/i, '').trim();
}

for (const account of accounts) {
  const id = account.id;
  const txs = transactions[id] ?? [];
  const hold = holdings[id] ?? [];
  const perf = performance[id] ?? [];

  console.log(`\n=== ${id} — ${account.name} (${account.currency}) ===`);
  console.log(`  declared balance:        ${FMT(account.balance)} ${account.currency}`);

  const heldSymbols = new Set(hold.map((h) => h.name));
  const heldTotalMV = hold.reduce((s, h) => s + h.marketValue, 0);
  console.log(`  holdings sum(marketValue): ${FMT(heldTotalMV)} ${account.currency}  (${hold.length} positions)`);

  const tradeNet = txs.filter((t) => t.type === 'trade').reduce((s, t) => s + t.amount, 0);
  const divNet = txs.filter((t) => t.type === 'dividend').reduce((s, t) => s + t.amount, 0);
  const feeNet = txs.filter((t) => t.type === 'fee').reduce((s, t) => s + t.amount, 0);
  const intNet = txs.filter((t) => t.type === 'interest').reduce((s, t) => s + t.amount, 0);
  const cashNet = txs.filter((t) => t.type === 'cash').reduce((s, t) => s + t.amount, 0);
  const totalNet = tradeNet + divNet + feeNet + intNet + cashNet;
  console.log(`  txn net (${txs.length} txns):  trade=${FMT(tradeNet)} div=${FMT(divNet)} fee=${FMT(feeNet)} int=${FMT(intNet)} cash=${FMT(cashNet)}  total=${FMT(totalNet)}`);

  if (perf.length) {
    const last = perf[perf.length - 1];
    const matchesBalance = Math.abs(last.value - account.balance) < 0.01;
    console.log(`  perf last (${last.date}):      ${FMT(last.value)} ${matchesBalance ? 'OK matches balance' : 'MISMATCH vs balance'}`);
  } else {
    console.log(`  perf: empty`);
  }

  const tradeInstruments = new Set();
  for (const t of txs.filter((t) => t.type === 'trade')) {
    tradeInstruments.add(instrumentFromTrade(t.description));
  }
  const divInstruments = new Set();
  for (const t of txs.filter((t) => t.type === 'dividend')) {
    divInstruments.add(instrumentFromDividend(t.description));
  }
  const tradedNotHeld = [...tradeInstruments].filter((s) => !heldSymbols.has(s));
  const heldNotTraded = [...heldSymbols].filter(
    (s) => !tradeInstruments.has(s) && !s.startsWith('Cash')
  );
  console.log(`  trade instruments: ${tradeInstruments.size}`);
  if (tradedNotHeld.length) {
    console.log(`    traded but NOT in holdings: ${tradedNotHeld.join(', ')}`);
  }
  if (heldNotTraded.length) {
    console.log(`    held but never traded:      ${heldNotTraded.join(', ')}`);
  }
  if (divInstruments.size) {
    const divNotHeld = [...divInstruments].filter((s) => !heldSymbols.has(s));
    if (divNotHeld.length) {
      console.log(`    dividends from non-held:    ${divNotHeld.join(', ')}`);
    }
  }
}