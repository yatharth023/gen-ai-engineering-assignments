import express from 'express';
import { generateSupportReply } from './geminiClient.js';
import { validateSupportRequest } from './validateRequest.js';

export function createApp({ generateReply = generateSupportReply } = {}) {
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

  app.post('/support/reply', async (req, res) => {
    const validation = validateSupportRequest(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        error: 'Invalid request payload.',
        details: validation.errors,
      });
    }

    try {
      const reply = await generateReply(validation.data);
      const responseText = typeof reply === 'string' ? reply.trim() : '';

      if (!responseText) {
        console.error('Support reply generation failed: empty response from model.');
        return res.status(502).json({
          error: 'Failed to generate a customer support reply. Please try again later.',
        });
      }

      return res.status(200).json({ response: responseText });
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      console.error(`Support reply generation failed (${errorName}).`);
      return res.status(502).json({
        error: 'Failed to generate a customer support reply. Please try again later.',
      });
    }
  });

  return app;
}
