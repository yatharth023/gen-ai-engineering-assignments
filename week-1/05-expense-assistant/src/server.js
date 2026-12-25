import { config, validateEnvConfig } from './config/env.js';
import { getGeminiModel } from './config/geminiModel.js';
import { getExpenseTools } from './tools/expenseTools.js';
import { getExpenseAgent } from './services/expenseAgentService.js';
import { createApp } from './app.js';

validateEnvConfig();
getGeminiModel();
getExpenseTools();
getExpenseAgent();

const app = createApp();

app.listen(config.port, () => {
  console.log(`AI Smart Expense Assistant listening on http://localhost:${config.port}`);
  console.log(`Using Gemini model: ${config.geminiModel}`);
});
