import express from 'express';
import { createExpenseRouter } from './routes/expenseRoutes.js';

export function createApp({ model, tools, agent, askExpense } = {}) {
  const app = express();

  app.use(express.json());

  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        error: 'Invalid JSON request body.',
      });
    }
    return next(err);
  });

  app.use('/expenses', createExpenseRouter({ model, tools, agent, askExpense }));

  return app;
}
