import { evaluateInterviewAnswer } from '../services/evaluationService.js';
import { validateEvaluateRequest } from '../utils/validateRequest.js';

export function createInterviewController({
  model,
  evaluateAnswer = (payload) => evaluateInterviewAnswer(payload, model),
} = {}) {
  return {
    async evaluate(req, res) {
      const validation = validateEvaluateRequest(req.body);

      if (!validation.isValid) {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: validation.errors,
        });
      }

      try {
        const feedback = await evaluateAnswer(validation.data);
        const responseText = typeof feedback === 'string' ? feedback.trim() : '';

        if (!responseText) {
          console.error('Interview evaluation failed: empty response from model.');
          return res.status(502).json({
            error: 'Failed to evaluate the interview answer. Please try again later.',
          });
        }

        return res.status(200).json({ response: responseText });
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError';
        console.error(`Interview evaluation failed (${errorName}).`);
        return res.status(502).json({
          error: 'Failed to evaluate the interview answer. Please try again later.',
        });
      }
    },
  };
}
