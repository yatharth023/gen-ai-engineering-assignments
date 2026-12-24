import { Router } from 'express';
import { createInterviewController } from '../controllers/interviewController.js';

export function createInterviewRouter({ model, evaluateAnswer } = {}) {
  const router = Router();
  const controller = createInterviewController({ model, evaluateAnswer });

  router.post('/evaluate', (req, res) => controller.evaluate(req, res));

  return router;
}
