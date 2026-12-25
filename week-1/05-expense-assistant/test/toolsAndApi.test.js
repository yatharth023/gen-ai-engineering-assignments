import test from 'node:test';
import assert from 'node:assert/strict';
import { AIMessage, HumanMessage, ToolMessage } from 'langchain';
import { expenses, monthlyBudget } from '../src/data/expensesData.js';
import { createExpenseTools } from '../src/tools/expenseTools.js';
import {
  askExpenseAgent,
  buildExpenseUserPrompt,
  extractFinalAgentResponse,
  UpstreamServiceError,
} from '../src/services/expenseAgentService.js';
import { validateExpenseRequest } from '../src/utils/validateRequest.js';
import { createApp } from '../src/app.js';

async function startTestServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

test('all four required custom tools execute independently with verified results', async () => {
  const cloned = expenses.map((item) => ({ ...item }));
  let authorized = false;
  const tools = createExpenseTools({
    expenseList: cloned,
    budget: monthlyBudget,
    isWriteAuthorized: () => authorized,
  });

  const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
  assert.ok(byName.get_total_expenses);
  assert.ok(byName.get_category_expenses);
  assert.ok(byName.get_expense_breakdown);
  assert.ok(byName.get_budget_status);
  assert.ok(byName.add_expense);

  const totalResult = JSON.parse(await byName.get_total_expenses.invoke({}));
  assert.equal(totalResult.totalExpenses, 13500);

  const foodResult = JSON.parse(
    await byName.get_category_expenses.invoke({ category: 'food' })
  );
  assert.equal(foodResult.found, true);
  assert.equal(foodResult.totalAmount, 2200);

  const rentResult = JSON.parse(
    await byName.get_category_expenses.invoke({ category: 'rent' })
  );
  assert.equal(rentResult.found, false);

  const breakdownResult = JSON.parse(await byName.get_expense_breakdown.invoke({}));
  assert.deepEqual(breakdownResult.highestCategory, {
    category: 'shopping',
    amount: 5500,
  });

  const budgetResult = JSON.parse(await byName.get_budget_status.invoke({}));
  assert.equal(budgetResult.remainingBalance, 6500);

  const proposedResult = JSON.parse(
    await byName.get_budget_status.invoke({ proposedAmount: 8000 })
  );
  assert.equal(proposedResult.proposedPurchase.canAfford, false);
  assert.equal(proposedResult.proposedPurchase.exceedsBudgetBy, 1500);

  const blockedAdd = JSON.parse(
    await byName.add_expense.invoke({ category: 'food', amount: 250 })
  );
  assert.equal(blockedAdd.added, false);
  assert.equal(blockedAdd.authorizationRequired, true);

  authorized = true;
  const allowedAdd = JSON.parse(
    await byName.add_expense.invoke({ category: 'food', amount: 250 })
  );
  assert.equal(allowedAdd.added, true);
  assert.equal(allowedAdd.expense.id, 11);
});

test('validateExpenseRequest enforces prompt validation rules', () => {
  assert.equal(validateExpenseRequest(null).isValid, false);
  assert.equal(validateExpenseRequest({}).isValid, false);
  assert.equal(validateExpenseRequest({ prompt: null }).isValid, false);
  assert.equal(validateExpenseRequest({ prompt: 123 }).isValid, false);
  assert.equal(validateExpenseRequest({ prompt: '' }).isValid, false);
  assert.equal(validateExpenseRequest({ prompt: '   \n\t  ' }).isValid, false);
  assert.equal(
    validateExpenseRequest({ prompt: 'Total?', authorizeAddExpense: 'yes' }).isValid,
    false
  );

  const valid = validateExpenseRequest({ prompt: '  How much have I spent?  ' });
  assert.equal(valid.isValid, true);
  assert.equal(valid.data.prompt, 'How much have I spent?');
  assert.equal(valid.data.authorizeAddExpense, false);
});

test('extractFinalAgentResponse returns only final AI text and ignores tool messages', () => {
  const result = {
    messages: [
      new HumanMessage(buildExpenseUserPrompt('Where am I spending the most?')),
      new AIMessage({
        content: '',
        tool_calls: [{ id: 'tc_1', name: 'get_expense_breakdown', args: {} }],
      }),
      new ToolMessage({
        content: '{"highestCategory":{"category":"shopping","amount":5500}}',
        tool_call_id: 'tc_1',
      }),
      new AIMessage('Your highest spending category is shopping at INR 5,500.'),
    ],
  };

  assert.equal(
    extractFinalAgentResponse(result),
    'Your highest spending category is shopping at INR 5,500.'
  );
});

test('askExpenseAgent throws UpstreamServiceError on empty final response or tool error', async () => {
  const emptyAgent = {
    async invoke() {
      return { messages: [new AIMessage('   ')] };
    },
  };
  await assert.rejects(
    () => askExpenseAgent('How much have I spent?', emptyAgent),
    UpstreamServiceError
  );

  const errorToolAgent = {
    async invoke() {
      return {
        messages: [
          new ToolMessage({
            content: 'Tool crashed',
            tool_call_id: 'tc_err',
            status: 'error',
          }),
          new AIMessage('Sorry, an error occurred.'),
        ],
      };
    },
  };
  await assert.rejects(
    () => askExpenseAgent('How much have I spent?', errorToolAgent),
    UpstreamServiceError
  );
});

test('POST /expenses/chat returns 400, 200, and 502 properly without leaking internals', async () => {
  let nextMode = 'ok';
  const mockAgent = {
    async invoke() {
      if (nextMode === 'throw') {
        throw new Error('Upstream failed with key AIzaSecretExample12345');
      }
      if (nextMode === 'empty') {
        return { messages: [new AIMessage('')] };
      }
      return {
        messages: [
          new ToolMessage({
            content: '{"totalExpenses":13500}',
            tool_call_id: 'tc_ok',
          }),
          new AIMessage('You have spent INR 13,500 this month.'),
        ],
      };
    },
  };

  const app = createApp({ agent: mockAgent });
  const { server, baseUrl } = await startTestServer(app);

  try {
    for (const invalidBody of [
      {},
      { prompt: '' },
      { prompt: '   ' },
      { prompt: 42 },
      { prompt: null },
    ]) {
      const res = await fetch(`${baseUrl}/expenses/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invalidBody),
      });
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.equal(typeof data.error, 'string');
    }

    const malformedRes = await fetch(`${baseUrl}/expenses/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(malformedRes.status, 400);

    nextMode = 'ok';
    const okRes = await fetch(`${baseUrl}/expenses/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'How much have I spent?' }),
    });
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.deepEqual(okData, {
      response: 'You have spent INR 13,500 this month.',
    });

    nextMode = 'throw';
    const errRes = await fetch(`${baseUrl}/expenses/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'How much have I spent?' }),
    });
    assert.equal(errRes.status, 502);
    const errData = await errRes.json();
    assert.equal(typeof errData.error, 'string');
    assert.equal(JSON.stringify(errData).includes('AIza'), false);

    nextMode = 'empty';
    const emptyRes = await fetch(`${baseUrl}/expenses/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'How much have I spent?' }),
    });
    assert.equal(emptyRes.status, 502);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
