import { Router } from 'express';
import { createCareerController } from '../controllers/careerController.js';

export function createCareerRouter({ model, searchTool, agent, analyzeCareer } = {}) {
  const router = Router();
  const controller = createCareerController({
    model,
    searchTool,
    agent,
    analyzeCareer,
  });

  router.post('/analyze', (req, res) => controller.analyze(req, res));

  return router;
}
