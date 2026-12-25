import { tool } from 'langchain';
import { z } from 'zod';
import { ALLOWED_CATEGORIES, expenses, monthlyBudget } from '../data/expensesData.js';
import {
  addExpenseEntry,
  getBudgetStatus,
  getCategoryExpenses,
  getExpenseBreakdown,
  getTotalExpenses,
} from '../services/expenseService.js';
import { isAddExpenseAuthorized } from '../utils/requestContext.js';

export const emptyInputSchema = z.object({});

export const categoryExpensesInputSchema = z.object({
  category: z
    .string()
    .trim()
    .min(1, 'Category must be a non-empty string.')
    .describe(
      'The expense category to look up (for example: "food", "travel", "shopping", "entertainment", "utilities", or any queried category).'
    ),
});

export const budgetStatusInputSchema = z.object({
  proposedAmount: z
    .number()
    .finite()
    .positive('Proposed amount must be a positive number.')
    .optional()
    .describe(
      'Optional proposed additional purchase amount in INR. Provide this whenever the user asks if they can spend or afford an extra amount so affordability and any excess are computed deterministically.'
    ),
});

export const addExpenseInputSchema = z.object({
  category: z
    .string()
    .trim()
    .min(1, 'Category must be a non-empty string.')
    .describe(`Expense category (${ALLOWED_CATEGORIES.join(', ')}).`),
  amount: z
    .number()
    .finite()
    .positive('Amount must be a positive number.')
    .describe('Expense amount in INR (must be a positive, finite number).'),
});

/**
 * Creates the four required read-only expense tools and the optional add_expense tool.
 */
export function createExpenseTools({
  expenseList = expenses,
  budget = monthlyBudget,
  isWriteAuthorized = isAddExpenseAuthorized,
} = {}) {
  const getTotalExpensesTool = tool(
    async () => {
      const result = getTotalExpenses(expenseList);
      console.log(
        `[Tool:get_total_expenses] input={} | totalExpenses=${result.totalExpenses} ${result.currency}`
      );
      return JSON.stringify(result);
    },
    {
      name: 'get_total_expenses',
      description:
        'Returns the verified total expenditure in INR and transaction count for the month. Use this when the user asks how much they have spent overall.',
      schema: emptyInputSchema,
    }
  );

  const getCategoryExpensesTool = tool(
    async ({ category }) => {
      const result = getCategoryExpenses(category, expenseList);
      console.log(
        `[Tool:get_category_expenses] input=${JSON.stringify({ category })} | found=${result.found} | totalAmount=${result.totalAmount}`
      );
      return JSON.stringify(result);
    },
    {
      name: 'get_category_expenses',
      description:
        'Returns the verified total expenditure in INR and transactions for a single specified expense category, or a clear not-found result if no expenses exist for that category.',
      schema: categoryExpensesInputSchema,
    }
  );

  const getExpenseBreakdownTool = tool(
    async () => {
      const result = getExpenseBreakdown(expenseList);
      console.log(
        `[Tool:get_expense_breakdown] input={} | categories=${result.categories.length} | highest=${result.highestCategory?.category ?? 'none'}`
      );
      return JSON.stringify(result);
    },
    {
      name: 'get_expense_breakdown',
      description:
        'Returns spending grouped by category in INR along with the highest-spending category. Use this when asked where the most money is spent, for a category-by-category breakdown, or before giving grounded expense-reduction suggestions.',
      schema: emptyInputSchema,
    }
  );

  const getBudgetStatusTool = tool(
    async (input = {}) => {
      const proposedAmount = input?.proposedAmount;
      const result = getBudgetStatus(expenseList, budget, proposedAmount);
      console.log(
        `[Tool:get_budget_status] input=${JSON.stringify(input ?? {})} | remainingBalance=${result.remainingBalance}` +
          (result.proposedPurchase
            ? ` | canAfford=${result.proposedPurchase.canAfford} | exceedsBudgetBy=${result.proposedPurchase.exceedsBudgetBy}`
            : '')
      );
      return JSON.stringify(result);
    },
    {
      name: 'get_budget_status',
      description:
        'Returns the monthly budget, total expenditure, and remaining balance in INR. Also accepts an optional proposedAmount (in INR) to deterministically calculate whether a proposed additional purchase fits within the remaining budget or by how much it exceeds the budget.',
      schema: budgetStatusInputSchema,
    }
  );

  const addExpenseTool = tool(
    async ({ category, amount }) => {
      const authorized = isWriteAuthorized() === true;
      const result = addExpenseEntry(
        { category, amount, authorized },
        expenseList
      );
      console.log(
        `[Tool:add_expense] input=${JSON.stringify({ category, amount })} | authorized=${authorized} | added=${result.added}`
      );
      return JSON.stringify(result);
    },
    {
      name: 'add_expense',
      description:
        'Adds a new in-memory expense entry when the user explicitly requests and authorizes recording an actual expense. Never call this for hypothetical spending questions (such as "Can I spend another INR 8,000?"). Added expenses are stored in memory only and reset when the server restarts.',
      schema: addExpenseInputSchema,
    }
  );

  return [
    getTotalExpensesTool,
    getCategoryExpensesTool,
    getExpenseBreakdownTool,
    getBudgetStatusTool,
    addExpenseTool,
  ];
}

let cachedTools = null;

/**
 * Returns the cached array of reusable custom tools initialized outside request handlers.
 */
export function getExpenseTools() {
  if (!cachedTools) {
    cachedTools = createExpenseTools();
  }
  return cachedTools;
}
