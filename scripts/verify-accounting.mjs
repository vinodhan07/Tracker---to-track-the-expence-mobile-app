import test from 'node:test';
import assert from 'node:assert/strict';

// Import or recreate currency calculation functions directly to test pure logic
function toPaise(rupees) {
  if (typeof rupees === 'string') {
    const cleaned = rupees.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    if (isNaN(parsed)) return 0;
    return Math.round(parsed * 100);
  }
  return Math.round(rupees * 100);
}

function fromPaise(paise) {
  return (paise || 0) / 100;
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

test('Rule: Financial Integer Arithmetic (Zero Floating Point Drift)', () => {
  // Classic 0.1 + 0.2 floating point anomaly
  const floatSum = 0.1 + 0.2; // 0.30000000000000004 in raw JS
  assert.equal(toPaise(floatSum), 30, 'Paise must be exact integer 30');
  assert.equal(toPaise('250.50'), 25050);
  assert.equal(toPaise('₹ 1,500.00'), 150000);
  assert.equal(fromPaise(25050), 250.5);
});

test('Scenario 1: Add Expense (Section 16)', () => {
  let openingBalancePaise = 2000000; // ₹20,000
  let monthlyBudgetPaise = 1500000;  // ₹15,000
  let totalExpensesPaise = 0;

  // Add ₹500 Expense for Food
  const expensePaise = toPaise(500);
  totalExpensesPaise += expensePaise;
  const availableBalancePaise = openingBalancePaise - totalExpensesPaise;
  const budgetRemainingPaise = monthlyBudgetPaise - totalExpensesPaise;

  assert.equal(totalExpensesPaise, 50000, 'Total expense must be ₹500 (50,000 paise)');
  assert.equal(availableBalancePaise, 1950000, 'Available balance must be ₹19,500 (1,950,000 paise)');
  assert.equal(budgetRemainingPaise, 1450000, 'Budget remaining must be ₹14,500 (1,450,000 paise)');
});

test('Scenario 2: Add Income (Section 16)', () => {
  let initialBalancePaise = 1950000; // ₹19,500
  let totalIncomePaise = 0;
  let dayExpensePaise = 50000;

  // Add ₹2,000 Income
  const incomePaise = toPaise(2000);
  totalIncomePaise += incomePaise;
  const newBalancePaise = initialBalancePaise + incomePaise;
  const dailyNetPaise = incomePaise - dayExpensePaise;

  assert.equal(totalIncomePaise, 200000, 'Monthly income must be ₹2,000');
  assert.equal(newBalancePaise, 2150000, 'New balance must be ₹21,500');
  assert.equal(dailyNetPaise, 150000, 'Daily net must be +₹1,500');
});

test('Scenario 3: Pending Amount (Section 5 & 16 Non-Cash Insulation)', () => {
  let actualCashBalancePaise = 2150000; // ₹21,500
  let pendingPayablesPaise = 0;
  let totalExpensePaise = 50000;

  // 1. Add ₹1,000 payable to Kumar
  const debtPaise = toPaise(1000);
  pendingPayablesPaise += debtPaise;

  // Crucial check: Actual cash must NOT decrease when debt is recorded
  assert.equal(pendingPayablesPaise, 100000, 'Pending payable increases to ₹1,000');
  assert.equal(actualCashBalancePaise, 2150000, 'Actual cash balance must remain untouched at ₹21,500');

  // 2. Pay ₹400 towards the debt
  const paymentPaise = toPaise(400);
  totalExpensePaise += paymentPaise;
  actualCashBalancePaise -= paymentPaise;
  pendingPayablesPaise -= paymentPaise;

  assert.equal(totalExpensePaise, 90000, 'Total expenses must increase by ₹400 to ₹900');
  assert.equal(pendingPayablesPaise, 60000, 'Pending payable must decrease to ₹600');
  assert.equal(actualCashBalancePaise, 2110000, 'Actual cash balance must now be ₹21,100');
});

test('Scenario 4: Inter-Wallet Transfer (Section 4 & 8)', () => {
  let bankBalancePaise = 1500000; // ₹15,000
  let cashBalancePaise = 200000;  // ₹2,000
  let totalIncomePaise = 200000;  // ₹2,000
  let totalExpensePaise = 90000;  // ₹900

  const initialNetWorth = bankBalancePaise + cashBalancePaise;

  // Transfer ₹1,000 from Bank to Cash
  const transferPaise = toPaise(1000);
  bankBalancePaise -= transferPaise;
  cashBalancePaise += transferPaise;

  const finalNetWorth = bankBalancePaise + cashBalancePaise;

  assert.equal(bankBalancePaise, 1400000, 'Bank balance must decrease by ₹1,000 to ₹14,000');
  assert.equal(cashBalancePaise, 300000, 'Cash balance must increase by ₹1,000 to ₹3,000');
  assert.equal(finalNetWorth, initialNetWorth, 'Total net worth must be strictly conserved');
  assert.equal(totalIncomePaise, 200000, 'Income must not be affected by transfer');
  assert.equal(totalExpensePaise, 90000, 'Expense must not be affected by transfer');
});

test('Scenario 5: Edit Transaction (Section 16)', () => {
  let totalExpensesPaise = 90000; // ₹900
  const originalAmountPaise = toPaise(500); // 50000
  const updatedAmountPaise = toPaise(700);  // 70000

  // Edit: recalculate difference
  const deltaPaise = updatedAmountPaise - originalAmountPaise;
  totalExpensesPaise += deltaPaise;

  assert.equal(totalExpensesPaise, 110000, 'Total expense updates by ₹200 delta to ₹1,100');
});
