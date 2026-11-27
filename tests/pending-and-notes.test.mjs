import test from 'node:test';
import assert from 'node:assert/strict';

function createPendingItem({ id, personName, direction, amountPaise, description }) {
  assert.ok(personName.trim().length > 0, 'Person name is required');
  assert.ok(amountPaise > 0, 'Amount must be positive');
  return {
    id,
    personName: personName.trim(),
    direction,
    originalAmountPaise: amountPaise,
    remainingAmountPaise: amountPaise,
    description,
    status: 'pending',
  };
}

function recordPayment(item, payPaise) {
  if (payPaise <= 0) throw new Error('Payment must be positive');
  if (payPaise > item.remainingAmountPaise) {
    throw new Error('Payment cannot exceed remaining balance');
  }
  const remaining = item.remainingAmountPaise - payPaise;
  const status = remaining === 0 ? 'completed' : 'partially_paid';
  const linkedTxType = item.direction === 'payable' ? 'expense' : 'income';
  return {
    updatedItem: { ...item, remainingAmountPaise: remaining, status },
    linkedTransaction: { transactionType: linkedTxType, amountPaise: payPaise },
  };
}

test('Use Case: Payable (I Owe) partial and full settlement', () => {
  const item = createPendingItem({
    id: 'p-1',
    personName: 'Arun',
    direction: 'payable',
    amountPaise: 100000, // ₹1,000
    description: 'Dinner split',
  });

  const step1 = recordPayment(item, 40000);
  assert.equal(step1.updatedItem.remainingAmountPaise, 60000);
  assert.equal(step1.updatedItem.status, 'partially_paid');
  assert.equal(step1.linkedTransaction.transactionType, 'expense');

  const step2 = recordPayment(step1.updatedItem, 60000);
  assert.equal(step2.updatedItem.remainingAmountPaise, 0);
  assert.equal(step2.updatedItem.status, 'completed');
});

test('Use Case: Receivable (They Owe) collection creates Income', () => {
  const item = createPendingItem({
    id: 'p-2',
    personName: 'Kumar',
    direction: 'receivable',
    amountPaise: 250000, // ₹2,500
    description: 'Cab fare',
  });

  const settled = recordPayment(item, 250000);
  assert.equal(settled.updatedItem.status, 'completed');
  assert.equal(settled.updatedItem.remainingAmountPaise, 0);
  assert.equal(settled.linkedTransaction.transactionType, 'income');
  assert.equal(settled.linkedTransaction.amountPaise, 250000);
});

test('Use Case: Over-payment is rejected', () => {
  const item = createPendingItem({
    id: 'p-3',
    personName: 'Sister',
    direction: 'payable',
    amountPaise: 50000,
    description: 'Book',
  });

  assert.throws(() => recordPayment(item, 60000), /cannot exceed remaining balance/);
});
