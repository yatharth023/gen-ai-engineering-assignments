import { askExpenseAgent, createExpenseAgent } from '../services/expenseAgentService.js';
import { runWithRequestContext } from '../utils/requestContext.js';
import { validateExpenseRequest } from '../utils/validateRequest.js';

export function createExpenseController({
  model,
  tools,
  agent,
  askExpense,
} = {}) {
  const resolvedAgent =
    agent ?? (model || tools ? createExpenseAgent({ model, tools }) : undefined);

  const runExpenseAssistant =
    askExpense ?? ((prompt) => askExpenseAgent(prompt, resolvedAgent));

  return {
    async chat(req, res) {
      const validation = validateExpenseRequest(req.body);

      if (!validation.isValid) {
        return res.status(400).json({
          error: validation.error,
        });
      }

      try {
        const answer = await runWithRequestContext(
          { authorizeAddExpense: validation.data.authorizeAddExpense },
          () => runExpenseAssistant(validation.data.prompt)
        );
        const responseText = typeof answer === 'string' ? answer.trim() : '';

        if (!responseText) {
          console.error('[ExpenseController] Expense request failed: empty agent response.');
          return res.status(502).json({
            error: 'Unable to process your expense request right now. Please try again later.',
          });
        }

        return res.status(200).json({ response: responseText });
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError';
        const statusCode = error?.statusCode ?? error?.status;
        const rawSummary =
          error instanceof Error ? error.message.split('\n')[0].trim() : '';
        const safeSummary = rawSummary.replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]');

        console.error(
          `[ExpenseController] Expense request failed (${errorName}${
            statusCode ? ` ${statusCode}` : ''
          })${safeSummary ? `: ${safeSummary}` : '.'}`
        );

        return res.status(502).json({
          error: 'Unable to process your expense request right now. Please try again later.',
        });
      }
    },
  };
}
