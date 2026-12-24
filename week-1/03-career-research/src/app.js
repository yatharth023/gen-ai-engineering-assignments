import express from 'express';
import { createCareerRouter } from './routes/careerRoutes.js';

export function createApp({ model, searchTool, agent, analyzeCareer } = {}) {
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

  app.use('/career', createCareerRouter({ model, searchTool, agent, analyzeCareer }));

  return app;
}
