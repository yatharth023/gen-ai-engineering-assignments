import { ChatGoogle } from '@langchain/google';
import { config, validateEnvConfig } from './env.js';

let geminiModel = null;

/**
 * Returns a single reusable LangChain ChatGoogle instance initialized outside
 * the Express request handler.
 */
export function getGeminiModel() {
  if (!geminiModel) {
    validateEnvConfig();
    geminiModel = new ChatGoogle({
      model: config.geminiModel,
      apiKey: config.googleApiKey,
    });
  }

  return geminiModel;
}
