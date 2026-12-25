import { Router } from 'express';
import { createExpenseController } from '../controllers/expenseController.js';

export function createExpenseRouter({ model, tools, agent, askExpense } = {}) {
  const router = Router();
  const controller = createExpenseController({
    model,
    tools,
    agent,
    askExpense,
  });

  router.post('/chat', (req, res) => controller.chat(req, res));

  return router;
}
