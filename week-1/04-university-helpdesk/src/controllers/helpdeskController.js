import {
  askHelpdeskAgent,
  createHelpdeskAgent,
} from '../services/helpdeskAgentService.js';
import { validateHelpdeskRequest } from '../utils/validateRequest.js';

export function createHelpdeskController({
  model,
  universityTool,
  agent,
  askHelpdesk,
} = {}) {
  const resolvedAgent =
    agent ??
    (model || universityTool
      ? createHelpdeskAgent({ model, universityTool })
      : undefined);

  const runHelpdesk =
    askHelpdesk ?? ((prompt) => askHelpdeskAgent(prompt, resolvedAgent));

  return {
    async chat(req, res) {
      const validation = validateHelpdeskRequest(req.body);

      if (!validation.isValid) {
        return res.status(400).json({
          error: validation.error,
        });
      }

      try {
        const answer = await runHelpdesk(validation.data.prompt);
        const responseText = typeof answer === 'string' ? answer.trim() : '';

        if (!responseText) {
          console.error('[HelpdeskController] Helpdesk request failed: empty agent response.');
          return res.status(502).json({
            error: 'Unable to process your helpdesk request right now. Please try again later.',
          });
        }

        return res.status(200).json({ response: responseText });
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError';
        const statusCode = error?.statusCode ?? error?.status;
        const rawSummary =
          error instanceof Error ? error.message.split('\n')[0].trim() : '';
        const safeSummary = rawSummary.replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]');
        console.error(
          `[HelpdeskController] Helpdesk request failed (${errorName}${
            statusCode ? ` ${statusCode}` : ''
          })${safeSummary ? `: ${safeSummary}` : '.'}`
        );

        return res.status(502).json({
          error: 'Unable to process your helpdesk request right now. Please try again later.',
        });
      }
    },
  };
}
