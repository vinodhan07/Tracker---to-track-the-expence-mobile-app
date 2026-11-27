import test from 'node:test';
import assert from 'node:assert/strict';

// Pure helpers matching mobile/src/lib/currency.ts & Home period filtering
function toPaise(rupees) {
  if (typeof rupees === 'string') {
    const cleaned = rupees.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    if (isNaN(parsed)) return 0;
    return Math.round(parsed * 100);
  }
  return Math.round(rupees * 100);
}

function formatINR(paise, options) {
  const amount = (paise || 0) / 100;
  const absAmount = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: options?.showDecimals ? 2 : (absAmount % 1 !== 0 ? 2 : 0),
    maximumFractionDigits: 2,
  }).format(absAmount);

  if (options?.showSign) {
    if (amount > 0) return `+${formatted}`;
    if (amount < 0) return `-${formatted}`;
  } else if (amount < 0) {
    return `-${formatted}`;
  }
  return formatted;
}

function getWeekRange(anchorDate) {
  const d = new Date(anchorDate);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const toStr = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { startStr: toStr(start), endStr: toStr(end) };
}

function filterByPeriod(transactions, mode, { selectedDate, weekAnchor, monthPrefix }) {
  if (mode === 'all') return transactions;
  if (mode === 'daily') return transactions.filter((t) => t.transactionDate === selectedDate);
  if (mode === 'weekly') {
    const { startStr, endStr } = getWeekRange(weekAnchor);
    return transactions.filter((t) => t.transactionDate >= startStr && t.transactionDate <= endStr);
  }
  return transactions.filter((t) => t.transactionDate.startsWith(monthPrefix));
}

function computeSummary(transactions) {
  let incomePaise = 0;
  let outgoingPaise = 0;
  for (const t of transactions) {
    if (t.transactionType === 'income') incomePaise += t.amountPaise;
    if (t.transactionType === 'expense') outgoingPaise += t.amountPaise;
  }
  const totalFlow = incomePaise + outgoingPaise;
  return {
    incomePaise,
    outgoingPaise,
    netPaise: incomePaise - outgoingPaise,
    incomeRatio: totalFlow > 0 ? incomePaise / totalFlow : 0.5,
    outgoingRatio: totalFlow > 0 ? outgoingPaise / totalFlow : 0.5,
  };
}

test('Use Case: Currency parsing & negative net formatting', () => {
  assert.equal(toPaise(''), 0);
  assert.equal(toPaise('abc'), 0);
  assert.equal(toPaise('1,250.75'), 125075);
  assert.equal(formatINR(-50000), '-₹500');
  assert.equal(formatINR(50000, { showSign: true }), '+₹500');
  assert.equal(formatINR(0), '₹0');
});

test('Use Case: Home period filters (All / Daily / Weekly / Monthly)', () => {
  const txs = [
    { id: '1', transactionType: 'income', amountPaise: 500000, transactionDate: '2026-11-25' },
    { id: '2', transactionType: 'expense', amountPaise: 120000, transactionDate: '2026-11-25' },
    { id: '3', transactionType: 'expense', amountPaise: 80000, transactionDate: '2026-11-24' },
    { id: '4', transactionType: 'expense', amountPaise: 150000, transactionDate: '2026-11-02' },
    { id: '5', transactionType: 'income', amountPaise: 300000, transactionDate: '2026-10-18' },
  ];

  const allSummary = computeSummary(filterByPeriod(txs, 'all', {}));
  assert.equal(allSummary.incomePaise, 800000);
  assert.equal(allSummary.outgoingPaise, 350000);
  assert.equal(allSummary.netPaise, 450000);

  const dailySummary = computeSummary(
    filterByPeriod(txs, 'daily', { selectedDate: '2026-11-25' })
  );
  assert.equal(dailySummary.incomePaise, 500000);
  assert.equal(dailySummary.outgoingPaise, 120000);
  assert.equal(dailySummary.netPaise, 380000);

  const weeklySummary = computeSummary(
    filterByPeriod(txs, 'weekly', { weekAnchor: new Date('2026-11-25T00:00:00') })
  );
  assert.equal(weeklySummary.incomePaise, 500000);
  assert.equal(weeklySummary.outgoingPaise, 200000);

  const monthlySummary = computeSummary(
    filterByPeriod(txs, 'monthly', { monthPrefix: '2026-11' })
  );
  assert.equal(monthlySummary.incomePaise, 500000);
  assert.equal(monthlySummary.outgoingPaise, 350000);
});

test('Use Case: Outgoing exceeds Income produces negative Net', () => {
  const txs = [
    { id: '1', transactionType: 'expense', amountPaise: 50000, transactionDate: '2026-11-25' },
  ];
  const summary = computeSummary(txs);
  assert.equal(summary.netPaise, -50000);
  assert.equal(formatINR(summary.netPaise), '-₹500');
});
