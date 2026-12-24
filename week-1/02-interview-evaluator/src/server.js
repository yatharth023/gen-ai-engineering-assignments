import { config, validateEnvConfig } from './config/env.js';
import { getGeminiModel } from './config/geminiModel.js';
import { createApp } from './app.js';

validateEnvConfig();
getGeminiModel();

const app = createApp();

app.listen(config.port, () => {
  console.log(`AI Interview Feedback System listening on http://localhost:${config.port}`);
  console.log(`Using Gemini model: ${config.geminiModel}`);
});
