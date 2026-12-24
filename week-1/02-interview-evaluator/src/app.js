import express from 'express';
import { createInterviewRouter } from './routes/interviewRoutes.js';

export function createApp({ model, evaluateAnswer } = {}) {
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

  app.use('/interview', createInterviewRouter({ model, evaluateAnswer }));

  return app;
}
