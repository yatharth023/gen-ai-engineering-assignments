import {
  UpstreamServiceError,
  analyzeCareerProfile,
  createCareerResearchAgent,
} from '../services/careerResearchService.js';
import { validateCareerRequest } from '../utils/validateRequest.js';

export function createCareerController({
  model,
  searchTool,
  agent,
  analyzeCareer,
} = {}) {
  const resolvedAgent =
    agent ?? (model || searchTool ? createCareerResearchAgent({ model, searchTool }) : undefined);

  const runAnalysis =
    analyzeCareer ?? ((payload) => analyzeCareerProfile(payload, resolvedAgent));

  return {
    async analyze(req, res) {
      const validation = validateCareerRequest(req.body);

      if (!validation.isValid) {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: validation.errors,
        });
      }

      try {
        const analysis = await runAnalysis(validation.data);
        const responseText = typeof analysis === 'string' ? analysis.trim() : '';

        if (!responseText) {
          console.error('[CareerController] Career analysis failed: empty response.');
          return res.status(502).json({
            error: 'Empty response received from the career research agent.',
          });
        }

        return res.status(200).json({ response: responseText });
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError';
        console.error(`[CareerController] Career analysis failed (${errorName}).`);

        const message =
          error instanceof UpstreamServiceError
            ? error.message
            : 'Unable to complete career research due to an upstream AI or search service failure. Please try again later.';

        return res.status(502).json({ error: message });
      }
    },
  };
}
