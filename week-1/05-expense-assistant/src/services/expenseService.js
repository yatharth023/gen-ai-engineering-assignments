import { ALLOWED_CATEGORIES, CURRENCY, expenses, monthlyBudget } from '../data/expensesData.js';

/**
 * Normalizes an expense category string for case- and whitespace-insensitive matching.
 */
export function normalizeCategory(category) {
  if (typeof category !== 'string') {
    return '';
  }
  return category.trim().toLowerCase();
}

/**
 * Calculates the total expenditure across the provided expense list.
 */
export function getTotalExpenses(expenseList = expenses) {
  const list = Array.isArray(expenseList) ? expenseList : [];
  const totalExpenses = list.reduce((sum, item) => sum + item.amount, 0);

  return {
    currency: CURRENCY,
    totalExpenses,
    transactionCount: list.length,
  };
}

/**
 * Calculates total expenditure for a specific category using filter() and reduce().
 */
export function getCategoryExpenses(category, expenseList = expenses) {
  const list = Array.isArray(expenseList) ? expenseList : [];
  const normalizedCategory = normalizeCategory(category);

  if (!normalizedCategory) {
    return {
      found: false,
      requestedCategory: '',
      currency: CURRENCY,
      totalAmount: 0,
      transactionCount: 0,
      message: 'Category must be a non-empty string.',
    };
  }

  const matching = list.filter(
    (item) => normalizeCategory(item.category) === normalizedCategory
  );

  if (matching.length === 0) {
    return {
      found: false,
      requestedCategory: normalizedCategory,
      currency: CURRENCY,
      totalAmount: 0,
      transactionCount: 0,
      message: `No expenses are recorded for category "${normalizedCategory}".`,
    };
  }

  const totalAmount = matching.reduce((sum, item) => sum + item.amount, 0);

  return {
    found: true,
    category: normalizedCategory,
    currency: CURRENCY,
    totalAmount,
    transactionCount: matching.length,
    transactions: matching.map((item) => ({ id: item.id, amount: item.amount })),
  };
}

/**
 * Groups expenses by category using reduce() and identifies the highest-spending category.
 */
export function getExpenseBreakdown(expenseList = expenses) {
  const list = Array.isArray(expenseList) ? expenseList : [];

  const grouped = list.reduce((acc, item) => {
    const category = normalizeCategory(item.category);
    if (!acc[category]) {
      acc[category] = { category, amount: 0, transactionCount: 0 };
    }
    acc[category].amount += item.amount;
    acc[category].transactionCount += 1;
    return acc;
  }, {});

  const categories = Object.values(grouped).sort(
    (a, b) => b.amount - a.amount || a.category.localeCompare(b.category)
  );

  const breakdown = categories.reduce((acc, entry) => {
    acc[entry.category] = entry.amount;
    return acc;
  }, {});

  const totalExpenses = getTotalExpenses(list).totalExpenses;
  const highestCategory =
    categories.length > 0
      ? { category: categories[0].category, amount: categories[0].amount }
      : null;

  return {
    currency: CURRENCY,
    totalExpenses,
    breakdown,
    categories,
    highestCategory,
  };
}

/**
 * Computes monthly budget status and optional deterministic proposed-purchase impact.
 */
export function getBudgetStatus(
  expenseList = expenses,
  budget = monthlyBudget,
  proposedAmount = undefined
) {
  const { totalExpenses: totalSpent } = getTotalExpenses(expenseList);
  const remainingBalance = budget - totalSpent;
  const budgetExceeded = remainingBalance < 0;
  const exceededBy = budgetExceeded ? Math.abs(remainingBalance) : 0;

  const status = {
    currency: CURRENCY,
    monthlyBudget: budget,
    totalSpent,
    remainingBalance,
    budgetExceeded,
    exceededBy,
  };

  if (proposedAmount !== undefined) {
    if (
      typeof proposedAmount !== 'number' ||
      !Number.isFinite(proposedAmount) ||
      proposedAmount <= 0
    ) {
      throw new Error('Proposed amount must be a positive finite number.');
    }

    const projectedTotalSpent = totalSpent + proposedAmount;
    const remainingAfterPurchase = remainingBalance - proposedAmount;
    const canAfford = remainingAfterPurchase >= 0;
    const exceedsBudgetBy = canAfford ? 0 : Math.abs(remainingAfterPurchase);

    status.proposedPurchase = {
      proposedAmount,
      projectedTotalSpent,
      remainingAfterPurchase,
      canAfford,
      exceedsBudgetBy,
    };
  }

  return status;
}

/**
 * Adds a validated expense entry in memory only when explicitly authorized by application logic.
 */
export function addExpenseEntry(
  { category, amount, authorized = false },
  expenseList = expenses
) {
  if (authorized !== true) {
    return {
      added: false,
      authorizationRequired: true,
      message:
        'Expense not added: explicit user authorization (authorizeAddExpense: true in the request) is required before modifying the in-memory expense list.',
    };
  }

  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return {
      added: false,
      message: 'Invalid expense amount: amount must be a positive, finite number.',
    };
  }

  const normalizedCategory = normalizeCategory(category);
  if (!ALLOWED_CATEGORIES.includes(normalizedCategory)) {
    return {
      added: false,
      message: `Invalid category "${normalizedCategory || String(category ?? '')}". Supported categories: ${ALLOWED_CATEGORIES.join(', ')}.`,
    };
  }

  const nextId = expenseList.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1;
  const newExpense = {
    id: nextId,
    category: normalizedCategory,
    amount,
  };

  expenseList.push(newExpense);

  return {
    added: true,
    currency: CURRENCY,
    expense: newExpense,
    persistenceNote:
      'Added expenses are stored in memory only and reset when the server restarts.',
  };
}
