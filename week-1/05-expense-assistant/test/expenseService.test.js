import test from 'node:test';
import assert from 'node:assert/strict';
import { expenses, monthlyBudget } from '../src/data/expensesData.js';
import {
  addExpenseEntry,
  getBudgetStatus,
  getCategoryExpenses,
  getExpenseBreakdown,
  getTotalExpenses,
} from '../src/services/expenseService.js';

test('deterministic total expenses matches reference value (INR 13,500)', () => {
  const result = getTotalExpenses(expenses);
  assert.deepEqual(result, {
    currency: 'INR',
    totalExpenses: 13500,
    transactionCount: 10,
  });
});

test('deterministic category expenses match all reference values', () => {
  assert.equal(getCategoryExpenses('food', expenses).totalAmount, 2200);
  assert.equal(getCategoryExpenses('travel', expenses).totalAmount, 1800);
  assert.equal(getCategoryExpenses('shopping', expenses).totalAmount, 5500);
  assert.equal(getCategoryExpenses('entertainment', expenses).totalAmount, 2200);
  assert.equal(getCategoryExpenses('utilities', expenses).totalAmount, 1800);

  const normalized = getCategoryExpenses('  FOOD ', expenses);
  assert.equal(normalized.found, true);
  assert.equal(normalized.category, 'food');
  assert.equal(normalized.totalAmount, 2200);
  assert.equal(normalized.transactionCount, 3);
});

test('deterministic expense breakdown matches reference values and identifies shopping as highest', () => {
  const result = getExpenseBreakdown(expenses);
  assert.equal(result.currency, 'INR');
  assert.equal(result.totalExpenses, 13500);
  assert.deepEqual(result.breakdown, {
    shopping: 5500,
    entertainment: 2200,
    food: 2200,
    travel: 1800,
    utilities: 1800,
  });
  assert.deepEqual(result.highestCategory, {
    category: 'shopping',
    amount: 5500,
  });
});

test('deterministic budget status matches reference values (remaining INR 6,500)', () => {
  const result = getBudgetStatus(expenses, monthlyBudget);
  assert.deepEqual(result, {
    currency: 'INR',
    monthlyBudget: 20000,
    totalSpent: 13500,
    remainingBalance: 6500,
    budgetExceeded: false,
    exceededBy: 0,
  });
});

test('deterministic proposed purchase calculation for INR 8,000 exceeds budget by INR 1,500', () => {
  const result = getBudgetStatus(expenses, monthlyBudget, 8000);
  assert.equal(result.remainingBalance, 6500);
  assert.deepEqual(result.proposedPurchase, {
    proposedAmount: 8000,
    projectedTotalSpent: 21500,
    remainingAfterPurchase: -1500,
    canAfford: false,
    exceedsBudgetBy: 1500,
  });
});

test('deterministic proposed purchase calculation within budget succeeds', () => {
  const result = getBudgetStatus(expenses, monthlyBudget, 2500);
  assert.deepEqual(result.proposedPurchase, {
    proposedAmount: 2500,
    projectedTotalSpent: 16000,
    remainingAfterPurchase: 4000,
    canAfford: true,
    exceedsBudgetBy: 0,
  });
});

test('handles empty expense data cleanly', () => {
  assert.deepEqual(getTotalExpenses([]), {
    currency: 'INR',
    totalExpenses: 0,
    transactionCount: 0,
  });

  const emptyCategory = getCategoryExpenses('food', []);
  assert.equal(emptyCategory.found, false);
  assert.equal(emptyCategory.totalAmount, 0);

  const emptyBreakdown = getExpenseBreakdown([]);
  assert.equal(emptyBreakdown.totalExpenses, 0);
  assert.deepEqual(emptyBreakdown.categories, []);
  assert.equal(emptyBreakdown.highestCategory, null);

  const emptyBudget = getBudgetStatus([], 20000);
  assert.equal(emptyBudget.totalSpent, 0);
  assert.equal(emptyBudget.remainingBalance, 20000);
  assert.equal(emptyBudget.budgetExceeded, false);
});

test('handles unknown categories clearly', () => {
  const result = getCategoryExpenses('rent', expenses);
  assert.equal(result.found, false);
  assert.equal(result.requestedCategory, 'rent');
  assert.equal(result.totalAmount, 0);
  assert.match(result.message, /No expenses are recorded for category "rent"/i);
});

test('handles budget-exceeded scenarios accurately', () => {
  const highExpenses = [
    { id: 1, category: 'shopping', amount: 15000 },
    { id: 2, category: 'travel', amount: 7500 },
  ];

  const status = getBudgetStatus(highExpenses, 20000);
  assert.equal(status.totalSpent, 22500);
  assert.equal(status.remainingBalance, -2500);
  assert.equal(status.budgetExceeded, true);
  assert.equal(status.exceededBy, 2500);
});

test('addExpenseEntry enforces application authorization and validation', () => {
  const cloned = expenses.map((item) => ({ ...item }));

  const unauthorized = addExpenseEntry(
    { category: 'food', amount: 500, authorized: false },
    cloned
  );
  assert.equal(unauthorized.added, false);
  assert.equal(unauthorized.authorizationRequired, true);
  assert.equal(cloned.length, 10);

  const invalidAmount = addExpenseEntry(
    { category: 'food', amount: -100, authorized: true },
    cloned
  );
  assert.equal(invalidAmount.added, false);
  assert.equal(cloned.length, 10);

  const nonFinite = addExpenseEntry(
    { category: 'food', amount: Number.POSITIVE_INFINITY, authorized: true },
    cloned
  );
  assert.equal(nonFinite.added, false);
  assert.equal(cloned.length, 10);

  const invalidCategory = addExpenseEntry(
    { category: 'rent', amount: 500, authorized: true },
    cloned
  );
  assert.equal(invalidCategory.added, false);
  assert.equal(cloned.length, 10);

  const valid = addExpenseEntry(
    { category: ' Food ', amount: 300, authorized: true },
    cloned
  );
  assert.equal(valid.added, true);
  assert.deepEqual(valid.expense, { id: 11, category: 'food', amount: 300 });
  assert.match(valid.persistenceNote, /stored in memory.*reset/i);
  assert.equal(cloned.length, 11);
});
