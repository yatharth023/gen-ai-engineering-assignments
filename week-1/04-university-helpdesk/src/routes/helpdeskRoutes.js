import { Router } from 'express';
import { createHelpdeskController } from '../controllers/helpdeskController.js';

export function createHelpdeskRouter({ model, universityTool, agent, askHelpdesk } = {}) {
  const router = Router();
  const controller = createHelpdeskController({
    model,
    universityTool,
    agent,
    askHelpdesk,
  });

  router.post('/chat', (req, res) => controller.chat(req, res));

  return router;
}
