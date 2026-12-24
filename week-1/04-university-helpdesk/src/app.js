import express from 'express';
import { createHelpdeskRouter } from './routes/helpdeskRoutes.js';

export function createApp({ model, universityTool, agent, askHelpdesk } = {}) {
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

  app.use('/helpdesk', createHelpdeskRouter({ model, universityTool, agent, askHelpdesk }));

  return app;
}
