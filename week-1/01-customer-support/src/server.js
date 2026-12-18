import { config, validateGeminiConfig } from './config.js';
import { getGeminiClient } from './geminiClient.js';
import { createApp } from './app.js';

validateGeminiConfig();
getGeminiClient();

const app = createApp();

app.listen(config.port, () => {
  console.log(`AI Customer Support Assistant listening on http://localhost:${config.port}`);
  console.log(`Using Gemini model: ${config.geminiModel}`);
});
