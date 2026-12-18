import { config, validateGeminiConfig } from './config.js';
import { getGeminiClient } from './geminiClient.js';

async function checkConnectivity() {
  validateGeminiConfig();
  const ai = getGeminiClient();

  const result = await ai.models.generateContent({
    model: config.geminiModel,
    contents: 'Reply with a single short sentence confirming you are reachable.',
  });

  const text = typeof result?.text === 'string' ? result.text.trim() : '';

  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  console.log('Gemini connectivity check succeeded.');
  console.log(`Model: ${config.geminiModel}`);
  console.log(`Response: ${text}`);
}

checkConnectivity().catch((error) => {
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  console.error(`Gemini connectivity check failed (${errorName}). Verify GEMINI_API_KEY and GEMINI_MODEL in .env.`);
  process.exitCode = 1;
});
