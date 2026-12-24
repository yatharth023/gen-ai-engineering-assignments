import { config, validateEnvConfig } from './config/env.js';
import { getGeminiModel } from './config/geminiModel.js';
import { getTavilyTool } from './config/tavilyTool.js';
import { getCareerResearchAgent } from './services/careerResearchService.js';
import { createApp } from './app.js';

validateEnvConfig();
getGeminiModel();
getTavilyTool();
getCareerResearchAgent();

const app = createApp();

app.listen(config.port, () => {
  console.log(`AI Career Research Assistant listening on http://localhost:${config.port}`);
  console.log(`Using Gemini model: ${config.geminiModel}`);
});
