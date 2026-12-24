import { config, validateEnvConfig } from './config/env.js';
import { getGeminiModel } from './config/geminiModel.js';
import { getUniversityInfoTool } from './tools/universityInfoTool.js';
import { getHelpdeskAgent } from './services/helpdeskAgentService.js';
import { createApp } from './app.js';

validateEnvConfig();
getGeminiModel();
getUniversityInfoTool();
getHelpdeskAgent();

const app = createApp();

app.listen(config.port, () => {
  console.log(`AI University Helpdesk Agent listening on http://localhost:${config.port}`);
  console.log(`Using Gemini model: ${config.geminiModel}`);
});
